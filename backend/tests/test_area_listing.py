"""Search engines are offered the best-known areas and others well apart from them; every other area page still opens."""
import gzip
import json
import re

import pytest
from sqlalchemy import update

from app import area_places, locations
from app.models import Arrival, Location
from app.services import local_today
from tests.sitemaps import whole_sitemap
from tests.test_city import HOODI, _place
from tests.test_seo import site  # noqa: F401  (fixture)

LAT, LON = HOODI
KM = 1 / 111.32  # of latitude


@pytest.fixture
def city(db, site, tmp_path, monkeypatch):  # noqa: F811
    db.execute(update(Location).where(Location.slug == "bengaluru").values(status="published"))
    db.commit()
    locations.refresh(db)
    names = [("Hoodi", "ಹೂಡಿ", 0), ("Mahadevapura", "ಮಹದೇವಪುರ", 1), ("Belathur", "ಬೆಳತೂರು", 2.5)]  # kilometres north
    data = {"area": "bengaluru-city", "town": "bengaluru", "kind": "city", "anchor": {"name": "Bengaluru", "lat": 12.9716, "lon": 77.5946},
            "localities": [{"name": n, "name_kn": kn, "lat": LAT + km * KM, "lon": LON} for n, kn, km in names],
            "places": [_place(f"ovt-m{i}", f"Test Medicals {i}", "pharmacies", LAT + KM, LON + i * 0.0001) for i in range(120)]}
    (tmp_path / "bengaluru.json.gz").write_bytes(gzip.compress(json.dumps(data).encode()))
    monkeypatch.setattr(area_places, "CITY", tmp_path)

    def forget():
        for f in (area_places.city_files, area_places._city_meta, area_places._locality_grid):
            f.cache_clear()
        area_places._near_cache.clear()

    forget()
    area_places.sync_city(db)
    yield
    forget()


def _listed(client) -> set[str]:
    return set(re.findall(r"/bengaluru/near/([a-z-]+)", whole_sitemap(client)))


def _hidden(client, path: str) -> bool:
    r = client.get(path)
    assert r.status_code == 200, path
    return 'content="noindex, follow"' in r.text


def test_close_neighbours_open_but_are_not_offered(client, city):
    assert _listed(client) == {"hoodi", "belathur"}  # Mahadevapura is 1 km from Hoodi, a better-known area
    for lang in ("", "?lang=kn"):
        for page in ("", "/pharmacies"):
            assert _hidden(client, f"/bengaluru/near/mahadevapura{page}{lang}")
            assert not _hidden(client, f"/bengaluru/near/hoodi{page}{lang}")
    # visitors still find it in the A to Z list; "nearby areas" and the home page lead to offered pages
    assert "/bengaluru/near/mahadevapura" in client.get("/bengaluru/near").text
    here = {"X-Location": "bengaluru"}
    assert [a["slug"] for a in client.get("/api/near/mahadevapura", headers=here).json()["neighbours"]] == ["hoodi", "belathur"]
    assert {a["slug"] for a in client.get("/api/near-top", headers=here).json()["areas"]} == {"hoodi", "belathur"}


def test_a_name_people_search_for_is_offered_next_to_another(client, city, monkeypatch):
    monkeypatch.setitem(area_places.NEAR_SEARCHED, "bengaluru", ("Mahadevapura",))
    area_places._near_cache.clear()
    assert {"hoodi", "mahadevapura"} <= _listed(client)


@pytest.mark.parametrize("source, kept", [("google", True), ("whatsapp", False)])
def test_a_page_people_found_by_search_stays_offered(client, db, city, source, kept):
    with locations.using(locations.get("bengaluru")):
        db.add(Arrival(day=local_today(), source=source, path="/near/mahadevapura", people=1))
        db.commit()
    assert ("mahadevapura" in _listed(client)) is kept
    assert _hidden(client, "/bengaluru/near/mahadevapura/pharmacies") is not kept
    assert "hoodi" in _listed(client)


def test_every_searched_name_has_a_page_to_offer():
    """A misspelt name in the list would quietly protect nothing."""
    for town, names in area_places.NEAR_SEARCHED.items():
        have = {loc["name"].casefold() for loc in area_places.city_of(town)["localities"]}
        assert not [n for n in names if n.casefold() not in have], town
