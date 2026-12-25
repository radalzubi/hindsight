"""Check the additional release dates against both the immutable CSV and eligibility clock."""
from collections import Counter
from datetime import date
import unittest

from calendar_v2 import CSV, JS, START, STOP, build, calendar, frozen, read_archive, release_days
import test_external_vintages as vintage
from verify_editions import extract, load_panel


class CalendarChecks(unittest.TestCase):
    def test_generated_sources_and_clock(self):
        rows = frozen()
        self.assertEqual(build(rows), (CSV.read_text(), JS.read_text()))
        schedule, issues = calendar(rows, read_archive())
        self.assertEqual((len(rows), len(schedule), len(issues)), (180, 180, 182))
        self.assertEqual(schedule["2011-08"], ["2011-09-02","2011-10-07","2011-11-04"])
        self.assertEqual(schedule["2013-09"][0], "2013-10-22")
        self.assertEqual(schedule["2014-12"][1:], schedule["2015-01"][:2])
        counts = Counter()
        for month, (values, dates) in load_panel().items():
            if month >= STOP:
                self.assertEqual(schedule[month], dates)
            elif month >= START:
                self.assertFalse(any(dates))
                vintage.ExternalVintageTests().review(month, values, tuple(map(date.fromisoformat,schedule[month])), counts)
        self.assertEqual(counts["scheduled_boundary_pairs"], 180)

    def test_bad_versions(self):
        rows, base = frozen(), read_archive()
        for col, bad in enumerate(("2010-02-04","unknown","2009-12",1234,"")):
            damaged = list(rows[0])
            damaged[col] = bad
            with self.assertRaises(ValueError):
                calendar([tuple(damaged), *rows[1:]], base)
        for damaged in (rows[1:],rows+[rows[-1]],rows+[base[0]]):
            with self.assertRaises(ValueError):
                calendar(damaged, base)

    def test_embargo_line_break_and_archive_index(self):
        html = """embargoed         USDL-15-0001
until 8:30 a.m. (EST) Friday, January 9, 2015
<table id="ces_table10">seasonally adjusted
<th class="x">Dec.<br />2013</th><th class="x">Oct.<br />2014</th>
<th class="x">Nov.<br />2014</th><th class="x">Dec.<br />2014</th>
</thead>Over-the-month change, in thousands
<tr><th id="ces_table10.r.1.1">Total nonfarm</th>
<span class="datavalue">999</span><span class="datavalue">261</span>
<span class="datavalue">353</span><span class="datavalue">252</span></tr></table>"""
        self.assertEqual(list(extract(html, "2015-01-09"))[-1][3], 252000)
        for bad in ("8:30", "EST", "January 9", "USDL", "until"):
            with self.assertRaises(ValueError):
                list(extract(html.replace(bad,"omitted"), "2015-01-09"))
        links = [f'<a href="/news.release/archives/empsit_{x}.htm">'
                 for x in ("01082010","02052010","10222013","03062015","04032015")]
        self.assertEqual(release_days("".join(links)), ["2010-02-05","2013-10-22","2015-03-06"])

    def test_browser_cutoffs_and_historical_loss(self):
        import os
        from pathlib import Path
        import shutil
        import subprocess
        if not shutil.which("node") and not os.environ.get("CI"):
            self.skipTest("Node required to exercise browser logic")
        subprocess.run(["node", "calendar_v2.test.cjs"], cwd=Path(__file__).parent,
                       check=True, capture_output=True)
