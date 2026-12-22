"""Heavy area pages take turns, so a burst of them never stops the rest of the site (app/busy.py)."""

import asyncio

from sqlalchemy import event

from app import area_places, locations
from app.busy import HEAVY, BusyGate
from app.db import engine
from app.models import ShopPosition
from app import services as svc
from tests.test_city import HOODI, city  # noqa: F401  (fixture)


def _call(gate, path):
    async def run():
        sent = []

        async def send(message):
            sent.append(message)
        await gate({"type": "http", "path": path, "headers": []}, None, send)
        return sent[0]["status"]
    return run()


def _app(state, hold):
    async def app(scope, receive, send):
        state["now"] = state.get("now", 0) + 1
        state["most"] = max(state.get("most", 0), state["now"])
        try:
            await hold()
        finally:
            state["now"] -= 1
        await send({"type": "http.response.start", "status": 200, "headers": []})
    return app


def test_heavy_pages_take_turns_and_others_go_straight_through():
    async def main():
        state, door = {}, asyncio.Event()
        gate = BusyGate(_app(state, door.wait), at_once=2, wait_s=5)
        heavy = [asyncio.create_task(_call(gate, f"/near/area-{i}")) for i in range(6)]
        await asyncio.sleep(0.05)
        assert state["now"] == 2 and gate.waiting == 4
        light = asyncio.create_task(_call(gate, "/api/health"))
        await asyncio.sleep(0.05)
        assert state["now"] == 3  # the health check doesn't queue
        door.set()
        assert await asyncio.gather(*heavy, light) == [200] * 7
        assert gate.waiting == 0 and gate.slots._value == 2
    asyncio.run(main())


def test_waiting_too_long_or_too_many_waiting_says_busy():
    async def main():
        door = asyncio.Event()
        gate = BusyGate(_app({}, door.wait), at_once=1, wait_s=0.05, max_waiting=1)
        first = asyncio.create_task(_call(gate, "/near/a"))
        await asyncio.sleep(0.01)
        second = asyncio.create_task(_call(gate, "/near/b"))
        await asyncio.sleep(0.01)
        assert await _call(gate, "/near/c") == 503  # the queue is full
        assert await second == 503  # waited too long
        door.set()
        assert await first == 200
        assert await _call(gate, "/near/d") == 200
    asyncio.run(main())


def test_a_failing_page_gives_its_turn_back():
    async def main():
        async def broken(scope, receive, send):
            raise RuntimeError
        gate = BusyGate(broken, at_once=1)
        for _ in range(3):
            try:
                await _call(gate, "/near/a")
            except RuntimeError:
                pass
        assert gate.slots._value == 1
    asyncio.run(main())


def test_which_addresses_are_heavy():
    for path in ("/near/hoodi", "/near/hoodi/pharmacies", "/api/near/hoodi", "/api/nearby", "/api/nearby/summary"):
        assert HEAVY.match(path), path
    for path in ("/", "/near", "/api/near", "/api/health", "/updates", "/api/area-updates"):
        assert not HEAVY.match(path), path


def test_area_page_reads_the_places_once_and_not_again_on_a_repeat(db, city, monkeypatch):  # noqa: F811
    monkeypatch.setattr(area_places, "NEAR_MIN_TOTAL", 1)
    monkeypatch.setattr(area_places, "NEAR_MIN_CATEGORY", 1)
    area_places.sync_city(db)
    reads = []

    def count(conn, cursor, statement, *_):
        if "area_places" in statement:
            reads.append(statement)
    with locations.using(locations.get("bengaluru")):
        page = area_places.near_page(db, "hoodi")
        event.listen(engine, "before_cursor_execute", count)
        try:
            detail = area_places.near_detail(db, page)
            assert len(reads) == 2
            assert area_places.near_detail(db, page) is detail
            assert area_places.nearby_summary(db, *HOODI, area_places.NEAR_RADIUS_M) is detail["summary"]
            assert len(reads) == 2
        finally:
            event.remove(engine, "before_cursor_execute", count)
        assert detail["summary"]["counts"] == {"pharmacies": 2, "restaurants": 1}
        assert detail["first"]["pharmacies"] == area_places.nearby(db, *HOODI, area_places.NEAR_RADIUS_M, "pharmacies", 5)
        # A place whose saved pin is inside the circle joins the list, though its file position is far away;
        # a new page list drops what was kept.
        db.add(ShopPosition(ref_id="ovt-c", lat=HOODI[0], lon=HOODI[1], source="editor", saved_on=svc.local_today()))
        db.commit()
        area_places._near_cache.clear()
        page = area_places.near_page(db, "hoodi")
        first = area_places.near_detail(db, page)["first"]["pharmacies"]
        assert [p["id"] for p in first] == ["ovt-c", "ovt-a", "ovt-b"] and first[0]["pos"] == "editor"


def test_the_list_of_areas_is_built_once_and_the_old_one_serves_meanwhile(db, city, monkeypatch):  # noqa: F811
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event

    from app.db import SessionLocal

    door, started, builds = Event(), Event(), []

    def build(_db, town):
        builds.append(town)
        started.set()
        door.wait(5)
        area_places._near_cache[town] = (area_places_time(), ["new"])
        return ["new"]

    def area_places_time():
        import time
        return time.monotonic()

    def ask():
        with locations.using("bengaluru"), SessionLocal() as own:
            return area_places.near_pages(own)
    monkeypatch.setattr(area_places, "_build_near_pages", build)
    with ThreadPoolExecutor(4) as pool:
        waiting = [pool.submit(ask) for _ in range(4)]  # no list yet: all wait for the one being built
        assert started.wait(5)
        door.set()
        assert [f.result(5) for f in waiting] == [["new"]] * 4 and builds == ["bengaluru"]
        area_places._near_cache["bengaluru"] = (area_places_time() - area_places.NEAR_CACHE_S - 1, ["old"])
        door.clear()
        started.clear()
        slow = pool.submit(ask)
        assert started.wait(5)
        assert ask() == ["old"]  # nobody waits for the refresh
        door.set()
        assert slow.result(5) == ["new"] and ask() == ["new"] and len(builds) == 2


def test_warming_covers_published_cities_only(db, city, monkeypatch):  # noqa: F811
    from sqlalchemy import update

    from app.models import Location

    built = []
    monkeypatch.setattr(area_places, "near_pages", lambda _db: built.append(locations.here().slug))
    for status, want in (("draft", []), ("published", ["bengaluru"])):
        db.execute(update(Location).where(Location.slug == "bengaluru").values(status=status))
        db.commit()
        locations.refresh()
        built.clear()
        area_places.warm_near_pages()
        assert built == want
