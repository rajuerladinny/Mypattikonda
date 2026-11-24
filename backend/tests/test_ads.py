import io
from datetime import timedelta

from PIL import Image

from app import services as svc


def _png(w=1200, h=300) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (w, h), "orange").save(buf, "PNG")
    return buf.getvalue()


def _create(client, headers, **over):
    today = svc.local_today()
    data = {"advertiser": "Sri Lakshmi Jewellers", "title": "Diwali offer: 10% off making charges",
            "alt_text": "Jewellery shop Diwali offer banner", "link_url": "https://example.com/offer",
            "placements": "home,shops", "starts_on": today.isoformat(), "ends_on": (today + timedelta(days=30)).isoformat(),
            "price_note": "₹800 for 30 days", **over}
    r = client.post("/api/admin/ads", headers=headers, files={"file": ("ad.png", _png(), "image/png")}, data=data)
    assert r.status_code == 201, r.text
    return r.json()


def test_ad_lifecycle_and_counts(client, editor):
    ad = _create(client, editor)
    assert ad["status"] == "draft" and client.get("/api/ads", params={"placement": "home"}).json() == []
    client.post(f"/api/admin/ads/{ad['id']}/status/published", headers=editor)
    home = client.get("/api/ads", params={"placement": "home"}).json()
    assert [a["title"] for a in home] == ["Diwali offer: 10% off making charges"]
    assert "price_note" not in home[0] and "link_url" not in home[0]  # private / via click URL only
    assert client.get("/api/ads", params={"placement": "news"}).json() == []

    r = client.get(home[0]["click_url"], follow_redirects=False)
    assert r.status_code == 302 and r.headers["location"] == "https://example.com/offer"
    client.post("/api/ads/views", json={"ids": [ad["id"], 99999]})
    client.post("/api/ads/views", json={"ids": [ad["id"]]}, headers={"User-Agent": "Googlebot"})
    row = next(a for a in client.get("/api/admin/ads", headers=editor).json() if a["id"] == ad["id"])
    assert (row["views"], row["clicks"], row["active"]) == (1, 1, True)


def test_ads_respect_dates(client, editor, monkeypatch):
    ad = _create(client, editor)
    client.post(f"/api/admin/ads/{ad['id']}/status/published", headers=editor)
    later = svc.local_today() + timedelta(days=31)
    monkeypatch.setattr(svc, "local_today", lambda: later)
    assert client.get("/api/ads", params={"placement": "home"}).json() == []
    # Clicks on an expired ad still forward but aren't counted.
    assert client.get(f"/api/ads/{ad['id']}/click", follow_redirects=False).status_code == 302
    today = svc.local_today()
    r = client.post("/api/admin/ads", headers=editor, files={"file": ("ad.png", _png(), "image/png")}, data={
        "advertiser": "X Shop", "title": "Bad dates", "alt_text": "banner", "link_url": "https://example.com",
        "placements": "home", "starts_on": today.isoformat(), "ends_on": (today - timedelta(days=1)).isoformat()})
    assert r.status_code == 422


def test_ad_validation(client, editor):
    today = svc.local_today().isoformat()
    base = {"advertiser": "X Shop", "title": "Offer", "alt_text": "banner", "starts_on": today, "ends_on": today}
    for bad in ({"link_url": "javascript:alert(1)", "placements": "home"},
                {"link_url": "https://example.com", "placements": "emergency"}):
        r = client.post("/api/admin/ads", headers=editor, files={"file": ("ad.png", _png(), "image/png")}, data={**base, **bad})
        assert r.status_code == 422, bad
    assert client.post("/api/admin/ads", files={"file": ("ad.png", _png(), "image/png")}, data=base).status_code == 401


def test_adsense_settings_admin_only_and_ads_txt(client, editor, writer):
    assert client.get("/api/site-config").json()["adsense"]["enabled"] is False
    assert client.get("/ads.txt").status_code == 404
    cfg = {"enabled": True, "client": "ca-pub-1234567890123456", "slots": {"home": "1234567890"}}
    assert client.put("/api/admin/settings/adsense", headers=writer, json=cfg).status_code == 403
    assert client.put("/api/admin/settings/adsense", headers=editor, json={**cfg, "client": "pub-bad"}).status_code == 422
    assert client.put("/api/admin/settings/adsense", headers=editor, json={"enabled": True}).status_code == 422
    assert client.put("/api/admin/settings/adsense", headers=editor, json=cfg).status_code == 200
    public = client.get("/api/site-config").json()["adsense"]
    assert public == cfg
    assert client.get("/ads.txt").text == "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n"
    log = client.get("/api/admin/activity", headers=editor).json()
    assert any(a["entity"] == "site_settings" for a in log)
