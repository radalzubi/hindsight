"""Bounded lexical, corpus-only latent semantic, and reciprocal-rank fusion search."""
from __future__ import annotations

from collections import Counter
from functools import lru_cache
import math
import re

from vault import summarize

STOP = set("i it be and is an to in from for with by of or the on a what was who how did were".split())


def terms(text):
    return [w for w in re.findall(r"\w+", text.lower().replace(",", "")) if w not in STOP]


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def unit(a):
    norm = math.sqrt(dot(a, a)) or 1.
    return tuple(x/norm for x in a)


def jacobi(matrix):
    """Eigendecompose A Aᵀ for tiny, bounded corpora by symmetric Jacobi rotations."""
    n = len(matrix)
    a = [list(row) for row in matrix]
    axes = [[float(i == j) for j in range(n)] for i in range(n)]
    for _ in range(32):
        changed = False
        for i in range(n):
            for j in range(i+1, n):
                if abs(a[i][j]) < 1e-12:
                    continue
                changed = True
                theta = .5 * math.atan2(2*a[i][j], a[j][j]-a[i][i])
                c, s = math.cos(theta), math.sin(theta)
                for k in range(n):
                    a[k][i], a[k][j] = c*a[k][i]-s*a[k][j], s*a[k][i]+c*a[k][j]
                    axes[k][i], axes[k][j] = c*axes[k][i]-s*axes[k][j], s*axes[k][i]+c*axes[k][j]
                for k in range(n):
                    a[i][k], a[j][k] = c*a[i][k]-s*a[j][k], s*a[i][k]+c*a[j][k]
        if not changed:
            break
    return sorted(((a[j][j], axis) for j, axis in enumerate(zip(*axes)) if a[j][j] > 1e-9),
                  reverse=True)


class Index:
    def __init__(self, records):
        self.keys = [r.key for r in records]
        self.docs = [Counter(terms(r.terms)) for r in records]
        n = len(self.docs)
        df = Counter(w for row in self.docs for w in row)
        self.idf = {w: math.log(1 + (n-freq+.5)/(freq+.5)) for w, freq in df.items()}
        self.average = sum(d.total() for d in self.docs)/max(n, 1) or 1.
        vectors = [self.vector(d) for d in self.docs]
        gram = [[dot(a, b) for b in vectors] for a in vectors]
        # V = Aᵀ U Σ⁻¹. Keep at most six directions and drop the weakest fifth.
        self.axes = [tuple(dot(col, axis)/math.sqrt(value) for col in zip(*vectors))
                     for value, axis in jacobi(gram)[:min(6, max(1, math.ceil(n*.8)))]]
        self.latents = [self.project(v) for v in vectors]

    def vector(self, counts):
        return unit([math.log1p(counts[w])*weight for w, weight in self.idf.items()])

    def project(self, vec):
        return unit([dot(vec, axis) for axis in self.axes])

    def rank(self, query, kind):
        scores = {}
        if kind == "lexical":
            for key, doc in zip(self.keys, self.docs):
                saturation = 1.2 * (.25 + .75 * doc.total()/self.average)
                scores[key] = sum(self.idf[word]*doc[word]*2.2/(doc[word]+saturation)
                                  for word in dict.fromkeys(terms(query)) if word in doc)
        elif kind == "dense":
            q = self.project(self.vector(Counter(terms(query))))
            scores = {k: dot(q, v) for k, v in zip(self.keys, self.latents)}
        elif kind == "hybrid":
            return fuse(self.rank(query, "lexical"), self.rank(query, "dense"))
        else:
            raise ValueError("Choose lexical, dense or hybrid search.")
        return ranking(scores)


def ranking(scores):
    return sorted(((key, value) for key, value in scores.items() if value > 1e-8),
                  key=lambda pair: (-pair[1], pair[0]))


def fuse(*lists):
    scores = Counter()
    for ordered in lists:
        for rank, (key, _) in enumerate(ordered, 1):
            scores[key] += 1/(60 + rank)
    return ranking(scores)


@lru_cache(maxsize=64)
def _public_index(records):
    return Index(records)


def search(admitted, query, kind="hybrid", cached=True):
    if not isinstance(query, str) or not query.strip() or len(query) > 180:
        raise ValueError("Use a query of 1 to 180 characters.")
    records = tuple(admitted.values())
    if len(records) > 32:
        raise ValueError("This offline index supports up to 32 eligible records.")
    # No global, full-corpus DF statistics. No private text or queries in the cache.
    factory = _public_index if cached and all(r.tenant == "public" for r in records) else Index
    index = factory(records)
    if kind != "edition":
        return index.rank(query, kind)
    # Only promote the current edition for explicit recency intent. Revocations,
    # rights and cutoff already constrain `records`. No fabricated search hit.
    base = index.rank(query, "lexical")
    words = set(terms(query))
    if not words & {"latest", "current", "newest", "recent"} or words & {
            "original", "initial", "first", "earliest", "previous", "prior"}:
        return base
    if not words & {"payroll", "payrolls", "employment", "nonfarm", "jobs"}:
        return base
    _, keys, _ = summarize([r for r in records if r.series == "ces"])
    if not keys:
        return base
    boost = 1 + max((s for _,s in base), default=0)
    return [(key,boost) for key in sorted(keys)] + [(k,s) for k,s in base if k not in keys]
