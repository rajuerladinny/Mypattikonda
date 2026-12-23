"""M12: a city's opening check, and area names a native speaker checks on the site."""

import gzip
import json

import pytest

from app import area_places, city_check, locations
from app.models import AreaPlace
from app.services import local_today

HYD = {"X-Location": "hyderabad"}
CATS = area_places.NEAR_CATEGORIES


def _clear():
    for c in (area_places.city_files, area_places._city_meta, area_places._locality_grid):
        c.cache_clear()
    area_places._near_cache.clear()
    area_places._near_alias.clear()
    area_places._with_names.clear()
    area_places._checked_names = {}


@pytest.fixture
def city(tmp_path, monkeypatch, db):
    places = [{"id": f"ovt-{c}-{i}", "name": f"Sample {c} {i}", "category": c, "type": "x", "area": "Madhapur", "band": 500, "list": "retail",
               "lat": 17.4483 + i * 0.0002, "lon": 78.3915, "pos": "overture", "acc": 50} for c in CATS for i in range(10)]
    (tmp_path / "hyderabad.json.gz").write_bytes(gzip.compress(json.dumps({
        "area": "hyderabad-city", "town": "hyderabad", "kind": "city", "lang": "te", "release": local_today().isoformat() + ".0",
        "anchor": {"name": "Hyderabad", "lat": 17.385, "lon": 78.4867},
        "localities": [{"name": "Madhapur", "name_te": "మాదాపూర్", "lat": 17.4483, "lon": 78.3915}, {"name": "Sample Colony", "lat": 17.40, "lon": 78.45}],
        "places": places}).encode()))
    monkeypatch.setattr(area_places, "CITY", tmp_path)
    monkeypatch.setattr(city_check, "MIN_PAGES", 1)
    _clear()
    area_places.sync_city(db)
    yield
    _clear()


def _lines(client, editor):
    r = client.get("/api/admin/locations/hyderabad/check", headers=editor)
    assert r.status_code == 200, r.text
    return r.json(), {x["key"]: x["ok"] for x in r.json()["lines"]}


def test_the_check_reads_data_coverage_storage_and_language(client, editor, db, city):
    found, ok = _lines(client, editor)
    assert ok == {"loaded": True, "age": True, "pages": True, "categories": True, "room": True, "backup": False, "names": False} and not found["ok"]
    assert {x["group"] for x in found["lines"]} == {"data", "coverage", "storage", "editorial"}
    with locations.using("hyderabad"):  # places that went missing are noticed
        for p in db.query(AreaPlace).filter(AreaPlace.category == "pharmacies").limit(3):
            p.active = False
        db.commit()
    found, ok = _lines(client, editor)
    assert not ok["loaded"] and not ok["categories"]
    assert next(x for x in found["lines"] if x["key"] == "categories")["more"]
    assert client.get("/api/admin/locations/adoni/check", headers=editor).status_code == 404  # a town without a city list


def test_a_city_opens_only_after_its_check_or_when_the_admin_insists(client, editor, db, city):
    from app import ops

    r = client.post("/api/admin/locations/hyderabad/status/published", headers=editor)
    assert r.status_code == 409 and "native speaker" in r.json()["detail"] and "backup" in r.json()["detail"]
    ops.record_backup(db, "backups/sample.dump")
    client.put("/api/admin/area-names", headers={**editor, **HYD}, json={"name": "Madhapur", "name_local": "మాధాపూర్"})
    assert _lines(client, editor)[0]["ok"]
    assert client.post("/api/admin/locations/hyderabad/status/published", headers=editor).json()["status"] == "published"
    client.post("/api/admin/locations/hyderabad/status/draft", headers=editor)
    client.delete("/api/admin/area-names?name=Madhapur", headers={**editor, **HYD})
    assert client.post("/api/admin/locations/hyderabad/status/published", headers=editor).status_code == 409
    assert client.post("/api/admin/locations/hyderabad/status/published?anyway=true", headers=editor).status_code == 200


def test_a_corrected_name_shows_at_once_and_survives_a_restart(client, editor, db, city):
    h = {**editor, **HYD}
    d = client.get("/api/admin/area-names", headers=h).json()
    assert d["samples"][0]["path"] == "/near/madhapur"
    assert d["samples"][1]["path"].startswith("/near/madhapur/")
    assert [i["name"] for i in d["items"]] == ["Madhapur", "Sample Colony"] and (d["pages"], d["pages_checked"], d["lang"]) == (1, 0, "te")
    assert client.get("/api/near", headers=HYD).json()["groups"][0]["areas"][0]["name_local"] == "మాదాపూర్"
    r = client.put("/api/admin/area-names", headers=h, json={"name": "Madhapur", "name_local": "  మాధాపూర్ "})
    assert r.json()["name_local"] == "మాధాపూర్"
    area = lambda: {x["name"]: x.get("name_local") for x in client.get("/api/localities", headers=HYD).json()["localities"]}["Madhapur"]  # noqa: E731
    assert area() == "మాధాపూర్"
    assert client.get("/api/near", headers=HYD).json()["groups"][0]["areas"][0]["name_local"] == "మాధాపూర్"  # the finished list too
    first = client.get("/api/admin/area-names", headers=h).json()["items"][0]
    assert first["from_map"] == "మాదాపూర్" and first["checked_on"] == local_today().isoformat()
    _clear()
    area_places.load_names(db)  # what start-up does
    assert area() == "మాధాపూర్"
    assert client.delete("/api/admin/area-names?name=Madhapur", headers=h).status_code == 200
    assert area() == "మాదాపూర్"


def test_names_must_be_in_the_citys_language_and_from_its_list(client, editor, writer, db, city):
    h = {**editor, **HYD}
    for bad in ("Madhapur", "ಮಾಧಾಪುರ", "మాధాపూర్ <b>", "   "):
        assert client.put("/api/admin/area-names", headers=h, json={"name": "Madhapur", "name_local": bad}).status_code == 422, bad
    assert client.put("/api/admin/area-names", headers=h, json={"name": "Nowhere", "name_local": "మాధాపూర్"}).status_code == 404
    assert client.get("/api/admin/area-names", headers=HYD).status_code == 401
    assert client.get("/api/admin/area-names", headers={**writer, **HYD}).status_code == 403  # an editor of another town
    assert client.get("/api/admin/locations/hyderabad/check", headers=writer).status_code == 403
