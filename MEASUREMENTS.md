# Hindsight · local measurement notebook

The 2026-12-24 run used Python 3.14.3 on Darwin arm64. These are small public development fixtures and hand-written relevance labels. No result estimates accuracy on unseen analyst reports. All examples are deterministic. There is no random seed, API call or metered service in the measured path.

- [Frozen raw outcomes](examples/measurement.json) include all candidate rankings, per-claim expected and observed statuses, timings, replay IDs, failure cases, corpus hash and model version.
- [Optional encoder parity](examples/minilm-parity.json) covers document and query vectors compared with an independently loaded local Transformers implementation.
- The 14-record corpus is `hindsight.2026-12-24.v1`. Its digest is `75c9700a89f8c00c0aef8b97592a7ac6904dad1b4dfbe7bea64edb70a8531037`. Observation periods, exact edition locations and the editorial transcription time are in `vault.py`.

## Reproduce

```sh
python3 -B audit.py
```

This exercises 49 current regression tests and all core evaluations. The original measured run had 40 tests. Five verifier tests and three portable casebook tests were added after that run without changing its labeled outcomes. The [BLS panel](EXTERNAL.md) adds one regression test. To include the optional dense neural comparison, use a local installation of NumPy and the already-downloaded model. The implementation checks exact SHA-256 hashes of the safe tensor and vocabulary files. There is no downloader. The measured run used NumPy 2.4.2 and [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41).

```sh
python3 -B audit.py --minilm "$HOME/Developer/models/sentence-transformers/all-MiniLM-L6-v2/1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
```

The optional development checks `node check_ui.cjs` and `node check_ui.cjs --portable` need jsdom 25 installed separately. The full and portable runs both exercise brief redaction, withdrawal differences, print content, clipboard fallback and independent verification of exported evidence. Add `DOM_AXE=1` to the full run for structural accessibility checks with axe-core and @napi-rs/canvas installed separately. The full check runs the shipped interface against Python dispatch, including inert HTML in the memo, signoff, correction rewind, origin merge, withdrawal and restoration. It emulates browser APIs and cannot assess layout, network behavior, accessibility or touch fidelity.

## Findings

The deterministic checker reproduced **47 of 47** labeled sentence statuses in 18 scenarios. There were 20 supported assertions, seven superseded assertions, 16 unsupported statements, one conflict, two explicit abstentions and one contested plan. Every supported result had a citation, eligible checked record and origin. The date and permissions checks found no leaked future keys or missed expected revisions in these windows. Separate tests cover hidden body text and same-ID tenants. The checker and development labels were built together.

The copy detector flagged one independent pair as possible reuse (D02) and missed one paraphrased copy (D03). The other two examples were classified as intended. None of the suggestions became proof of attribution. The desk therefore requires human judgment to merge or split the eligible survey family.

### Ranking comparison

Each method saw the same 24 queries and eligible documents. Top 1 and Top 3 count queries with at least one manually relevant passage among the first one or three records. MRR is mean reciprocal rank of the first relevant result with zero for no hit. Timings are local scoring times in microseconds after document encoding. They exclude serialization, request handling, review generation and browser rendering.

| Method | Top 1 | Top 3 | MRR | Empty | Median µs | p95 µs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| BM25 | 17 | 20 | 0.7750 | 2 | 20.0 | 34.0 |
| Dense LSA | 15 | 20 | 0.7341 | 2 | 30.7 | 33.0 |
| BM25 + LSA | 16 | 20 | 0.7550 | 2 | 35.0 | 46.7 |
| As of · BM25 | 18 | 21 | 0.8115 | 2 | 12.2 | 24.0 |
| MiniLM | 15 | 20 | 0.7656 | 0 | 1,749.0 | 2,081.3 |
| BM25 + MiniLM | 16 | 21 | 0.7963 | 0 | 1,722.9 | 2,070.0 |

The simple as-of rule came **after** inspecting Q10, a question asking for the latest June estimate. BM25 ranked the August revision eighth. A semantically similar older summary can outrank a newer correction. The desk now promotes the latest eligible authority when the user explicitly asks for a current payroll estimate. That intervention is measured on the same public development set. It has no claim to blind generalization.

The default search still misses Q07, an attribution question, and Q22, a construction paraphrase. Q13 asks about jobs shrinking. The relevant passage lands seventh in the default ranking. Opening the September memo still shows the correct sign because its verifier follows the dated series independently of search. A nonempty rank list can contain irrelevant items. We do not use rank as an answer threshold.

The offline dense baseline projects TF-IDF vectors onto up to six left/right singular directions using a symmetric Jacobi eigensolver over the admitted document Gram matrix. BM25 uses k1 = 1.2 and b = 0.75. Both hybrids combine the two ranked lists with reciprocal rank fusion, k = 60. The online index is deliberately capped at 32 documents. See the [Stanford IR text on latent semantic indexing](https://www-nlp.stanford.edu/IR-book/html/htmledition/matrix-decompositions-and-latent-semantic-indexing-1.html) and [Cormack, Clarke and Büttcher on rank fusion](https://cormack.uwaterloo.ca/cormack/cormacksigir09-rrf.pdf).

The optional MiniLM implementation performs the actual six-layer, 384-dimensional forward pass on CPU, followed by mean pooling and normalization. It handles short English benchmark text, has no network path and only ranks the public audit passages. A separate local reference used Torch 2.15.0 and Transformers 5.27.1 with offline loading, safe tensors and one sequence per call. For all 14 passages and 24 queries the token IDs matched and the largest absolute coordinate difference was 1.90 × 10⁻⁷. This is a numerical implementation check. The neural model never generates historical assertions.

### Profiling and cost

The uncached hybrid profile attributed most exclusive time to repeated numeric sums, vector dot products and Jacobi rotations. The cache now reuses only a complete already-eligible public tuple. Any change in eligible versions, fields or access changes the key. Private documents bypass it. Its 64-entry capacity is a memory bound for this deliberately small corpus.

Across **192 paired searches** in eight alternating-order cycles, a fresh hybrid index had a median of 557.48 µs and p95 of 977.50 µs. Reusing the exact admitted view yielded 32.87 µs and 45.08 µs. Every ranking and score was identical. A separate 56-replay sample for the complete Python reviewer had median 116.14 µs and p95 331.96 µs. Timing noise on tiny queries is high. Differences of a few microseconds carry little weight.

The optional model load took 41.0 ms and document encoding took 40.7 ms. The measured peak process RSS for the full optional audit was 153,927,680 bytes. This includes imports and tests. No monetary cost or production throughput was measured.
