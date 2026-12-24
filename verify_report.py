"""Recompute the redacted evidence trail locally, including the decision-time view."""

from pathlib import Path
import argparse
import json
from local_server import decode
from app import dispatch
from hearing import FIRST_DAY
from vault import close, digest


def read(path, bound):
    if not path.is_file() or path.is_symlink():
        raise ValueError("Expected a regular local file")
    with path.open("rb") as file:
        raw = file.read(bound + 1)
    if not 0 < len(raw) <= bound:
        raise ValueError("Empty or oversized local input")
    return raw


def verify(raw, *, memo=None, edits=None):
    """Compare claims and records, never authenticate a reviewer or trust a supplied digest."""
    if not 0 < len(raw) <= 131072:
        raise ValueError("Choose a report of up to 128 KiB")
    try:
        data = decode(raw)
        decision = data.pop("decision", None)
        dates = data.pop("correctionDates", [])
        if (data["basis"] == "User memo") != (memo is not None):
            raise ValueError("Use the original text only for a local memo report")
        if edits is None:
            edits = []
        if (
            type(edits) is not list
            or len(edits) > 20
            or type(dates) is not list
            or len(dates) != len(edits)
        ):
            raise ValueError("Provide the exact sequence of effective edits")
        if len(edits) != len(data["edits"]) or (edits and memo is None):
            raise ValueError("Correction log mismatch")
        if dates != sorted(dates) or any(
            not close(FIRST_DAY) <= close(day) <= close(data["day"]) for day in dates
        ):
            raise ValueError("Invalid correction date")

        def view(day, removed, merged):
            params = dict(
                case=data["case"],
                day=day,
                mode=data["mode"],
                remove=removed,
                merged=merged,
            )
            if memo is not None:
                params.update(
                    content=memo,
                    corrections=[
                        e for e, d in zip(edits, dates, strict=True) if d <= day
                    ],
                )
            return dispatch("/api/replay", params, "reproduction")["report"]

        rebuilt = view(data["day"], data["removed"], data["merged"])
        if digest(data) != digest(rebuilt):
            raise ValueError("Evidence does not reproduce")
        if decision is not None:
            if type(decision) is not dict or set(decision) != {
                "kind",
                "day",
                "at",
                "evidence",
                "removed",
                "merged",
            }:
                raise ValueError("Incomplete review decision")
            if decision["kind"] not in ("approved", "returned") or close(
                decision["day"]
            ) > close(data["day"]):
                raise ValueError("Invalid review decision")
            old = view(decision["day"], decision["removed"], decision["merged"])
            if (
                not old["claims"]
                or old["replay"] != decision["evidence"]
                or decision["at"] != [c["status"] for c in old["claims"]]
            ):
                raise ValueError("Decision-time evidence does not reproduce")
        return dict(
            status="reproduced",
            replay=rebuilt["replay"],
            claims=len(rebuilt["claims"]),
            changes=len(rebuilt["changes"]),
            decision_view_checked=decision is not None,
            limit="Evidence comparison only. Reviewer identity, intent and edit timestamps are not authenticated.",
        )
    except (
        TypeError,
        KeyError,
        UnicodeError,
        RecursionError,
        AttributeError,
        OverflowError,
    ) as exc:
        raise ValueError("Invalid evidence record") from exc


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("report", type=Path)
    parser.add_argument("--memo", type=Path, help="Original redacted UTF-8 text")
    parser.add_argument(
        "--edits",
        type=Path,
        help="JSON object containing corrections in chronological order",
    )
    args = parser.parse_args()
    try:
        memo = read(args.memo, 24000).decode("utf-8-sig").strip() if args.memo else None
        payload = decode(read(args.edits, 65536)) if args.edits else {"corrections": []}
        if set(payload) != {"corrections"} or type(payload["corrections"]) is not list:
            raise ValueError("Expected a corrections list")
        print(
            json.dumps(
                verify(
                    read(args.report, 131072), memo=memo, edits=payload["corrections"]
                ),
                indent=2,
            )
        )
    except (ValueError, OSError, UnicodeError, RecursionError) as err:
        parser.error(
            str(err)
            if type(err) is ValueError
            else "Check the local text encoding, data format and file limits."
        )
