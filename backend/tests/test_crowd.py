"""Many visitors at once: the site shares answers and never locks up (app/crowd.py)."""
import asyncio
import time

import httpx
import pytest
from fastapi import Depends, FastAPI
from sqlalchemy import text

from app import crowd
from app.crowd import AT_ONCE, OneLine, SharedAnswers
from app.db import engine, get_db
from app.main import app as site


@pytest.fixture(autouse=True)
def _sharing(monkeypatch):
    monkeypatch.setattr(crowd, "KEEP_S", 15)


def _ask(app, *calls, **headers):
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test", timeout=60, headers=headers) as c:
            return await asyncio.gather(*[c.request(m, p, **kw) for m, p, kw in calls])
    return asyncio.run(run())


def _get(path, n=1):
    return [("GET", path, {})] * n


def test_fewer_let_in_than_there_are_connections():
    assert AT_ONCE + 5 <= engine.pool.size() + engine.pool._max_overflow


def test_a_crowd_never_locks_up():
    """Without the line these 80 wait for each other: each holds a connection and needs a worker to finish."""
    small = FastAPI()

    def signed_in(db=Depends(get_db)):  # as an editor's or owner's page: a first question, then the page itself
        db.execute(text("select 1"))
        return db

    @small.get("/x")
    def x(db=Depends(signed_in)):
        db.execute(text("select pg_sleep(0.02)"))
        return {}
    small.add_middleware(OneLine)
    start = time.monotonic()
    assert {r.status_code for r in _ask(small, *_get("/x", 80))} == {200}
    assert time.monotonic() - start < engine.pool._timeout


@pytest.fixture
def counted():
    asked = []
    small = FastAPI()

    @small.get("/api/{name:path}")
    def answer(name: str):
        asked.append(name)
        time.sleep(0.05)
        return {"n": len(asked), "long": "x" * 2000}

    @small.post("/api/{name:path}")
    def save(name: str):
        return {}
    small.add_middleware(SharedAnswers)
    small.asked = asked
    return small


def test_one_answer_for_everybody(counted):
    got = _ask(counted, *_get("/api/live", 40))
    assert len(counted.asked) == 1 and {r.json()["n"] for r in got} == {1}
    assert all(r.headers["content-encoding"] == "gzip" and r.headers["vary"] == "Accept-Encoding" for r in got)
    plain = _ask(counted, *_get("/api/live"), **{"accept-encoding": "identity"})[0]
    assert "content-encoding" not in plain.headers and plain.json()["n"] == 1 and len(counted.asked) == 1
    _ask(counted, *_get("/api/live?lang=te"))  # another address, another answer
    assert len(counted.asked) == 2


def test_something_saved_is_seen_at_once_but_a_count_is_not_a_change(counted):
    _ask(counted, *_get("/api/live"))
    _ask(counted, ("POST", "/api/stats/view", {}))
    _ask(counted, *_get("/api/live"))
    assert len(counted.asked) == 1
    _ask(counted, ("POST", "/api/notices", {}))
    assert _ask(counted, *_get("/api/live"))[0].json()["n"] == 2


@pytest.mark.parametrize("path, headers", [
    ("/api/live", {"Authorization": "Bearer x"}), ("/api/live", {"X-Owner-Key": "k"}),
    ("/api/owner/me", {}), ("/api/admin/stats", {}), ("/api/help-check?device=abcdefgh", {}), ("/api/society", {})])
def test_what_belongs_to_one_person_is_never_shared(counted, path, headers):
    _ask(counted, *_get(path, 3), **headers)
    assert len(counted.asked) == 3


def test_answers_that_are_too_much_are_not_kept(monkeypatch, counted):
    monkeypatch.setattr(crowd, "ALL_BYTES", 5000)
    for i in range(6):
        _ask(counted, *_get(f"/api/news?limit={i}"))
    top = counted.middleware_stack.app
    while not isinstance(top, SharedAnswers):
        top = top.app
    assert top.bytes <= 5000 and top.bytes == sum(a.size for _, a in top.kept.values()) and 0 < len(top.kept) < 6


def test_towns_and_low_data_pages_stay_apart(monkeypatch):
    seen = []

    async def page(scope, receive, send):
        seen.append(1)
        await send({"type": "http.response.start", "status": 200, "headers": [(b"content-type", b"text/html")]})
        await send({"type": "http.response.body", "body": str(len(seen)).encode()})
    from app.locations import LocationMiddleware
    app = LocationMiddleware(SharedAnswers(page))
    paths = ["/adoni/shops", "/gooty/shops", "/shops"]
    assert [r.text for r in _ask(app, *[c for p in paths for c in _get(p)])] == ["1", "2", "3"]
    assert _ask(app, *_get("/shops"), Cookie="low_data=1")[0].text == "4"
    assert _ask(app, *_get("/shops"))[0].text == "3"
    assert _ask(app, *_get("/admin"), *_get("/admin"))[1].text == "6"


def test_an_upload_waits_only_after_it_has_arrived_and_a_full_line_says_so():
    async def main():
        inside, arrived = asyncio.Event(), asyncio.Event()

        async def app(scope, receive, send):
            if scope["method"] == "POST":
                await receive()
            inside.set()
            await arrived.wait()
            await send({"type": "http.response.start", "status": 200, "headers": []})
        line = OneLine(app, at_once=1, wait_s=0.05)
        sent = []

        async def send(m):
            sent.append(m)
        body = asyncio.Queue()
        slow = asyncio.create_task(line({"type": "http", "method": "POST", "path": "/api/x", "headers": [(b"content-length", b"9")]}, body.get, send))
        await asyncio.sleep(0.01)
        assert line.slots._value == 1  # still arriving: holds no place
        get = {"type": "http", "method": "GET", "path": "/x", "headers": []}
        first = asyncio.create_task(line(get, None, send))
        await inside.wait()
        await line(get, None, send)
        assert sent[0]["status"] == 503 and (b"retry-after", b"30") in sent[0]["headers"]
        arrived.set()
        await first
        await body.put({"type": "http.request", "body": b"123456789", "more_body": False})
        await slow
        assert line.slots._value == 1 and line.waiting == 0
    asyncio.run(main())


def test_the_real_site_answers_a_crowd(client):
    pages = [("GET", p, {"headers": {"X-Location": t}}) for t in ("adoni", "gooty") for p in ("/api/live", "/api/categories", "/api/ads?placement=home")]
    assert {r.status_code for r in _ask(site, *pages * 10)} == {200}


def test_a_new_server_says_not_ready_until_its_first_pages_are_made(client, monkeypatch):
    from app import main

    monkeypatch.setattr(main, "_warm_until", time.monotonic() + 60)
    assert client.get("/api/health").status_code == 503
    asyncio.run(main._warm_home_pages())
    assert client.get("/api/health").status_code == 200
    monkeypatch.setattr(main, "_warm_until", time.monotonic() - 1)  # and never for longer than its limit
    assert client.get("/api/health").status_code == 200


def test_a_long_job_gives_its_place_to_others():
    """Photos waiting for each other must not keep readers out: here the only place is taken by a photo."""
    from starlette.requests import Request

    async def run():
        photo_waits, may_finish = asyncio.Event(), asyncio.Event()

        async def app(scope, receive, send):
            if scope["path"] == "/photo":
                async with crowd.outside_the_line(Request(scope)):
                    photo_waits.set()
                    await may_finish.wait()
                assert line.slots.locked()  # it has a place again for the rest
            await send({"type": "http.response.start", "status": 200, "headers": []})
            await send({"type": "http.response.body", "body": b""})

        line = OneLine(app, at_once=1, wait_s=0.5)
        seen = []

        async def ask(path):
            async def send(m):
                if m["type"] == "http.response.start":
                    seen.append((path, m["status"]))
            await line({"type": "http", "method": "GET", "path": path, "headers": []}, None, send)

        photo = asyncio.create_task(ask("/photo"))
        await photo_waits.wait()
        await ask("/read")
        may_finish.set()
        await photo
        assert seen == [("/read", 200), ("/photo", 200)] and not line.slots.locked()

    asyncio.run(run())


@pytest.mark.parametrize("path", ["/api/places", "/api/market-prices/page"])
def test_recheck_public_data_after_a_write(counted, path):
    first = _ask(counted, *_get(path))[0]
    tag = first.headers["etag"]
    assert tag.startswith('W/"') and first.headers["cache-control"] == "private, no-cache"
    headers = {"if-none-match": '"another", ' + tag[2:]}
    same = _ask(counted, *_get(path), **headers)[0]
    assert same.status_code == 304 and same.content == b"" and same.headers["etag"] == tag
    assert "content-encoding" not in same.headers and "content-length" not in same.headers
    assert same.headers["vary"] == "Accept-Encoding"
    plain = _ask(counted, *_get(path), **{"accept-encoding": "identity"})[0]
    assert plain.json() == first.json() and plain.headers["etag"] == tag
    assert _ask(counted, *_get(path + "?page=2"), **headers)[0].status_code == 200
    private = _ask(counted, *_get(path), authorization="Bearer example", **headers)[0]
    assert private.status_code == 200 and "etag" not in private.headers
    _ask(counted, ("POST", path, {}))
    changed = _ask(counted, *_get(path), **headers)[0]
    assert changed.status_code == 200 and changed.headers["etag"] != tag


@pytest.mark.parametrize("path,bucket", [("/api/places", "directory-read"), ("/api/market-prices/week", "market-read")])
def test_excessive_read_misses_do_not_block_cache_hits(client, monkeypatch, path, bucket):
    from app import ratelimit

    monkeypatch.setattr(ratelimit, "client_ip", lambda _: "test-reader")
    cached = path + "?example=one"
    assert client.get(cached).status_code == 200
    check = ratelimit.limit(bucket, 120, 60)
    for _ in range(119):
        check(None)
    assert client.get(cached).status_code == 200
    blocked = client.get(path + "?example=two")
    assert blocked.status_code == 429 and int(blocked.headers["retry-after"]) >= 1
    monkeypatch.setattr(ratelimit, "client_ip", lambda _: "other-reader")
    assert client.get(path + "?example=two").status_code == 200
