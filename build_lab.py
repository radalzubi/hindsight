"""Generate only the two snapshot files. No remote calls or external packages."""
import json
from pathlib import Path

import portable
from test_external_vintages import panel

ROOT = Path(__file__).resolve().parent / "lab"


def assets():
    rows = [dict(month=m, values=v, dates=[d.isoformat() for d in dates])
            for m, v, dates in panel()]
    yield "panel.js", "const payroll = " + json.dumps(rows, indent=None).replace("}, {", "},\n{") + ";\n"
    # Preserve the original report payload, CSS and CSP hashes.
    casebook = portable.build().replace('href="#intro" aria-label="Hindsight home"',
                                        'href="index.html" aria-label="Hindsight home"')
    yield "casebook.html", casebook


if __name__ == "__main__":
    for name, data in assets():
        (ROOT / name).write_text(data, encoding="utf-8")
