"""A town's Buses page before it has bus times: the bus stand, roads and station come from the measured distances."""

from dataclasses import replace
from types import SimpleNamespace as P

import pytest

from app import area_answers, area_places, bus_page, distances, locations, seo

from tests.test_seo import site  # noqa: F401


def _town(slug):
    return locations.using(replace(locations.default(), slug=slug, name_en=slug.title()))


def test_every_measured_town_has_its_stand_and_a_station(db):
    for slug in ("pattikonda", "adoni", "guntakal", "gooty", "kurnool", "anantapur", "vijayawada", "visakhapatnam"):
        with _town(slug):
            d = bus_page.data(db)
            assert d["stand"]["name_te"] and d["trains"], slug
            assert [r["km"] for r in d["roads"]] == sorted(r["km"] for r in d["roads"])
            for lang in ("en", "te"):
                title, text = bus_page.words(d, lang)
                assert len(title) <= 65 and not any(w in title.lower() for w in ("timing", "next bus", "సమయ")), title
                assert ("Bus times are not added yet." if lang == "en" else "బస్సు సమయాలు ఇంకా చేర్చలేదు.") in text


def test_a_town_without_a_station_is_told_of_another_towns_never_the_nearest(db):
    with _town("pattikonda"):
        d = bus_page.data(db)
        assert [(t["town_en"], t["km"]) for t in d["trains"]] == [("Guntakal", 33)]
        assert "nearest" not in bus_page.words(d, "en")[1].lower()


@pytest.mark.parametrize(("names", "found"), [(["Sample Bus Station , New Town"], "Sample Bus Station, New Town"), (["One Bus Station", "Two Bus Station"], None), ([], None)])
def test_a_new_town_gets_its_only_bus_station_and_no_guess_among_several(db, monkeypatch, names, found):
    monkeypatch.setattr(area_places, "bus_stations", lambda db, r: [(n, 15.0, 77.0) for n in names])
    with _town("newtown"):
        d = bus_page.data(db)
        assert (d["stand"] or {}).get("name_en") == found
        assert d["roads"] == d["trains"] == []
        assert bool(bus_page.words(d, "en")) == bool(found)


def test_the_home_page_names_the_main_stand_not_an_older_one_closer_by():
    def row(name, lat, lon):
        return (0, False, P(name=name, type="stand"), lat, lon)
    old, main = row("Old Bus Stand", 15.62, 77.273), row("Main Bus Station", 15.61899, 77.2859)
    assert area_answers.bus_station([old, main], distances.town_place("adoni")) is main
    assert area_answers.bus_station([old], distances.town_place("adoni")) is old
    assert area_answers.bus_station([old, main]) is old


def test_the_page_carries_the_answer_and_links_the_roads(client, db, site):  # noqa: F811
    assert client.get("/api/buses/page").json()["stand"]["name_en"] == "Pattikonda RTC bus stand"
    html = client.get("/buses").text
    assert '"bus-page"' in html and "/distance/pattikonda-to-gooty" in html
    assert "This timetable lists buses" not in html  # until there is one
    assert "bus timings" not in seo.build("/buses", db, "en").title


def test_a_city_far_from_our_other_towns_still_says_where_its_roads_lead(db):
    with locations.using("hyderabad"):
        title, told = bus_page.words(bus_page.data(db), "en")
    assert title == "Hyderabad bus stand: distances to Kurnool, Vijayawada, Adoni"
    assert "By road: Secunderabad station 9 km, Shamshabad airport 23 km, Yadagirigutta 61 km." in told
