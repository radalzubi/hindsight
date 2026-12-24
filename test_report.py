"""Test reproducibility independent of the exporter's own digest."""

from pathlib import Path
import unittest
import json
from app import dispatch
from vault import digest
from verify_report import verify


def report(**kwargs):
    return dispatch("/api/replay", kwargs, "demo")["report"]


def raw(obj):
    return json.dumps(obj).encode()


class ReviewRecord(unittest.TestCase):
    def test_example_and_refingerprinted_edit(self):
        saved = (Path(__file__).parent / "examples/withdraw-ces.json").read_bytes()
        self.assertEqual(verify(saved)["changes"], 2)
        changed = json.loads(saved)
        changed["claims"][0]["status"] = "supported"
        del changed["replay"]
        changed["replay"] = digest(changed)
        with self.assertRaises(ValueError):
            verify(raw(changed))

    def test_later_withdrawal_and_earlier_approved_view(self):
        first = report(merged=True)
        result = report(day="2025-09-05", remove="ces")
        decision = dict(
            kind="approved",
            day=first["day"],
            at=[c["status"] for c in first["claims"]],
            evidence=first["replay"],
            removed="",
            merged=True,
        )
        result.update(decision=decision, correctionDates=[])
        self.assertTrue(verify(raw(result))["decision_view_checked"])
        decision["merged"] = False
        with self.assertRaises(ValueError):
            verify(raw(result))

    def test_redacted_local_and_effective_edit(self):
        memo = "US nonfarm payrolls rose by 147,000 jobs in June 2025. [july]"
        edits = [
            dict(
                line=1,
                reason="amount",
                replacement="US nonfarm payrolls rose by 14,000 jobs in June 2025. [august]",
            )
        ]
        data = report(day="2025-08-01", content=memo, corrections=edits)
        data.update(correctionDates=["2025-08-01"], decision=None)
        self.assertNotIn(memo, raw(data).decode())
        self.assertTrue(verify(raw(data), memo=memo, edits=edits))
        for kwargs in (
            {},
            dict(memo=memo, edits=[]),
            dict(memo=memo + "?", edits=edits),
        ):
            with self.assertRaises(ValueError):
                verify(raw(data), **kwargs)
        data["correctionDates"] = ["2025-09-05"]
        with self.assertRaises(ValueError):
            verify(raw(data), memo=memo, edits=edits)

    def test_corrections_stay_in_the_supported_review_window(self):
        memo = "US nonfarm payrolls rose by 147,000 jobs in June 2025. [july]"
        edits = [
            dict(
                line=1,
                reason="amount",
                replacement="US nonfarm payrolls rose by 14,000 jobs in June 2025. [august]",
            )
        ]
        data = report(day="2025-08-01", content=memo, corrections=edits)
        for day in ("0001-01-01", "2017-12-31", "2025-02-29", "2025-08-02", None):
            with self.subTest(day=day), self.assertRaises(ValueError):
                verify(raw(data | {"correctionDates": [day]}), memo=memo, edits=edits)

    def test_empty_and_malformed_records(self):
        with self.assertRaises(ValueError):
            report(content="   ")
        for value in [
            b"{}",
            b'{"a":1,"a":2}',
            b" " * 131073,
            raw(report() | {"merged": 0}),
            raw(report() | {"case": {}}),
        ]:
            with self.assertRaises(ValueError):
                verify(value)
