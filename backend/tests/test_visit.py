import json
import re
from urllib.parse import parse_qs, urlparse

from app import services as svc
from tests.sitemaps import whole_sitemap


def test_destinations_sorted_by_distance_with_sources(client):
    r = client.get("/api/places", params={"group": "visit", "sort": "distance"}).json()
    slugs = [p["slug"] for p in r["items"]]
    assert slugs[0] == "kasapuram" and set(slugs) >= {"mantralayam", "yaganti", "mahanandi", "ahobilam", "srisailam", "jogulamba-alampur"}
    kms = [p["town_km"] for p in r["items"] if p["town_km"] is not None]
    assert kms == sorted(kms) and all(k > 0 for k in kms)
    for slug in slugs:
        d = client.get(f"/api/places/{slug}").json()
        t = d["travel"]
        assert t["sources"], slug
        if d["category"]["slug"] == "temples":
            assert t["deity_en"] and t["deity_te"], slug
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
    sitemap = whole_sitemap(client)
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
    assert nearest[:3] == ["kasapuram", "gooty-fort", "adoni-lakshmamma-avva"] and nearest[-1] == "urukunda-eranna-swamy"
    urukunda = client.get("/api/places/urukunda-eranna-swamy").json()
    assert urukunda["town_km"] is None and urukunda["name_te"].startswith("ఉరుకుంద")
    trip = client.get("/api/trips/adoni-urukunda-mantralayam").json()
    kms = [s["km_from_previous"] for s in trip["stops"]]
    assert kms[0] > 0 and kms[1] is None and kms[2] is None  # no distance next to an unplaced stop
    assert trip["total_km"] is None
    waypoints = parse_qs(urlparse(trip["maps_url"]).query)["waypoints"][0].split("|")
    assert waypoints[1].startswith("Urukunda Eranna Swamy Temple, Urukunda")  # looked up by name


def test_gooty_fort_and_trip(client):
    fort = client.get("/api/places/gooty-fort").json()
    assert fort["category"]["slug"] == "forts-heritage" and fort["name_te"] == "గుత్తి కోట"
    assert 25 < fort["town_km"] < 45 and any("Munro" in h for h in fort["travel"]["highlights_en"])
    trip = client.get("/api/trips/kasapuram-gooty-fort").json()
    assert [s["place"]["slug"] for s in trip["stops"]] == ["kasapuram", "gooty-fort"]


def test_munro_history_entry(client):
    timeline = client.get("/api/history").json()["timeline"]
    munro = next(e for e in timeline if e["period_label"] == "6 July 1827")
    assert munro["confidence"] == "reported" and munro["sources"]
    labels = [e["period_label"] for e in timeline]
    assert labels.index("Until 1858") < labels.index("6 July 1827") < labels.index("1908")


def test_town_temples_are_drafts_until_checked(client, editor):
    assert client.get("/api/places", params={"category": "pattikonda-temples"}).json()["total"] == 0
    admin = client.get("/api/admin/places/sri-kasi-visweswara-swamy-temple", headers=editor).json()
    assert admin["status"] == "draft" and "check" in admin["public"]["source"]
    client.put("/api/admin/places/sri-kasi-visweswara-swamy-temple/travel", headers=editor, json={
        "deity_en": "Sri Kasi Visweswara Swamy", "rituals_en": ["Abhishekam: 6:00 am daily"],
        "festivals": [{"name_en": "Maha Shivaratri"}]})
    client.post("/api/admin/places/sri-kasi-visweswara-swamy-temple/status/published", headers=editor)
    items = client.get("/api/places", params={"category": "pattikonda-temples"}).json()["items"]
    assert [p["slug"] for p in items] == ["sri-kasi-visweswara-swamy-temple"]
    detail = client.get("/api/places/sri-kasi-visweswara-swamy-temple").json()
    assert detail["travel"]["rituals_en"] == ["Abhishekam: 6:00 am daily"]
    assert "/temples/sri-kasi-visweswara-swamy-temple" in whole_sitemap(client)


def test_timings_with_sources(client):
    m = client.get("/api/places/mantralayam").json()
    assert m["opening_hours_spec"] == "Daily 06:00-14:00, 16:00-20:30"
    assert m["travel"]["timings_official"] is True and m["travel"]["timings_checked"] == "2026-11-24"
    assert m["travel"]["timings_source"]["url"].startswith("https://www.srsmatha.org")
    s = client.get("/api/places/srisailam").json()
    assert s["travel"]["timings_official"] is False and "revised" in s["travel"]["timings_note_en"]
    a = client.get("/api/places/ahobilam").json()
    assert [h["label"] for h in a["hours"]] == ["Lower Ahobilam", "Upper Ahobilam", "Other Nava Narasimha shrines"]
    assert a["open_status"] is not None
    avva = client.get("/api/places/adoni-lakshmamma-avva").json()
    assert avva["open_status"] is None and avva["opening_hours_spec"] is None  # not found: no made-up hours


def test_seed_never_overwrites_editor_hours(client, editor, db):
    from app.seed import _seed_timings
    p = client.get("/api/admin/places/yaganti", headers=editor).json()["public"]
    client.put("/api/admin/places/yaganti", headers=editor, json={
        "slug": "yaganti", "category_slug": "temples", "name_en": p["name_en"], "name_te": p["name_te"],
        "latitude": p["latitude"], "longitude": p["longitude"], "opening_hours_spec": "Daily 05:00-21:00"})
    _seed_timings(db)
    db.commit()
    assert client.get("/api/places/yaganti").json()["opening_hours_spec"] == "Daily 05:00-21:00"
