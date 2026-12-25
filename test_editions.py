"""The archive extraction and the revision panel must independently agree."""
import unittest

from verify_editions import BROWSER, extract, load_panel, read_archive, verify


class PressChecks(unittest.TestCase):
    def test_each_month_matches_by_issue_date(self):
        records = read_archive()
        self.assertEqual(verify(load_panel(), records), BROWSER.read_text())
        self.assertEqual(
            [(r[0], r[1], r[3]) for r in records if r[2] == "2024-07"],
            [("2024-08-02", "USDL-24-1571", 114000),
             ("2024-09-06", "USDL-24-1817", 89000),
             ("2024-10-04", "USDL-24-2052", 144000)])

    def test_missing_duplicate_misaligned_and_modified(self):
        rows = read_archive()
        for index, value in [(0, "2025-01-10"), (2, "2024-07"), (3, 1), (4, "")]:
            bad = list(rows[0])
            bad[index] = value
            with self.assertRaises(ValueError):
                verify(load_panel(), [bad, *rows[1:]])
        for records in [rows[1:], rows+[rows[0]]]:
            with self.assertRaises(ValueError):
                verify(load_panel(), records)

    def test_column_order_not_magnitude(self):
        html = """embargoed until USDL-24-2052
        8:30 a.m. (ET) Friday, October 4, 2024
        <table id="ces_table10">seasonally adjusted
        <th class="x">Sep.<br />2023</th><th class="x">July<br />2024</th>
        <th class="x">Aug.<br />2024</th><th class="x">Sept.<br />2024</th>
        </thead>Over-the-month change, in thousands
        <tr><th id="ces_table10.r.1.1">Total nonfarm</th>
        <span class="datavalue">999</span><span class="datavalue">-1,024</span>
        <span class="datavalue">0</span><span class="datavalue">5</span></tr></table>"""
        rows = list(extract(html, "2024-10-04"))
        self.assertEqual([r[2:4] for r in rows],
                         [("2024-07", -1024000), ("2024-08", 0), ("2024-09", 5000)])
        for phrase in ["October 4", "8:30", "Total nonfarm", "in thousands", "seasonally adjusted"]:
            with self.assertRaises(ValueError):
                list(extract(html.replace(phrase, "changed"), "2024-10-04"))
