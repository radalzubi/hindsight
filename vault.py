"""A small, immutable evidence ledger. Retrievers only receive the admitted view."""
from __future__ import annotations

from dataclasses import asdict, dataclass, replace
from datetime import date, datetime, time
from hashlib import sha256
import json
from zoneinfo import ZoneInfo

NY = ZoneInfo("America/New_York")
CAPTURE = "2026-12-24T13:29:29-05:00"  # time of editorial transcription, not first publication
BLS = "https://www.bls.gov/news.release/archives/"
AMNY = "https://www.amny.com/nyc-transit/"
SCOPE = "US total nonfarm payrolls · seasonally adjusted"
DATASET = "hindsight.2026-12-24.v1"


def digest(obj):
    return sha256(json.dumps(obj, sort_keys=True, separators=(",", ":"),
                             ensure_ascii=False, allow_nan=False).encode()).hexdigest()


def instant(stamp):
    point = datetime.fromisoformat(stamp)
    if point.tzinfo is None:
        raise ValueError("A UTC offset is required.")
    return point


def close(day):
    parsed = date.fromisoformat(day)
    if parsed.isoformat() != day:
        raise ValueError("Use a calendar date in YYYY-MM-DD.")
    return datetime.combine(parsed, time.max, NY)


@dataclass(frozen=True)
class Version:
    key: str
    case: str
    title: str
    published: str
    observed: str  # observation period or event, distinct from capture of its text
    passage: str
    locator: str
    origin: str = ""
    parents: tuple[str, ...] = ()
    url: str = ""
    kind: str = "fixture"  # vintage = attested edition, reconstruction = retrospective, copy = live capture
    value: int | str | None = None
    series: str = ""
    tenant: str = "public"
    captured: str = CAPTURE
    # Earliest confirmed version. A newer copy with an old byline cannot inherit its date.
    version_at: str = ""

    @property
    def fingerprint(self):
        return digest(asdict(self))

    @property
    def terms(self):
        return self.title + " " + self.passage

    def timestamp(self, mode):
        """Conservative knowledge time. The archive date is a ceiling on uncertainty."""
        publication = instant(self.published)
        first = instant(self.version_at) if self.version_at else instant(self.captured)
        if self.kind in ("copy", "reconstruction"):
            first = max(first, instant(self.captured))
            if self.kind == "reconstruction" and mode == "reconstruct":
                first = instant(self.version_at or self.published)
        return max(first, publication)

    def available(self, end, mode):
        return (self.kind in ("vintage", "fixture", "reconstruction", "copy")
                and self.timestamp(mode) <= end)


def release(key, mmdd, title, value, passage, location):
    pub = f"2025-{mmdd[:2]}-{mmdd[2:]}T08:30:00-04:00"
    return Version(key, "jobs", title, pub, "2025-06", passage, location,
                   origin="ces", url=f"{BLS}empsit_{mmdd}2025.htm",
                   kind="vintage", value=value, series="ces", version_at=pub)


def fixture(key, day, title, passage, *, origin="", parents=(), value=None, series=""):
    stamp = f"2025-07-{day:02d}T17:00:00-04:00"
    return Version(key, "jobs", title, stamp, "2025-06", passage, "Synthetic fixture · " + key,
                   origin=origin, parents=parents, value=value, series=series, version_at=stamp)


def transit(key, day, event, title, passage, location, path, origin, stage):
    # These are attributed summaries with only day-level publication evidence.
    stamp = close(day).isoformat()
    return Version(key, "rail", title, stamp, event, passage, location, origin=origin,
                   url=path if path.startswith("https://") else AMNY + path + "/",
                   kind="reconstruction", series="canarsie", value=stage)


CORPUS = (
    release("july", "0703", "BLS · first estimate", 147000,
            "Total nonfarm payroll employment increased by 147,000 in June",
            "USDL-25-1089 · opening paragraph"),
    release("august", "0801", "BLS · first revision", 14000,
            "the change for June was revised down by 133,000, from +147,000 to +14,000.",
            "USDL-25-1202 · May and June revisions"),
    release("september", "0905", "BLS · second revision", -13000,
            "The change in total nonfarm payroll employment for June was revised down by 27,000, from +14,000 to -13,000",
            "USDL-25-1344 · June and July revisions"),
    Version("highlights", "jobs", "BLS · CES highlights", close("2025-07-03").isoformat(),
            "2025-06", "June payrolls rose by 147,000 jobs. The highlights use the same establishment survey.",
            "June 2025 CES highlights · page 2 · summary", origin="ces",
            url="https://www.bls.gov/ces/publications/highlights/2025/current-employment-statistics-highlights-06-2025.pdf",
            kind="vintage", version_at=close("2025-07-03").isoformat()),
    fixture("brief", 4, "Research brief", "US nonfarm payrolls grew in June by more than 100,000 jobs.", parents=("july",)),
    fixture("deck", 6, "Strategy deck", "June brought a rise in US payrolls, according to the research brief.", parents=("brief",)),
    fixture("newsletter", 7, "Weekly letter", "US payrolls rose in June according to the CES highlights.", parents=("highlights",)),
    fixture("clipping", 8, "Loose clipping", "US nonfarm payrolls grew in June by more than 100,000 jobs."),
    fixture("panel", 8, "Employer panel", "Some local employers planned to hire in June.", origin="panel", value="yes", series="intent"),
    fixture("chamber", 8, "Chamber survey", "Some local employers planned to hire in June.", origin="chamber", value="yes", series="intent"),
    transit("plan", "2018-02-22", "2018-02-22", "NYC DOT · traffic analysis",
            "The city assessed mitigation for an L train Canarsie Tube closure planned for April 2019.",
            "14th Street Corridor Traffic Analysis · paragraph 1",
            "https://www.nyc.gov/html/dot/html/pr2018/pr18-14th-street-corridor.shtml", "dot", "plan"),
    transit("proposal", "2019-01-04", "2019-01-03", "amNewYork · alternative",
            "The governor proposed repairing the L train tunnel at night and on weekends. He described a board decision as pending.",
            "Vincent Barone · paragraphs 1–4", "l-train-shutdown-1-25518768", "governor", "proposal"),
    transit("decision", "2019-01-17", "2019-01-17", "amNewYork · agency position",
            "The MTA said full closure would be unnecessary. It expected one tube to shut at a time. This statement does not document a board vote.",
            "Vincent Barone · paragraphs 1–3", "l-train-status-1-26067722", "mta", "announcement"),
    transit("service", "2019-04-28", "2019-04-26", "amNewYork · weekend report",
            "On Friday evening, three L trains an hour ran from Lorimer Street through Manhattan during the repairs.",
            "Vincent Barone · paragraph 3", "l-train-slowdown-weekend-1-30387850", "report", "service"),
)


@dataclass(frozen=True)
class Scope:
    tenant: str
    end: datetime
    case: str
    mode: str = "strict"
    revoked: frozenset[str] = frozenset()


def eligible(scope, corpus=CORPUS):
    """ACL and version checks precede graph expansion, indexing, scoring or caching."""
    if not scope.tenant or scope.mode not in ("strict", "reconstruct") or scope.end.tzinfo is None:
        raise ValueError("Invalid reading scope.")
    admitted = {}
    for row in corpus:
        if row.tenant not in ("public", scope.tenant) or row.case != scope.case:
            continue
        # The desk audits one observation month. A later edition can also contain
        # estimates for a different month, even in the same series and URL.
        if scope.case == "jobs" and row.observed != "2025-06":
            continue
        if row.key in scope.revoked or not row.available(scope.end, scope.mode):
            continue
        if row.key in admitted:
            raise ValueError("Ambiguous visible version key.")
        admitted[row.key] = row
    # A visible child can contain verbatim copies of unavailable text. Fail closed.
    # Partial withdrawal within an authorized view is a different operation below.
    for _ in range(len(admitted)):
        blocked = [k for k, r in admitted.items() if any(p not in admitted for p in r.parents)]
        if not blocked:
            break
        for key in blocked:
            del admitted[key]
    return admitted


def ancestry(records):
    """Least fixed point over parent links. A pure cycle has no certified source."""
    roots = {k: {r.origin} if r.origin else set() for k, r in records.items()}
    for _ in range(len(records)):
        changed = False
        for k, r in records.items():
            for p in r.parents:
                before = len(roots[k])
                roots[k].update(roots.get(p, ()))
                changed |= before != len(roots[k])
        if not changed:
            break
    return roots


def withdraw(records, group, merged=False):
    """A multi-parent citation survives when it still has an independent path."""
    origins = ancestry(records)
    groups = {o for roots in origins.values() for o in roots}
    join = {"chamber", "panel"}
    if merged and not join.issubset(groups):
        raise ValueError("Both panel origins must be visible.")
    if group and group not in groups:
        raise ValueError("Choose a visible origin.")
    gone = join if merged and group in join else {group} if group else set()
    # A primary record owns its value. A second citation can sustain a secondary
    # account, but never transfer a withdrawn measurement to a different issuer.
    candidates = {k: r for k, r in records.items() if r.origin not in gone}
    surviving = ancestry(candidates)
    excluded = {k for k, roots in origins.items() if roots and not surviving.get(k)}
    remaining = {k: replace(r, parents=tuple(p for p in r.parents if p not in excluded))
                 if excluded.intersection(r.parents) else r
                 for k, r in records.items() if k not in excluded}
    linked = {k: sorted({"panel" if merged and o in join else o for o in roots})
              for k, roots in surviving.items() if k in remaining}
    return remaining, linked, sorted(excluded)


def summarize(records):
    """Latest eligible version per series. Do not break simultaneous disagreements arbitrarily."""
    facts = [r for r in records if r.value is not None and r.origin]
    if not facts:
        return None, [], False
    newest = max(r.timestamp("reconstruct") for r in facts)
    current = [r for r in facts if r.timestamp("reconstruct") == newest]
    conflict = len({r.value for r in current}) > 1
    return None if conflict else current[0].value, [r.key for r in current], conflict
