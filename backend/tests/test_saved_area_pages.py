"""Area pages that have been live stay, whatever new map data says (data/places/city/near-pages.json)."""

import gzip
import importlib.util
import json
import re

import pytest
from sqlalchemy import update

from app import area_places, locations
from app.models import Location
from tests.test_city import HOODI, _place
from tests.test_seo import site, whole_sitemap  # noqa: F401

BLR = {"X-Location": "bengaluru"}
LAT, LON = HOODI
REAL = json.loads((area_places.DATA / "city" / "near-pages.json").read_text(encoding="utf-8"))


def _forget():
    for f in (area_places.city_files, area_places._city_meta, area_places._locality_grid):
        f.cache_clear()
    area_places._near_cache.clear()
    area_places._near_kept.clear()


@pytest.fixture
def city(db, site, tmp_path, monkeypatch):  # noqa: F811
    """After a map update: Azad Nagar has as many places as Valmiki Nagar, 200 m away; Old Town and its places left the map."""
    db.execute(update(Location).where(Location.slug == "bengaluru").values(status="published"))
    db.commit()
    locations.refresh(db)
    cdir = tmp_path / "city"
    cdir.mkdir()
    (cdir / "bengaluru.json.gz").write_bytes(gzip.compress(json.dumps({
        "area": "bengaluru-city", "town": "bengaluru", "kind": "city", "anchor": {"name": "Bengaluru", "lat": 12.9716, "lon": 77.5946},
        "localities": [{"name": "Azad Nagar", "name_kn": "ಆಜಾದ್ ನಗರ", "lat": LAT, "lon": LON},
                       {"name": "Valmiki Nagar", "lat": LAT + 0.0018, "lon": LON}],
        "places": [_place(f"ovt-r{i}", f"Test Darshini {i}", "restaurants", LAT, LON + i * 0.0002) for i in range(110)]}).encode()))
    monkeypatch.setattr(area_places, "CITY", cdir)
    _forget()
    area_places.sync_city(db)
    yield cdir
    _forget()


def _save(cdir):
    (cdir / "near-pages.json").write_text(json.dumps({"bengaluru": {
        "also": {"valmikinagara": "valmiki-nagar"},
        "pages": {"valmiki-nagar": ["Valmiki Nagar", "ವಾಲ್ಮೀಕಿ ನಗರ", LAT + 0.0018, LON, "restaurants"],
                  "old-town": ["Old Town", "ಹಳೆ ಊರು", LAT + 0.2, LON, "pharmacies schools"]}}}), encoding="utf-8")
    _forget()


def test_without_the_list_an_update_would_take_pages_away(city, db):
    with locations.using("bengaluru"):
        assert [p["slug"] for p in area_places.near_pages(db)] == ["azad-nagar"]


def test_a_live_page_never_goes_away(client, city, db):
    _save(city)
    with locations.using("bengaluru"):
        assert {p["slug"] for p in area_places.near_pages(db)} == {"valmiki-nagar", "old-town"}  # not taken by its neighbour
    xml = whole_sitemap(client)
    for path in ("valmiki-nagar", "valmiki-nagar/restaurants", "old-town", "old-town/pharmacies", "old-town/schools"):
        assert f"/bengaluru/near/{path}</loc>" in xml
        for lang in ("", "?lang=kn"):
            r = client.get(f"/bengaluru/near/{path}{lang}")
            assert r.status_code == 200 and "noindex" not in r.text, path + lang
    assert "ವಾಲ್ಮೀಕಿ ನಗರ" in client.get("/bengaluru/near/valmiki-nagar?lang=kn").text  # the name the new data lacks
    r = client.get("/bengaluru/near/valmikinagara/restaurants", follow_redirects=False)
    assert r.status_code == 301 and r.headers["location"] == "/bengaluru/near/valmiki-nagar/restaurants"


def test_a_page_with_no_places_left_says_so_and_leads_on(client, city):
    _save(city)
    page = client.get("/bengaluru/near/old-town/pharmacies").text
    assert "Our list has no pharmacies and medical stores within 3 km of Old Town, Bengaluru now" in page and '"ItemList"' not in page
    assert "ಈಗ ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲ" in client.get("/bengaluru/near/old-town/pharmacies?lang=kn").text
    assert "/bengaluru/near/valmiki-nagar" in client.get("/bengaluru/near/old-town").text
    assert client.get("/api/near/old-town", headers=BLR).json()["counts"] == {"pharmacies": 0, "schools": 0}


@pytest.mark.parametrize("town", sorted(REAL))
def test_every_page_on_the_real_list_stays_even_with_no_places_at_all(town, db):
    """The strongest update there could be: every place gone. A monthly refresh that would drop a page fails here."""
    _forget()
    with locations.using(town):
        pages = {p["slug"]: p for p in area_places.near_pages(db)}
    _forget()
    for slug, (_name, _local, _lat, _lon, cats) in REAL[town]["pages"].items():
        assert slug in pages, slug
        assert set(cats.split()) <= set(pages[slug]["counts"]), slug
        assert pages[slug]["name_local"], slug


def test_the_real_list_never_gets_shorter():
    """Pages live on 28 December 2026. Only ever raise these."""
    least = {"anantapur": 42, "bengaluru": 713, "kurnool": 5, "vijayawada": 63, "visakhapatnam": 84}
    assert {t: len(REAL[t]["pages"]) for t in least if len(REAL[t]["pages"]) < least[t]} == {}
    for t in REAL.values():
        for slug, (name, _local, lat, lon, cats) in t["pages"].items():
            assert re.fullmatch(r"[a-z0-9-]+", slug) and name and lat and lon
            assert set(cats.split()) <= set(area_places.NEAR_CATEGORIES)


def test_the_script_only_adds():
    spec = importlib.util.spec_from_file_location("near_pages", area_places.DATA.parents[1] / "scripts" / "near_pages.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    live = script.live_pages("<loc>https://x/t/near</loc><loc>https://x/t/near/a</loc><loc>https://x/t/near/a/schools</loc>"
                             "<loc>https://x/t/near/a/schools?lang=te</loc><loc>https://x/t/near/b</loc>")
    assert live == {"a": {"schools"}, "b": set()}
    saved = {"t": {"also": {}, "pages": {"a": ["A", "అ", 1, 2, "kirana"], "gone": ["Gone", "గ", 1, 2, "schools"]}}}
    added = script.merge(saved, "t", live, lambda s: {"map_name": "B", "name_local": "బి", "lat": 3, "lon": 4})
    assert added == ["a/schools", "b"]
    assert saved["t"]["pages"] == {"a": ["A", "అ", 1, 2, "kirana schools"], "gone": ["Gone", "గ", 1, 2, "schools"], "b": ["B", "బి", 3, 4, ""]}
    assert json.loads(script.dump(saved)) == saved
