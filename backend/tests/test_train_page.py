"""The Trains page: the stations to use, where the trains go, and what it says while there are none."""

from datetime import time

import pytest
from sqlalchemy import select

from app import locations, train_page
from app.models import Location, Train
from app.routers.trains import calls_text, parse_calls
from tests.test_seo import site  # noqa: F401


def _train(number, departs, to, calls="", **more):
    return Train(**{"number": number, "name": f"Sample {number}", "origin": "Start", "destination": to, "departs": departs, "days": [],
                    "calls": parse_calls(calls, departs), "source": "test", "status": "published"} | more)


def _add(db, town, *trains):
    with locations.using(town):
        db.add_all(trains)
        db.commit()


def test_later_stops_and_the_day_they_are_on():
    got = parse_calls("Hyderabad 23:55, Kazipet 02:10, Delhi 18:00+1", time(16, 40))
    assert got == [{"place": "Hyderabad", "at": "23:55", "day": 0}, {"place": "Kazipet", "at": "02:10", "day": 1}, {"place": "Delhi", "at": "18:00", "day": 1}]
    assert parse_calls(calls_text(got), time(16, 40)) == got  # editing a train keeps them
    for bad in ("Hyderabad", "Hyderabad 25:00", "Hyderabad 10:00+0"):
        with pytest.raises(ValueError):
            parse_calls(bad, time(16, 40))
    with pytest.raises(ValueError):
        parse_calls("Hyderabad 23:55", None)


def test_one_place_for_a_citys_stations():
    assert {train_page.place_key(x) for x in ("Kacheguda", "Secunderabad Jn", "Hyderabad", "Hyderabad Deccan")} == {"hyderabad"}
    assert train_page.place_key("KSR Bengaluru") == train_page.place_key("Yesvantpur Jn") == "bengaluru"
    assert train_page.place_key("Kurnool City") == "kurnool" and train_page.place_key("Tirupati Main") == "tirupati"


def test_without_trains_the_page_has_the_stations_and_promises_nothing(client, site):  # noqa: F811
    d = client.get("/api/trains/page").json()
    assert not d["own_station"] and [s["code"] for s in d["stations"]][:2] == ["GTL", "AD"]
    assert d["stations"][0]["km"] == 33 and d["stations"][0]["from_road"] == 1.9 and d["trains"] == []
    html = client.get("/trains").text
    assert "Train times are not added yet" in html and "guntakal" in html and '"train-page"' in html
    own = client.get("/api/trains/page", headers={"X-Location": "guntakal"}).json()
    assert own["own_station"] and own["station"]["code"] == "GTL" and own["station"]["km"] == 1.9
    assert client.get("/api/trains/page", headers={"X-Location": "bengaluru"}).status_code == 200


def test_a_town_without_a_station_shows_trains_near_it(client, site, db):  # noqa: F811
    _add(db, "adoni", _train("10001", time(16, 40), "Kacheguda", "Mantralayam Road 17:20, Kacheguda 23:55"), _train("10002", time(5, 0), "Mumbai", status="draft"))
    row = db.scalar(select(Location).where(Location.slug == "adoni"))
    was = row.status
    try:
        row.status = "draft"
        db.commit()
        locations.refresh(db)
        assert client.get("/api/trains/page").json()["trains"] == []  # another town's trains wait until that town is published
        row.status = "published"
        db.commit()
        locations.refresh(db)
        _shows_adoni(client)
    finally:
        row.status = was
        db.commit()
        locations.refresh(db)


def _shows_adoni(client):
    d = client.get("/api/trains/page").json()
    assert d["station"]["code"] == "AD" and [t["number"] for t in d["trains"]] == ["10001"]
    assert [(p["key"], p["trains"]) for p in d["places"]] == [("hyderabad", 1), ("mantralayam-road", 1)]
    assert d["trains"][0]["goes"][-1] == {"to": "hyderabad", "place": "Kacheguda", "at": "23:55", "day": 0}
    assert next(s for s in d["stations"] if s["code"] == "GTL")["today"] == 0
    assert client.get("/api/trains/page?station=gtl").json()["trains"] == []
    html = client.get("/trains").text
    assert "Trains near Pattikonda" in html and "16:40 · 10001 Sample 10001" in html and "Kacheguda 23:55" in html


def test_a_town_with_two_stations_keeps_their_trains_apart(client, site, db):  # noqa: F811
    _add(db, "gooty", _train("10001", time(9, 0), "Tirupati"), _train("10002", time(10, 0), "Hyderabad", station="GYF"),
         _train("10003", time(11, 0), "Hyderabad", station="GYF"))
    h = {"X-Location": "gooty"}
    d = client.get("/api/trains/page", headers=h).json()
    assert d["station"]["code"] == "GYF" and len(d["trains"]) == 2  # it opens on the one with more trains
    other = client.get("/api/trains/page?station=GY", headers=h).json()
    assert [t["number"] for t in other["trains"]] == ["10001"] and other["trains"][0]["goes"] == [{"to": "tirupati", "place": "Tirupati", "at": None, "day": None}]


def test_the_import_takes_later_stops_and_a_station(client, editor):
    lines = "10001 | Sample Express | Start | Hyderabad | 16:35 | 16:40 | daily | 3 | Kurnool 18:30, Hyderabad 23:55 | GY\n10001 | Sample Express | Start | Hyderabad | 17:00 | 17:05 | daily | | | GYF\n10001 | Again | Start | Hyderabad | 17:00 | 17:05 | daily | | | GYF"
    r = client.post("/api/admin/trains/import", headers=editor, json={"lines": lines, "source": "test timetable"}).json()
    assert r["added"] == 2 and [p["line"] for p in r["problems"]] == [3]
    t = next(x for x in client.get("/api/admin/trains", headers=editor).json() if x["station"] == "GY")
    assert t["calls"] == "Kurnool 18:30+0, Hyderabad 23:55+0"
