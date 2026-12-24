"""Build a fully offline, public casebook. No private inputs or network retrieval."""

import json
import re
import sys
from pathlib import Path
from hashlib import sha256
from base64 import b64encode
from app import dispatch

WEB = Path(__file__).resolve().parent / "web"
WINDOWS = {
    "jobs": ["2025-07-09", "2025-08-01", "2025-09-05"],
    "rail": ["2018-02-22", "2019-01-04", "2019-01-17", "2019-04-28"],
}


def views():
    result = {}
    for case, days in WINDOWS.items():
        for day in days:
            for mode in ("strict", "reconstruct") if case == "rail" else ("strict",):
                for merged in (False, True) if case == "jobs" else (False,):
                    args = dict(case=case, day=day, mode=mode, merged=merged)
                    origins = dispatch("/api/replay", args, "public-report")["sources"]
                    for remove in ["", *(s["key"] for s in origins)]:
                        snapshot = dispatch(
                            "/api/replay", dict(**args, remove=remove), "public-report"
                        )
                        result[
                            "/".join((case, day, mode, str(int(merged)), remove))
                        ] = snapshot
    return json.dumps(result, ensure_ascii=False, separators=(",", ":")).replace(
        "<", "\\u003c"
    )


def lock(content):
    return "'sha256-" + b64encode(sha256(content.encode()).digest()).decode() + "'"


def build():
    index = (WEB / "index.html").read_text()
    css = (
        (WEB / "desk.css").read_text()
        + "\n#open,#method{display:none!important}.tools{grid-template-columns:1fr auto auto}.mast{justify-content:space-between}"
    )
    source = (WEB / "desk.js").read_text()
    adapter = """const packets=JSON.parse(document.getElementById('packets').textContent);
async function post(path,payload){
  if(path==='revoke')return {};
  const key=[payload.case,payload.day,payload.mode,+payload.merged,payload.remove].join('/');
  const sheet=packets[key];
  if(!sheet||payload.content!==undefined) throw Error('Choose a public case and edition.');
  if(path==='replay')return sheet;
  // Deliberately literal search sees only the selected, previously admitted view.
  const q=payload.query.toLowerCase();
  return {hits:sheet.evidence.filter(r=>(r.title+' '+r.passage).toLowerCase().includes(q)),replay:sheet.report.replay}
}
"""
    source = (
        source[: source.index("async function post(")]
        + adapter
        + source[source.index("function problem(") :]
    )
    source = source.replace('location.replace("/");', "location.reload();")
    source = source.replace(
        '"Top " + result.hits.length + " matches · relevance order"',
        'result.hits.length + " literal matches"',
    )
    source = source.replace(
        '"Labor market  /  June 2025"', '"Offline casebook  /  June 2025"'
    )
    source = (
        source[: source.index("function openMemo()")]
        + source[source.index('document.querySelectorAll(".close")') :]
    )
    index = index.replace('href="/"', 'href="#intro"').replace(
        "Search eligible records", "Find exact text in this edition"
    )
    index = index.replace(
        "Hindsight · Local evidence desk", "Hindsight · Offline casebook"
    )
    index = re.sub(
        r"<p>Only records eligible.*?</p>",
        "<p>This read-only edition bundles precomputed public comparisons. Each date and withdrawal uses the eligible record set for that view. Search finds literal text within that set. The full local application adds redacted imports, correction history and ranked search.</p>",
        index,
    )
    index = index.replace(
        "Reviews stay in this tab and the local process.", "Decisions stay in this tab."
    ).replace(
        "document hashes, corrections and decision", "document hashes and decision"
    )
    head = f"""<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src {lock(source)}; style-src {lock(css)}; img-src data:; base-uri 'none'; form-action 'none'"><style>{css}</style>"""
    index = (
        index[: index.index('<link rel="icon"')]
        + head
        + index[index.index("</head>") :]
    )
    icon = b64encode((WEB / "mark.svg").read_bytes()).decode()
    index = index.replace('src="/mark.svg"', f'src="data:image/svg+xml;base64,{icon}"')
    return index.replace(
        "</body>",
        f'<script type="application/json" id="packets">{views()}</script><script>{source}</script></body>',
    )


if __name__ == "__main__":
    sys.stdout.write(build())
