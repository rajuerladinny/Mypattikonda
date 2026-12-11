"""Residents report a problem; it waits as a draft notice with a private contact; stats show today's counts."""

from app.models import Notice, PromoStat, VisitStat
from app.services import local_today


def test_resident_report_is_a_draft_with_private_contact(client, db, editor):
    r = client.post("/api/notices/report", json={"kind": "power", "area": "Ward 4, near bus stand",
                                                  "details": "No power since 6 am in our street.", "contact": "9000000002"})
    assert r.status_code == 201
    n = db.query(Notice).one()
    assert (n.status, n.kind, n.title_en, n.source) == ("draft", "power", "Power cut: Ward 4, near bus stand", "Resident report")
    assert n.title_te.startswith("కరెంట్ కోత") and n.ends_at > n.starts_at
    # Not public until an editor publishes it, and the contact never shows publicly.
    assert client.get("/api/notices").json()["current"] == []
    admin = client.get("/api/admin/notices", headers=editor).json()
    assert admin[0]["reporter_contact"] == "9000000002"
    client.post(f"/api/admin/notices/{n.id}/status/published", headers=editor)
    public = client.get("/api/notices").json()["current"]
    assert [p["title_en"] for p in public] == ["Power cut: Ward 4, near bus stand"]
    assert "reporter_contact" not in public[0] and "9000000002" not in str(client.get("/api/live").json())


def test_report_checks_input_and_ignores_bots(client, db):
    assert client.post("/api/notices/report", json={"kind": "water", "area": "W", "details": "short"}).status_code == 422
    assert client.post("/api/notices/report", json={"kind": "fire", "area": "Ward 2", "details": "Something happened here"}).status_code == 422
    r = client.post("/api/notices/report", json={"kind": "road", "area": "Main road", "details": "Road dug up near the school.", "website": "x"})
    assert r.status_code == 201 and db.query(Notice).count() == 0


def test_stats_show_today_and_yesterday(client, db, editor):
    today = local_today()
    db.add(VisitStat(day=today, visitors=12, returning=3))
    db.add(PromoStat(kind="share", target_id=14, day=today, views=0, clicks=5))   # live feed shares
    db.add(PromoStat(kind="share", target_id=10, day=today, views=0, clicks=7))   # "Follow on WhatsApp" taps: not shares
    db.commit()
    recent = client.get("/api/admin/stats", headers=editor).json()["recent"]
    assert recent[0]["day"] == today.isoformat() and recent[0]["visitors"] == 12 and recent[0]["shares"] == 5
    assert recent[1]["visitors"] == 0


def test_live_share_is_counted(client):
    assert client.post("/api/share", json={"card": "live"}).status_code == 204
