"""Replay a frozen BLS numerical panel through Hindsight's existing evidence core."""
import csv
from hashlib import sha256
import json
import unittest
from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path

from hearing import measure, sentence
from vault import NY, Scope, Version, eligible, withdraw

PANEL = Path(__file__).parent / "examples" / "bls-revisions.csv"
SOURCE = "https://www.bls.gov/web/empsit/cesnaicsrev.htm"
KEYS = ("first", "second", "third")
# BLS marks revision comparisons unavailable during the CES sample redesign.
MISSING = {"2003-03", "2003-04"}


def panel():
    """A release schedule is present only for the last ten observation years."""
    expected = [f"{year}-{month:02d}" for year in range(1979, 2025)
                for month in range(1, 13) if f"{year}-{month:02d}" not in MISSING]
    checksum = sha256(PANEL.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
    if checksum != "da9e34ecc331fd8224599982c8ea998ff144e4a6685286bf5e054d555eb27fb5":
        raise ValueError("Input panel differs from the reviewed snapshot.")
    with PANEL.open(encoding="ascii", newline="") as stream:
        rows = list(csv.reader(stream))
    if rows[0] != ["month", *KEYS, "scheduled_1", "scheduled_2", "scheduled_3"]:
        raise ValueError("Check the input columns.")
    previous = ()
    for month, row in zip(expected, rows[1:], strict=True):
        if row[0] != month or len(row) != 7:
            raise ValueError(f"Malformed or out-of-order row for {month}")
        values = tuple(map(int, row[1:4]))
        if month < "2015-01":
            if any(row[4:]):
                raise ValueError("Unexpected release dates outside the calendar panel.")
            yield month, values, ()
            continue
        dates = tuple(date.fromisoformat(d) for d in row[4:])
        if previous and previous[1:] != dates[:2]:
            raise ValueError(f"Adjacent schedule mismatch at {month}")
        for offset, day in enumerate(dates, 1):
            if (day.year-int(month[:4]))*12 + day.month-int(month[5:]) != offset:
                raise ValueError(f"Wrong release month for {month}")
        previous = dates
        yield month, values, dates


def records(month, values, dates):
    # The custom case ID isolates each observation. The app's 'jobs' case
    # intentionally remains locked to June 2025. No UI corpus is changed.
    for i, (key, value) in enumerate(zip(KEYS, values, strict=True)):
        # The older panel uses ordinal slots only, never presented as release dates.
        day = dates[i] if dates else date(2000, 1, i+1)
        stamp = datetime(day.year, day.month, day.day, 8, 30, tzinfo=NY).isoformat()
        yield Version(key, "panel-" + month, "Payroll change", stamp, month,
                      str(value), key, origin="ces", series="ces", url=SOURCE,
                      kind="fixture", value=value, version_at=stamp)


class ExternalVintageTests(unittest.TestCase):
    def review(self, month, values, dates, counts):
        corpus = tuple(records(month, values, dates))
        original = {"first": corpus[0]}
        # Ask whether the initial number and a fixed growth statement still hold.
        for i, now in enumerate(values):
            # The input is deliberately newest-first. Taking the first or last
            # record by position cannot pass the full replay.
            end = datetime.fromisoformat(corpus[i].published)
            visible = eligible(Scope("reader", end, "panel-" + month), corpus[::-1])
            self.assertEqual(set(visible), set(KEYS[:i+1]))
            self.assertEqual(measure(visible, "ces"), (now, [KEYS[i]], False))
            counts["vintage_checks"] += 1
            if dates:
                before = end - timedelta(seconds=1)
                just_before = eligible(Scope("reader", before, "panel-" + month), corpus)
                self.assertEqual(set(just_before), set(KEYS[:i]))
                self.assertEqual(measure(just_before, "ces")[0], values[i-1] if i else None)
                counts["scheduled_boundary_pairs"] += 1

            kept, groups, _ = withdraw(visible, "")
            for op, target, then, current in (
                ("eq", values[0], True, now == values[0]),
                ("gt", 100000, values[0] > 100000, now > 100000),
            ):
                result = sentence(month, "ces", op, target, ("first",), kept, groups, original)
                status = "supported" if current else "superseded" if then else "conflict"
                self.assertEqual(result["status"], status)
                self.assertEqual(result["checked"], [KEYS[i]])
                counts["structured_claim_checks"] += 1

            removed, links, _ = withdraw(visible, "ces")
            result = sentence(month, "ces", "eq", now, (KEYS[i],), removed, links, original)
            self.assertEqual(result["status"], "unsupported")
            counts["withdrawal_checks"] += 1

        counts["months"] += 1
        counts["first_third_differ"] += values[0] != values[2]
        counts["opposite_sign"] += values[0] * values[2] < 0
        counts["crossed_100k"] += (values[0] > 100000) != (values[2] > 100000)

    def test_external_vintages(self):
        counts = Counter()
        for month, values, dates in panel():
            with self.subTest(month=month):
                self.review(month, values, dates, counts)
        self.assertEqual(counts, {
            "months": 550, "vintage_checks": 1650, "scheduled_boundary_pairs": 360,
            "structured_claim_checks": 3300, "withdrawal_checks": 1650,
            "first_third_differ": 547, "opposite_sign": 28, "crossed_100k": 42,
        })
        if __name__ == "__main__":
            print(json.dumps(counts, sort_keys=True, indent=2))


if __name__ == "__main__":
    unittest.main()
