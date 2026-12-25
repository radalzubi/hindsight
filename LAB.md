# The payroll replay

Open [lab/index.html](lab/index.html) from a checkout. Keep its sibling files together. No server or network connection is required. The [original evidence desk](lab/casebook.html) retains all 39 fixed comparisons, including the L train history. Click the Hindsight wordmark there to return to the replay.

## Try to reverse a decision

Select **Expand** on the September 6 release for August 2024. The hypothetical hiring team expands when the change exceeds 100,000 jobs. The estimate rises from +142,000 to +159,000 on October 4, then falls to +78,000 on November 1. Withdrawing the third release brings back the second. Withdrawing the survey removes every estimate and forces abstention. A hidden release and an observation with zero growth have different meanings.

In **Policy backtest**, select **All 550 months** to inspect all first-to-third reversals. With the default strict threshold there are 26 changes from hold to expand, 16 in the other direction and 508 unchanged decisions. Choose a reversal to reopen its decision vintage. At threshold zero, September 2017 moves from −33,000 to +18,000 to +38,000. Equality is a hold. The individual vote stays in the tab and never trains or changes the policy.

## Audit the model

- [Snapshot and provenance](EXTERNAL.md) covers exclusions, calendars and data limitations. The generator verifies the existing CSV checksum before embedding the numbers. The 430 early months only support ordered comparisons. The remaining 120 use scheduled publication dates. The calendar view includes releases through the end of the selected New York day. The Python checks also exercise the exact scheduled instant.
- [admit and decide](lab/replay.js) restrict inputs to surviving releases at or before the specified cutoff. Withdrawal applies to the whole replay, so a missing second estimate can leave the first estimate in force. The label R1, R2 or R3 records the release actually used.
- **Calendar through cutoff** excludes observations that have not reached the chosen decision release. Third estimates arriving later are pending. **All 550 months** explicitly exposes the retrospective ledger, independent of the desk date. All values are physically present offline. The scorer keeps later estimates out of the decision function. The ledger and month selector can reveal which months reverse, so this is an inspectable replay and cannot serve as a blind human trial.
- An abstention means no estimate survived for the decision. A pending score means the call was possible but the third estimate was unavailable or withdrawn. Neither enters the reversal rate. Compare against the third as a fixed later vintage, which may itself be revised. Selecting the third vintage for both sides is an identity check. The hiring policy is fictional. This test measures sensitivity to revisions and makes no claim about hiring returns.

## Reproduce

Run from the repository root with Python 3.10+, time zone data and Node 18+.

```sh
python3 -B -S build_lab.py
python3 -B -S -m unittest discover -q
node replay.test.cjs
python3 -B -S audit.py
```

The builder writes only `lab/panel.js` and `lab/casebook.html`. The latter uses the original portable generator with one navigation link adjusted. [Tests](test_lab.py) check generated files and run the [JavaScript suite](replay.test.cjs) when Node is present or in CI. The suite probes every observation with later estimates rigged to throw on read, checks 360 calendar boundaries, exercises source loss, checks repeatability and reports mean wall time over 100 complete 550-month backtests. A sample Node 24 Linux run took 0.53 ms per replay, excluding rendering. Host and runtime affect timing.

The optional [browser check](check_lab.cjs) needs Playwright and Chromium. With those installed, run `node check_lab.cjs`. Set `CHROME_BIN` for a system browser. Where file navigation is disabled, use `FIXTURE=1` to intercept requests in an offline browser context and serve the checked-in assets from disk. The 1440, 390 and 320 pixel flows exercise thresholds, withdrawal, reversal selection, the rail desk and return navigation.
