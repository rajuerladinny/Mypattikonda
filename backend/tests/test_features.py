import io
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from PIL import Image

from app import hours, services as svc

IST = ZoneInfo("Asia/Kolkata")


def _png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (640, 480), "sienna").save(buf, "PNG")
    return buf.getvalue()


# ---------- opening hours ----------

def test_parse_and_format_spec():
    rules = hours.parse_spec("Mon-Sat 09:30-13:00, 16:00-20:30; Sun closed")
    assert rules == [{"days": [0, 1, 2, 3, 4, 5], "opens": "09:30", "closes": "13:00"},
                     {"days": [0, 1, 2, 3, 4, 5], "opens": "16:00", "closes": "20:30"}]
    assert hours.to_spec(rules) == "Mon-Sat 09:30-13:00, 16:00-20:30"
    assert hours.parse_spec("Daily 06:00-22:00")[0]["days"] == list(range(7))
    with pytest.raises(hours.HoursError):
        hours.parse_spec("Funday 09:00-10:00")


def test_open_status_lunch_break_and_next_day():
    rules = hours.parse_spec("Mon-Sat 09:30-13:00, 16:00-20:30")
    mon = datetime(2026, 11, 23, tzinfo=IST)  # a Monday
    assert hours.open_status(rules, mon.replace(hour=10))["is_open"] is True
    lunch = hours.open_status(rules, mon.replace(hour=14))
    assert lunch["is_open"] is False and lunch["next_open"] == {"in_days": 0, "weekday": 0, "time": "16:00"}
    sat_night = hours.open_status(rules, mon.replace(hour=21) + timedelta(days=5))
    assert sat_night["next_open"] == {"in_days": 2, "weekday": 0, "time": "09:30"}  # closed Sunday


def test_open_status_past_midnight():
    rules = hours.parse_spec("Fri 18:00-02:00")
    fri = datetime(2026, 11, 27, tzinfo=IST)
    assert hours.open_status(rules, fri.replace(hour=23))["is_open"] is True
    assert hours.open_status(rules, fri.replace(hour=1) + timedelta(days=1))["is_open"] is True
    assert hours.open_status(rules, fri.replace(hour=3) + timedelta(days=1))["is_open"] is False


def test_open_now_filter(client, monkeypatch):
    monday_morning = datetime(2026, 11, 23, 10, 0, tzinfo=IST)
    monkeypatch.setattr(svc, "local_now", lambda: monday_morning)
    assert client.get("/api/places/demo").json()["open_status"]["is_open"] is True
    open_slugs = lambda: {p["slug"] for p in client.get("/api/places", params={"open_now": True, "group": "shops"}).json()["items"]}  # noqa: E731
    assert {"demo", "demo-restaurant", "demo-function-hall", "demo-lodge", "demo-mobile-shop", "demo-kirana"} == open_slugs()
    monkeypatch.setattr(svc, "local_now", lambda: monday_morning.replace(hour=22, minute=30))
    assert open_slugs() == {"demo-lodge"}  # only the 24-hour lodge


def test_editor_sets_hours_with_spec(client, editor):
    body = {"slug": "demo", "category_slug": "clothing", "name_en": "Malli Sarees and Dress Materials",
            "is_fictional": True, "opening_hours_spec": "Daily 08:00-22:00"}
    r = client.put("/api/admin/places/demo", headers=editor, json=body)
    assert r.status_code == 200 and r.json()["public"]["opening_hours_spec"] == "Daily 08:00-22:00"
    bad = client.put("/api/admin/places/demo", headers=editor, json={**body, "opening_hours_spec": "whenever"})
    assert bad.status_code == 422


# ---------- market prices ----------

def test_market_prices(client, editor):
    assert client.get("/api/market-prices").json()["latest"] is None
    today = svc.local_today()
    for i, (lo, hi, mid) in enumerate([(10, 18, 14), (12, 22, 16)]):
        d = (today - timedelta(days=1 - i)).isoformat()
        r = client.put(f"/api/admin/market-prices/{d}", headers=editor,
                       json={"min_rupees": lo, "max_rupees": hi, "modal_rupees": mid, "source": "AMC notice board"})
        assert r.status_code == 200, r.text
    # Re-entering a day updates it instead of duplicating.
    client.put(f"/api/admin/market-prices/{today.isoformat()}", headers=editor,
               json={"min_rupees": 12, "max_rupees": 24, "modal_rupees": 17})
    data = client.get("/api/market-prices", params={"days": 7}).json()
    assert len(data["history"]) == 2
    assert data["latest"]["modal_rupees"] == 17 and data["previous"]["modal_rupees"] == 14
    assert client.put(f"/api/admin/market-prices/{today.isoformat()}", headers=editor,
                      json={"min_rupees": 20, "max_rupees": 10}).status_code == 422
    assert client.put(f"/api/admin/market-prices/{(today + timedelta(days=1)).isoformat()}", headers=editor,
                      json={"min_rupees": 1, "max_rupees": 2}).status_code == 422
    assert client.put(f"/api/admin/market-prices/{today.isoformat()}",
                      json={"min_rupees": 1, "max_rupees": 2}).status_code == 401


# ---------- photo contributions ----------

def _contribute(client, **extra):
    data = {"contributor_name": "Lakshmamma", "consent": "true", "description": "Weekly market near the old bus stand",
            "taken_label": "c. 1975", "reply_contact": "9000000000", **extra}
    return client.post("/api/photo-contributions", files={"file": ("old.png", _png(), "image/png")}, data=data)


def test_photo_contribution_is_private_until_published(client, editor):
    r = _contribute(client)
    assert r.status_code == 201 and r.json()["reference"].startswith("PTK-")
    assert client.get("/api/history").json()["archive_photos"] == []
    inbox = client.get("/api/admin/submissions", headers=editor).json()
    item = inbox[0]
    assert item["kind"] == "photo" and item["photo"]["taken_label"] == "c. 1975"
    assert item["reply_contact"] == "9000000000"
    pid = item["photo"]["id"]
    # Contributor consent alone doesn't publish: an editor confirms permission first.
    assert client.patch(f"/api/admin/photos/{pid}", headers=editor, json={"status": "published"}).status_code == 409
    client.patch(f"/api/admin/photos/{pid}", headers=editor, json={"permission_recorded": True, "status": "published"})
    photos = client.get("/api/history").json()["archive_photos"]
    assert photos[0]["credit"] == "Lakshmamma"
    assert "9000000000" not in str(photos)


def test_photo_contribution_requires_consent(client):
    assert _contribute(client, consent="false").status_code == 422


# ---------- share previews ----------

def test_share_preview_tags(client, tmp_path, monkeypatch):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text(
        '<html><head><meta name="description" content="x" /><title>Pattikonda</title></head><body></body></html>')
    settings = svc.get_settings()
    monkeypatch.setattr(settings, "frontend_dist", tmp_path)
    monkeypatch.setattr(settings, "site_url", "https://pattikonda.example")
    r = client.get("/shops/demo")
    assert r.status_code == 200
    assert '<meta property="og:title" content="Malli Sarees and Dress Materials · మల్లి' in r.text
    assert "Demo (fictional)" in r.text
    assert 'og:url" content="https://pattikonda.example/shops/demo"' in r.text
    assert r.text.count('name="description"') == 1
    assert client.get("/shops/does-not-exist").status_code == 404
    assert client.get("/about").status_code == 200
