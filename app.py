"""Run Hindsight on loopback. Share no state or data with any other product."""
from hearing import replay
from local_server import serve
from retrieval import search


def dispatch(path: str, data: dict, session: str):
    if not session:
        raise PermissionError
    fields = {"case": str, "day": str, "mode": str, "remove": str,
              "merged": bool, "content": str, "corrections": list}
    if path == "/api/search":
        fields.update(query=str, method=str)
    elif path != "/api/replay":
        raise ValueError("Unknown operation.")
    if any(k not in fields or type(v) is not fields[k] for k, v in data.items()):
        raise ValueError("Invalid request fields.")
    params = {k: v for k, v in data.items() if k not in ("query", "method")}
    if "corrections" in params and "content" not in params:
        raise ValueError("A correction requires a memo.")
    result, records = replay(tenant=session, **params)
    if path == "/api/search":
        hits = search(records, data.get("query"), data.get("method", "edition"))
        return {"hits": [dict(key=k, score=round(v, 6)) for k, v in hits[:5]],
                "replay": result["report"]["replay"]}
    return result


if __name__ == "__main__":
    serve(8713, dispatch)
