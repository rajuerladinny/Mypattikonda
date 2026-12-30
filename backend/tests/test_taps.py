"""Taps on our links to the trips and the festival page: totals per town and link, beside how often the page was opened."""

from datetime import timedelta

from app import locations
from app import services as svc
from app.models import Arrival, PageStat


def _taps(client, editor, town="pattikonda", days=30):
    r = client.get(f"/api/admin/taps?days={days}", headers={**editor, "X-Location": town}).json()
    return r, {x["link"]: (x["taps"], x["views"]) for x in r["links"]}


def test_taps_are_counted_by_town_and_link(client, db, editor):
    assert _taps(client, editor)[0]["since"] is None
    tap = lambda link, town="pattikonda", **h: client.post("/api/stats/tap", json={"link": link}, headers={"X-Location": town, **h}).status_code  # noqa: E731
    assert [tap("home-trips"), tap("home-trips"), tap("home-trips", "adoni"), tap("place-add-trip")] == [204] * 4
    assert tap("made-up") == 422 and tap("") == 422
    assert tap("home-trips", **{"User-Agent": "Googlebot/2.1"}) == 204  # answered, not counted
    for path in ("/", "/visit", "/visit/yaganti", "/visit/yaganti", "/visit/trips/some-trip"):
        client.post("/api/stats/view", json={"path": path}, headers={"X-Location": "pattikonda"})
    r, links = _taps(client, editor)
    assert r["since"] == str(svc.local_today())
    assert links["home-trips"] == (2, 1) and links["place-add-trip"] == (1, 2)  # places, not the list or the ready trips
    assert links["trains-trips"] == (0, 0)
    assert _taps(client, editor, "adoni")[1]["home-trips"] == (1, 0)
    assert client.get("/api/admin/taps").status_code == 401


def test_opens_from_before_the_counting_began_are_left_out(client, db, editor):
    today = svc.local_today()
    with locations.using("pattikonda"):
        db.add_all([PageStat(day=today - timedelta(days=9), path="/holidays", views=500), PageStat(day=today - timedelta(days=2), path="/holidays", views=8),
                    Arrival(day=today - timedelta(days=3), source="tap", path="holidays-trips", people=2), Arrival(day=today - timedelta(days=3), source="alert", path="/holidays", people=9)])
        db.commit()
    r, links = _taps(client, editor)
    assert r["since"] == str(today - timedelta(days=3)) and links["holidays-trips"] == (2, 8)
    assert _taps(client, editor, days=3)[1]["holidays-trips"] == (0, 8)
