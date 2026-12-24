"""Reproduce correctness checks, rankings, and paired same-workload measurements."""
from __future__ import annotations

import argparse
from collections import Counter
import cProfile
import io
import json
import math
from pathlib import Path
import platform
import pstats
import statistics
import sys
import time
import unittest

from hearing import replay, suggestions
from retrieval import _public_index, fuse, search
from vault import CORPUS, DATASET, Scope, ancestry, close, digest, eligible, fixture

# Curated labels, fixed before running the comparison. These are public development
# questions, not a held-out evaluation. Relevant refers to a passage, not a verdict.
JUL, AUG, SEP = "2025-07-09","2025-08-01","2025-09-05"
PLAN, PROPOSE, ADOPT, SERVICE = "2018-02-22","2019-01-04","2019-01-17","2019-04-28"
INITIAL = "july highlights brief deck newsletter clipping panel chamber"
WINDOWS = {
    JUL: INITIAL, AUG: INITIAL+" august", SEP: INITIAL+" august september",
    PLAN: "plan", PROPOSE:"plan proposal", ADOPT:"plan proposal decision",
    SERVICE:"plan proposal decision service",
}
QUERIES = (
    (JUL,"How much did nonfarm payroll employment increase in June?","july highlights"),
    (JUL,"Employer plans to hire","panel chamber"),
    (JUL,"Initial BLS estimate","july"),
    (JUL,"Which strategy deck cites a research brief?","deck"),
    (JUL,"Weekly newsletter on hiring","newsletter"),
    (JUL,"Jobs added last month","july highlights"),
    (JUL,"Which note has no stated origin?","clipping"),
    (AUG,"First revision to June employment","august"),
    (AUG,"Estimate revised down by 133,000","august"),
    (AUG,"June payrolls latest available figure","august"),
    (SEP,"Second revision for June","september"),
    (SEP,"What was revised down by 27,000?","september"),
    (SEP,"Did US nonfarm jobs shrink in June?","september"),
    (SEP,"Which document quotes CES highlights?","newsletter"),
    (SEP,"Initial payroll employment release","july"),
    (SEP,"Chamber survey","chamber"),
    (PLAN,"Canarsie Tube closure plan","plan"),
    (PROPOSE,"Governor proposes an alternative to shutdown","proposal"),
    (ADOPT,"MTA said full closure unnecessary","decision"),
    (ADOPT,"Which date did the city assess traffic?","plan"),
    (SERVICE,"Trains per hour on Friday evening","service"),
    (SERVICE,"What happened after construction started?","service"),
    (SERVICE,"Night and weekend repair proposal","proposal"),
    (SERVICE,"Agency position about shutting down two tubes","decision"),
)
MEMO = "US nonfarm payrolls rose by 147,000 jobs in June 2025. [july]"
CASES = (
    (JUL,{},147000,"supported supported supported","july"),
    (AUG,{},14000,"superseded supported supported","august"),
    (SEP,{},-13000,"superseded superseded supported","september"),
    (JUL,{"remove":"ces"},None,"unsupported unsupported supported",""),
    (SEP,{"remove":"ces"},None,"unsupported unsupported supported",""),
    (JUL,{"remove":"panel"},147000,"supported supported supported","july"),
    (JUL,{"merged":True,"remove":"panel"},147000,"supported supported unsupported","july"),
    (JUL,{"content":MEMO},147000,"supported","july"),
    (AUG,{"content":MEMO},14000,"superseded","august"),
    (SEP,{"content":MEMO.replace("147,000","less than 200,000")},-13000,"superseded","september"),
    (JUL,{"content":MEMO.replace("rose by 147,000","fell by less than 100,000")},147000,"conflict","july"),
    (JUL,{"content":MEMO.replace("july","august")},147000,"abstain","july"),
    (SEP,{"content":"A language model expects a rebound."},-13000,"abstain","september"),
    (PLAN,{},"plan","supported supported unsupported unsupported","plan"),
    (PROPOSE,{},"proposal","supported contested unsupported unsupported","proposal"),
    (ADOPT,{},"announcement","supported superseded unsupported unsupported","decision"),
    (SERVICE,{},"service","supported superseded unsupported supported","service"),
    (SERVICE,{"mode":"strict"},None,"unsupported unsupported unsupported unsupported",""),
)


def args_for(day):
    rail = day < JUL
    return dict(tenant="benchmark", case="rail" if rail else "jobs", day=day,
                mode="reconstruct" if rail else "strict")


def stats(values):
    ordered = sorted(values)
    return dict(n=len(values), p50_us=round(statistics.median(ordered),3),
                p95_us=round(ordered[math.ceil(.95*len(values))-1],3),
                p99_us=round(ordered[math.ceil(.99*len(values))-1],3))


def checks():
    rows = []
    for i, (day, settings, expected, labels, authority) in enumerate(CASES):
        params = args_for(day) | settings
        record, _ = replay(**params)
        actual = [r["status"] for r in record["rows"]]
        visible = set(WINDOWS[day].split())
        if params["mode"] == "strict" and params["case"] == "rail":
            visible.clear()
        report = record["report"]
        leaked = set(report["versions"]) - visible
        for r in record["rows"]:
            leaked.update((set(r["checked"])|set(r["cites"]))-visible)
        missing_evidence = [n for n,r in enumerate(record["rows"],1) if r["status"]=="supported"
                            and not (r["checked"] and r["origins"] and r["cites"])]
        stale = expected != record["value"] or record["latest"] != authority.split()
        rows.append(dict(id=f"C{i+1:02}",day=day,expected=labels.split(),actual=actual,
                         estimate=record["value"],expected_estimate=expected,
                         leaked=sorted(leaked),revision_missed=stale,missing_support=missing_evidence,
                         ok=not (stale or leaked or missing_evidence or labels.split()!=actual),
                         replay=report["replay"],claims=report["claims"]))
    expected = sum(len(r["expected"]) for r in rows)
    correct = sum(a==b for r in rows for a,b in zip(r["expected"],r["actual"]))
    counts = Counter(s for r in rows for s in r["actual"])
    return dict(cases=len(rows),claims=expected,correct=correct,
                missing_support=sum(len(r["missing_support"]) for r in rows),
                future_leaks=sum(len(r["leaked"]) for r in rows),
                missed_revisions=sum(r["revision_missed"] for r in rows),
                status_counts=dict(counts),abstentions=counts["abstain"],rows=rows)


def copied():
    # Planted relationships known to the evaluator only. Identical independent copy
    # is a deliberately difficult negative. The detector never alters verified links.
    examples = (
        ("An increase was recorded.","An increase was recorded!",True),
        ("The firms intended to hire.","The firms intended to hire.",False),
        ("Our firms intend to hire.","Employers planned to add staff.",True),
        ("Sector sales increased.","A delay in shipments is expected.",False),
    )
    rows = []
    for n, (a,b,truth) in enumerate(examples,1):
        docs = {"a":fixture("a",3,"A",a), "b":fixture("b",4,"B",b)}
        rows.append(dict(id=f"D{n:02}", text=[a,b], copied=truth, hint=bool(suggestions(docs)),
                         established=any(ancestry(docs).values())))
    return dict(rows=rows, false_dependency_hints=sum(r["hint"] and not r["copied"] for r in rows),
                missed_copies=sum(r["copied"] and not r["hint"] for r in rows),
                inferred_links_admitted_as_proof=sum(r["established"] for r in rows if r["hint"]))


def comparison(work, model=None):
    outcomes = []
    methods = ["lexical","dense","hybrid","edition"]
    # Charge indexing separately. Each scorer starts with eligible public documents
    # compiled, but sees every query for the first time during the timed run.
    start = time.perf_counter_ns()
    for visible in work.values():
        _public_index(tuple(visible.values()))
    setup = {"index_us":round((time.perf_counter_ns()-start)/1000,3)}
    if model:
        start = time.perf_counter_ns()
        for visible in work.values():
            model.index(visible)
        setup["minilm_documents_us"] = round((time.perf_counter_ns()-start)/1000,3)
    if model:
        methods.extend(["minilm","bm25_minilm"])
    for n, (day,q,labels) in enumerate(QUERIES,1):
        relevant = labels.split()
        visible = work[day]
        results = {}
        for method in methods:
            start = time.perf_counter_ns()
            if method == "minilm":
                ranking = model.rank(visible, q)
            elif method == "bm25_minilm":
                ranking = fuse(search(visible,q,"lexical"),model.rank(visible,q))
            else:
                ranking = search(visible,q,method)
            elapsed = (time.perf_counter_ns()-start)/1000
            keys = [key for key,_ in ranking]
            rank = next((i for i,k in enumerate(keys,1) if k in relevant),None)
            results[method] = dict(ranking=[[k,round(v,7)] for k,v in ranking],
                                   first_relevant=rank, us=round(elapsed,3),
                                   leaked=sorted(set(keys)-set(WINDOWS[day].split())))
        outcomes.append(dict(id=f"Q{n:02}",day=day,query=q,relevant=relevant,results=results))
    summary = {}
    for m in methods:
        trials = [r["results"][m] for r in outcomes]
        ranks = [t["first_relevant"] or 0 for t in trials]
        summary[m] = dict(n=len(ranks),top1=ranks.count(1),top3=sum(0<r<=3 for r in ranks),
                          mrr=round(statistics.mean(1/r if r else 0 for r in ranks),4),
                          no_results=sum(not t["ranking"] for t in trials),
                          future_leaks=sum(len(t["leaked"]) for t in trials),
                          latency=stats([t["us"] for t in trials]))
    return dict(setup=setup,summary=summary,outcomes=outcomes)


def paired_cost(work):
    # Same ordered inputs, same scorer and same outputs. Only index reuse changes.
    def cycle(cached):
        times, keys = [], []
        for day, q, _ in QUERIES:
            start = time.perf_counter_ns()
            result = search(work[day],q,"hybrid",cached=cached)
            times.append(round((time.perf_counter_ns()-start)/1000,3))
            keys.append(result)
        return times,keys

    _public_index.cache_clear()
    prime, original = cycle(True)
    before, after = [], []
    for i in range(8):
        for flag in ((False,True) if i%2 == 0 else (True,False)):
            elapsed, results = cycle(flag)
            if original != results:
                raise AssertionError("Index reuse altered scores")
            (after if flag else before).extend(elapsed)
    profile = cProfile.Profile()
    profile.runcall(cycle,False)
    counts = pstats.Stats(profile).stats
    hotspots = sorted(((v[2],k[-1]) for k,v in counts.items()),reverse=True)[:5]
    return dict(queries=len(QUERIES),repeats=8,method="hybrid",identical_scores=True,
                cold_pass=stats(prime),rebuild=stats(before),cached=stats(after),
                uncached_cpu_hotspots=[dict(function=f,exclusive_ms=round(t*1000,3)) for t,f in hotspots],
                raw_us={"rebuild":before,"cached":after})


def audit(folder=None):
    suite = unittest.defaultTestLoader.discover(str(Path(__file__).resolve().parent))
    stream = io.StringIO()
    tests = unittest.TextTestRunner(stream=stream,verbosity=0).run(suite)
    if not tests.wasSuccessful():
        sys.stderr.write(stream.getvalue())
        raise SystemExit(1)
    model = None
    metadata = dict(dense="TF-IDF LSA, cosine, rank <= 6", lexical="BM25 k1=1.2 b=.75",
                    hybrid="RRF k=60", edition="Post-hoc BM25 with explicit recency routing after Q10",
                    random_seed=None, workload="fixed, deterministic")
    if folder:
        import minilm
        start = time.perf_counter_ns()
        model = minilm.LocalRanker(folder)
        metadata["minilm"] = dict(model=minilm.MODEL,revision=minilm.REVISION,
                                    numpy=minilm.np.__version__,weights=minilm.WEIGHTS,
                                    load_ms=round((time.perf_counter_ns()-start)/1e6,3))
    work = {}
    timings = []
    for day in WINDOWS:
        params = args_for(day)
        work[day] = eligible(Scope(params["tenant"],close(day),params["case"],params["mode"]))
        for _ in range(8):
            start = time.perf_counter_ns()
            replay(**params)
            timings.append(round((time.perf_counter_ns()-start)/1000,3))
    _public_index.cache_clear()
    rankings = comparison(work,model)
    output = dict(dataset=DATASET, content_digest=digest([r.fingerprint for r in CORPUS]),
                  python=platform.python_version(),machine=platform.machine(),system=platform.system(),
                  unit_tests=tests.testsRun,metadata=metadata,
                  review=checks(),dependencies=copied(),retrieval=rankings,
                  latency=stats(timings),latency_raw_us=timings,optimization=paired_cost(work),
                  note="Public curated development labels. Retrieval rank is separate from claim verification.")
    if platform.system() in {"Darwin","Linux"}:
        import resource
        rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        output["peak_process_rss_bytes"] = int(rss*(1024 if platform.system()=="Linux" else 1))
    return output


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--minilm",type=Path,help="Optional local, hash-pinned MiniLM model folder.")
    results = audit(cli.parse_args().minilm)
    print(json.dumps(results,ensure_ascii=False,indent=2))
    if any(not r["ok"] for r in results["review"]["rows"]) or any(
            s["future_leaks"] for s in results["retrieval"]["summary"].values()):
        raise SystemExit(1)
