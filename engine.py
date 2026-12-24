"""Offline vintage replay for a single statistic, with explicit evidence lineage."""

import argparse
import json
from dataclasses import asdict, dataclass
from datetime import date


@dataclass(frozen=True)
class Record:
    key: str
    released: str
    kind: str
    title: str
    origin: str | None = None
    parent: str | None = None
    change: int | None = None
    url: str | None = None


BLS = "https://www.bls.gov/news.release/archives/"
# The only measured facts are the June 2025 CES estimates in these BLS releases.
# All dependencies below are curated, never inferred from textual similarity.
RECORDS = (
    Record("july", "2025-07-03", "release", "June payrolls, initial estimate",
           origin="bls-ces", change=147000, url=BLS + "empsit_07032025.htm"),
    Record("highlights", "2025-07-03", "same_series", "June CES highlights, page 2",
           origin="bls-ces", url="https://www.bls.gov/ces/publications/highlights/"
           "2025/current-employment-statistics-highlights-06-2025.pdf"),
    Record("brief", "2025-07-04", "synthetic", "Analyst brief quoting July release",
           parent="july"),
    Record("deck", "2025-07-06", "synthetic", "Slide repeating analyst brief",
           parent="brief"),
    Record("newsletter", "2025-07-07", "synthetic", "Newsletter citing highlights",
           parent="highlights"),
    Record("clipping", "2025-07-08", "synthetic", "Unattributed clipping"),
    Record("survey", "2025-07-08", "synthetic", "Separate fictional survey of hiring plans",
           origin="survey"),
    Record("august", "2025-08-01", "release", "June payrolls, first revision",
           origin="bls-ces", change=14000, url=BLS + "empsit_08012025.htm"),
    Record("september", "2025-09-05", "release", "June payrolls, second revision",
           origin="bls-ces", change=-13000, url=BLS + "empsit_09052025.htm"),
)
MEMO_DATE = "2025-07-09"
LAST_DAY = "2025-09-05"


def lineage(key, visible):
    """Follow known attribution only. A missing or cyclic chain is unresolved."""
    visited = set()
    while key in visible and key not in visited:
        visited.add(key)
        row = visible[key]
        if row.origin:
            return row.origin
        key = row.parent
    return None


def audit(as_of=LAST_DAY, remove_origin=None):
    """Replay the close of a New York calendar day, with optional origin removal."""
    if date.fromisoformat(as_of).isoformat() != as_of or as_of > LAST_DAY:
        raise ValueError("Use YYYY-MM-DD through 2025-09-05, the last captured release.")
    if remove_origin not in (None, "bls-ces", "survey"):
        raise ValueError("Choose bls-ces or survey.")

    # Filter before resolving provenance, assembling claims or selecting a vintage.
    visible = {r.key: r for r in RECORDS if r.released <= as_of}
    origins = {key: lineage(key, visible) for key in visible}
    excluded = {k for k, o in origins.items() if remove_origin and o == remove_origin}
    kept = {k: r for k, r in visible.items() if k not in excluded}
    releases = sorted((r for r in kept.values() if r.kind == "release"),
                      key=lambda r: r.released)
    current = releases[-1].change if releases else None
    evidence = [dict(asdict(r), resolved_origin=origins[k]) for k, r in kept.items()]
    memo = []
    if as_of >= MEMO_DATE:
        # An estimate can change while the original publication remains historical fact.
        original = max((r for r in visible.values()
                        if r.kind == "release" and r.released <= MEMO_DATE),
                       key=lambda r: r.released)
        cites = ["july", "highlights", "deck", "newsletter", "clipping"]
        for text, predicate in (
            ("The best available estimate of June payroll growth exceeds 100,000.",
             lambda value: value > 100000),
            ("The best available estimate of June payroll growth is positive.",
             lambda value: value > 0),
        ):
            memo.append({
                "claim": text,
                "supported_when_written": predicate(original.change),
                "status": ("unsupported" if current is None else
                           "supported" if predicate(current) else "superseded"),
                "retained_citations": [k for k in cites if k in kept],
                "verified_origin_count": len({origins[k] for k in cites
                                              if k in kept and origins[k]}),
                "checked_against": releases[-1].key if releases else None,
            })
        memo.append({
            "claim": "The fictional survey recorded plans to hire.",
            "supported_when_written": "survey" in visible,
            "status": "supported" if "survey" in kept else "unsupported",
            "retained_citations": ["survey"] if "survey" in kept else [],
            "verified_origin_count": int("survey" in kept),
            "scope": "Synthetic control only. Hiring intentions cannot verify payroll counts.",
        })

    return {
        "as_of": as_of,
        "cutoff": "End of day in America/New_York",
        "metric": "US nonfarm payroll employment, June 2025 monthly change, seasonally adjusted",
        "removed_origin": remove_origin,
        "excluded_records": sorted(excluded),
        "latest_change": current,
        "vintages": [{"date": r.released, "change": r.change, "source": r.key}
                     for r in releases],
        "memo": memo,
        "memo_kind": "Synthetic" if memo else None,
        "unresolved": sorted(k for k in kept if origins[k] is None),
        "evidence": evidence,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--as-of", default=LAST_DAY, help="Inclusive day YYYY-MM-DD")
    parser.add_argument("--remove-origin", choices=["bls-ces", "survey"])
    args = parser.parse_args()
    try:
        print(json.dumps(audit(args.as_of, args.remove_origin), indent=2))
    except ValueError as exc:
        parser.error(str(exc))
