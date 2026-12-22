"""Who may use each address of the API, read from the code itself. `python -m tests.access` rewrites access.txt.

test_permissions.py compares the two, so a new or changed address fails until someone has looked at who may use it."""

from pathlib import Path

from fastapi.routing import APIRoute

LIST = Path(__file__).with_name("access.txt")
GUARDS = {"require_admin": "admin", "shared_admin": "admin", "require_editor": "editor"}
READS = {"GET", "HEAD", "OPTIONS"}


def routes(items=None):
    from app.main import app
    for r in app.routes if items is None else items:
        if isinstance(r, APIRoute):
            yield r
        elif hasattr(r, "original_router"):  # newer FastAPI keeps an included router as one item
            yield from routes(r.original_router.routes)
        elif getattr(r, "routes", None):
            yield from routes(r.routes)


def _calls(dependant):
    for d in dependant.dependencies:
        yield getattr(d.call, "__name__", ""), getattr(d.call, "__qualname__", "")
        yield from _calls(d)


def _keys(dependant):
    yield from (h.alias for h in dependant.header_params if h.alias.startswith("x-") and h.alias.endswith("-key"))
    for d in dependant.dependencies:
        yield from _keys(d)


def level(r: APIRoute) -> str:
    """admin, editor, "key" (a private link's key), or public; public writes also say whether they are limited."""
    calls = list(_calls(r.dependant))
    names = {n for n, _ in calls}
    who = next((v for k, v in GUARDS.items() if k in names), None)
    if who:
        return who
    keys = sorted(set(_keys(r.dependant)))
    who = "key " + " or ".join(keys) if keys else "public"
    limited = any(q.startswith("limit.") for _, q in calls)
    return who if limited or not r.methods - READS else who + ", no limit"


def listing() -> str:
    rows = {f"{m} {r.path}": level(r) for r in routes() for m in sorted(r.methods - {"HEAD"})}
    # Public reads are the site itself; only the rest needs a decision.
    return "".join(f"{k}  {v}\n" for k, v in sorted(rows.items(), key=lambda x: (x[0].split()[1], x[0])) if v != "public" or not k.startswith("GET "))


if __name__ == "__main__":
    LIST.write_text(listing())
