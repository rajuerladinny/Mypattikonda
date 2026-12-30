"""Well-known areas with a page of their own, and usual spellings (data/places/city/known-areas.json)."""

import gzip
import json
import re

import pytest
from sqlalchemy import update

from app import area_places, city_check, locations
from app.models import Location
from tests.test_city import HOODI, _place
from tests.test_seo import site, whole_sitemap  # noqa: F401

BLR = {"X-Location": "bengaluru"}


@pytest.fixture
def city(db, site, tmp_path, monkeypatch):  # noqa: F811
    """Hoodi has a page; Big Hoodi, 200 m on, and Nameless, with no Kannada name, would get none by the ordinary rules."""
    db.execute(update(Location).where(Location.slug == "bengaluru").values(status="published"))
    db.commit()
    locations.refresh(db)
    lat, lon = HOODI
    cdir = tmp_path / "city"
    cdir.mkdir()
    (cdir / "bengaluru.json.gz").write_bytes(gzip.compress(json.dumps({
        "area": "bengaluru-city", "town": "bengaluru", "kind": "city", "anchor": {"name": "Bengaluru", "lat": 12.9716, "lon": 77.5946},
        "localities": [{"name": "Hoodi", "name_kn": "ಹೂಡಿ", "lat": lat, "lon": lon},
                       {"name": "Big Hoody", "name_kn": "ದೊಡ್ಡ ಹೂಡಿ", "lat": lat + 0.0018, "lon": lon},
                       {"name": "Nameless", "lat": lat, "lon": lon + 0.008}],
        "places": [_place(f"ovt-r{i}", f"Test Darshini {i}", "restaurants", lat, lon + i * 0.0002) for i in range(110)]}).encode()))
    (cdir / "known-areas.json").write_text(json.dumps({"bengaluru": {
        "areas": [{"map": "Big Hoody", "name": "Big Hoodi", "also": ["Greater Hoodi"]},
                  {"map": "Nameless", "name": "Nameless", "local": "ಹೆಸರು"},
                  {"map": "Test Circle", "name": "Test Circle", "local": "ವೃತ್ತ", "lat": lat - 0.004, "lon": lon},
                  {"map": "Gone From The Map", "name": "Gone", "local": "ಇಲ್ಲ"}],
        "spelling": {"Hoodi": "Hoodhi"}}}), encoding="utf-8")
    monkeypatch.setattr(area_places, "CITY", cdir)
    caches = (area_places.city_files, area_places._city_meta, area_places._locality_grid)
    for f in caches:
        f.cache_clear()
    area_places._near_cache.clear()
    area_places.sync_city(db)
    yield
    for f in caches:
        f.cache_clear()
    area_places._near_cache.clear()


def test_known_areas_get_a_page_and_nobody_loses_one(client, city, db):
    with locations.using("bengaluru"):
        pages = {p["slug"]: p for p in area_places.near_pages(db)}
        assert set(pages) == {"hoodi", "big-hoodi", "nameless", "test-circle"}
        assert pages["nameless"]["name_local"] == "ಹೆಸರು"
        assert {i["name"]: i["page"] for i in city_check.names(db)["items"]} == {  # Admin still knows them by the map's names
            "Hoodi": "hoodi", "Big Hoody": "big-hoodi", "Nameless": "nameless", "Test Circle": "test-circle"}
    xml = whole_sitemap(client)
    assert "/bengaluru/near/big-hoodi/restaurants" in xml and "/near/big-hoody" not in xml
    page = client.get("/bengaluru/near/big-hoodi/restaurants").text
    assert re.search(r"<title>[^<]*near Big Hoodi, Bengaluru", page)
    kn = client.get("/bengaluru/near/big-hoodi/restaurants?lang=kn").text
    assert re.search(r"<title>[^<]*ದೊಡ್ಡ ಹೂಡಿ", kn)
    assert "Big Hoodi" in client.get("/bengaluru/near/hoodi").text  # its neighbour leads to it


def test_the_usual_spelling_is_shown_and_no_address_changes(client, city):
    page = client.get("/bengaluru/near/hoodi")
    assert page.status_code == 200 and "near Hoodhi, Bengaluru" in page.text
    assert client.get("/api/near/hoodi", headers=BLR).json()["name"] == "Hoodhi"
    for other, to in (("hoodhi", "hoodi"), ("big-hoody", "big-hoodi"), ("greater-hoodi", "big-hoodi")):
        r = client.get(f"/bengaluru/near/{other}/restaurants?lang=kn", follow_redirects=False)
        assert r.status_code == 301 and r.headers["location"] == f"/bengaluru/near/{to}/restaurants?lang=kn"


def test_the_real_list_names_areas_that_are_in_the_map_data():
    known = json.loads((area_places.DATA / "city" / "known-areas.json").read_text(encoding="utf-8"))
    script = {"te": r"[\u0c00-\u0c7f]", "kn": r"[\u0c80-\u0cff]"}
    count = 0
    for data in area_places._city_meta():
        want = known.get(data["town"])
        if not want:
            continue
        names = {loc["name"]: loc for loc in data["localities"]}
        for a in want["areas"]:
            loc = names[a["map"]]
            assert loc["page_name"] == a["name"] and re.search(script[data.get("lang") or "kn"], loc["name_local"]), a
            assert "lat" not in a or a["source"].startswith("OpenStreetMap")
            count += 1
        assert all(n in names for n in want["spelling"])
    assert count == 29


def test_an_area_page_carries_its_own_answer(client, city):
    """So search engines, and slow phones, need not ask a busy server again to see the page."""
    for path in ("hoodi", "hoodi/restaurants", "big-hoodi?lang=kn"):
        html = client.get(f"/bengaluru/near/{path}").text
        slug = re.split(r"[/?]", path)[0]
        [text] = re.findall(r'<script type="application/json" id="page-data">(.*?)</script>', html)
        data = {json.dumps(k): v for k, v in json.loads(text)["data"]}
        assert data[json.dumps(["near", slug])] == client.get(f"/api/near/{slug}", headers=BLR).json()
    assert '["near",' not in client.get("/bengaluru/near").text
    assert client.get("/bengaluru/near/no-such-area").status_code == 404
