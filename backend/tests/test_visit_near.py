"""How far a place is from each town, what is closest to it and its trips (visit_near.py)."""

import json
import re

from app import locations, visit_near, visit_page
from app.models import Location, Place
from sqlalchemy import select, update

from tests.test_seo import site  # noqa: F401


def _place(db, slug):
    return db.scalar(select(Place).where(Place.slug == slug))


def _set_towns(db, status):
    db.execute(update(Location).where(Location.slug.in_(["guntakal", "gooty", "adoni"])).values(status=status))
    db.commit()
    locations.refresh(db)


def test_the_way_from_each_published_town_with_its_own_page_first(client, db, site):  # noqa: F811
    assert [t["slug"] for t in visit_near.towns(_place(db, "kasapuram"))] == ["pattikonda"]  # drafts are never named
    _set_towns(db, "published")
    try:
        d = client.get("/api/visit/places/kasapuram").json()
        assert [(t["slug"], t["km"]) for t in d["towns"]] == [("pattikonda", 28), ("guntakal", 5), ("gooty", 34), ("adoni", 64)]
        by = {t["slug"]: t for t in d["towns"]}
        assert by["gooty"]["page"] == "gooty-to-kasapuram" and by["gooty"]["name_te"] == "గుత్తి"
        assert all(("page" in t) != ("route" in t) for t in d["towns"])
        line = visit_page.distance_line(_place(db, "kasapuram"), "en")
        assert line == "About 28 km by road from Pattikonda, 5 km from Guntakal and 34 km from Gooty."
        page = client.get("/visit/kasapuram").text
        assert "5 km from Guntakal" in re.search(r'<meta name="description" content="([^"]*)"', page).group(1)
        assert "Gooty: 34 km by road" in page
    finally:
        _set_towns(db, "draft")


def test_closest_places_say_whether_it_is_by_road(client, db, site):  # noqa: F811
    d = client.get("/api/visit/places/mantralayam").json()
    assert len(d["near"]) == 3 and [n["km"] for n in d["near"]] == sorted(n["km"] for n in d["near"])
    assert all(n["road_km"] in (None, n["km"]) for n in d["near"]) and "mantralayam" not in [n["slug"] for n in d["near"]]
    assert any(r["page"] == "mantralayam-to-jogulamba" for r in d["roads"])  # a distance people look for, not from a town
    assert {t["slug"] for t in d["trips"]} >= {"mantralayam-day-trip", "mantralayam-alampur"}


def test_a_place_without_a_location_or_an_unknown_one(client, db, site):  # noqa: F811
    d = client.get("/api/visit/places/urukunda-eranna-swamy").json()
    assert d["near"] == [] and d["trips"]
    assert client.get("/api/visit/places/no-such-place").status_code == 404


def test_the_page_brings_its_answers_along(client, db, site):  # noqa: F811
    page = client.get("/visit/kasapuram").text
    found = dict((json.dumps(k), v) for k, v in json.loads(re.search(r'id="page-data">(.*?)</script>', page, re.S).group(1))["data"])
    assert found['["place", "kasapuram"]']["name_en"].startswith("Kasapuram")
    assert found['["visit-place", "kasapuram"]']["near"]
