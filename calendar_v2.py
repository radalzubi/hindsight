"""Independent, opt-in extension to the CES publication calendar. Offline by default."""
import argparse
from collections import defaultdict
import csv
from datetime import date, datetime
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path
import re

from verify_editions import FIELDS, ROOT, TABLE, extract, fetch, load_panel, read_archive, revisions, source, verify

INDEX = "https://www.bls.gov/bls/news-release/empsit.htm"
CSV = ROOT / "examples/press-extension-v2.csv"
JS = ROOT / "lab/extended.js"
START = "2010-01"
STOP = "2015-01"


def serial(month):
    year, number = map(int, month.split("-"))
    return year * 12 + number - 1


def calendar(records, base):
    """Require three consecutive, independently dated values per observation."""
    panel = load_panel()
    verify(panel, base)
    days = {}
    triples = defaultdict(list)
    for day, uid, month, jobs, url in [*records, *base]:
        issued = date.fromisoformat(day)
        if (day != issued.isoformat() or url != source(day) + "#ces_table10" or
                not re.fullmatch(r"USDL-" + day[2:4] + r"-\d{4}", uid)):
            raise ValueError(f"Invalid release identity for {month} on {day}")
        if days.setdefault(day, uid) != uid:
            raise ValueError(f"Inconsistent issue identifier on {day}")
        triples[month].append((day, jobs))
    required = [m for m in panel if m >= START]
    if sorted(triples) != required or len(days) != len(required)+2 or len(set(days.values())) != len(days):
        raise ValueError("Archive must cover every month with unique issue identifiers")
    schedule = {}
    previous = None
    for month in required:
        rows = sorted(triples[month])
        if [value for _, value in rows] != panel[month][0]:
            raise ValueError(f"Missing, duplicated or inconsistent readings for {month}")
        dates = [day for day, _ in rows]
        if [serial(day[:7])-serial(month) for day in dates] != [1, 2, 3]:
            raise ValueError(f"Wrong publication month for {month}")
        if previous and previous[1:] != dates[:2]:
            raise ValueError(f"Discontinuous publication sequence at {month}")
        if month >= STOP and dates != panel[month][1]:
            raise ValueError("Original schedule changed")
        schedule[month] = previous = dates
    return schedule, days


def release_days(index):
    # The archive's link names identify publication days. Verify against the
    # embargo heading and the table's observation headings in extract().
    raw = re.findall(r'/news.release/archives/empsit_(\d{8})\.htm"', index)
    days = sorted({datetime.strptime(x, "%m%d%Y").date().isoformat() for x in raw})
    return [d for d in days if serial(START) < serial(d[:7]) <= serial(STOP)+2]


def public_records(cache):
    cache.mkdir(parents=True, exist_ok=True)
    official = dict(revisions(fetch(cache, "revisions.htm", TABLE)))
    if official != {month: jobs for month, (jobs, _) in load_panel().items()}:
        raise ValueError("BLS revision table differs from the frozen panel")
    days = release_days(fetch(cache, "index.htm", INDEX))
    if len(days) != serial(STOP)-serial(START)+2:
        raise ValueError("Official archive index lacks a unique issue for each month")
    return [r for d in days for r in extract(fetch(cache, d+".html", source(d)), d)
            if START <= r[2] < STOP]


def frozen():
    with CSV.open(encoding="ascii") as f:
        reader = csv.reader(f)
        if next(reader) != FIELDS:
            raise ValueError("Wrong extension fields")
        return [(day, uid, month, int(jobs), url) for day, uid, month, jobs, url in reader]


def build(records):
    schedule, issues = calendar(records, read_archive())
    out = StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(FIELDS)
    writer.writerows(sorted(records))
    text = out.getvalue()
    addition = dict(version="CES-calendar-v2", digest=sha256(text.encode("ascii")).hexdigest(),
                    months={m: dates for m, dates in schedule.items() if m < STOP},
                    issues={d: issues[d] for d in sorted(issues) if d[:7] <= STOP})
    return text, "const extension = " + json.dumps(addition, indent=1) + ";\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-public", type=Path, metavar="CACHE")
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    if args.write and not args.check_public:
        parser.error("--write requires --check-public")
    rows = public_records(args.check_public) if args.check_public else frozen()
    csv_text, script = build(rows)
    if args.write:
        CSV.write_text(csv_text, encoding="ascii")
        JS.write_text(script, encoding="ascii")
    elif CSV.read_text() != csv_text or JS.read_text() != script:
        raise ValueError("Extension differs from the reviewed files")
    print(f"CES-calendar-v2 adds {len(rows)} readings for {len(rows)//3} observations")


if __name__ == "__main__":
    main()
