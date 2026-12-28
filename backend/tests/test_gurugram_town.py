"""Gurugram's pages: a draft, named in Hindi, readable in English only, with its sectors as areas and every place as a light."""

import re

import pytest

from app import area_places, locations, push, seo
from app.models import AreaPlace, EssentialNumber
from app.routers import civic, deadlines, digest, positions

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
        assert "Mana Ooru Gurugram" in seo.page_text("")[0]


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
