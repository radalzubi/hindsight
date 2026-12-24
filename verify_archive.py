"""Optional one-edition BLS read. Cannot add an unverified page to the historical corpus."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
from hashlib import sha256
from http.client import HTTPSConnection, HTTPException
import json

from vault import CORPUS

HOST = "www.bls.gov"
PATHS = {name: "/news.release/archives/empsit_" + day + "2025.htm"
         for name, day in (("july", "0703"), ("august", "0801"), ("september", "0905"))}
LIMIT = 2 * 1024 * 1024


def probe(key):
    if key not in PATHS:
        raise ValueError("Choose one of the three BLS archive keys.")
    record = next(r for r in CORPUS if r.key == key)
    connection = HTTPSConnection(HOST, timeout=6)
    try:
        connection.request("GET", PATHS[key], headers={"User-Agent": "HindsightEditionCheck/1.0",
                                                       "Accept-Encoding": "identity", "Accept": "text/html"})
        reply = connection.getresponse()
        if (reply.status != 200 or reply.getheader("Content-Type", "").split(";")[0] != "text/html"
                or reply.getheader("Content-Encoding", "identity") != "identity"):
            raise ValueError("Expected a direct, uncompressed HTML edition. No redirect followed.")
        data = reply.read(LIMIT+1)
        if len(data) > LIMIT:
            raise ValueError("Edition exceeds the 2 MiB limit.")
    finally:
        connection.close()
    # The only trusted output is a comparison. Never execute, store or display fetched HTML.
    text = " ".join(data.decode("utf-8", errors="replace").split())
    observed = record.passage in text and record.locator.split(" · ")[0] in text
    return dict(key=key, observed_at=datetime.now(timezone.utc).isoformat(),
                edition_and_passage_found=observed, received_sha256=sha256(data).hexdigest(),
                changed_ledger=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--online", choices=tuple(PATHS), required=True)
    try:
        result = probe(parser.parse_args().online)
    except (ValueError, HTTPException, OSError) as err:
        parser.exit(2, f"Archive check unavailable ({type(err).__name__}). Existing ledger unchanged.\n")
    print(json.dumps(result, indent=2))
    raise SystemExit(0 if result["edition_and_passage_found"] else 1)
