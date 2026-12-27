"""Trip planner: buses that reach each stop, weather at each stop, the trip's search page and share count."""

from datetime import datetime, timezone

from app import weather
from app.models import BusRoute

from .test_seo import _jsonld, site  # noqa: F401 - the site fixture serves a small index.html
from .test_weather import _raw


def _bus(db, slug, dest, dest_te=None):
    db.add(BusRoute(slug=slug, origin="Pattikonda", destination=dest, destination_te=dest_te,
                    boarding_point="Bus station", operator="APSRTC", status="published"))
    db.commit()


def _legs(client, slug):
    return {leg["place"]["slug"]: leg for leg in client.get(f"/api/trips/{slug}").json()["stops"]}


def test_buses_that_reach_each_stop(client, db):
    _bus(db, "ptk-hyderabad-trip", "Hyderabad")  # far from every temple
    _bus(db, "ptk-gooty-trip", "Gooty", "గుత్తి")
    legs = _legs(client, "kasapuram-gooty-fort")
    kasapuram = legs["kasapuram"]["buses"]
    # The seeded Pattikonda → Guntakal bus ends about 3 km from Kasapuram (5 km by road).
    assert [b["slug"] for b in kasapuram] == ["pattikonda-to-guntakal"]
    assert 2 < kasapuram[0]["km_to_stop"] < 6 and kasapuram[0]["destination_te"] == "గుంతకల్లు"
    # A bus straight to the stop's own town comes first, with no extra distance.
    gooty = legs["gooty-fort"]["buses"]
    assert gooty[0]["km_to_stop"] is None and gooty[0]["destination"] == "Gooty"
    assert all(b["slug"] != "ptk-hyderabad-trip" for leg in legs.values() for b in leg["buses"])


def test_draft_bus_routes_are_not_suggested(client, db):
    db.query(BusRoute).filter(BusRoute.slug == "pattikonda-to-guntakal").update({"status": "draft"})
    db.commit()
    assert _legs(client, "kasapuram-day-trip")["kasapuram"]["buses"] == []


def test_weather_at_each_stop(client, monkeypatch):
    calls = []

    def fake(client=None, lat=None, lng=None):
        calls.append((lat, lng))
        return _raw(datetime.now(timezone.utc), hours=96, rain_on_day=1)

    monkeypatch.setattr(weather, "fetch_raw", fake)
    d = client.get("/api/trips/kasapuram-gooty-fort/weather").json()
    assert [s["slug"] for s in d["stops"]] == ["kasapuram", "gooty-fort"]
    assert all(1 <= len(s["days"]) <= 3 for s in d["stops"]) and "MET Norway" in d["attribution"]
    assert len(calls) == 2 and calls[0] != calls[1]
    client.get("/api/trips/kasapuram-gooty-fort/weather")
    assert len(calls) == 2  # cached for 30 minutes per spot
    assert client.get("/api/trips/no-such-trip/weather").status_code == 404


def test_weather_fails_quietly(client, monkeypatch):
    def broken(client=None, lat=None, lng=None):
        raise OSError("offline")

    monkeypatch.setattr(weather, "fetch_raw", broken)
    assert client.get("/api/trips/lepakshi-day-trip/weather").json()["stops"] == []


def test_trip_search_page_lists_stops(client, site):
    html = client.get("/visit/trips/kasapuram-gooty-fort").text
    trip = next(d for d in _jsonld(html) if d["@type"] == "TouristTrip")
    items = [x["item"] for x in trip["itinerary"]["itemListElement"]]
    assert [x["name"] for x in items][0].startswith("Kasapuram") and items[0]["geo"]["latitude"]
    assert items[0]["url"] == "https://pattikonda.example/visit/kasapuram"
    assert '<a href="/visit/kasapuram">' in html and html.index("/visit/kasapuram") < html.index("/visit/gooty-fort")


def test_trip_shares_counted(client):
    assert client.post("/api/share", json={"card": "trip"}).status_code == 204
