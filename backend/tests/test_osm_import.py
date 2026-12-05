"""Town starter from OpenStreetMap: mapped to our categories, drafts only, no duplicates, credited."""

from app import osm_import
from app.models import Place

ELEMENTS = [
    {"type": "node", "id": 1, "lat": 15.40, "lon": 77.50, "tags": {"amenity": "hospital", "name": "Area Hospital", "name:te": "ఏరియా ఆసుపత్రి", "phone": "+91 8520 252 108"}},
    {"type": "way", "id": 2, "center": {"lat": 15.401, "lon": 77.501}, "tags": {"amenity": "school", "name": "ZP High School", "addr:street": "Main Road"}},
    {"type": "node", "id": 3, "lat": 15.402, "lon": 77.502, "tags": {"shop": "mobile_phone", "name": "Sri Sai Mobiles", "phone": "call me"}},
    {"type": "node", "id": 4, "lat": 15.403, "lon": 77.503, "tags": {"shop": "bakery", "name": "Iyengar Bakery"}},
    {"type": "node", "id": 5, "lat": 15.404, "lon": 77.504, "tags": {"amenity": "bench", "name": "A bench"}},  # not ours
    {"type": "node", "id": 6, "lat": 15.405, "lon": 77.505, "tags": {"amenity": "atm"}},  # no name
    {"type": "node", "id": 7, "lat": 15.40, "lon": 77.50, "tags": {"amenity": "hospital", "name": "Area Hospital"}},  # same, twice in OSM
]


def test_plan_and_save(client, db, editor, monkeypatch):
    p = osm_import.plan(db, ELEMENTS)
    names = {a["name_en"]: a for a in p["add"]}
    assert set(names) == {"Area Hospital", "ZP High School", "Sri Sai Mobiles", "Iyengar Bakery"}
    assert names["Area Hospital"]["category"] == "hospitals" and names["Area Hospital"]["name_te"] == "ఏరియా ఆసుపత్రి"
    assert names["Area Hospital"]["phone"] == "+91 8520 252 108" and names["Sri Sai Mobiles"]["phone"] is None
    assert names["ZP High School"]["latitude"] == 15.401 and names["ZP High School"]["address"] == "Main Road"
    assert names["Iyengar Bakery"]["category"] == "other-retailers"
    assert p["skipped"] == {"already_listed": 1, "no_category": 2, "no_location": 0}

    monkeypatch.setattr(osm_import, "fetch", lambda lat, lon, radius: ELEMENTS)
    check = client.post("/api/admin/import/osm", json={"dry_run": True}, headers=editor).json()
    assert check["would_add"] == 4 and check["added"] == 0 and check["radius_km"] == 3
    assert db.query(Place).filter(Place.source.like("OpenStreetMap%")).count() == 0
    done = client.post("/api/admin/import/osm", json={"dry_run": False}, headers=editor).json()
    assert done["added"] == 4
    rows = db.query(Place).filter(Place.source.like("OpenStreetMap%")).all()
    assert {r.status for r in rows} == {"draft"}  # nothing public until an editor checks it
    assert all("openstreetmap.org/" in r.source for r in rows)
    assert client.get("/api/places/area-hospital").status_code == 404
    # Running it again adds nothing
    assert client.post("/api/admin/import/osm", json={"dry_run": False}, headers=editor).json()["added"] == 0
    assert client.post("/api/admin/import/osm", json={"dry_run": True}).status_code == 401


def test_osm_down(client, editor, monkeypatch):
    import httpx

    def boom(*a):
        raise httpx.ConnectError("no")
    monkeypatch.setattr(osm_import, "fetch", boom)
    assert client.post("/api/admin/import/osm", json={}, headers=editor).status_code == 502
