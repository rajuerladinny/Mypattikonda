"""The suggested trips by road: each town's own title and first line (app/trip_roads.py)."""

import html
import json
import re

import pytest

from app import locations, trip_roads
from app.models import Location, TripPlan
from tests.test_seo import site  # noqa: F401


@pytest.fixture
def gooty(db):
    row = db.query(Location).filter_by(slug="gooty").one()
    was, row.status = row.status, "published"
    db.commit()
    locations.refresh(db)
    yield row
    row.status = was
    db.commit()
    locations.refresh(db)


def _title(page: str) -> str:
    return html.unescape(re.search(r"<title>(.*?)</title>", page).group(1))


def test_each_town_names_itself_and_its_road(client, site, gooty):  # noqa: F811
    here, there = client.get("/visit/trips/kasapuram-day-trip").text, client.get("/gooty/visit/trips/kasapuram-day-trip").text
    assert _title(here).startswith("Pattikonda to Kasapuram trip: about ") and " km by road" in _title(here)
    assert _title(there).startswith("Gooty to Kasapuram trip: about ")
    said = html.unescape(re.search(r'<meta name="description" content="(.*?)"', there).group(1))
    assert said.startswith("About ") and "back to Gooty" in said
    te = client.get("/gooty/visit/trips/kasapuram-day-trip?lang=te").text
    assert _title(te).startswith("గుత్తి నుండి కసాపురం యాత్ర")


def test_a_trip_leads_to_the_same_trip_from_other_towns(client, site, gooty):  # noqa: F811
    assert 'href="/gooty/visit/trips/kasapuram-day-trip"' in client.get("/visit/trips/kasapuram-day-trip").text
    page = client.get("/gooty/visit/trips/kasapuram-day-trip?lang=te").text
    assert 'href="/visit/trips/kasapuram-day-trip?lang=te"' in page
    towns = client.get("/api/trips/kasapuram-day-trip").json()["other_towns"]
    assert [t["slug"] for t in towns] == ["gooty"] and towns[0]["km"]  # published towns only


def test_a_leg_nobody_measured_keeps_the_straight_line(client, db, monkeypatch):
    monkeypatch.setattr(trip_roads, "_legs", lambda: {})
    trip = client.get("/api/trips/kasapuram-day-trip").json()
    assert trip["stops"][0]["road_km"] is None and trip["stops"][0]["km_from_previous"] and trip["total_km"]
    assert trip["page_title_en"] == "Pattikonda to Kasapuram trip" and trip["road_total_km"] is None and trip["road_en"] is None


def test_the_roads_are_longer_than_the_straight_line(client, db):
    """Measured both ways by two planners (within 5%, before rounding to 100 m); a road is never shorter, and never several times longer."""
    for slug in db.query(TripPlan.slug).filter_by(status="published", location_id=locations.default().id):
        for s in client.get(f"/api/trips/{slug[0]}").json()["stops"]:
            if s["road_km"] and s["km_from_previous"] and s["road_km"] > 3:
                assert s["km_from_previous"] * 0.97 <= s["road_km"] <= s["km_from_previous"] * 2.6, (slug[0], s["place"]["slug"])
    data = json.loads((trip_roads.Path(trip_roads.__file__).resolve().parents[2] / "data" / "trip-roads.json").read_text())
    assert all(abs(a - b) <= 0.05 * min(a, b) + 0.1 for a, b in (v["checks"] for v in data["legs"].values()))
