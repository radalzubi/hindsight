"""Optional fixed-weight MiniLM encoder for the local retrieval audit only."""
from __future__ import annotations

from hashlib import sha256
import json
import math
from pathlib import Path
import re
import unicodedata

import numpy as np

REVISION = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
MODEL = "sentence-transformers/all-MiniLM-L6-v2"
WEIGHTS = "53aa51172d142c89d9012cce15ae4d6cc0ca6895895114379cacb4fab128d9db"
VOCAB = "07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3"


def verified(path, length, fingerprint):
    if not path.is_file() or path.stat().st_size != length:
        raise ValueError("Expected a local copy of the pinned MiniLM revision.")
    with path.open("rb") as stream:
        data = stream.read(length + 1)
    if sha256(data).hexdigest() != fingerprint:
        raise ValueError("Unexpected model bytes. Use the exact local revision.")
    return data


class Encoder:
    """BERT WordPiece and FP32 forward pass, specifically for this short English benchmark."""
    def __init__(self, folder):
        folder = Path(folder).expanduser()
        vocabulary = verified(folder/"vocab.txt", 231508, VOCAB).decode().splitlines()
        self.vocab = {word:i for i, word in enumerate(vocabulary)}
        raw = verified(folder/"model.safetensors", 90868376, WEIGHTS)
        meta = int.from_bytes(raw[:8], "little")
        self.w = {}
        for key, desc in json.loads(raw[8:8+meta]).items():
            if desc.get("dtype") == "F32":
                start, stop = desc["data_offsets"]
                arr = np.frombuffer(raw, dtype="<f4", count=(stop-start)//4, offset=8+meta+start)
                self.w[key] = arr.reshape(desc["shape"])

    def ids(self, line):
        # Accent stripping and punctuation splitting match the uncased English tokenizer.
        line = "".join(c for c in unicodedata.normalize("NFD", line.lower())
                       if unicodedata.category(c) != "Mn")
        result = []
        for word in re.findall(r"[^\W_]+|[^\w\s]|_", line):
            pieces, start = [], 0
            while start < len(word):
                for end in range(len(word), start, -1):
                    token = ("##" if start else "") + word[start:end]
                    if token in self.vocab:
                        pieces.append(self.vocab[token])
                        start = end
                        break
                else:
                    pieces = [self.vocab["[UNK]"]]
                    break
            result.extend(pieces)
        return [101, *result[:254], 102]

    def encode(self, text):
        ids = self.ids(text)
        n = len(ids)
        weights = self.w

        def layer_norm(x, prefix):
            x = x - x.mean(-1, keepdims=True)
            x = x / np.sqrt((x*x).mean(-1, keepdims=True) + 1e-12)
            return x*weights[prefix+".weight"] + weights[prefix+".bias"]

        def linear(x, prefix):
            return x @ weights[prefix+".weight"].T + weights[prefix+".bias"]

        def heads(x):
            return x.reshape(n, 12, 32).transpose(1, 0, 2)

        hidden = layer_norm(weights["embeddings.word_embeddings.weight"][ids] +
                            weights["embeddings.token_type_embeddings.weight"][0] +
                            weights["embeddings.position_embeddings.weight"][:n], "embeddings.LayerNorm")
        for layer in range(6):
            p = f"encoder.layer.{layer}."
            q, k, v = [heads(linear(hidden, p+"attention.self."+s)) for s in ("query","key","value")]
            scores = q @ k.transpose(0, 2, 1) / math.sqrt(32)
            probs = np.exp(scores - scores.max(-1, keepdims=True))
            heads_out = (probs / probs.sum(-1, keepdims=True)) @ v
            attention = heads_out.transpose(1, 0, 2).reshape(n, 384)
            hidden = layer_norm(hidden + linear(attention, p+"attention.output.dense"),
                                p+"attention.output.LayerNorm")
            x = linear(hidden, p+"intermediate.dense")
            # GELU using the classic five-coefficient approximation to erf.
            z = np.abs(x) / math.sqrt(2)
            t = 1/(1 + .3275911*z)
            poly = ((((1.061405429*t - 1.453152027)*t + 1.421413741)*t - .284496736)*t + .254829592)*t
            gelu = .5*x*(1 + np.sign(x)*(1-poly*np.exp(-z*z)))
            hidden = layer_norm(hidden + linear(gelu, p+"output.dense"), p+"output.LayerNorm")
        average = hidden.mean(0)
        return average / np.linalg.norm(average)


class LocalRanker:
    def __init__(self, directory):
        self.model = Encoder(directory)
        self.public = {}

    def index(self, admitted):
        for r in admitted.values():
            if r.tenant != "public":
                raise ValueError("The MiniLM benchmark accepts public records only.")
            if r not in self.public:
                self.public[r] = self.model.encode(r.terms)

    def rank(self, admitted, query):
        self.index(admitted)
        query_vector = self.model.encode(query)
        results = [(r.key, float(query_vector @ self.public[r])) for r in admitted.values()]
        return sorted(results, key=lambda pair: (-pair[1], pair[0]))
