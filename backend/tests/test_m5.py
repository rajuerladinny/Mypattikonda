"""Milestone 5: town editors and town pages, the Android app link file, and new WhatsApp bot replies."""

from datetime import datetime, time, timedelta

from sqlalchemy import select

from app.auth import hash_password
from app.models import AdminUser, BusDeparture, BusRoute, Notice, Town
from app.services import local_now, local_today


def _towns(db):
    out = {}
    for slug, name in (("tuggali", "Tuggali"), ("maddikera", "Maddikera")):
        t = db.scalar(select(Town).where(Town.slug == slug))
        if not t:
            t = Town(slug=slug, name_en=name, name_te=None, kind="mandal")
            db.add(t)
        t.status = "published"
        out[slug] = t
    db.commit()
    return out


def _town_editor(client, editor, slug):
    r = client.post("/api/admin/users", headers=editor, json={"email": f"{slug}@example.com", "name": f"{slug} editor",
                                                              "password": "a long town password 2026", "role": "town", "town_slug": slug})
    assert r.status_code == 201 and r.json()["town"]["slug"] == slug
    token = client.post("/api/admin/login", json={"email": f"{slug}@example.com", "password": "a long town password 2026"}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_town_editor_needs_a_town(client, editor, db):
    _towns(db)
    r = client.post("/api/admin/users", headers=editor, json={"email": "x@example.com", "name": "X", "password": "a long town password 2026", "role": "town"})
    assert r.status_code == 422


def test_town_editor_stays_in_their_town(client, editor, db):
    towns = _towns(db)
    tug = _town_editor(client, editor, "tuggali")
    assert client.get("/api/admin/towns/mine", headers=tug).json()["town"]["slug"] == "tuggali"
    # Everything outside their lane is refused.
    for path in ("/api/admin/places", "/api/admin/users", "/api/admin/income", "/api/admin/wishes", "/api/admin/today"):
        assert client.get(path, headers=tug).status_code == 403, path
    # A notice they create belongs to their town, whatever they ask for.
    start = (local_now() + timedelta(hours=1)).isoformat()
    n = client.post("/api/admin/notices", headers=tug, json={"kind": "power", "title_en": "Power cut in Tuggali 10-2",
                                                              "starts_at": start, "town_slug": "maddikera"}).json()
    assert n["town_slug"] == "tuggali"
    # A Pattikonda notice made by a full editor is invisible and untouchable for them.
    main = client.post("/api/admin/notices", headers=editor, json={"title_en": "Pattikonda water supply", "starts_at": start}).json()
    assert main["town_slug"] is None
    assert [x["id"] for x in client.get("/api/admin/notices", headers=tug).json()] == [n["id"]]
    assert client.post(f"/api/admin/notices/{main['id']}/status/published", headers=tug).status_code == 403
    assert client.post(f"/api/admin/notices/{n['id']}/status/published", headers=tug).status_code == 200
    # Full editors can place items in any town.
    m = client.post("/api/admin/notices", headers=editor, json={"title_en": "Maddikera market holiday", "starts_at": start, "town_slug": "maddikera"}).json()
    assert m["town_slug"] == "maddikera"
    # Board posts sent for Tuggali reach the Tuggali editor only.
    post = {"kind": "sell", "title": "Bullock cart for sale", "description": "Good condition, Tuggali.", "contact_name": "Ravi",
            "contact_phone": "9848011111", "agree": True, "town_slug": "tuggali"}
    assert client.post("/api/board", json=post).status_code == 201
    client.post("/api/board", json={**post, "title": "Pattikonda room to let", "kind": "rent", "town_slug": None})
    mine = client.get("/api/admin/board", headers=tug).json()
    assert [p["title"] for p in mine] == ["Bullock cart for sale"]
    client.post(f"/api/admin/board/{mine[0]['id']}/status/published", headers=tug)
    other = next(p for p in client.get("/api/admin/board", headers=editor).json() if p["title"].startswith("Pattikonda room"))
    assert client.post(f"/api/admin/board/{other['id']}/status/published", headers=tug).status_code == 403
    assert client.get("/api/board").json()[0]["town"]["slug"] == "tuggali"


def test_town_page_shows_its_own_feed(client, editor, db):
    towns = _towns(db)
    db.add(Notice(kind="water", title_en="No water supply in Tuggali today", starts_at=local_now() - timedelta(hours=1),
                  status="published", town_id=towns["tuggali"].id))
    db.add(Notice(kind="water", title_en="Pattikonda notice", starts_at=local_now() - timedelta(hours=1), status="published"))
    db.commit()
    page = client.get("/api/towns/tuggali").json()
    assert [n["title_en"] for n in page["notices"]] == ["No water supply in Tuggali today"]
    assert {"events", "news", "board"} <= page.keys()
    feed = client.get("/api/live").json()["items"]
    tug = next(i for i in feed if i["title_en"].startswith("No water supply in Tuggali"))
    assert tug["source"] == "Tuggali" and tug["pinned"] is False  # only Pattikonda's own urgent notices are pinned


def test_android_asset_links(client, monkeypatch):
    from app.config import get_settings
    assert client.get("/.well-known/assetlinks.json").json() == []
    s = get_settings()
    monkeypatch.setattr(s, "android_package", "com.pattikonda.app")
    monkeypatch.setattr(s, "android_cert_sha256", "aa:bb, cc:dd")
    links = client.get("/.well-known/assetlinks.json").json()
    assert links[0]["target"]["package_name"] == "com.pattikonda.app"
    assert links[0]["target"]["sha256_cert_fingerprints"] == ["AA:BB", "CC:DD"]


def test_bot_new_commands(db, monkeypatch):
    from app import services as svc
    from app.whatsapp import reply_for

    noon = local_now().replace(hour=12, minute=0)
    monkeypatch.setattr(svc, "local_now", lambda: noon)

    r = BusRoute(slug="pattikonda-to-gooty-bot", origin="Pattikonda", destination="Gooty", destination_te="గుత్తి",
                 boarding_point="Bus station", operator="APSRTC", status="published")
    r.departures.append(BusDeparture(departs=time(18, 30), bus_type="pv"))
    db.add(r)
    db.commit()
    assert "Gooty: 18:30" in reply_for(db, "bus gooty")
    assert "గుత్తి" in reply_for(db, "బస్సు గుత్తి")
    assert "/offers" in reply_for(db, "offers")
    assert "/wishes" in reply_for(db, "birthday wishes")
    assert "/weddings" in reply_for(db, "function hall for marriage")
    assert "/farmers" in reply_for(db, "spray today?")
    assert "/exams" in reply_for(db, "hall ticket")  # still goes to exams, not weddings
    assert "bus" in reply_for(db, "hello")  # help lists the new commands
