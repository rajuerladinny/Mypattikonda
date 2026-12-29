"""The top of a town's Shops page: kinds, the nearest of each, and what a town with few shops shows instead."""

from dataclasses import replace

import pytest

from app import area_places, distances, locations, shop_page
from app.models import AreaPlace

from tests.test_seo import site  # noqa: F401

LAT, LON = 15.0, 77.0


@pytest.fixture
def town(db, monkeypatch):
    """A made-up town with its own map list; returns a function that adds places to it."""
    here = replace(locations.default(), slug="newtown", name_en="Newtown", name_te="కొత్తూరు")
    monkeypatch.setattr(area_places, "city_of", lambda slug: {"town": slug, "area": f"{slug}-city", "count": 50, "localities": [],
                                                              "anchor": {"lat": LAT, "lon": LON}} if slug == "newtown" else None)

    def add(*rows):
        for i, (name, category, metres) in enumerate(rows):
            db.add(AreaPlace(area="newtown-city", ref_id=f"nt-{category}-{i}", list="retail", name=name, category=category, type=category,
                             lat=LAT + metres / 111_195, lon=LON, pos_source="osm", locality="Newtown", band=100, active=True))
        db.commit()
    with locations.using(here):
        yield add


def test_a_town_with_few_shops_shows_them_all(db, town):
    town(("Near Store", "kirana", 200), ("Far Dhaba", "restaurants", 1500), ("Pump", "petrol-bunks", 300), ("School", "schools", 100))
    d = shop_page.data(db)
    assert [p["name"] for p in d["few"]] == ["Near Store", "Far Dhaba"]  # a petrol bunk is a kind, not a shop in the list
    assert [(k["category"], k["count"], k["places"]) for k in d["kinds"]] == [("kirana", 1, []), ("restaurants", 1, []), ("petrol-bunks", 1, [])]
    assert d["total"] == 2
    # Measured from somewhere else, the order follows.
    assert shop_page.data(db, LAT + 0.0135, LON)["few"][0]["name"] == "Far Dhaba"


def test_a_bigger_town_shows_the_nearest_of_each_kind_once_by_name(db, town):
    town(*[(f"Hotel {i}", "restaurants", 1000 + i * 100) for i in range(12)], ("Paper Mart", "kirana", 50), ("Sri Rama Kirana", "kirana", 400),
         ("SRI RAMA KIRANA", "kirana", 900), ("Balaji General Stores", "kirana", 600), ("City Provisions", "kirana", 700))
    d = shop_page.data(db)
    assert d["few"] is None and d["towns"] == []
    kirana = d["kinds"][0]
    assert (kirana["category"], kirana["count"]) == ("kirana", 5)
    assert [p["name"] for p in kirana["places"]] == ["Sri Rama Kirana", "Balaji General Stores", "City Provisions"]


def test_a_town_without_a_map_list_has_no_kinds(db):
    with locations.using(replace(locations.default(), slug="nowhere")):
        assert shop_page.data(db) == {"kinds": [], "few": None, "total": 0, "towns": []}


def test_the_title_says_only_what_the_town_has(db):
    with locations.using(locations.default()):
        assert shop_page.words([("restaurants", 3)], 3, "en")[0] == "Shops in Pattikonda: restaurants"
        assert shop_page.words([("hotels-lodges", 1), ("kirana", 2), ("bakeries", 1), ("restaurants", 9)], 13, "en")[0] == "Shops in Pattikonda: groceries, restaurants and bakeries"
        assert shop_page.words([("pet-care", 1)], 1, "en")[0] == "Shops in Pattikonda"
        assert shop_page.words([("kirana", 2)], 2, "te")[0] == "పత్తికొండ షాపులు: కిరాణా"


def test_only_published_towns_with_a_road_and_more_shops_are_named(db, monkeypatch):
    with locations.using(locations.default()):
        roads = {p["b"] if p["a"] == "pattikonda" else p["a"] for p in distances.pairs() if "pattikonda" in (p["a"], p["b"])}
        near = shop_page.towns(db, 0)
        assert {t["slug"] for t in near} <= roads
        assert [t["km"] for t in near] == sorted(t["km"] for t in near)
        assert shop_page.towns(db, 10**6) == []


def test_example_shops_are_not_listed_as_real_ones(client, site):  # noqa: F811
    text = client.get("/shops").text
    assert "Demo Kirana" not in text and "Malli Sarees" not in text
