"""Hours, positions and Kannada names found later for places to visit (visit_checked.py)."""

import pytest
from app import hours, locations
from app.models import Place
from app.seed import _seed_timings
from app.visit_checked import HOURS, KANNADA, POINTS, from_government, seed
from app.visit_content import TIMINGS
from sqlalchemy import select


def _place(db, slug):
    return db.scalar(select(Place).where(Place.slug == slug))


def test_every_entry_is_sourced_and_reaches_every_town(db):
    found = set()
    for town in locations.everywhere():
        with locations.using(town):
            for p in db.scalars(select(Place).where(Place.slug.in_({*HOURS, *POINTS}))):
                if t := HOURS.get(p.slug):
                    assert p.opening_hours == hours.parse_spec(t["spec"]) and p.travel["timings_source"] == t["source"], p.slug
                    assert p.travel["timings_checked"] == t["checked"] and p.travel["timings_official"] is bool(t.get("official"))
                if p.slug in POINTS:
                    assert (p.latitude, p.longitude) == pytest.approx(POINTS[p.slug][:2]), p.slug
                found.add(p.slug)
    assert found == {*HOURS, *POINTS}
    for slug, t in HOURS.items():
        assert t.get("official") or from_government(t["source"]["url"]), slug
        assert TIMINGS[slug] is t and t["checked"]


def test_the_trip_planner_gets_government_hours_and_kannada_names(client):
    rows = {p["slug"]: p for p in client.get("/api/trip-places").json()}
    assert rows["gooty-fort"]["hours"] == hours.parse_spec(HOURS["gooty-fort"]["spec"])
    assert rows["mahanandi"]["hours"] == []  # still only from travel guides
    assert not [s for s in (*HOURS, *POINTS, "mahanandi") if s in rows and not rows[s]["kn"]]


def test_only_government_sites_count_as_government():
    assert from_government("https://www.incredibleindia.gov.in/en/x") and from_government("https://visakhapatnam.ap.gov.in/")
    assert not any(map(from_government, (None, "", "https://trawell.in/gov.in", "https://gov.in.example.com/", "https://notgov.in/")))


def test_the_place_page_does_not_call_government_hours_the_places_own(client):
    page = client.get("/api/places/visakha-museum", headers={"X-Location": "visakhapatnam"}).json()
    assert page["travel"]["timings_official"] is False and page["travel"]["timings_source"]["title"].startswith("Incredible India")
    assert page["hours"] and "19:00" in str(page["hours"])


@pytest.mark.parametrize("slug", ["gooty-fort", "srisailam"])
def test_old_travel_guide_hours_are_replaced_but_an_editors_are_not(db, slug):
    t = HOURS[slug]
    old = {"timings_source": {"title": "Guide", "url": t["replaces"]}, "timings_official": False}
    with locations.using(locations.get("pattikonda")):
        p = _place(db, slug)
        for spec, changes in ((t["was"], True), ("Daily 07:00-12:00", False)):
            p.opening_hours, p.travel = hours.parse_spec(spec), {**(p.travel or {}), **old}
            db.commit()
            _seed_timings(db)
            assert (p.opening_hours == hours.parse_spec(t["spec"])) is changes
            assert (p.travel["timings_source"]["url"] == t["source"]["url"]) is changes


def test_a_position_somebody_set_is_not_moved(db):
    with locations.using(locations.get("visakhapatnam")):
        beach, museum = _place(db, "yarada-beach"), _place(db, "visakha-museum")
        beach.latitude, beach.longitude = 17.6, 83.2
        museum.latitude = museum.longitude = None
        db.commit()
        seed(db)
        assert (beach.latitude, beach.longitude) == (17.6, 83.2)
        assert museum.latitude == POINTS["visakha-museum"][0]
        assert museum.source.count("location:") == 1
