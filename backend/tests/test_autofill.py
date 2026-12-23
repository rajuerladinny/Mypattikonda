"""Towns that fill themselves in: map places checked by residents, bus times reported by residents, weekly import."""

from datetime import date

import pytest
from sqlalchemy import func, select

from app import autofill, locations, osm_import
from app import services as svc
from app.models import BusDeparture, BusRoute, Category, Place


@pytest.fixture
def nets(monkeypatch):
    monkeypatch.setattr(svc.get_settings(), "trust_proxy_headers", True)


def _hdr(n: int, town: str | None = None) -> dict:
    h = {"X-Forwarded-For": f"10.0.0.{n % 2}"}  # two connections between all the phones
    if town:
        h["X-Location"] = town
    return h


def _osm_draft(db, name="Sri Lakshmi Kirana", slug="sri-lakshmi-kirana", source=None) -> Place:
    cat = db.scalar(select(Category).where(Category.slug == "kirana")) or db.scalar(select(Category).limit(1))
    p = Place(slug=slug, name_en=name, category=cat, latitude=15.40, longitude=77.52, status="draft",
              source=source or f"{osm_import.SOURCE}: https://www.openstreetmap.org/node/1")
    db.add(p)
    db.commit()
    return p


def _answer(client, pid, n, answer):
    return client.post(f"/api/help-check/{pid}", json={"device": f"phone-{n:04d}", "answer": answer}, headers=_hdr(n))


def test_three_residents_publish_a_map_place(client, db, nets):
    p = _osm_draft(db)
    got = client.get("/api/help-check?device=phone-0001").json()
    assert [x["id"] for x in got["places"]] == [p.id] and got["waiting"] == 1
    assert _answer(client, p.id, 1, "yes").json()["result"] is None
    assert _answer(client, p.id, 1, "yes").json()["result"] is None  # the same phone twice counts once
    assert client.get("/api/help-check?device=phone-0001").json()["places"] == []  # already answered
    assert _answer(client, p.id, 2, "yes").json()["result"] is None
    r = _answer(client, p.id, 3, "yes").json()
    assert r == {"result": "published", "slug": "sri-lakshmi-kirana"}
    db.refresh(p)
    assert p.status == "published" and p.verified_at == svc.local_today()
    assert client.get("/api/help-check?device=phone-0009").json()["confirmed_this_week"] == 1
    assert _answer(client, p.id, 4, "yes").status_code == 404  # decided


def test_residents_hide_a_closed_place(client, db, nets):
    p = _osm_draft(db)
    _answer(client, p.id, 1, "yes")
    for n in (2, 3, 4):
        r = _answer(client, p.id, n, "no").json()
    assert r["result"] == "hidden"
    db.refresh(p)
    assert p.status == "archived"


def test_one_connection_is_not_enough(client, db, nets):
    p = _osm_draft(db)
    for n in (2, 4, 6):  # all from the same connection
        assert _answer(client, p.id, n, "yes").json()["result"] is None
    db.refresh(p)
    assert p.status == "draft"


def test_only_map_drafts_are_offered(client, db, nets):
    mine = _osm_draft(db, "Editor's draft", "editors-draft", source="Phoned by the editor")
    assert client.get("/api/help-check?device=phone-0001").json()["places"] == []
    assert _answer(client, mine.id, 1, "yes").status_code == 404


def test_each_town_checks_its_own_places(client, db, nets):
    _osm_draft(db)
    assert client.get("/api/help-check?device=phone-0001&ooru=adoni").json()["waiting"] == 0


def _tip(client, n, dest, t, town=None):
    return client.post("/api/buses/tips", json={"device": f"phone-{n:04d}", "destination": dest, "time": t}, headers=_hdr(n, town))


def test_bus_time_added_when_three_agree(client, db, nets):
    opts = {d["key"] for d in client.get("/api/buses/tips").json()["destinations"]}
    assert {"gooty", "adoni", "kurnool"} <= opts and "pattikonda" not in opts
    assert _tip(client, 1, "gooty", "06:12").json() == {"reported": 1, "needed": 2, "added": None}
    assert _tip(client, 2, "Gooty", "06:09").json()["reported"] == 2  # rounded to 06:10 like the first
    r = _tip(client, 3, "gooty", "06:10").json()
    assert r["added"] == {"route": "pattikonda-to-gooty", "time": "06:10", "new": True}
    route = db.scalar(select(BusRoute).where(BusRoute.slug == "pattikonda-to-gooty"))
    dep = db.scalar(select(BusDeparture).where(BusDeparture.route_id == route.id, BusDeparture.note == "Reported by residents"))
    assert dep.departs.strftime("%H:%M") == "06:10"
    # A fourth report doesn't add it again.
    assert _tip(client, 4, "gooty", "06:10").json()["added"] is None
    assert db.scalar(select(func.count()).select_from(BusDeparture).where(BusDeparture.note == "Reported by residents")) == 1


def test_new_route_from_residents(client, db, nets):
    for n in (1, 2, 3):
        r = _tip(client, n, "guntakal", "07:30", town="adoni").json()
    assert r["added"]["new"] is True
    with locations.using("adoni"):
        route = db.scalar(select(BusRoute).where(BusRoute.slug == r["added"]["route"]))
        assert (route.origin, route.destination, route.operator, route.status) == ("Adoni", "Guntakal", "Reported by residents", "published")
    board = client.get("/api/buses/board?ooru=adoni").json()
    assert any(rt["destination"] == "Guntakal" for rt in board["routes"])


def test_editor_decides_a_waiting_bus_time(client, db, nets, editor):
    assert client.get("/api/admin/bus-tips").status_code == 401 and client.post("/api/admin/bus-tips", json={}).status_code == 401
    wait = lambda town="pattikonda": client.get("/api/admin/bus-tips", headers={**editor, "X-Location": town}).json()["items"]  # noqa: E731
    decide = lambda t, add, town="pattikonda": client.post("/api/admin/bus-tips", headers={**editor, "X-Location": town},  # noqa: E731
                                                           json={"destination": "gooty", "time": t, "add": add})
    _tip(client, 1, "gooty", "06:10"), _tip(client, 2, "gooty", "06:10"), _tip(client, 1, "gooty", "09:00")
    assert [(w["name_en"], w["time"], w["phones"]) for w in wait()] == [("Gooty", "06:10", 2), ("Gooty", "09:00", 1)]
    assert not any(k in w for w in wait() for k in ("voter_hash", "ip_hash"))  # how many, never who
    todo = next(t for t in client.get("/api/admin/today", headers=editor).json()["tasks"] if t["key"] == "bus-tips")
    assert todo["count"] == 2
    assert wait("adoni") == [] and decide("06:10", True, "adoni").status_code == 404
    assert decide("06:10", True).json()["added"] == {"route": "pattikonda-to-gooty", "time": "06:10", "new": True}
    dep = client.get("/api/bus-routes/pattikonda-to-gooty").json()["departures"]
    assert [(d["time"], d["note"]) for d in dep] == [("06:10", "Reported by residents")]
    assert decide("06:10", True).status_code == 404  # already decided
    assert decide("09:00", False).json() == {"added": None} and wait() == []
    assert _tip(client, 3, "gooty", "09:00").json()["reported"] == 1  # it can be reported again
    # A time already on the timetable, to five minutes, is not waiting for anyone.
    _tip(client, 4, "gooty", "06:15")
    assert [w["time"] for w in wait()] == ["09:00"]


def test_unknown_bus_place_refused(client, nets):
    assert _tip(client, 1, "Atlantis", "06:00").status_code == 422
    assert _tip(client, 1, "gooty", "25:00").status_code == 422


def test_weekly_import_runs_once_a_week(db):
    elements = [{"type": "node", "id": 99, "lat": 15.401, "lon": 77.521, "tags": {"name": "Town Pharmacy", "amenity": "pharmacy"}}]
    calls = []

    def fetch(lat, lon, radius):
        calls.append(radius)
        return elements

    assert autofill.run_town(db, date(2026, 12, 1), fetch) == 1
    assert autofill.run_town(db, date(2026, 12, 3), fetch) == 0 and len(calls) == 1  # not again within the week
    assert autofill.run_town(db, date(2026, 12, 9), fetch) == 0 and len(calls) == 2  # again a week later; nothing new
    p = db.scalar(select(Place).where(Place.name_en == "Town Pharmacy"))
    assert p.status == "draft" and p.source.startswith(osm_import.SOURCE) and calls[0] == 3000
