import json
import unittest

from engine import RECORDS, Record, audit, lineage


class VintageTests(unittest.TestCase):
    def test_exact_boundaries(self):
        for day, expected in [
            ("2025-07-02", None), ("2025-07-03", 147000), ("2025-07-31", 147000),
            ("2025-08-01", 14000), ("2025-09-04", 14000), ("2025-09-05", -13000),
        ]:
            with self.subTest(day=day):
                self.assertEqual(audit(day)["latest_change"], expected)

    def test_no_future_metadata_or_claims(self):
        early = audit("2025-07-03")
        self.assertEqual(early["memo"], [])
        self.assertEqual(len(early["evidence"]), 2)
        for record in RECORDS:
            if record.released > early["as_of"]:
                self.assertNotIn(record.title, json.dumps(early))
                if record.url:
                    self.assertNotIn(record.url, json.dumps(early))

    def test_same_documents_different_status(self):
        for day, states in [
            ("2025-07-09", ["supported", "supported"]),
            ("2025-08-01", ["superseded", "supported"]),
            ("2025-09-05", ["superseded", "superseded"]),
        ]:
            claims = audit(day)["memo"][:2]
            self.assertEqual([c["status"] for c in claims], states)
            self.assertTrue(all(c["supported_when_written"] for c in claims))
            self.assertEqual(claims[0]["verified_origin_count"], 1)

    def test_one_root_removes_all_known_descendants(self):
        result = audit(remove_origin="bls-ces")
        self.assertIsNone(result["latest_change"])
        self.assertEqual(result["vintages"], [])
        self.assertIn("deck", result["excluded_records"])
        self.assertIn("newsletter", result["excluded_records"])
        self.assertEqual(result["unresolved"], ["clipping"])
        self.assertEqual(result["memo"][0]["verified_origin_count"], 0)
        self.assertEqual([c["status"] for c in result["memo"]],
                         ["unsupported", "unsupported", "supported"])
        self.assertEqual(audit()["latest_change"], -13000)

    def test_original_memo_unaffected_by_counterfactual(self):
        for origin in ("bls-ces", "survey"):
            claims = audit(remove_origin=origin)["memo"]
            self.assertTrue(all(c["supported_when_written"] for c in claims))
            self.assertIn("unsupported", [c["status"] for c in claims])

    def test_independent_control(self):
        result = audit("2025-07-10", "survey")
        self.assertEqual(result["memo"][0]["status"], "supported")
        self.assertEqual(result["memo"][2]["status"], "unsupported")

    def test_removal_excludes_no_future_keys(self):
        self.assertEqual(audit("2025-07-03", "bls-ces")["excluded_records"],
                         ["highlights", "july"])

    def test_unresolved_lineage(self):
        loop = Record("circle", "2025-07-05", "synthetic", "Test", parent="circle")
        self.assertIsNone(lineage("circle", {"circle": loop}))
        self.assertIsNone(lineage("missing", {}))

    def test_incorrect_request(self):
        for bad in ["2025-09-06", "2025-02-31", "20250902"]:
            with self.assertRaises(ValueError):
                audit(bad)
        with self.assertRaises(ValueError):
            audit(remove_origin="bad")


if __name__ == "__main__":
    unittest.main()
