# Hindsight

**[Read the July example](https://radalzubi.github.io/radalzubi/hindsight/index.html)** · [All six experiments](https://radalzubi.github.io/radalzubi/)

A hiring team expands when the monthly U.S. jobs gain exceeds 100,000. The Bureau of Labor Statistics estimated a gain of **114,000 jobs** for July 2024 on August 2. In this exercise, the team locks its decision to expand. September’s estimate for July fell to 89,000. October’s rose to 144,000. The recommendation changed twice.

Hindsight keeps the month measured separate from the publication date. Its [as-of join](lab/replay.js#L9-L45) uses only reports available by the decision date. [Remove September’s report](replay.test.cjs#L198-L206) and the September 6 decision still uses August’s figure. A missing third report leaves the comparison pending. Even the third report is an estimate.

[Replay July one report at a time](https://radalzubi.github.io/radalzubi/hindsight/index.html?replay=1) or [try August 2011 without seeing the revisions](https://radalzubi.github.io/radalzubi/hindsight/index.html?calendar=v2).

<details>
<summary>Check the reports, run the tests or replay offline</summary>

Compare the rule across [550 months](LAB.md). Each dated estimate links to a [BLS press release](EXTERNAL.md#independent-release-check). The [timing experiment](LAB.md#can-we-tell-when-to-wait) tests whether waiting helped in 84 months. It measures agreement with the third report, which can change again. It cannot tell us whether hiring paid off.

Under **Data, dates and tests**, [include dates from 2010](EXTERNAL.md#calendar-v2) to try August 2011. The first report showed zero change in jobs. A missing estimate would give the team no basis for a decision.

Open [lab/index.html](lab/index.html) in a local checkout for the offline replay. Keep the `lab/` files together. [Review the decision rule](lab/replay.js#L26-L31), [inspect the July reversal test](replay.test.cjs#L142-L157) or [check the counts independently](reference.test.cjs).

[![Verify](https://github.com/radalzubi/hindsight/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/radalzubi/hindsight/actions/workflows/check.yml)

</details>

<details>
<summary>Original memo and L train casebook</summary>

**[Open the original Hindsight demo](https://rad-alzubi.snugcactus.chatgpt.site/hindsight/)**

Try the browser casebook, then [repeat the date checks on 550 months of BLS revisions](EXTERNAL.md). The interactive edition uses fixed cases and keeps the review in the tab.

**Five citations. One survey. Would you sign the memo?** The July 2025 jobs release put June employment growth at +147,000. Two months later the same observation had been revised to −13,000. Step through the releases, withdraw the survey behind the memo and see exactly which sentences you can still defend.

[Try the one-minute review](#the-first-minute) · [Reproduce a withdrawal](#share-and-reproduce-a-review) · [Read the evaluation](MEASUREMENTS.md)

Hindsight is an offline evidence desk for reviewing a small, inspectable body of research. It contains three dated BLS releases, a separate transit history, fictional downstream materials and a constrained tool for reviewing your own redacted text. It makes no claim to archive the internet.

![A July employment memo with five citations traced to a single originating survey.](docs/desktop.jpg)

[Phone layout](docs/mobile.jpg) · [Browser checks](#browser-checks)

</details>

## Open it

To run the original evidence desk from this directory, use Python 3.10+ with the system IANA time zone database, as provided on macOS.

```sh
python3 -B app.py
```

Open [127.0.0.1:8713](http://127.0.0.1:8713/). No account, package install, network or model is needed for the desk. Stop with Control-C. If the session expires, reload the page to start over. Export a record before leaving the tab.

Run the full deterministic regression and measurement suite with one command. JSON goes to stdout, and a failing correctness or leakage check exits nonzero.

```sh
python3 -B audit.py
```

For a public casebook that works without a server, run the following command and open the generated HTML file in a current browser.

```sh
python3 -B portable.py > Hindsight.html
```

The file contains all 39 public comparisons, including every date, mode, allowed grouping and withdrawal. Each view searches only its admitted records using literal text. All comparisons are physically present in the file. Use the Python desk for memo imports, human corrections and ranked retrieval.

Use `python3 -B -m unittest -v` for individual tests and `python3 -B engine.py --as-of 2025-08-01` for the preserved [original experiment](REFERENCE.md). That experiment keeps the kit's original single survey fixture and CLI names. The desk adds a second independent synthetic survey and a separate set of keys.

## The first minute

1. **0–10 seconds.** On July 9, select the first line. Open the release and read its exact passage, location and observation month. Five citations trace to one verified origin and a clipping with uncertain provenance. Sign off or request changes. This is a local decision exercise.
2. **10–25 seconds.** Press the right arrow while a date has focus, or tap August 1. The best estimate dropped below 100,000. The sign is still positive. Advance to September 5. The second line now needs revision too. The July wording stays in place.
3. **25–40 seconds.** Withdraw the BLS establishment survey. The status becomes **No support**. This does not mean the original claim was false. Open **Review brief**, select a changed line and restore the survey.
4. **40–50 seconds.** Select the last sentence. Withdraw one fictional survey. The other still supports the claim. Restore it, group the surveys and withdraw the group. The result changes. Uncheck the grouping to split them again.
5. **50–60 seconds.** Open **L train** and try the four dates. The city plan, proposed alternative, agency announcement and reported service are distinct. Toggle the verified-edition requirement. These copies were read later, and this case cannot prove their page versions at those historical cutoffs.

Tab moves between controls. Space or Enter activates buttons. Escape dismisses a record or the editor. The ledger searches the eligible view only. Its rank orders reading suggestions. Every sentence verdict uses a separate deterministic check.

## Your own memo

Select **Review a memo**, paste a redacted draft or open [july-memo.txt](examples/july-memo.txt). Keep one sentence per line.

```text
US nonfarm payrolls rose by 147,000 jobs in June 2025. [july]
US nonfarm payrolls rose by less than 200,000 jobs in June 2025. [july]
```

Supported scope is the national, seasonally adjusted June 2025 change in US total nonfarm payroll employment, in jobs. The parser accepts increases or decreases, exact integers, strict “more than” or “less than” bounds and up to five named direct releases. Citation keys are `july`, `august` and `september` when eligible. Every named edition must establish the stated quantity and direction. Newer editions are checked separately. Ambiguous prose, other scopes, missing references and unsupported model assertions go to review. No general fact checker is implied.

Select a sentence, then **Correct line**. Try the first sentence from [august-correction.txt](examples/august-correction.txt) on August 1. Record a reason. Stepping back to July withholds the August edit. A new draft replaces the in-tab correction log. Pasted text is always untrusted user input, even when it refers to a later date.

The export contains line numbers, status, current citations, verified groups, references, before/after changes, version fingerprints, correction reasons and text hashes. The optional in-tab decision and correction dates accompany the server report. The report hash identifies the deterministic comparison, excluding these browser annotations. It identifies a replay and does not authenticate a signature. A reviewer with the original redacted draft can reproduce it. See the [worked exclusion review](PILOT.md) and [machine-readable example](examples/withdraw-ces.json).

## Share and reproduce a review

**Review brief** lists the current date, what changed since sign-off, the consequence of the selected withdrawal, checked editions and effective corrections. Select a line to return to its evidence. The brief distinguishes an unchanged verdict with a lost citation path from a claim that has lost support. Copy, save as plain text or print. Imported wording and replacement text are omitted. Case, dates, outcomes, public source identifiers and a replay fingerprint remain visible. Protect those details if the review itself is sensitive.

**Export review** saves a separate JSON record with the same evidence ID. Verify a downloaded JSON file by substituting its path in this example.

```sh
python3 -B verify_report.py examples/withdraw-ces.json
```

The example reproduces three claims and two changed lines. The verifier rebuilds the admissible source set, checks every claim against it and reproduces the earlier evidence view if a decision accompanies the export. A changed source edition or unsupported result fails verification even if someone recalculates the file's own fingerprint. The ID covers the comparison. The reviewer's identity, intent and edit timestamps remain unauthenticated.

For imported text, keep the original redacted memo separately and supply it with `--memo`. If you recorded corrections, pass the effective edits in chronological order with `--edits`. Each edit contains a one-based line number, the exact replacement and the selected reason. Omit redundant edits and corrections after the knowledge date. The exported JSON intentionally excludes these replacements.

```sh
python3 -B verify_report.py review.json --memo examples/july-memo.txt --edits corrections.json
```

For example, after correcting the first statement on August 1, the corresponding private `corrections.json` could contain the following record.

```json
{
  "corrections": [{
    "line": 1,
    "reason": "amount",
    "replacement": "US nonfarm payrolls rose by 14,000 jobs in June 2025. [august]"
  }]
}
```

## Reading the evidence

| Knowledge date | June change in jobs | What the source establishes |
| --- | ---: | --- |
| [July 3, 2025](https://www.bls.gov/news.release/archives/empsit_07032025.htm) | +147,000 | USDL-25-1089, opening estimate |
| [August 1, 2025](https://www.bls.gov/news.release/archives/empsit_08012025.htm) | +14,000 | USDL-25-1202, revisions to May and June |
| [September 5, 2025](https://www.bls.gov/news.release/archives/empsit_09052025.htm) | −13,000 | USDL-25-1344, revisions to June and July |

Each release is a distinct archived edition with an 08:30 Eastern embargo. [CES highlights, page 2](https://www.bls.gov/ces/publications/highlights/2025/current-employment-statistics-highlights-06-2025.pdf) uses the same survey. The remaining payroll documents and the hiring-intentions controls are fictional. These are historical vintages transcribed retrospectively. Later revisions are outside this corpus. BLS does not sponsor this project. See [BLS reuse guidance](https://www.bls.gov/opub/copyright-information.htm).

For the L train, [NYC DOT on February 22, 2018](https://www.nyc.gov/html/dot/html/pr2018/pr18-14th-street-corridor.shtml) documents planning. Vincent Barone reported [the alternative on January 4, 2019](https://www.amny.com/nyc-transit/l-train-shutdown-1-25518768/), [the agency position on January 17](https://www.amny.com/nyc-transit/l-train-status-1-26067722/) and [reduced weekend service on April 28](https://www.amny.com/nyc-transit/l-train-slowdown-weekend-1-30387850/). These summaries support a labeled reconstruction. None establishes a formal board vote. No simulated disruption from another product appears as historical evidence here.

## Implementation and security boundary

- **Knowledge time.** `vault.py` stores immutable typed editions with separate observation, publication, version and editorial transcription times. Date-only publications enter at the end of the New York day. Official individual release passages have explicit edition dates. A mutable copy waits until capture even when the byline is older. Simultaneous contradictory values produce conflict. A retrospective byline is allowed only in the explicitly labeled transit reconstruction.
- **Access before retrieval.** The server supplies session identity. The caller cannot pass a tenant, corpus, path, URL or permissions. Case, ownership, revocation, version time and missing parents are checked before any graph expansion or lookup. Only exact already-admitted public record tuples enter the bounded 64-index cache. Private records bypass caching. Queries and memos are never indexed or stored. Tests exercise synthetic tenants with the same object identifier. The running corpus is public and fictional only. A local process is unsuitable for mutually untrusted organizations.
- **Lineage.** A finite fixed-point traversal follows explicit attribution only. A pure cycle certifies no source. Removing a primary deletes its own measurements and any purely dependent descendants. An independent path can sustain a secondary account. Word-for-word duplication generates suggestions only. The operator can group or separate the two fictional survey roots. The desk does not infer arbitrary source families.
- **Imported text.** The browser limits local UTF-8 text files to 24 KB. The server accepts up to 6,000 characters, 20 non-empty lines of 300 characters and 20 corrections. The browser uses text nodes for all supplied strings. No HTML execution, arbitrary data URLs, outside workflow calls, external libraries or generated factual answers are part of a review.
- **Retention.** Reviews live in tab memory and transient request objects. The server keeps only bounded session tokens and public indexes in memory. The session cookie expires after 30 minutes. Clear session revokes the token and reloads the tab. The server issues no-store responses, performs origin checks and suppresses request logs. Downloads stay with the user. Hashes can still identify short predictable statements. Use redacted inputs and protect the reports.
- **Optional source check.** External source links leave the offline desk only when opened. For a single operator-requested comparison, use `python3 -B verify_archive.py --online july` after reviewing [BLS terms](https://www.bls.gov/bls/blsterms.htm). The separate process accepts exactly one of the three release keys, performs one direct HTTPS GET to the official archive, requires an uncompressed HTML response under the size limit and rejects redirects. It compares the edition number and passage without altering the ledger. Offline tests use a simulated response. Source pages were checked during research, and an independent live CLI fetch is unverified.

## Measurements and limits

[MEASUREMENTS.md](MEASUREMENTS.md) records the frozen results, model identity, profiling, failures and reproducibility commands. The next test is a blind review of separately labeled reports outside this curated set. The [pilot worksheet](PILOT.md) tracks time, confirmed material findings and false alarms.

A real bug makes a useful interview example. The first comparator accepted a September decline as a rise of less than 200,000 because a negative number is numerically below that bound. Independent review reproduced it in both directions. The fix tests the verb's sign, rejects zero, checks every cited edition, then compares the latest eligible release. The regression lives in `MemoTests.test_less_than_must_preserve_verb_at_both_cutoffs`.

## Browser checks

Chrome signs the July memo, steps through both revisions, withdraws and restores the originating survey, reproduces the downloaded report and opens the L train case.

Run `python3 -B -S browser_check.py` in an isolated checkout with Chrome and a matching ChromeDriver on your path. Stop any previous instance first. The test starts its own loopback process, checks 1440 and 390 pixel viewports and saves captures under `dist/browser/`. A phone viewport in headless Chrome does not establish physical device compatibility.

The same flow runs again from `dist/Hindsight.html` with Chrome offline. The [Verify workflow](https://github.com/radalzubi/hindsight/actions/workflows/check.yml) keeps this self-contained file as a downloadable artifact for 14 days after a passing run. Alternatively, build it locally with `python3 -B portable.py > Hindsight.html`.
