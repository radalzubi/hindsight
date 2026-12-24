"""Sentence-level review. Assertions require an eligible citation and a matching series."""
from __future__ import annotations

from dataclasses import asdict, dataclass
import re

from vault import CORPUS, DATASET, SCOPE, Scope, close, digest, eligible, summarize, withdraw

JULY_CITES = ("july", "highlights", "deck", "newsletter", "clipping")
JOBS_MEMO = (
    ("US nonfarm payrolls rose by more than 100,000 jobs in June 2025.", "ces", "gt", 100000, JULY_CITES),
    ("The US added nonfarm payroll jobs in June 2025.", "ces", "gt", 0, JULY_CITES),
    ("Some local firms planned to hire in June.", "intent", "eq", "yes", ("panel", "chamber")),
)
RAIL_MEMO = (
    ("The city planned for a Canarsie Tube closure in April 2019.", "plan"),
    ("A full closure is still the expected repair plan.", "expectation"),
    ("Has the MTA board formally approved an alternative?", "vote"),
    ("Can we verify service through the tunnel during repairs?", "operation"),
)
PHASES = {
    "plan": "Closure planned", "proposal": "Alternative proposed",
    "announcement": "MTA changed course", "service": "Reduced service",
}
FIRST_DAY = "2018-01-01"
START = {"jobs": "2025-07-09", "rail": "2018-02-22"}
END = {"jobs": "2025-09-05", "rail": "2019-04-28"}
LABELS = {"ces": "BLS establishment survey", "panel": "Employer panel", "chamber": "Chamber survey",
          "dot": "City analysis", "governor": "Governor’s proposal",
          "mta": "MTA statement", "report": "Weekend report"}


def count_text(value):
    return f"{value:+,}".replace("-", "−") if value else "0"


def measure(records, series):
    return summarize([r for r in records.values() if r.series == series])


def compare(value, op, threshold):
    # A signed change encodes both the verb and the quantity. “Rose by less
    # than N” requires 0 < change < N, even when a later revision flipped sign.
    if type(threshold) is int and threshold and value*threshold <= 0:
        return False
    if op == "gt":
        return value > threshold
    if op == "lt":
        return value < threshold
    return value == threshold


def sentence(text, series, op, target, cites, records, groups, original):
    retained = [k for k in cites if k in records]
    certified = {r.origin for r in records.values() if r.series == series and r.origin}
    relevant = [k for k in retained if certified.intersection(groups[k])]
    roots = sorted({o for key in relevant for o in groups[key] if o in certified})
    current, keys, conflict = measure(records, series)
    was, _, previous_conflict = measure(original, series)
    then = was is not None and not previous_conflict and compare(was, op, target)
    if not relevant or current is None and not conflict:
        state, reason, keys = "unsupported", "No retained citation connects this claim to its source.", []
    elif conflict:
        state, reason = "conflict", "Current releases disagree. No tie was resolved automatically."
    elif series == "intent":
        if compare(current, op, target):
            state, reason = "supported", "This fictional control measures intentions only. It cannot establish payroll growth."
        else:
            state = "superseded" if then else "conflict"
            reason = "The retained survey evidence disagrees with the hiring-intentions claim."
    else:
        ok = compare(current, op, target)
        state = "supported" if ok else "superseded" if then else "conflict"
        relation = {"gt": "above", "eq": "equal to", "lt": "below"}[op]
        if target and current*target <= 0:
            detail = "The claim requires a " + ("rise." if target > 0 else "fall.")
        else:
            detail = (f"It is {relation} {target:,}." if ok else f"It is no longer {relation} {target:,}." if then
                      else f"It is not {relation} {target:,}.")
        reason = f"The current estimate is {count_text(current)} jobs. " + detail
    return dict(text=text, status=state, reason=reason, cites=retained, checked=keys,
                origins=roots, supported_then=then, series=series)


def rail(records, groups):
    phases = {r.value: r.key for r in records.values() if r.series == "canarsie"}
    stage = next(reversed([s for s in PHASES if s in phases]), None)
    rows = []
    for text, purpose in RAIL_MEMO:
        state, reason, keys = "unsupported", "The retained record does not establish this claim.", []
        if purpose == "plan" and "plan" in phases:
            state, reason, keys = "supported", "A dated planning document establishes intent only.", [phases["plan"]]
        elif purpose == "expectation" and stage:
            keys = [phases[stage]]
            state, reason = {
                "plan": ("supported", "The city evaluated a closure that was still planned."),
                "proposal": ("contested", "An alternative was announced. Adoption remained uncertain."),
                "announcement": ("superseded", "The agency said a full shutdown would be unnecessary."),
                "service": ("superseded", "The weekend account describes trains running during repairs."),
            }[stage]
        elif purpose == "operation" and "service" in phases:
            state, reason, keys = "supported", "A reporter documented reduced Friday service.", [phases["service"]]
        elif purpose == "vote":
            reason = "A statement by officials cannot establish a formal board vote."
        rows.append(dict(text=text, status=state, reason=reason, cites=keys, checked=keys,
                         origins=sorted({o for k in keys for o in groups[k]}),
                         supported_then=None, series=purpose))
    return rows


# Deliberately closed grammar. No substring matches, implicit scope, prose negation or multiple facts.
PATTERN = re.compile(
    r"(?:US|U\.S\.) (?:total )?nonfarm payroll(?:s| employment) "
    r"(rose|increased|grew|fell|declined|decreased) by (more than |less than )?"
    r"([1-9]\d{0,2}(?:,\d{3}){1,2}|[1-9]\d{0,8}) jobs in (June 2025)"
    r"\.? \[([a-z][a-z0-9-]{0,23}(?:, ?[a-z][a-z0-9-]{0,23}){0,4})\]\.?", re.I | re.ASCII)


@dataclass(frozen=True)
class Claim:
    amount: int
    comparator: str
    period: str
    unit: str
    scope: str
    keys: tuple[str, ...]


def parse(line):
    match = PATTERN.fullmatch(" ".join(line.split()))
    if not match:
        return None
    verb, relation, count, _, keys = match.groups()
    down = verb.lower() in {"fell", "declined", "decreased"}
    op = {"more than ": "gt", "less than ": "lt", "": "eq"}[(relation or "").lower()]
    if down:
        op = {"gt": "lt", "lt": "gt", "eq": "eq"}[op]
    return Claim(int(count.replace(",", "")) * (-1 if down else 1), op, "2025-06",
                 "jobs", SCOPE, tuple(dict.fromkeys(k.strip().lower() for k in keys.split(","))))


def correction_chain(content, corrections):
    """Replay explicit human edits on the client-supplied copy. No server retention."""
    if not isinstance(content, str) or len(content) > 6000 or any(
            ord(c) < 32 and c not in "\t\n\r" for c in content):
        raise ValueError("Use at most 6,000 characters.")
    if not isinstance(corrections, list) or len(corrections) > 20:
        raise ValueError("Use at most 20 corrections.")
    lines = [s.strip() for s in content.splitlines() if s.strip()]
    if len(lines) > 20 or any(len(s) > 300 for s in lines):
        raise ValueError("Use up to 20 claims of 300 characters, one per line.")
    log = []
    for action in corrections:
        if not isinstance(action, dict) or set(action) != {"line", "replacement", "reason"}:
            raise ValueError("Invalid correction.")
        n, replacement, reason = (action[k] for k in ("line", "replacement", "reason"))
        if (type(n) is not int or not 1 <= n <= len(lines) or
                not isinstance(replacement, str) or len(replacement.splitlines()) != 1 or
                len(replacement) > 300 or not replacement.strip() or
                reason not in ("amount", "citation", "scope", "interpretation")):
            raise ValueError("Choose a line, replacement and correction reason.")
        old = lines[n-1]
        if any(ord(c) < 32 for c in replacement):
            raise ValueError("Change the claim on a single line.")
        if old == replacement.strip():
            # A correction backdated during review may make a later edit redundant.
            continue
        lines[n-1] = replacement.strip()
        log.append(dict(line=n, reason=reason, before=digest(old), after=digest(lines[n-1])))
    return lines, log


def local_claims(lines, records, groups):
    rows = []
    for line in lines:
        claim = parse(line)
        if not claim:
            rows.append(dict(text=line, status="abstain", reason="This line falls outside the supported grammar or lacks a citation.",
                             cites=[], checked=[], origins=[], supported_then=None, series="unknown"))
            continue
        direct = [k for k in claim.keys if k in records and records[k].series == "ces" and records[k].origin]
        cited = bool(direct) and all(compare(records[k].value, claim.comparator, claim.amount)
                                     for k in direct)
        row = sentence(line, "ces", claim.comparator, claim.amount, direct, records, groups,
                       {k: records[k] for k in direct})
        # Never treat a later release as retroactive support for a bad citation.
        row["supported_then"] = None
        row["parsed"] = {k: v for k, v in asdict(claim).items() if k != "keys"}
        row["citation_support"] = cited and len(direct) == len(claim.keys)
        if len(direct) != len(claim.keys):
            row.update(status="abstain", reason="At least one citation is unavailable or is not a direct payroll release.",
                       checked=direct, origins=[])
        elif not cited:
            direction_mismatch = any(records[k].value*claim.amount <= 0 for k in direct)
            reason = ("A cited release disagrees with the direction of change." if direction_mismatch
                      else "A cited release disagrees with the stated quantity.")
            row.update(status="conflict", reason=reason, checked=direct)
        rows.append(row)
    return rows


def public_record(row, linked, original):
    return dict(key=row.key, title=row.title, date=row.published[:10], published=row.published,
                observed=row.observed, captured=row.captured, locator=row.locator,
                url=row.url, passage=row.passage, kind=row.kind, parents=row.parents,
                groups=linked[row.key], hash=original.fingerprint, series=row.series, value=row.value)


def replay(*, tenant, case="jobs", day=START["jobs"], mode="strict", remove="", merged=False,
           content=None, corrections=None, corpus=CORPUS, revoked=frozenset()):
    if (case not in ("jobs", "rail") or type(merged) is not bool or not isinstance(day, str)
            or not isinstance(remove, str) or not FIRST_DAY <= day <= END[case]
            or mode not in (("strict", "reconstruct") if case == "rail" else ("strict",))):
        raise ValueError("Choose an available date and reading mode.")
    if content is not None and case != "jobs":
        raise ValueError("Local import is scoped to US payrolls.")
    scope = Scope(tenant, close(day), case, mode, revoked)
    admitted = eligible(scope, corpus)
    current, groups, excluded = withdraw(admitted, remove, merged)
    all_rows, all_groups, _ = withdraw(admitted, "", merged)
    original = eligible(Scope(tenant, min(scope.end, close(START[case])), case, mode, revoked), corpus)
    lines, edits = correction_chain(content or "", [] if corrections is None else corrections)

    if content is not None and not lines:
        raise ValueError("Include at least one claim.")

    def judge(records, links):
        if content is not None:
            return local_claims(lines, records, links)
        if day < START[case]:
            return []
        if case == "rail":
            return rail(records, links)
        return [sentence(*m, records, links, original) for m in JOBS_MEMO]

    rows, intact = judge(current, groups), judge(all_rows, all_groups)
    delta = []
    for n, (row, base) in enumerate(zip(rows, intact), 1):
        if (base["status"], base["origins"], base["checked"]) != (row["status"], row["origins"], row["checked"]):
            delta.append(dict(line=n, before=base["status"], after=row["status"],
                              origins_before=base["origins"], origins_after=row["origins"],
                              evidence_before=base["checked"], evidence_after=row["checked"]))
    value, latest, conflict = measure(current, "ces" if case == "jobs" else "canarsie")
    title = count_text(value) if case == "jobs" and value is not None else PHASES.get(value, "No evidence")
    if conflict:
        title = "Disputed"
    if case == "rail":
        # Adoption and operation are distinct stages, not contradictory measurements.
        title = PHASES.get(value, "No record")
    choices = sorted({o for roots in all_groups.values() for o in roots})
    sources = [{"key": o, "label": "Combined surveys" if merged and o == "panel" else LABELS.get(o, o)}
               for o in choices]
    evidence = [public_record(r, groups, admitted[r.key])
                for r in sorted(current.values(), key=lambda r: r.published)]
    manifest = dict(dataset=DATASET, day=day, mode=mode, case=case, removed=remove, merged=merged,
                    versions={k: r.fingerprint for k, r in admitted.items()}, edits=edits)
    report = dict(schema="hindsight.exclusion.v1", **manifest, excluded=excluded, changes=delta,
                  basis="User memo" if content is not None else "Transit checklist" if case == "rail" else "Fictional July memo",
                  references={k: dict(edition=r.locator,url=r.url,kind=r.kind,published=r.published,
                                      observed=r.observed,hash=admitted[k].fingerprint,
                                      visible_parents=list(r.parents)) for k,r in current.items()
                              if r.tenant == "public"},
                  claims=[dict(line=i, status=r["status"], checked=r["checked"],
                               citations=r["cites"], origins=r["origins"], text_hash=digest(r["text"]),
                               reason=(r["reason"] if content is None else None))
                          for i, r in enumerate(rows, 1)],
                  scope="Redacted. A loss of evidence does not establish falsity.")
    report["replay"] = digest(report)
    return dict(day=day, case=case, mode=mode, value=value, title=title, latest=latest, rows=rows,
                removed=remove, merged=merged, sources=sources, evidence=evidence, report=report,
                suspected=suggestions(current)), current


def suggestions(records):
    """Independent of stated edges. A repeated passage is a lead, never a verified link."""
    seen, hints = {}, []
    for row in sorted(records.values(), key=lambda r: r.published):
        if row.kind != "fixture":
            continue
        key = " ".join(re.findall(r"[a-z0-9]+", row.passage.lower()))
        if key in seen:
            hints.append([seen[key], row.key])
        else:
            seen[key] = row.key
    return hints
