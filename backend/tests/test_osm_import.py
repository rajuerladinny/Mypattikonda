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
    assert names["Iyengar Bakery"]["category"] == "bakeries"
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


def test_neighbourhood_categories():
    cat = osm_import.category_for
    assert cat({"building": "apartments", "name": "Lake View"}) == "apartments"
    assert cat({"landuse": "residential", "name": "Sobha Meadows"}) == "apartments"
    assert cat({"landuse": "residential", "name": "Kodigehalli"}) is None  # a village or layout, not one complex
    assert cat({"shop": "hairdresser", "name": "Style Cuts"}) == "salons"
    assert cat({"shop": "motorcycle_repair", "name": "Sri Bike Works"}) == "auto-repair"
    assert cat({"shop": "greengrocer", "name": "Fresh Veg"}) == "fruit-veg-flowers"
    assert cat({"amenity": "cafe", "name": "Chai Point"}) == "cafes-juice"
    assert cat({"amenity": "place_of_worship", "name": "St Mary's"}) == "places-of-worship"
    assert cat({"leisure": "park", "name": "Lake Park"}) == "parks"
    assert cat({"healthcare": "laboratory", "name": "City Labs"}) == "diagnostic-labs"
    assert cat({"building": "yes", "name": "Some Building"}) is None
    q = osm_import.query(13.0, 77.7, 5000)
    assert '["building"~"^(apartments)$"]["name"]' in q and '["shop"]["name"]' in q


def test_pilot_import_centres_on_the_lake(client, editor, monkeypatch):
    from app.pilot import PILOT

    calls = []
    monkeypatch.setattr(osm_import, "fetch", lambda lat, lon, radius: calls.append((lat, lon, radius)) or [])
    r = client.post("/api/admin/import/osm", json={"pilot": True}, headers={**editor, "X-Location": "bengaluru"})
    assert r.status_code == 200 and calls == [(PILOT["lat"], PILOT["lng"], 5000)]
    assert client.post("/api/admin/import/osm", json={"pilot": True}, headers=editor).status_code == 422  # not Bengaluru


def test_fetch_falls_back_to_a_mirror():
    import httpx

    seen = []

    def handler(request):
        seen.append(str(request.url))
        if "overpass-api.de" in str(request.url):
            return httpx.Response(502)
        if "kumi" in str(request.url):
            return httpx.Response(200, json={"error": "rate limited"})
        return httpx.Response(200, json={"elements": [{"type": "node", "id": 1}]})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    assert osm_import.fetch(13.0, 77.7, 1000, client=client) == [{"type": "node", "id": 1}]
    assert len(seen) == 3


def test_kodigehalli_exact_radius_and_indic_branches(client, editor, monkeypatch):
    from app.pilot import PILOT

    hdr = {**editor, "X-Location": "bengaluru"}
    rows = [{"type": "node", "id": i, "lon": PILOT["lng"], "lat": PILOT["lat"] + offset,
             "tags": {"shop": "supermarket", "name": name}}
            for i, (offset, name) in enumerate([(0, "ದಿನಸಿ"), (0, "ಹಣ್ಣು"), (0.005, "ದಿನಸಿ"),
                                                 (0.0051, "ದಿನಸಿ"), (0.05, "Outside")])]
    monkeypatch.setattr(osm_import, "fetch", lambda *args: rows)
    url = "/api/admin/import/osm"
    assert client.post(url, headers=hdr, json={"pilot": True, "radius_km": 6}).status_code == 422
    data = client.post(url, headers=hdr, json={"pilot": True}).json()
    assert data["would_add"] == 3 and data["skipped"]["outside"] == 1 and data["skipped"]["already_listed"] == 1
