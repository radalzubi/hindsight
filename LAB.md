# The payroll replay

Open [lab/index.html](lab/index.html) from a checkout. Keep its sibling files together. No server or network connection is required. The [original evidence desk](lab/casebook.html) retains all 39 fixed comparisons, including the L train history. Click the Hindsight wordmark there to return to the worked example.

The July article works with JavaScript disabled. To run the interactive exercise, choose **Replay July one report at a time** or open `index.html?replay=1`. The alternate calendar opens at `index.html?calendar=v2`. Both direct paths skip the worked answer, as do existing links with a saved month. **Reset replay** returns to that calendar’s starting month and default cutoff. The prior article shows all three July estimates, so use the August 2011 link for a fresh example.

The examples below use calendar v1 unless explicitly labeled. [Calendar v2](#five-more-years-of-history) adds earlier dates without changing the 550 monthly triples.

## Try to reverse a decision

Try **Expand hiring** for July 2024. The fictional team expands when the monthly increase in US nonfarm payrolls exceeds 100,000. On August 2 the estimate is +114,000. Your choice locks before the September 6 estimate of +89,000 appears. Try **Hold steady** to see the October 4 estimate of +144,000. The recommendation changes twice, from expand to hold and back. You can choose either action at either stage. The third estimate can change again.

In **Which decisions matched the third report?**, select any of the four groups to inspect a real example while your July calls remain pinned. **Neither report** opens August 2024. That estimate rises from +142,000 to +159,000 on October 4, then falls to +78,000 on November 1. Withdrawing the third release brings back the second. Withdrawing the survey removes every estimate and forces abstention. A hidden release and an observation with zero growth have different meanings.

In **How often did the decision change?**, select **All 550 months** and open **Check each month against the third report** to inspect all first-to-third reversals. With the default strict threshold there are 26 changes from hold to expand, 16 in the other direction and 508 unchanged decisions. Choose a reversal to reopen its decision vintage. At threshold zero, September 2017 moves from −33,000 to +18,000 to +38,000. Equality is a hold. Your vote never trains or changes the policy.

### Verify each change

The three columns show successive estimates for one month. The dashed line is your threshold. Distances from it share one linear scale within the current view. A missing edition breaks the line. The printed difference compares adjacent surviving editions only when both were present. Links labeled with release IDs open the [actual issue](EXTERNAL.md#independent-release-check) at BLS Summary table B. Look for the Total nonfarm row and the chart’s observation month in the column headings. Earlier observations link to the corresponding year in the revisions table. The link for a report in a frozen decision stays in the exported JSON after withdrawal.

Once all three estimates are admitted for a month in the 2018–2024 test, select **Test a rule for waiting** below the chart to inspect an [experiment using earlier revisions](#can-we-tell-when-to-wait). Change the delay cost or choose a month under **See a month when the rule waited** to see the rule's failures as well as agreements. The cost travels with a shared link. Links made before this experiment load with 0.05.

### Watch earlier months change

After voting, press **Play revisions**. The selected observation stays highlighted and your original ballot stays pinned. **Pause replay**, step with **Next report**, use the slider with arrow keys or choose a dated tick. The chart follows the observation and knowledge date on the desk. Select any plotted month to inspect it without changing the ballot or the desk's observation. The month buttons also respond to the left and right arrows.

The dotted trace is the first estimate still admitted for each observation, specifically R1. The solid trace is the latest admitted estimate. Each vertical connector measures the gap between them. The green strip identifies the desk observation and the underline identifies the month being inspected. A dash marks an unavailable reading. A cross marks a missing comparison in the original table. The threshold line disappears when it falls far outside the plotted range. Plot labels use thousands of jobs. The readout, threshold and changes use jobs.

With the August 2024 ballot locked at +142,000 and a threshold of 100,000, watch each scheduled issue update several months together.

| Knowledge date | July | August | September | October |
| --- | ---: | ---: | ---: | ---: |
| 2024-09-06 | +89,000 | +142,000 | — | — |
| 2024-10-04 | +144,000 | +159,000 | +254,000 | — |
| 2024-11-01 | +144,000 | +78,000 | +223,000 | +12,000 |

The November issue revises August by −81,000 from R2. The cumulative change from R1 is −64,000. Withdraw November 1 and all three affected readings revert. The ballot remains a historical annotation even if you rewind the chart or withdraw its source. Its value never enters the current policy calculation or plot scale.

In **Dated reports through the selected day**, changing to another dated observation or inspecting a group keeps the same knowledge date. A later observation may have no eligible report. The explicit release controls and reversal selector change the date. The selected-month waiting verdict is hidden until R3 is available, even when the separate backtest uses the full retrospective archive. The BLS tables and chart axes express changes in thousands of jobs. The policy, edition values and threshold use jobs.

The [frame builder](lab/replay.js) applies one calendar cutoff across eight neighboring dated observations. The [renderer](lab/vintage.js) receives only admitted readings for the plot. Forward steps animate when scales match. Rewinds replace the plot immediately so later values do not linger in a transition. Reduced motion disables interpolation. Playback requires a user action and stops when the tab is hidden. The backtest below the chart retains its own explicit choice of full retrospective archive or calendar cutoff.

Before 2015, each month has its own ordered releases. The chart compares the same release stage for up to eight observations through the selected month. It cannot reconstruct a common publication day. Missing March and April 2003 break the traces. The [tests](replay.test.cjs) guard 720 dated frames, checking the day before and day of each scheduled publication, including neighboring observations. A read of any later estimate throws. Browser checks cover the pinned vote, playback, reduced motion, release selection, source withdrawal, month drilldown and late revisions.

### Commit and share

Later estimates, controls that reveal them and reversal counts stay hidden until you vote twice. Choose the observation and threshold before voting. The first decision freezes those inputs until the second decision. Each action is independent. **Skip to reports** skips both decisions. **Try another month** clears them and chooses another month. Previously viewed data, the downloadable panel and source links make this an educational blind reveal, unsuitable for controlled experiments.

**Download decisions** exports a `hindsight.round.v2` JSON record. Each frozen decision contains its admitted release, threshold, vote, strict comparison result, source and panel digest. Later changes to thresholds, sources and dates leave both decisions unchanged. The file can be edited outside this demo and has no signature or proof of when the votes were made. **Share replay** encodes the decisions and active controls in a URL fragment. Share the hosted link or transfer only the fragment between offline copies. A recipient can modify it. The page validates the inputs and reconstructs the decisions against the bundled panel. Earlier links containing one vote still load.

For a precise withdrawal, select **2024-11-01** under **Ignore a report date**. That issue contains R3 for August, R2 for September and R1 for October. All three readings leave the replay. The broader checkboxes operate across all months. Restore the evidence and step through to R3 before creating a link to a reversal.

### Sensitivity

Against R3 on all 550 observations with all releases available, compare the same months using two decision times.

| Strict threshold in jobs | R1 reversals | R2 reversals |
| ---: | ---: | ---: |
| 75,000 | 48 | 33 |
| 100,000 | 42 | 29 |
| 125,000 | 54 | 29 |

The paired comparison requires R1, R2 and R3. A withdrawn R2 excludes the observation here. The separate single-policy ledger can still fall back to an earlier release when necessary.

At 100,000 jobs the 550 eligible months form four disjoint groups. Both R1 and R2 match R3 in 496. Waiting removes a disagreement in 25, introduces one in 12 and leaves both calls differing from R3 in 17. That makes 42 disagreements at R1 and 29 at R2, a net decline of 13. The third estimate is a later comparison point subject to further revision.

Calendar scoring excludes undated observations, then separates dates before R1 and months awaiting R3, then excludes withdrawn editions among mature months. Only the remaining complete triples enter the four-way comparison. Waiting has no modeled cost here. The table measures revision exposure only.

## Audit the model

- [Snapshot and provenance](EXTERNAL.md) covers exclusions, calendars and data limitations. The generator verifies the existing CSV checksum before embedding the numbers. The 430 early months only support ordered comparisons. The remaining 120 use scheduled publication dates. The calendar view includes releases through the end of the selected New York day. The Python checks also exercise the exact scheduled instant.
- [admit and decide](lab/replay.js) restrict inputs to surviving releases at or before the specified cutoff. Withdrawal applies to the whole replay, so a missing second estimate can leave the first estimate in force. The label R1, R2 or R3 records the release actually used.
- **Dated reports through the selected day** excludes observations that have not reached the chosen decision release. Third estimates arriving later are pending. **All 550 months** explicitly exposes the retrospective ledger, independent of the desk date. All values are physically present offline. The scorer keeps later estimates out of the decision function. The retrospective results appear only after a commitment or explicit opt-out.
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

The [CSV reference test](reference.test.cjs) runs with the JavaScript suite or directly with `node reference.test.cjs`. It reads the simple numeric CSV separately, searches backward for a surviving estimate and classifies complete months using an eight-row truth table. With seed 202407 it checks 240 combinations of knowledge dates, thresholds, release choices and withdrawals. Each comparison checks the full decision ledger, group membership, exclusions and net change. It checks the implementation against the same underlying survey data. It cannot verify the underlying estimates or predict hiring returns.

The optional [browser check](check_lab.cjs) needs Playwright and Chromium. With those installed, run `node check_lab.cjs`. Set `CHROME_BIN` for a system browser. Where file navigation is disabled, use `FIXTURE=1` to intercept requests in an offline browser context and serve the checked-in assets from disk. The 1440, 1024, 390 and 320 pixel flows emulate touch and reduced motion, focus the two decisions and press Enter. They exercise thresholds, publication withdrawal, vote download stability, share and restore, reversal selection, the rail desk and return navigation. A pre-publication replay link test traps reads of the observation before its first scheduled release. It also checks that an input such as `1e5` is shared as `100000`. These are emulated viewports without physical device or screen reader verification.

### Browser measurements

These measurements compare the original static desk with the ballot release at 6fd8f57, before the chart was added. The [benchmark](bench_lab.cjs) uses the same 1024 × 900 offline fixture on each version. It discards one warmup, samples six navigations through the first scripted evaluation and measures 60 threshold edits with the full archive selected, the detailed ledger collapsed and layout forced. Rendering the detailed ledger only when open, caching the month formatter and updating changed marks reduced the measured work. Timings include browser and host variability.

| Chromium 156 Linux sample | Before median / p95 (ms) | After median / p95 (ms) |
| --- | ---: | ---: |
| Navigation | 236 / 448.7 | 169 / 260.2 |
| Threshold edit | 32 / 78.6 | 9.1 / 20.3 |

The earlier page computed an initial calendar backtest. The new ballot delays that work until reveal. Navigation timings cover different initial workloads and exclude real network latency. The small sample cannot establish a general speedup.

```sh
mkdir -p dist/before
git archive 461e875 lab | tar -x -C dist/before
mkdir -p dist/ballot
git archive 6fd8f57 lab | tar -x -C dist/ballot
node bench_lab.cjs dist/before/lab
node bench_lab.cjs dist/ballot/lab
node bench_lab.cjs
```

The nearest threshold control changes only the policy cutoff. For a strict comparison it rounds the admitted value up to the next grid point (including equality) to hold, or moves one grid step below that point to expand. The test checks both sides of each boundary across all available releases.

## Can we tell when to wait?

The [waiting policy](lab/wait.js) is a deliberately fallible walk-forward experiment. It uses only dated observations. January 2015 through December 2017 supply initial history. Each of the 84 months in 2018–2024 gets a fresh decision at R1. No past example enters the decision unless its third estimate was published **strictly before** today's issue. This excludes revisions released in the same batch. The policy can learn from earlier evaluation months as their R3 arrives. The study is retrospective and was designed with knowledge of July 2024. No prospective validation is claimed.

For each eligible historical triple `(a,b,c)`, imagine that its revision pattern recurs on today's first estimate `x`. Compare the hiring rule on `x`, `x + (b − a)` and `x + (c − a)`. Count how often waiting would remove a disagreement with R3 and how often it would introduce one. Defer to the actual R2 only if the historical net fraction exceeds the chosen delay cost. Act at R1 on ties or with fewer than 24 complete examples. Cost is measured in units of one disagreement. It is a scenario assumption without a dollar interpretation.

At 100,000 jobs on August 2, 2024, 25 of 112 historical patterns would have helped and 6 would have hurt. The estimated change in agreement was 19/112, or 17 percentage points. At a cost of 0.05 the rule waited. In July's actual sequence R1 and R3 both said expand, while R2 said hold. That wait increased loss by 1.05.

| Delay cost | R1 loss | R2 loss | Adaptive loss | Adaptive waits | Adaptive disagreements |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 2 | 2 | 2 | 33 | 2 |
| 0.05 | 2 | 6.20 | 3.25 | 5 | 3 |
| 0.10 | 2 | 10.40 | 3.20 | 2 | 3 |
| 0.25 | 2 | 23.00 | 2.25 | 1 | 2 |

All policies are scored on the same complete triples. Loss is the number of disagreements with R3 plus the number of waits times cost. Changing the threshold or removing an issue reruns history. The selected scoring cutoff excludes incomplete targets. Missing releases can therefore change the evaluated sample. The 550-month archive comparison includes decades outside this dated evaluation. The apparent improvement from waiting there does not transfer to this shorter test. There are few reversals and successive months share releases. The historical fraction assumes revision patterns transfer over time, including across the pandemic. It is a diagnostic, not a calibrated probability of hiring success.

Run `node waiting.test.cjs` for an independent calculation from press-release rows in threshold-margin space, 20 combinations of cutoff and cost, tests that mutate or block future evidence, and July's before/after decision.


### Audit the browser cutoff

Run `CHROME_BIN=/usr/bin/chromium node review_lab.cjs` with Playwright installed and adjust the browser path to suit your machine. The [offline cross-check](review_lab.cjs) verifies the three July estimates and their BLS links with JavaScript disabled. It then compares 360 generated issue links, source IDs and job values to the press CSV. It traps future reads during both blind decisions and when changing observations under a fixed cutoff. It also checks rewinds, stale mobile source labels and the difference between a change in agreement and relative growth. Previously pinned votes survive rewinds as historical annotations. Selecting full archive intentionally shows future scores separately.

## Five more years of history

Under **Data, dates and tests**, choose **Include dates from 2010 and try August 2011**. This starts a separate round at `index.html?calendar=v2`. Existing replay addresses keep v1. Share the whole v2 address so the query and fragment agree. A mismatched calendar opens a fresh ballot with a warning. The JSON download records the extension version and digest alongside the original panel digest.

August 2011 first reported zero payroll growth. After two decisions, set **Reports through** to September 1, 2011. The result is unknown. Advance one day for a published zero. Withdrawing September 2 removes that evidence. The November 4 reading of +104,000 crosses the strict 100,000-job rule. See the [BLS issues](EXTERNAL.md#calendar-v2).

The two calendars use identical job changes. At the March 7, 2025 cutoff v2 scores 180 dated observations. Both R1 and R2 disagree with R3 eight times at 100,000 jobs. The 550-month retrospective comparison is unchanged.

The longer history changes which revision patterns the model can use. Hold the test window fixed at the same 84 months in 2018–2024, with no withdrawals. At July 2024, v2 has 172 eligible earlier patterns. Thirty would help and twelve would hurt. The table uses a cost of 0.05 per wait.

| History available | Adaptive waits | Adaptive disagreements | Adaptive loss | Act immediately |
| --- | ---: | ---: | ---: | ---: |
| v1 from 2015 | 5 | 3 | 3.25 | 2.00 |
| v2 from 2010 | 4 | 2 | 2.20 | 2.00 |

More history reduces this measured loss at the selected cost, yet immediate action still wins. At 0.10 the ranking between histories reverses, with v1 at 3.20 and v2 at 3.30. This retrospective sensitivity check uses overlapping history and the same public outcomes. It supplies no fresh validation sample.

The [independent test](calendar_v2.test.cjs) reconstructs all four policy scores from the issue CSVs. The [browser audit](review_lab.cjs) exercises both calendars, restores a shared v2 view and verifies the earlier sources and zero reading. The [Python checks](test_calendar_v2.py) exercise each added date at 08:29:59 and 08:30:00 New York time.
