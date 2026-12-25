# The payroll replay

Open [lab/index.html](lab/index.html) from a checkout. Keep its sibling files together. No server or network connection is required. The [original evidence desk](lab/casebook.html) retains all 39 fixed comparisons, including the L train history. Click the Hindsight wordmark there to return to the replay.

## Try to reverse a decision

Select **Lock expand** on the September 6 release for August 2024. The hypothetical hiring team expands when the change exceeds 100,000 jobs. The estimate rises from +142,000 to +159,000 on October 4, then falls to +78,000 on November 1. Withdrawing the third release brings back the second. Withdrawing the survey removes every estimate and forces abstention. A hidden release and an observation with zero growth have different meanings.

In **Policy backtest**, select **All 550 months** to inspect all first-to-third reversals. With the default strict threshold there are 26 changes from hold to expand, 16 in the other direction and 508 unchanged decisions. Choose a reversal to reopen its decision vintage. At threshold zero, September 2017 moves from −33,000 to +18,000 to +38,000. Equality is a hold. Your vote never trains or changes the policy.

### Commit and share

The ballot initially hides later estimates, the trace and reversal counts. You may advance to the second release before voting. In that case you cannot step back to vote on the first in the same round. **Explore without voting** skips the commitment. **New round** chooses another month. Both opinions and ledger state are local. Previously viewed data, the downloadable panel and source links make this an educational blind reveal, unsuitable for controlled experiments.

**Save vote** exports the original frozen JSON ballot. It contains the admitted release, threshold, vote, strict comparison result, source and panel digest. Later changes to thresholds, sources and dates leave the ballot unchanged. The file can be edited outside this demo and has no signature or proof of when the vote was made. **Create replay link** encodes the vote and active controls in a URL fragment. Share the hosted link or transfer only the fragment between offline copies. A recipient can modify it. The page validates the inputs and reconstructs the ballot against the bundled panel.

For a precise withdrawal, select **2024-11-01** under **Withdraw one publication**. That issue contains R3 for August, R2 for September and R1 for October. All three readings leave the replay. The broader checkboxes operate across all months. Restore the evidence and step through to R3 before creating a link to a reversal.

### Sensitivity

Against R3 on all 550 observations with all releases available, compare the same months using two decision times.

| Strict threshold in jobs | R1 reversals | R2 reversals |
| ---: | ---: | ---: |
| 75,000 | 48 | 33 |
| 100,000 | 42 | 29 |
| 125,000 | 54 | 29 |

The comparison requires both calls and R3. A withdrawn R2 can make the second call fall back to R1. Waiting has no modeled cost here. The table measures revision exposure only.

## Audit the model

- [Snapshot and provenance](EXTERNAL.md) covers exclusions, calendars and data limitations. The generator verifies the existing CSV checksum before embedding the numbers. The 430 early months only support ordered comparisons. The remaining 120 use scheduled publication dates. The calendar view includes releases through the end of the selected New York day. The Python checks also exercise the exact scheduled instant.
- [admit and decide](lab/replay.js) restrict inputs to surviving releases at or before the specified cutoff. Withdrawal applies to the whole replay, so a missing second estimate can leave the first estimate in force. The label R1, R2 or R3 records the release actually used.
- **Calendar through cutoff** excludes observations that have not reached the chosen decision release. Third estimates arriving later are pending. **All 550 months** explicitly exposes the retrospective ledger, independent of the desk date. All values are physically present offline. The scorer keeps later estimates out of the decision function. The retrospective results appear only after a commitment or explicit opt-out.
- An abstention means no estimate survived for the decision. A pending score means the call was possible but the third estimate was unavailable or withdrawn. Neither enters the reversal rate. Compare against the third as a fixed later vintage, which may itself be revised. Selecting the third vintage for both sides is an identity check. The hiring policy is fictional. This test measures sensitivity to revisions and makes no claim about hiring returns.

## Reproduce

Run from the repository root with Python 3.10+, time zone data and Node 18+.

```sh
python3 -B -S build_lab.py
python3 -B -S -m unittest discover -q
node replay.test.cjs
python3 -B -S audit.py
```

The builder writes only `lab/panel.js` and `lab/casebook.html`. The latter uses the original portable generator with one navigation link adjusted. [Tests](test_lab.py) check generated files and run the [JavaScript suite](replay.test.cjs) when Node is present or in CI. The suite probes every observation with later estimates rigged to throw on read, checks 360 calendar boundaries, exercises source loss, checks repeatability and reports mean wall time over 100 complete 550-month backtests. Mutation checks replace every future estimate for all 1,100 first and second release decisions and require unchanged ballots and calls. Host and runtime affect timing.

The optional [browser check](check_lab.cjs) needs Playwright and Chromium. With those installed, run `node check_lab.cjs`. Set `CHROME_BIN` for a system browser. Where file navigation is disabled, use `FIXTURE=1` to intercept requests in an offline browser context and serve the checked-in assets from disk. The 1440, 1024, 390 and 320 pixel flows emulate touch and reduced motion, tab to the ballot and press Enter. They exercise thresholds, publication withdrawal, vote download stability, share and restore, reversal selection, the rail desk and return navigation. These are emulated viewports without physical device or screen reader verification.

### Browser measurements

The [benchmark](bench_lab.cjs) uses the same 1024 × 900 offline fixture on each version. It discards one warmup, samples six navigations through the first scripted evaluation and measures 60 threshold edits with the full archive selected, the detailed ledger collapsed and layout forced. Rendering the detailed ledger only when open, caching the month formatter and updating changed marks reduced the measured work. Timings include browser and host variability.

| Chromium 156 Linux sample | Before median / p95 (ms) | After median / p95 (ms) |
| --- | ---: | ---: |
| Navigation | 236 / 448.7 | 169 / 260.2 |
| Threshold edit | 32 / 78.6 | 9.1 / 20.3 |

The earlier page computed an initial calendar backtest. The new ballot delays that work until reveal. Navigation timings cover different initial workloads and exclude real network latency. The small sample cannot establish a general speedup.

```sh
mkdir -p dist/before
git archive 461e875 lab | tar -x -C dist/before
node bench_lab.cjs dist/before/lab
node bench_lab.cjs
```

The nearest threshold control changes only the policy cutoff. For a strict comparison it rounds the admitted value up to the next grid point (including equality) to hold, or moves one grid step below that point to expand. The test checks both sides of each boundary across all available releases.
