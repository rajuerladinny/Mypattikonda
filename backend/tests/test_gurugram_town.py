"""Gurugram's pages: a draft, named in Hindi, readable in English only, with its sectors as areas and every place as a light."""

import re
from dataclasses import replace
from pathlib import Path

import pytest
from sqlalchemy import select

from app import area_places, city_days, locations, news_page, push, seo, town_data, town_gurugram, town_landmarks
from app.models import AreaPlace, EssentialNumber, Place, TripPlan
from app.routers import civic, deadlines, digest, pages, positions
from tests.test_seo import site  # noqa: F401

TELUGU = re.compile(r"[\u0C00-\u0CFF]|Telugu|Tomato|MeeSeva|Andhra")
HERE = {"X-Location": "gurugram"}


@pytest.fixture
def city(db):
    area_places._near_cache.clear()
    positions._lights_kept.clear()
    with locations.using("gurugram"):
        def place(n, category, lat, lon, **more):
            db.add(AreaPlace(area="gurugram-city", ref_id=f"g-{n}", name=f"Place {n}", category=category,
                             type="", list="retail", locality="Sector 14", band=0, lat=lat, lon=lon, **more))
        for n in range(120):  # around Sector 14
            place(n, "pharmacies" if n % 2 else "restaurants", 28.4720 + n / 1e5, 77.0480)
        place(900, "schools", 28.40, 77.00)
        place(901, "schools", 28.41, 77.01, check=True)  # not sure it is there: no light
        db.commit()
        yield
    area_places._near_cache.clear()
    positions._lights_kept.clear()


def test_it_is_a_draft_city_with_a_hindi_name():
    town = locations.get("gurugram")
    assert (town.status, town.kind, town.second_lang, town.name_te) == ("draft", "city", "hi", "गुरुग्राम")
    assert "gurugram" not in {t.slug for t in locations.published()}


def test_its_pages_say_nothing_about_telugu_or_andhra():
    with locations.using("gurugram"):
        for head in ("", "about", "market-prices", "education", "weather", "alerts", "news", "learn", "nipah", "towns", "directory", "near", "emergency"):
            if head in seo.PAGES:
                title, _, summary, _ = seo.page_text(head)
                assert not TELUGU.search(title + summary), head
        assert locations.pages_in() == "English"
        assert [o["key"] for o in civic.offices()] == ["cpgrams"]  # not Andhra Pradesh's portal
        assert seo.page_text("")[0] == "Gurugram (Gurgaon): shops, metro, sectors · Mana Ooru"


def test_southern_offices_festivals_and_temples_are_not_offered(client, db, monkeypatch):
    there = {"X-Location": "pattikonda"}
    office = {"sachivalayam", "meeseva-aadhaar"}
    for path, slugs in (("/api/categories", lambda d: {c["slug"] for c in d}), ("/api/directory", lambda d: {g["slug"] for g in d["groups"]})):
        assert not office & slugs(client.get(path, headers=HERE).json()), path
        assert office <= slugs(client.get(path, headers=there).json()), path
    with locations.using("gurugram"):
        for head in ("events", "trips"):
            assert not re.search("jatara|market day|Vizag", " ".join(seo.page_text(head))), head
        assert news_page.name("cinema", "en") == "Cinema news"
        assert not seo.SOUTH & set(pages.section_paths(db))
    # Once it is published, too: those pages open from a link but aren't for search engines there.
    real = locations.here
    with locations.using("gurugram"):
        live = replace(locations.here(), status="published")
        monkeypatch.setattr(locations, "here", lambda: live)
        try:
            assert all(seo.build("/" + p, db, "en").noindex for p in seo.SOUTH - {"mantralayam-route"})
            assert not seo.build("/trips", db, "en").noindex
        finally:
            monkeypatch.setattr(locations, "here", real)
    with locations.using("pattikonda"):
        assert not seo.build("/tirumala", db, "en").noindex
        assert "tirumala" in pages.section_paths(db)
        assert news_page.name("cinema", "en") == "Telugu cinema news"


def test_a_sector_has_its_page_and_numbers_stay_out_elsewhere(db, city):
    with locations.using("gurugram"):
        slugs = {p["slug"] for p in area_places.near_pages(db)}
    assert "sector-14" in slugs
    assert "gurugram" in area_places._NUMBERED and "hyderabad" not in area_places._NUMBERED


def test_every_place_is_a_light_by_kind(client, db, city):
    d = client.get("/api/city-lights", headers=HERE).json()
    assert d["total"] == 121 and {k: len(v) // 2 for k, v in d["lights"].items()} == {"food": 60, "pharmacies": 60, "schools": 1}
    assert (d["south"], d["west"]) == (28.40, 77.00) and d["lights"]["schools"] == [0, 0]
    row, flat = 0, d["lights"]["food"]  # each latitude is the step from the one before
    for i in range(0, len(flat), 2):
        row += flat[i]
        assert 28.4719 < d["south"] + row / d["step"] < 28.4733 and d["west"] + flat[i + 1] / d["step"] == pytest.approx(77.048, abs=1e-4)
    assert 100 < len(d["edge"]) < 500 and "Place" not in str(d["lights"])
    assert "OpenStreetMap" in d["credit"]


def test_a_town_whose_places_are_not_loaded_has_no_lights(client):
    positions._lights_kept.clear()
    assert client.get("/api/city-lights", headers={"X-Location": "guntakal"}).status_code == 404


def test_messages_are_in_english(db):
    from datetime import date
    town = locations.get("gurugram")
    assert push.phone_lang(push.PushSubscription(lang="te", location_id=town.id)) == "en"
    with locations.using(town):
        text = digest.build(db, date(2026, 12, 28))
        assert not re.search(r"[\u0C00-\u0CFF]", text["en"] + text["te"])
        assert deadlines.local_text(deadlines.Deadline(title_te="తెలుగు", body_te="x", state=None)) == (None, None)


def test_a_town_without_prices_yet_has_an_empty_card(client):
    r = client.get("/api/market-prices/summary", headers=HERE)
    assert r.status_code == 200 and r.json()["items"] == []
    assert client.get("/api/today", headers=HERE).status_code == 200
    assert client.get("/api/market-prices/summary?market=Nowhere", headers=HERE).status_code == 404


PLACES = [x["slug"] for x in town_landmarks.LANDMARKS["gurugram"]]


def test_its_places_have_sources_and_the_road_file_has_the_same_points(client):
    plan = city_days.of("gurugram")
    assert plan["points"] == {x["slug"]: [x["latitude"], x["longitude"]] for x in town_landmarks.LANDMARKS["gurugram"]}
    assert set(plan["from"]) == set(PLACES) and all(x["source"] and x["travel"]["sources"][0]["title"] for x in town_landmarks.LANDMARKS["gurugram"])
    shown = client.get("/api/places?group=visit&limit=60", headers=HERE).json()["items"]
    assert {p["slug"] for p in shown} == set(PLACES)
    timed = {p["slug"] for p in shown if p["open_status"]}
    assert timed == {"museo-camera", "heritage-transport-museum"}  # only what the places say themselves
    museum = client.get("/api/places/heritage-transport-museum", headers=HERE).json()["travel"]
    assert "both 10 am and 11 am" in museum["timings_note_en"] and museum["road_km"] == 36


def test_the_two_days_start_and_end_in_the_city(client, db, site):  # noqa: F811
    plan, trip = city_days.of("gurugram"), client.get("/api/trips/two-days-in-gurugram", headers=HERE).json()
    assert [s["place"]["slug"] for s in trip["stops"]] == city_days.stops(plan) and trip["day_plan"]
    for day, road in zip(plan["days"], plan["road"]):
        assert len(road["legs"]) == len(day["stops"]) + 1 and all(km > 0 and mins > 0 for km, mins in road["legs"])
        for end in (road["line"][0], road["line"][-1]):
            assert end == pytest.approx(plan["start"]["point"], abs=0.004)
    first_of_day_two = trip["stops"][4]
    assert first_of_day_two["road_km"] == plan["road"][1]["legs"][0][0] and first_of_day_two["km_from_previous"] is None
    assert trip["road_total_km"] == sum(city_days.day_km(r) for r in plan["road"]) and "on day 2 (outside)" in trip["road_en"]
    page = client.get("/gurugram/visit/trips/two-days-in-gurugram").text
    assert "Day 2: outside" in page and "Sultanpur bird sanctuary" in page and not TELUGU.search(page.split("<main")[-1].split("</main")[0])


def test_a_trip_an_editor_changed_goes_back_to_the_ordinary_page(client, db):
    with locations.using("gurugram"):
        tp = db.scalar(select(TripPlan).where(TripPlan.slug == "two-days-in-gurugram"))
        kept = list(tp.stops)
        try:
            tp.stops = kept[:3]
            db.commit()
            trip = client.get("/api/trips/two-days-in-gurugram", headers=HERE).json()
            assert not trip["day_plan"] and len(trip["stops"]) == 3
        finally:
            tp.stops = kept
            db.commit()


def test_office_numbers_wait_for_a_call_and_the_short_ones_are_shown_once(client, db):
    town_data.seed(db)
    shown = [n["number"] for n in client.get("/api/essential-numbers", headers=HERE).json()]
    assert {"112", "108", "1098", "1091", "1090", "1070"} <= set(shown) and len(shown) == len(set(shown))
    assert not [n for n in shown if n.startswith(("0124", "1800"))]
    with locations.using("gurugram"):
        drafts = db.scalars(select(EssentialNumber).where(EssentialNumber.status == "draft")).all()
        assert {n["number"] for n in town_gurugram.NUMBERS} <= {n.number for n in drafts}


def test_about_and_place_pages_are_english(client, site):  # noqa: F811
    about = client.get("/gurugram/about").text
    assert "Guru Dronacharya" in about and "1,253 sq km" in about and "gurugram.gov.in/history/" in client.get("/api/history", headers=HERE).text
    for path in ("about", "visit", *(f"visit/{s}" for s in PLACES)):
        page = client.get(f"/gurugram/{path}")
        assert page.status_code == 200 and not TELUGU.search(page.text.split("<title>")[1].split("</title>")[0]), path
    assert "from its own website" in client.get("/gurugram/visit/museo-camera").text


def test_the_home_of_lights_does_not_fetch_a_photo_it_never_shows(client, site):  # noqa: F811
    assert 'as="image"' not in client.get("/gurugram/").text
    listed = (Path(__file__).parents[2] / "frontend/src/components/lightsTowns.ts").read_text()
    assert set(re.findall(r'"([a-z-]+)"', listed)) == pages.LIGHTS


def test_a_place_the_map_import_added_first_becomes_our_page_but_an_editors_does_not(client, db):
    with locations.using("gurugram"):
        park, hub = (db.scalar(select(Place).where(Place.slug == s)) for s in ("leisure-valley-park", "cyber-hub"))
        was = {p: (p.status, p.source, p.summary) for p in (park, hub)}
        park.status, park.source, park.summary = "draft", "OpenStreetMap contributors (ODbL): https://www.openstreetmap.org/way/1", None
        hub.status = "draft"  # an editor hid it
        db.commit()
        assert not client.get("/api/trips/two-days-in-gurugram", headers=HERE).json()["day_plan"]
    town_landmarks.seed(db)
    with locations.using("gurugram"):
        db.refresh(park), db.refresh(hub)
        assert (park.status, park.source, park.summary) == was[park] and hub.status == "draft"
        hub.status = "published"
        db.commit()
    assert client.get("/api/trips/two-days-in-gurugram", headers=HERE).json()["day_plan"]
