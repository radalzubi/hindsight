# When would a later estimate change the story?

In September 2017, the first estimate showed a loss of 33,000 jobs. The next two estimates showed gains of 18,000 and 38,000. A system that always returns the third number would put a gain in an earlier report written when the published number showed a loss.

The [public data panel](examples/bls-revisions.csv) covers 550 observation months outside the June 2025 demo. In 28, the first and third estimates had opposite signs. In 42, they gave different answers to “Did payrolls grow by more than 100,000?” The third value differed from the first in 547 months. These counts describe the data, not errors by a model.

## Reproduce locally

Run from the project root with Python 3.10+ and the system time-zone database. No packages, downloads or credentials are required.

```sh
python3 -B -S test_external_vintages.py
```

| What the test checked | Result |
| --- | ---: |
| Current estimate and all admitted edition keys at each of three cutoffs | 1,650 / 1,650 |
| Before and at a scheduled publication time, subset with calendars | 360 / 360 pairs |
| Two structured claims at each cutoff | 3,300 / 3,300 |
| Loss of support after removing the sole survey | 1,650 / 1,650 |

The [test](test_external_vintages.py) calls the same `eligible`, `withdraw`, `measure` and `sentence` functions as the desk. It presents the three editions in reverse order. The expected keys and values come from the original table by column position. It checks both the initial exact amount and the fixed 100,000 threshold. The checks overlap and share evidence. They are one regression test, not thousands of independently labeled reports.

## Data and limits

- [Bureau of Labor Statistics, CES revisions table](https://www.bls.gov/web/empsit/cesnaicsrev.htm), December 4, 2026 edition. The CSV contains the first three seasonally adjusted changes for January 1979 through December 2024, multiplied by 1,000 to express jobs. March and April 2003 are omitted because the sample redesign left revision comparisons unavailable. The panel uses published levels of change directly. In September 2023 the displayed second and third figures differ by 35,000, while the separate revision column reports 34,000 in magnitude. No estimate is reconstructed from that column. The third estimate remains subject to subsequent updates.
- For the final 120 months, the schedule fields use the first three successive Employment Situation releases at 08:30 New York time. Each pair checks one second before and exactly at the scheduled time. Calendars come from BLS for [2015](https://www.bls.gov/schedule/2015/home.htm), [2016](https://www.bls.gov/schedule/2016/home.htm), [2017](https://www.bls.gov/schedule/2017/home.htm), [2018](https://www.bls.gov/schedule/2018/home.htm), [2019](https://www.bls.gov/schedule/2019/home.htm), [2020](https://www.bls.gov/schedule/2020/home.htm), [2021](https://www.bls.gov/schedule/2021/home.htm), [2022](https://www.bls.gov/schedule/2022/home.htm), [2023](https://www.bls.gov/schedule/2023/home.htm), [2024](https://www.bls.gov/schedule/2024/home.htm) and [2025](https://www.bls.gov/schedule/2025/home.htm). These are scheduled times, with no claim of observing the publication servers.
- Earlier observations use three ordered test slots. Blank calendar cells mean exact release times were outside the experiment. Each month gets an isolated case so the desk's June 2025 input restriction remains intact.
- This retrospective test checks evidence selection and structured comparisons. It does not measure free-text extraction, real-time ingestion, independent analyst agreement or user outcomes. The data are external. The checks were authored for this project.

## Independent release check

Each row of [press-releases.csv](examples/press-releases.csv) is one job change in one dated BLS issue. These 360 cells were extracted from 122 archived Employment Situation releases using **Summary table B → Total nonfarm → Over-the-month change, in thousands**. The column heading gives the observation month. The first numeric column is a year earlier and is skipped. The same issue can revise earlier months and introduce a new observation.

| July 2024 | BLS issue | Change in jobs |
| --- | --- | ---: |
| Aug 2 | [USDL-24-1571](https://www.bls.gov/news.release/archives/empsit_08022024.htm#ces_table10) | +114,000 |
| Sep 6 | [USDL-24-1817](https://www.bls.gov/news.release/archives/empsit_09062024.htm#ces_table10) | +89,000 |
| Oct 4 | [USDL-24-2052](https://www.bls.gov/news.release/archives/empsit_10042024.htm#ces_table10) | +144,000 |

The [extractor](verify_editions.py) checks the embargo date and 08:30 time, collects the release ID, verifies series and units, and joins on publication day and observation month. The panel's values are used only for comparison. All 360 dated values matched. A separate check of the [revision table](https://www.bls.gov/web/empsit/cesnaicsrev.htm) matched all 1,650 estimates including the 430 months with no date fields. For those months, use the year's seasonally adjusted 1st, 2nd and 3rd columns. No archive timestamp is asserted. Both views come from one survey. Agreement checks transcription and alignment, and says nothing about the underlying sampling error. Current copies of archive pages cannot establish their exact historical contents or delivery times.

```sh
python3 -B -S verify_editions.py
python3 -B -S -m unittest test_editions
# Optional public refresh check. An empty cache downloads about 120 MB.
python3 -B -S verify_editions.py --check-public dist/issues
```

The first two checks run offline. The last command caches archive HTML under the specified directory. Use an empty directory to fetch anew. Changes to public content or page structure should be reviewed before regenerating the CSV and issue index with `--write`.

## Calendar v2

The original ten-year release calendar, CSV and archived records remain unchanged. **CES-calendar-v2** overlays a [separate CSV](examples/press-extension-v2.csv) for January 2010 through December 2014. All 180 earlier cells matched the revision table in release order. Each was independently extracted from a release before comparison. Their 62 dated issues include February and March 2015, which also occur in v1. Together the two files cover **540 estimates from 182 distinct releases** for 180 consecutive observation months. The other 370 observations still use release order only.

The [index of Employment Situation releases](https://www.bls.gov/bls/news-release/empsit.htm) supplies candidate issue dates. The [collector](calendar_v2.py) checks the archive heading for the release identifier, date and 08:30 Eastern embargo. Older layouts wrap that identifier between “embargoed” and “until”. The [table parser](verify_editions.py) checks the adjustment, units, observation headers and Total nonfarm series. Each month must have three successive issues with overlapping dates at adjacent observations, including the December 2014 handoff to v1. For example the September 2013 observation was released [October 22](https://www.bls.gov/news.release/archives/empsit_10222013.htm#ces_table10). Assigning the first Friday would give the wrong cutoff.

These are printed embargo dates. The archive cannot establish when a reader received a report, whether an archived page was subsequently corrected, or whether the estimates were accurate. Release dates and values come from the same agency.

| August 2011 | Release | Payroll change in jobs |
| --- | --- | ---: |
| September 2 | [USDL-11-1277](https://www.bls.gov/news.release/archives/empsit_09022011.htm#ces_table10) | 0 |
| October 7 | [USDL-11-1441](https://www.bls.gov/news.release/archives/empsit_10072011.htm#ces_table10) | +57,000 |
| November 4 | [USDL-11-1576](https://www.bls.gov/news.release/archives/empsit_11042011.htm#ces_table10) | +104,000 |

Run the first three checks offline. The last two commands optionally check the [full archive](#independent-release-check) and extension against public HTML. They share a cache and fetch one missing file at a time, pausing between requests. An empty cache requires roughly 140 MiB. For a fresh check use an empty directory. Check any changed sources before using the extension generator’s optional `--write` flag with `--check-public`.

```sh
python3 -B -S calendar_v2.py
python3 -B -S -m unittest test_calendar_v2
node calendar_v2.test.cjs
python3 -B -S verify_editions.py --check-public dist/issues
python3 -B -S calendar_v2.py --check-public dist/issues
```
