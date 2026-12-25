"""Check the panel against BLS revision tables and archived press releases.

Network access is opt-in. The offline check compares the frozen extraction
against each panel month, edition and scheduled date independently.
"""
import argparse
import calendar
import csv
from datetime import date
import json
from pathlib import Path
import re
import time
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
PANEL = ROOT / "examples/bls-revisions.csv"
ARCHIVE = ROOT / "examples/press-releases.csv"
BROWSER = ROOT / "lab/editions.js"
TABLE = "https://www.bls.gov/web/empsit/cesnaicsrev.htm"
FIELDS = ["date", "release", "month", "jobs", "url"]


def source(day):
    filename = date.fromisoformat(day).strftime("%m%d%Y")
    return f"https://www.bls.gov/news.release/archives/empsit_{filename}.htm"


def month_number(word):
    return next(i for i in range(1, 13) if calendar.month_name[i][:3] == word[:3])


def extract(html, day):
    """Read explicit headings. The first numeric column is a prior-year value."""
    stamp = date.fromisoformat(day)
    release = re.search(r"USDL[- ](\d{2})-(\d{4})", html)
    date_pattern = rf"{calendar.month_name[stamp.month]}\s+0?{stamp.day},\s+{stamp.year}"
    # In older layouts the release ID sits between "embargoed" and "until".
    # Remove only the matched identifier, keeping the time and date checks intact.
    text = html.replace(release[0], "", 1) if release else html
    if not release or not re.search(r"embargoed\s+until.{0,120}8:30 a\.m\.\s+\(E[DS]?T\).{0,30}"+date_pattern, text, re.I|re.S):
        raise ValueError(f"{day} missing release ID or issue date")
    serial = "USDL-" + "-".join(release.groups())
    table = re.search(r'<table [^>]*id="ces_table10".*?</table>', html, re.S)[0]
    if "seasonally adjusted" not in table or "Over-the-month change, in thousands" not in table:
        raise ValueError(f"{day} unexpected units or adjustment")
    total = re.search(r'id="ces_table10\.r\.1\.1".*?</tr>', table, re.S)[0]
    if "Total nonfarm" not in total:
        raise ValueError(f"{day} unexpected series")
    headers = re.findall(r'<th [^>]*>([A-Za-z]+)\.?\s*<br */?>\s*(\d{4})', table.split("</thead>")[0])
    values = re.findall(r'<span class="datavalue">(-?[\d,]+)</span>', total)
    if len(headers) != 4 or len(values) != 4:
        raise ValueError(f"{day} unexpected number of columns")
    for (name, year), value in zip(headers[1:], values[1:]):
        month = f"{year}-{month_number(name):02}"
        jobs = int(value.replace(",", "")) * 1000
        yield day, serial, month, jobs, source(day) + "#ces_table10"


def revisions(html):
    for year in range(1979, 2025):
        table = re.search(rf'<table [^>]*id="{year}".*?</table>', html, re.S)[0]
        for row in re.findall(r"<tr[^>]*>(.*?)</tr>", table, re.S):
            cells = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
            if not cells or cells[0] != str(year):
                continue
            name = re.search(r'<p class="sub0">([A-Za-z]+)', row)[1]
            if name in {"Mean", "Total"}:
                continue
            month = f"{year}-{month_number(name):02}"
            if month not in {"2003-03", "2003-04"}:
                yield month, [int(value.replace(",", ""))*1000 for value in cells[1:4]]


def load_panel():
    with PANEL.open() as f:
        return {month: ([int(n) for n in row[:3]], row[3:])
                for month, *row in list(csv.reader(f))[1:]}


def read_archive():
    with ARCHIVE.open() as f:
        return [(day, serial, month, int(jobs), url)
                for day, serial, month, jobs, url in list(csv.reader(f))[1:]]


def verify(panel, records):
    issues, readings = {}, {}
    for day, serial, month, jobs, url in records:
        if url != source(day) + "#ces_table10" or issues.setdefault(day, serial) != serial:
            raise ValueError(f"Inconsistent issue {day}")
        if (day, month) in readings:
            raise ValueError(f"Repeated observation {day} {month}")
        readings[day, month] = jobs
    pairs = 0
    for month, (values, dates) in panel.items():
        for edition, (jobs, day) in enumerate(zip(values, dates), 1):
            if not day:
                continue
            if readings.get((day, month)) != jobs:
                raise ValueError(f"{day} {month} R{edition} expected {jobs}, archive has {readings.get((day,month))}")
            pairs += 1
    if (len(issues), len(set(issues.values())), pairs, len(readings)) != (122, 122, 360, 360):
        raise ValueError("Unexpected issue or observation count")
    return "const pressIssues = " + json.dumps(issues, indent=2, sort_keys=True) + ";\n"


def fetch(cache, name, url):
    path = cache / name
    if not path.exists():
        time.sleep(1)
        with urlopen(url, timeout=45) as response:
            data = response.read()
        path.write_bytes(data)
    return path.read_text(encoding="utf8", errors="replace")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-public", type=Path, metavar="CACHE")
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    panel = load_panel()
    if args.check_public:
        cache = args.check_public
        cache.mkdir(parents=True, exist_ok=True)
        official = dict(revisions(fetch(cache, "revisions.htm", TABLE)))
        if official != {month: jobs for month, (jobs, _) in panel.items()}:
            raise ValueError("BLS revision table differs from frozen CSV")
        print("1,650 revision table values matched")
        days = sorted({day for _, dates in panel.values() for day in dates if day})
        records = [record for day in days
                   for record in extract(fetch(cache, day+".html", source(day)), day)
                   if record[2] in panel and day in panel[record[2]][1]]
    else:
        if args.write:
            parser.error("--write requires --check-public")
        records = read_archive()
    index = verify(panel, records)
    if args.write:
        with ARCHIVE.open("w") as f:
            writer = csv.writer(f, lineterminator="\n")
            writer.writerow(FIELDS)
            writer.writerows(records)
        BROWSER.write_text(index)
    elif records != read_archive() or index != BROWSER.read_text():
        raise ValueError("Public records, CSV and browser index differ")
    print("360 dated estimates matched across 122 archived releases")


if __name__ == "__main__":
    main()
