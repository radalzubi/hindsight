"""Exercise sign-off, two revisions and evidence withdrawal in Chrome."""

from chrome_flow import check
from portable import build
from verify_report import verify


def exercise(d):
    d.wait("#figure", "+147,000")
    d.capture("memo")
    d.click("#sign")
    # Compact screens expose the direct date buttons instead of steppers.
    d.click("#dates .day:nth-child(2)" if d.width <= 610 else "#next")
    d.wait("#figure", "+14,000")
    d.wait("#verdict", "line 1")
    d.click("#dates .day:nth-child(3)" if d.width <= 610 else "#next")
    d.wait("#figure", "−13,000")
    d.click("#pull")
    d.wait("#figure", "No evidence")
    d.click("#briefOpen")
    d.wait("#briefBody", "2 statuses changed")
    d.capture("withdrawal")
    d.click("#briefDialog .close")
    report = verify(d.download("#export", "hindsight-*.json"))
    if report["changes"] != 2:
        raise AssertionError("Unexpected exclusion result")
    d.click("#pull")
    d.wait("#figure", "−13,000")
    d.click("#rail")
    d.wait("#figure", "Closure planned")


if __name__ == "__main__":
    check(8713, exercise, edition=("Hindsight", build))
