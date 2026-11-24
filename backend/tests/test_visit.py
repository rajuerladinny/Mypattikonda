import json
import re
from urllib.parse import parse_qs, urlparse

from app import services as svc


def test_destinations_sorted_by_distance_with_sources(client):
    r = client.get("/api/places", params={"group": "visit", "sort": "distance"}).json()
    slugs = [p["slug"] for p in r["items"]]
    assert slugs[0] == "kasapuram" and set(slugs) >= {"mantralayam", "yaganti", "mahanandi", "ahobilam", "srisailam", "jogulamba-alampur"}
    kms = [p["town_km"] for p in r["items"] if p["town_km"] is not None]
    assert kms == sorted(kms) and all(k > 0 for k in kms)
    for slug in slugs:
        d = client.get(f"/api/places/{slug}").json()
        t = d["travel"]
        assert t["deity_en"] and t["deity_te"] and t["sources"], slug
        assert d["name_te"] and d["verified"] is False  # not checked locally yet


def test_trip_legs_and_maps_link(client):
    trip = client.get("/api/trips/nandyal-temple-circuit").json()
    assert [s["place"]["slug"] for s in trip["stops"]] == ["yaganti", "mahanandi", "ahobilam"]
    assert all(s["km_from_previous"] > 0 for s in trip["stops"])
    q = parse_qs(urlparse(trip["maps_url"]).query)
    assert q["origin"] == ["Pattikonda, Andhra Pradesh"] and len(q["waypoints"][0].split("|")) == 2
    assert trip["total_km"] > sum(s["km_from_previous"] for s in trip["stops"])  # includes the way home


def test_unpublished_stop_is_skipped(client, editor):
    client.post("/api/admin/places/ahobilam/status/draft", headers=editor)
    trip = client.get("/api/trips/nandyal-temple-circuit").json()
    assert [s["place"]["slug"] for s in trip["stops"]] == ["yaganti", "mahanandi"]


def test_admin_travel_and_trips(client, editor):
    r = client.put("/api/admin/places/yaganti/travel", headers=editor, json={
        "deity_en": "Sri Uma Maheswara Swamy", "road_km": 82, "festivals": [{"name_en": "Maha Shivaratri"}],
        "sources": [{"title": "Temple notice board"}]})
    assert r.status_code == 200
    assert client.get("/api/places/yaganti").json()["travel"]["road_km"] == 82
    assert client.put("/api/admin/places/yaganti/travel", headers=editor,
                      json={"official_url": "not a url"}).status_code == 422
    body = {"slug": "test-trip", "title_en": "Test trip", "summary_en": "A test trip summary.", "stops": ["yaganti", "nope"]}
    assert client.post("/api/admin/trips", headers=editor, json=body).status_code == 422
    assert client.post("/api/admin/trips", headers=editor, json={**body, "stops": ["yaganti"]}).status_code == 201
    assert client.get("/api/trips/test-trip").status_code == 404  # draft
    client.post("/api/admin/trips/test-trip/status/published", headers=editor)
    assert client.get("/api/trips/test-trip").json()["stops"][0]["place"]["slug"] == "yaganti"


def test_visit_pages_seo(client, tmp_path, monkeypatch):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<html><head><title>x</title></head><body></body></html>")
    monkeypatch.setattr(svc.get_settings(), "frontend_dist", tmp_path)
    page = client.get("/visit/srisailam").text
    data = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', page).group(1))
    assert data["@type"] == "HinduTemple" and data["alternateName"] == "శ్రీశైలం"
    assert "Day trip to Mantralayam" in client.get("/visit/trips/mantralayam-day-trip").text
    sitemap = client.get("/sitemap.xml").text
    assert "/visit/srisailam</loc>" in sitemap and "/visit/trips/nandyal-temple-circuit</loc>" in sitemap


def test_visit_ad_placement(client, editor):
    import io
    from PIL import Image
    buf = io.BytesIO(); Image.new("RGB", (800, 200), "teal").save(buf, "PNG")
    today = svc.local_today().isoformat()
    r = client.post("/api/admin/ads", headers=editor, files={"file": ("a.png", buf.getvalue(), "image/png")}, data={
        "advertiser": "Sample Travels", "title": "Temple tours by car", "alt_text": "Travel agency banner",
        "link_url": "https://example.com", "placements": "visit", "starts_on": today, "ends_on": today})
    assert r.status_code == 201
    client.post(f"/api/admin/ads/{r.json()['id']}/status/published", headers=editor)
    assert [a["advertiser"] for a in client.get("/api/ads", params={"placement": "visit"}).json()] == ["Sample Travels"]


def test_new_nearby_temples_and_stop_without_location(client):
    nearest = [p["slug"] for p in client.get("/api/places", params={"group": "visit", "sort": "distance"}).json()["items"]]
    assert nearest[:2] == ["kasapuram", "adoni-lakshmamma-avva"] and nearest[-1] == "urukunda-eranna-swamy"
    urukunda = client.get("/api/places/urukunda-eranna-swamy").json()
    assert urukunda["town_km"] is None and urukunda["name_te"].startswith("ఉరుకుంద")
    trip = client.get("/api/trips/adoni-urukunda-mantralayam").json()
    kms = [s["km_from_previous"] for s in trip["stops"]]
    assert kms[0] > 0 and kms[1] is None and kms[2] is None  # no distance next to an unplaced stop
    assert trip["total_km"] is None
    waypoints = parse_qs(urlparse(trip["maps_url"]).query)["waypoints"][0].split("|")
    assert waypoints[1].startswith("Urukunda Eranna Swamy Temple, Urukunda")  # looked up by name
