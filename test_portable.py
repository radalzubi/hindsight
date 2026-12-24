"""The public casebook must contain only reproducible, time-filtered comparisons."""

from base64 import b64encode
from hashlib import sha256
import json
import re
import unittest

from portable import build
from verify_report import verify


class Casebook(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = build()
        packets = re.search(
            r'<script type="application/json" id="packets">(.*?)</script>',
            cls.html,
            re.S,
        )
        cls.views = json.loads(packets.group(1))

    def test_each_report_reproduces_and_references_only_visible_editions(self):
        self.assertEqual(len(self.views), 39)
        for key, view in self.views.items():
            with self.subTest(view=key):
                receipt = verify(json.dumps(view["report"]).encode())
                self.assertEqual(receipt["replay"], view["report"]["replay"])
                self.assertNotEqual(view["report"]["basis"], "User memo")
                visible = {r["key"] for r in view["evidence"]}
                self.assertEqual(set(view["report"]["references"]), visible)
                for row in view["report"]["claims"]:
                    self.assertLessEqual(set(row["checked"]), visible)
                for record in view["evidence"]:
                    self.assertLessEqual(record["date"], view["day"])

    def test_unevidenced_transit_and_rewound_payroll(self):
        july = self.views["jobs/2025-07-09/strict/0/"]
        self.assertEqual(july["value"], 147000)
        self.assertFalse({"august", "september"} & set(july["report"]["versions"]))
        self.assertFalse(self.views["rail/2019-04-28/strict/0/"]["evidence"])
        self.assertEqual(
            self.views["rail/2019-04-28/reconstruct/0/"]["title"], "Reduced service"
        )

    def test_standalone_content_policy_and_no_network_adapter(self):
        self.assertIn("default-src 'none'", self.html)
        self.assertNotIn("fetch(", self.html)
        self.assertNotIn("<script src=", self.html)
        for tag in ("style", "script"):
            source = re.search(
                r"<" + tag + ">(.*?)</" + tag + ">", self.html, re.S
            ).group(1)
            digest = b64encode(sha256(source.encode()).digest()).decode()
            self.assertIn(f"{tag}-src 'sha256-{digest}'", self.html)
