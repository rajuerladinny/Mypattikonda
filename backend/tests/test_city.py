"""Whole-city place lists (data/places/city): loading, and /api/nearby around any point in Bengaluru."""

import gzip
import json
from datetime import date

import pytest
from sqlalchemy import func, select

from app import area_places, locations, seo
from app import services as svc
from app.models import AreaPlace, ShopPosition

BLR = {"X-Location": "bengaluru"}
HOODI = (12.9998, 77.7142)


def _place(id_, name, cat, lat, lon, list_="retail"):
    return {"id": id_, "name": name, "category": cat, "type": "shop", "area": "Hoodi", "band": 9000, "list": list_,
            "lat": lat, "lon": lon, "pos": "overture", "acc": 50}


PLACES = [
    _place("ovt-a", "Hoodi Medicals", "pharmacies", 12.9999, 77.7143),         # ~15 m from HOODI
    _place("ovt-b", "Circle Pharmacy", "pharmacies", 13.0040, 77.7142),        # ~470 m
    _place("ovt-c", "Far Away Chemist", "pharmacies", 13.0400, 77.7142),       # ~4.5 km
    _place("ovt-d", "Hoodi Darshini", "restaurants", 13.0005, 77.7150),
]


@pytest.fixture
def city(tmp_path, monkeypatch):
    def write(places):
        (tmp_path / "bengaluru.json.gz").write_bytes(gzip.compress(json.dumps({
            "area": "bengaluru-city", "town": "bengaluru", "kind": "city",
            "anchor": {"name": "Bengaluru", "lat": 12.9716, "lon": 77.5946},
            "localities": [{"name": "Hoodi", "name_kn": "ಹೂಡಿ", "lat": HOODI[0], "lon": HOODI[1]}],
            "places": places}).encode()))
        area_places.city_files.cache_clear()
        area_places._city_meta.cache_clear()
        area_places._locality_grid.cache_clear()
        area_places._near_cache.clear()
    monkeypatch.setattr(area_places, "CITY", tmp_path)
    write(PLACES)
    yield write
    area_places.city_files.cache_clear()
    area_places._city_meta.cache_clear()
    area_places._locality_grid.cache_clear()
    area_places._near_cache.clear()


def test_city_file_loads_in_bulk_updates_and_retires(db, city):
    assert area_places.sync_city(db) == ["city bengaluru-city: 4 added, 0 updated, 0 retired"]
    assert area_places.sync_city(db) == []  # unchanged file: nothing written
    city([dict(PLACES[0], name="Hoodi Medicals & General"), *PLACES[1:3]])
    assert area_places.sync_city(db) == ["city bengaluru-city: 0 added, 1 updated, 1 retired"]
    with locations.using(locations.get("bengaluru")):
        assert db.scalar(select(func.count()).select_from(AreaPlace).where(AreaPlace.active.is_(True))) == 3
    with locations.using(locations.get("pattikonda")):  # other towns see nothing
        assert db.scalar(select(func.count()).select_from(AreaPlace)) == 0


def test_nearby_is_nearest_first_from_any_point(client, db, city):
    area_places.sync_city(db)
    r = client.get("/api/nearby", params={"lat": HOODI[0], "lon": HOODI[1], "radius": 1000}, headers=BLR).json()
    assert r["covered"] and [p["name"] for p in r["places"]] == ["Hoodi Medicals", "Hoodi Darshini", "Circle Pharmacy"]
    first = r["places"][0]
    assert first["dist"] < 30 and first["band"] == 100 and first["pos"] == "overture" and not first["curated"]
    only = client.get("/api/nearby", params={"lat": HOODI[0], "lon": HOODI[1], "radius": 5000, "category": "pharmacies"},
                      headers=BLR).json()["places"]
    assert [p["id"] for p in only] == ["ovt-a", "ovt-b", "ovt-c"] and only[2]["band"] == 4500
    # Far outside the city: nothing, and the app is told so.
    out = client.get("/api/nearby", params={"lat": 8.0883, "lon": 77.5385}, headers=BLR).json()  # Kanyakumari
    assert out == {**out, "places": [], "covered": False}
    # Towns without a city list answer empty.
    assert client.get("/api/nearby", params={"lat": 15.4, "lon": 77.5}).json() == {"places": [], "covered": False}


def test_nearby_takes_several_categories_and_sums_them_up(client, db, city):
    area_places.sync_city(db)
    at = {"lat": HOODI[0], "lon": HOODI[1], "radius": 1000}
    both = client.get("/api/nearby", params={**at, "category": "pharmacies,restaurants"}, headers=BLR).json()["places"]
    assert [p["id"] for p in both] == ["ovt-a", "ovt-d", "ovt-b"]
    assert client.get("/api/nearby", params={**at, "category": "pharmacies,"}, headers=BLR).status_code == 422
    s = client.get("/api/nearby/summary", params=at, headers=BLR).json()
    assert s["covered"] and s["counts"] == {"pharmacies": 2, "restaurants": 1} and s["total"] == 3
    assert s["nearest"]["pharmacies"]["id"] == "ovt-a" and s["nearest"]["restaurants"]["id"] == "ovt-d"
    away = client.get("/api/nearby/summary", params={"lat": 8.0883, "lon": 77.5385}, headers=BLR).json()
    assert away == {"counts": {}, "nearest": {}, "total": 0, "covered": False}


def test_nearby_hides_closed_places_and_uses_saved_positions(client, db, city):
    area_places.sync_city(db)
    with locations.using(locations.get("bengaluru")):
        row = db.scalar(select(AreaPlace).where(AreaPlace.ref_id == "ovt-a"))
        row.gone_on = svc.local_today()
        db.add(ShopPosition(ref_id="ovt-b", lat=12.9999, lon=77.7142, source="editor", saved_on=svc.local_today()))
        db.commit()
    places = client.get("/api/nearby", params={"lat": HOODI[0], "lon": HOODI[1], "radius": 1000, "category": "pharmacies"},
                        headers=BLR).json()["places"]
    assert [(p["id"], p["pos"]) for p in places] == [("ovt-b", "editor")] and places[0]["dist"] < 20


def test_area_list_wins_over_the_same_place_in_the_city_list(client, db, city):
    area_places.sync(db)  # the hand-checked Kodigehalli list
    with locations.using(locations.get("bengaluru")):
        k = db.scalar(select(AreaPlace).where(AreaPlace.area == "kodigehalli", AreaPlace.lat.is_not(None),
                                              AreaPlace.check.is_(False)).order_by(AreaPlace.id))
    city([*PLACES, _place("ovt-twin", k.name, k.category, k.lat + 0.0002, k.lon)])  # ~22 m away, same name
    area_places.sync_city(db)
    places = client.get("/api/nearby", params={"lat": k.lat, "lon": k.lon, "radius": 300}, headers=BLR).json()["places"]
    twins = [p for p in places if p["name"] == k.name]
    assert [(p["id"], p["curated"]) for p in twins] == [(k.ref_id, True)]


def test_area_list_places_labelled_only_kodigehalli_get_the_nearest_neighbourhood(client, db, city):
    area_places.sync(db)
    with locations.using(locations.get("bengaluru")):
        k = db.scalar(select(AreaPlace).where(AreaPlace.area == "kodigehalli", AreaPlace.locality == "Kodigehalli",
                                              AreaPlace.lat.is_not(None), AreaPlace.check.is_(False)).order_by(AreaPlace.id))
    near = client.get("/api/nearby", params={"lat": k.lat, "lon": k.lon, "radius": 100}, headers=BLR).json()["places"]
    row = next(p for p in near if p["id"] == k.ref_id)
    # The fixture's only neighbourhood is Hoodi: within 3 km it names the place, farther away the label stays.
    from app.area_places import _metres
    assert row["area"] == ("Hoodi" if _metres(k.lat, k.lon, *HOODI) <= 3000 else "Kodigehalli")


def test_localities_list(client, city):
    r = client.get("/api/localities", headers=BLR).json()
    assert r["localities"][0] == {"name": "Hoodi", "name_kn": "ಹೂಡಿ", "lat": HOODI[0], "lon": HOODI[1], "name_local": "ಹೂಡಿ"}
    assert client.get("/api/localities").json()["localities"] == []


def test_the_real_bengaluru_file_covers_the_city():
    data = area_places.city_of("bengaluru")
    assert data and data["count"] > 40000 and "places" not in data
    names = {loc["name"] for loc in data["localities"]}
    assert {"Hoodi", "Whitefield", "Immadihalli", "KR Puram", "Indiranagar", "Marathahalli"} <= names
    places = area_places.city_files()["bengaluru-city"]["places"]
    assert all(p["lat"] is not None and p["pos"] in ("osm", "overture") for p in places)


def test_telugu_city_files_for_vijayawada_and_visakhapatnam():
    """The bundled city lists of the Andhra cities: Telugu area names, their own area, places near their centre."""
    import gzip
    import json
    import math
    from pathlib import Path

    from app import locations

    towns = {t["slug"]: t for t in locations.STARTER_LOCATIONS}
    for slug in ("vijayawada", "visakhapatnam"):
        t = towns[slug]
        assert t["second_lang"] == "te" and t["kind"] == "city" and t["status"] == "draft"
        data = json.load(gzip.open(Path(__file__).parents[2] / "data/places/city" / f"{slug}.json.gz"))
        assert data["area"] == f"{slug}-city" and data["lang"] == "te" and len(data["places"]) > 3000
        assert sum(1 for loc in data["localities"] if loc.get("name_te")) > 50
        far = max(math.dist((p["lat"], p["lon"]), (t["latitude"], t["longitude"])) for p in data["places"])
        assert far < 0.2  # within about 20 km of the centre


def test_the_six_towns_have_their_places(client, db):
    """Real map data for each, around the town's own centre, and answered by search and nearby alike."""
    import json
    import math
    from dataclasses import replace
    from pathlib import Path

    from app import city_search

    for slug, least in {"pattikonda": 40, "gooty": 60, "guntakal": 200, "adoni": 250, "anantapur": 900, "kurnool": 1200}.items():
        data = json.load(gzip.open(Path(__file__).parents[2] / "data/places/city" / f"{slug}.json.gz"))
        assert data["area"] == f"{slug}-city" and data["lang"] == "te" and len(data["places"]) >= least, slug
        c = data["anchor"]
        assert max(math.dist((p["lat"], p["lon"]), (c["lat"], c["lon"])) for p in data["places"]) < 0.13, slug
        assert {p["pos"] for p in data["places"]} == {"osm", "overture"}
        assert not any(set(";,") & set(loc.get("name_te") or "") for loc in data["localities"] if loc["name"].lower() == slug), slug
        assert client.get("/api/location", headers={"X-Location": slug}).json()["city_list"] is True
        # One pharmacy from the list, loaded: found by search and by nearby, in this town only.
        p = next(p for p in data["places"] if p["category"] == "pharmacies")
        with locations.using(replace(locations.get(slug), status="published")):
            db.add(AreaPlace(area=data["area"], ref_id=p["id"], active=True, location_id=locations.here().id, **area_places._row(p)))
            db.flush()
            assert [r["id"] for r in city_search.search(db, city_search.CityQuery(q="medical shop"))] == [p["id"]]
            assert [r["id"] for r in area_places.nearby(db, p["lat"], p["lon"], 500)] == [p["id"]]


def test_a_towns_shops_page_lists_its_map_shops(client, db):
    """The Shops page, the menus and the copy search engines read all count the town's own map list."""
    from dataclasses import replace

    knl = {"X-Location": "kurnool"}
    town = locations.get("kurnool")
    here = client.get("/api/sections").json()["shops"]
    assert client.get("/api/sections", headers=knl).json()["shops"] == 0
    with locations.using(replace(town, status="published")):
        assert "shops" in seo.empty_pages(db)
        c = (area_places.city_of("kurnool")["anchor"]["lat"], area_places.city_of("kurnool")["anchor"]["lon"])
        rows = [_place("k-1", "Sample Kirana", "kirana", c[0], c[1]), _place("k-2", "Sample Lodge", "hotels-lodges", c[0] + 0.07, c[1]),
                _place("k-3", "Sample Hospital", "hospitals", c[0], c[1]), _place("k-4", "Closed Hotel", "restaurants", c[0], c[1]),
                _place("k-5", "Hidden Hotel", "restaurants", c[0], c[1])]
        for p in rows:
            db.add(AreaPlace(area="kurnool-city", ref_id=p["id"], active=True, location_id=town.id, **area_places._row(p)))
        db.flush()
        for ref, change in (("k-4", {"gone_on": date(2026, 1, 1)}), ("k-5", {"decided": "hidden"})):
            row = db.scalar(select(AreaPlace).where(AreaPlace.ref_id == ref))
            for k, v in change.items():
                setattr(row, k, v)
        db.commit()
        assert "shops" not in seo.empty_pages(db)
        en, te = seo.build("/shops", db, "en"), seo.build("/shops", db, "te")
        assert "Sample Kirana" in en.body and "Sample Lodge" in en.body and "OpenStreetMap" in en.body and not en.noindex
        assert not any(x in en.body for x in ("Sample Hospital", "Closed Hotel", "Hidden Hotel", "Kodigehalli", "Karnataka"))
        assert "కర్నూలు: కిరాణా దుకాణాలు" in te.body
        assert next(d for d in en.jsonld if d["@type"] == "ItemList")["numberOfItems"] == 2
    assert client.get("/api/sections", headers=knl).json()["shops"] == 2
    assert client.get("/api/sections").json()["shops"] == here  # only in its own town
    # From the centre, a town's list reaches its edge (the lodge is about 8 km out).
    far = client.get("/api/nearby", params={"lat": c[0], "lon": c[1], "radius": 10000, "category": ",".join(area_places.TOWN_SECTIONS["shops"])}, headers=knl).json()
    assert [p["name"] for p in far["places"]] == ["Sample Kirana", "Sample Lodge"] and far["radius"] == 10000


def test_a_big_city_is_still_read_5_km_at_a_time(client):
    r = client.get("/api/nearby/summary", params={"lat": HOODI[0], "lon": HOODI[1], "radius": 10000}, headers=BLR)
    assert r.json()["radius"] == 5000
    with locations.using(locations.get("hyderabad")):
        assert area_places.reach(10000) == 5000
    with locations.using(locations.get("gooty")):
        assert area_places.reach(10000) == 10000


def test_doctors_schools_and_services_list_the_towns_places(client, db):
    from dataclasses import replace

    knl = {"X-Location": "kurnool"}
    town = locations.get("kurnool")
    before = client.get("/api/sections", headers=knl).json()
    with locations.using(replace(town, status="published")):
        for i, (name, cat) in enumerate([("Sample Clinic", "hospitals"), ("Sample Medicals", "pharmacies"), ("Sample School", "schools"),
                                         ("Sample Bank", "banks-atms"), ("Sample Salon", "salons"), ("Sample Park", "parks")]):
            p = _place(f"d-{i}", name, cat, 15.83, 78.04)
            db.add(AreaPlace(area="kurnool-city", ref_id=p["id"], active=True, location_id=town.id, **area_places._row(p)))
        db.commit()
        pages = {h: seo.build(f"/{h}", db, "en") for h in ("doctors", "education", "services", "shops")}
        assert not {"doctors", "education", "services"} & seo.empty_pages(db)
        assert "Sample Clinic" in pages["doctors"].body and "Sample Medicals" in pages["doctors"].body
        assert "timings are not added yet" in pages["doctors"].description and "108" in pages["doctors"].description
        assert pages["doctors"].title.startswith("Hospitals, clinics and pharmacies in Kurnool")
        assert "Sample School" in pages["education"].body and "Sample Clinic" not in pages["education"].body
        assert "Sample Bank" in pages["services"].body and "Sample Salon" in pages["services"].body
        assert not any("Sample Park" in p.body for p in pages.values())
        assert "కర్నూలు: బడులు" in seo.build("/education", db, "te").body
    after = client.get("/api/sections", headers=knl).json()
    assert {k: after[k] - before[k] for k in ("shops", "doctors", "education", "services")} == {"shops": 0, "doctors": 2, "education": 1, "services": 2}


def test_temples_and_buses_pages_list_the_towns_places_by_kind(client, db):
    from dataclasses import replace

    knl = {"X-Location": "kurnool"}
    town = locations.get("kurnool")
    before = client.get("/api/sections", headers=knl).json()
    with locations.using(replace(town, status="published")):
        for i, (name, cat, kind) in enumerate([("Sample Temple", "places-of-worship", "temple"), ("Sample Church", "places-of-worship", "church"),
                                               ("Sample Bus Station", "transport-stops", "stand"), ("Sample Junction", "transport-stops", "rail")]):
            p = _place(f"w-{i}", name, cat, 15.83, 78.04) | {"type": kind}
            db.add(AreaPlace(area="kurnool-city", ref_id=p["id"], active=True, location_id=town.id, **area_places._row(p)))
        db.commit()
        temples, buses = seo.build("/temples", db, "en"), seo.build("/buses", db, "en")
        assert not {"temples", "buses"} & seo.empty_pages(db)
        assert temples.title.startswith("Temples, churches and mosques in Kurnool")
        assert "<h2>Churches in Kurnool</h2>" in temples.body and "Sample Church" in temples.body
        assert "Darshan and prayer times are not added yet" in temples.description
        assert buses.title.startswith("Bus stands and railway stations in Kurnool") and "Bus times are not added yet" in buses.description
        assert "Sample Junction" in buses.body and '"TrainStation"' in str(buses.jsonld).replace("'", '"')
        assert "కర్నూలు: రైల్వే స్టేషన్లు" in seo.build("/buses", db, "te").body
    after = client.get("/api/sections", headers=knl).json()
    assert {k: after[k] - before[k] for k in ("temples", "bus_stops", "buses", "bus_times")} == {"temples": 2, "bus_stops": 2, "buses": 0, "bus_times": 0}


def test_petrol_post_police_and_cinemas_on_their_pages(client, db):
    from dataclasses import replace

    from app import map_claims

    knl = {"X-Location": "kurnool"}
    town = locations.get("kurnool")
    before = client.get("/api/sections", headers=knl).json()
    with locations.using(replace(town, status="published")):
        rows = {}
        for i, (name, cat, kind) in enumerate([("Sample Filling Station", "petrol-bunks", "petrol"), ("Sample Post Office", "post-offices", "post"),
                                               ("Sample Police Station", "police", "police"), ("Sample Talkies", "cinemas", "cinema")]):
            p = _place(f"v-{i}", name, cat, 15.83, 78.04) | {"type": kind}
            rows[cat] = AreaPlace(area="kurnool-city", ref_id=p["id"], active=True, location_id=town.id, **area_places._row(p))
            db.add(rows[cat])
        db.commit()
        services, cinemas = seo.build("/services", db, "en"), seo.build("/cinemas", db, "en")
        for heading, kind in (("Petrol bunks in Kurnool", "GasStation"), ("Post offices in Kurnool", "PostOffice"), ("Police stations in Kurnool", "PoliceStation")):
            assert f"<h2>{heading}</h2>" in services.body and kind in str(services.jsonld)
        assert "Sample Talkies" not in services.body
        assert cinemas.title.startswith("Cinemas in Kurnool") and "Sample Talkies" in cinemas.body and "MovieTheater" in str(cinemas.jsonld)
        assert "1 cinema on the map" in cinemas.description and "some may have closed" in cinemas.description
        assert "కర్నూలు: పోలీస్ స్టేషన్లు" in seo.build("/services", db, "te").body
        assert "cinemas" not in seo.empty_pages(db)
        assert {c: map_claims.claimable(r) for c, r in rows.items()} == {"petrol-bunks": True, "post-offices": False, "police": False, "cinemas": True}
    after = client.get("/api/sections", headers=knl).json()
    assert {k: after[k] - before[k] for k in ("services", "cinemas")} == {"services": 3, "cinemas": 1}
