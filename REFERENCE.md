# Remove a Source

Did the US gain payroll jobs in June 2025? The estimate moved from a large increase to a small decrease in two months. Revisit a fictional July 9 research memo using only reports available by a chosen date, then remove the underlying data source and see which statements lose support.

## Try it

Use Python 3.10 or newer. Run these commands from this directory. All results are JSON. The program uses no network, credentials or additional packages.

```sh
python engine.py --as-of 2025-07-09
python engine.py --as-of 2025-08-01
python engine.py
python engine.py --remove-origin bls-ces
python engine.py --remove-origin survey
python -m unittest -v
```

The Python interface is `audit(as_of="2025-09-05", remove_origin=None)`. Dates include the entire New York calendar day. The final captured release on September 5 is the default and maximum cutoff. Earlier days without observations return no estimate. A date before July 9 returns no memo. No intraday archive is implied.

## What to check

- The fictional memo says June payroll employment increased by more than 100,000 and that its change was positive. Both claims have support in July. The first is superseded in August. By September 5 both are superseded.
- Five citations attached to each payroll claim reduce to one verified origin and one unresolved clipping. The BLS highlights and release summarize the same survey. The fictional deck cites an analyst brief that quotes the release. A fictional newsletter reuses the highlights. An unattributed clipping must never count as independent confirmation.
- Removing `bls-ces` excludes the entire series and all known descendants before evaluating current support. The historical field `supported_when_written` always uses the original July 9 evidence. Only `status` and surviving citations reflect the hypothetical removal. An unsupported claim lacks retained evidence. The exercise does not establish it was false.
- An unrelated fictional survey supports a separate hiring-intentions claim. Removing it leaves both payroll assessments unchanged.

## Evidence

The measured series is the seasonally adjusted monthly change in US total nonfarm payroll employment for June 2025. Each row is a different vintage of that same estimate. Values are jobs.

| BLS release | June estimate | Where to look |
| --- | ---: | --- |
| [July 3](https://www.bls.gov/news.release/archives/empsit_07032025.htm) | +147,000 | Opening paragraph |
| [August 1](https://www.bls.gov/news.release/archives/empsit_08012025.htm) | +14,000 | Revisions to May and June |
| [September 5](https://www.bls.gov/news.release/archives/empsit_09052025.htm) | −13,000 | Revisions to June and July |

The [June CES highlights, page 2](https://www.bls.gov/ces/publications/highlights/2025/current-employment-statistics-highlights-06-2025.pdf) refer to the same original series. See [BLS reuse guidance](https://www.bls.gov/opub/copyright-information.htm). The example neither represents BLS endorsement nor purports to show revisions after the cutoff.

## Limits and next experiment

This is a hand-curated, single-series replay with explicit lineage, three fixed claims and synthetic downstream records. It demonstrates point-in-time filtering and the difference between many documents and independent evidence. It does not crawl the web, infer attribution or fact-check arbitrary text. A future system should record observation times alongside release times, preserve immutable copies, separate confirmed links from suspected syndication and test with independently labeled evidence chains.

For product validation, ask a market research team to review one redacted report before delivery. Measure how many stale or circular citations an analyst confirms, how long review takes, and whether the team would pay to repeat it on the next report.
