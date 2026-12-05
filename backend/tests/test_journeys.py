"""The journey planner's network: buses and trains from every published town (wasm/journey plans on the phone)."""

from datetime import time

import pytest

from app import locations
from app.models import BusDeparture, BusRoute, Location, Train

from .test_seo import site  # noqa: F401 - serves a small index.html

SRC = "Indian Railways timetable (NTES), checked 4 Dec 2026"


@pytest.fixture
def gooty_live(db):
    db.query(Location).filter(Location.slug == "gooty").update({"status": "published"})
    db.commit()
    locations.refresh(db)
    yield
    db.query(Location).filter(Location.slug == "gooty").update({"status": "draft"})
    db.commit()
    locations.refresh(db)


def _route(db, slug, dest, minutes=None, departs=(time(6, 0),), days=None, status="published"):
    r = BusRoute(slug=slug, origin="Pattikonda", destination=dest, boarding_point="Bus station", operator="APSRTC",
                 travel_minutes=minutes, status=status)
    r.departures = [BusDeparture(departs=d, bus_type="exp", days=days or []) for d in departs]
    db.add(r)
    db.commit()
    return r


def _net(client):
    r = client.get("/api/journeys/network")
    assert r.status_code == 200 and "max-age" in r.headers["cache-control"]
    return r.json()


def _legs(net, frm, to):
    return [leg for leg in net["legs"] if leg["from"] == frm and leg["to"] == to]


def test_bus_legs_use_travel_time_or_an_estimate(client, db):
    _route(db, "ptk-kurnool-journey", "Kurnool", minutes=95, departs=(time(6, 0), time(9, 30)), days=[0, 2])
    _route(db, "ptk-gooty-journey", "Gooty")  # no travel time: estimated from the distance
    _route(db, "ptk-nowhere-journey", "Somewhere Unknown")  # no time and no place on the map: left out
    _route(db, "ptk-adoni-draft", "Adoni", minutes=60, status="draft")
    net = _net(client)
    assert net["home"] == "pattikonda"
    kurnool = _legs(net, "pattikonda", "kurnool")
    assert sorted((leg["depart"], leg["minutes"], leg["days"]) for leg in kurnool) == [(360, 95, 0b101), (570, 95, 0b101)]
    assert not kurnool[0]["estimated"] and kurnool[0]["mode"] == "b" and kurnool[0]["ref"].endswith("/buses/ptk-kurnool-journey")
    gooty = _legs(net, "pattikonda", "gooty")
    assert gooty and gooty[0]["estimated"] and 30 <= gooty[0]["minutes"] <= 90 and gooty[0]["minutes"] % 5 == 0
    assert not _legs(net, "pattikonda", "somewhere-unknown") and not _legs(net, "pattikonda", "adoni")
    ids = {p["id"] for p in net["places"]}
    assert {"pattikonda", "kurnool", "gooty"} <= ids and "somewhere-unknown" not in ids


def test_trains_link_towns_by_number(client, db, gooty_live):
    db.add(Train(number="17603", name="Kacheguda Express", origin="Kacheguda", destination="Yelahanka",
                 arrives=time(5, 10), departs=time(5, 15), days=[], source=SRC, status="published"))
    db.commit()
    with locations.using("gooty"):
        db.add(Train(number="17603", name="Kacheguda Express", origin="Kacheguda", destination="Yelahanka",
                     arrives=time(6, 40), departs=time(6, 42), days=[], source=SRC, status="published"))
        db.commit()
    net = _net(client)
    there = _legs(net, "pattikonda", "gooty")
    trains = [leg for leg in there if leg["mode"] == "t"]
    assert [(leg["depart"], leg["minutes"]) for leg in trains] == [(315, 85)]
    # Not the other way round: Gooty to Pattikonda would take 22.5 hours on the same train.
    assert not [leg for leg in _legs(net, "gooty", "pattikonda") if leg["mode"] == "t"]


def test_draft_towns_stay_out(client, db):
    with locations.using("gooty"):
        db.add(BusRoute(slug="gooty-anantapur", origin="Gooty", destination="Anantapur", boarding_point="Bus stand",
                        operator="APSRTC", travel_minutes=60, status="published",
                        departures=[BusDeparture(departs=time(7, 0), bus_type="exp", days=[])]))
        db.commit()
    assert not _legs(_net(client), "gooty", "anantapur")


def test_journey_page_is_a_known_page(client, site):  # noqa: F811
    r = client.get("/journey")
    assert r.status_code == 200 and "Plan a journey" in r.text
    assert client.get("/help-check").status_code == 200
