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
