"""Milestone 9: monthly shop plans, paid highlights for board posts and jobs, and the reports."""

from datetime import timedelta

from sqlalchemy import select

from app.models import Payment, Place, PromoStat
from app.services import local_today


def _shop(db):
    return db.scalars(select(Place).where(Place.status == "published").order_by(Place.name_en)).all()[-1]


def test_plan_features_shop_and_covers_offers(client, editor, db):
    p = _shop(db)
    r = client.post("/api/admin/plans", headers=editor, json={"place_slug": p.slug, "plan": "plus", "months": 3, "amount_rupees": 897, "reference": "UPI 55"})
    assert r.status_code == 201 and r.json()["offers_per_month"] == 2
    # Featured until the plan ends, and shown first.
    first = client.get("/api/places?limit=100").json()["items"][0]
    assert first["slug"] == p.slug and first["featured"] is True
    assert db.scalar(select(Payment).where(Payment.kind == "plan")).amount_rupees == 897
    # Two offers a month are covered by the plan; the third is not.
    key = client.post(f"/api/admin/places/{p.slug}/owner-link", headers=editor).json()["url"].split("#", 1)[1]
    owner = {"X-Owner-Key": key}
    body = {"title": "Weekend sale on everything", "starts_on": str(local_today()), "ends_on": str(local_today() + timedelta(days=3))}
    assert [client.post("/api/owner/offers", headers=owner, json=body).json()["in_plan"] for _ in range(3)] == [True, True, False]
    mine = client.get("/api/owner/offers", headers=owner).json()
    assert mine["plan"]["plan"] == "plus" and mine["plan"]["offers_left"] == 0
    # Extending a plan starts after the current one ends.
    nxt = client.post("/api/admin/plans", headers=editor, json={"place_slug": p.slug, "plan": "premium", "months": 1}).json()
    assert nxt["starts_on"] > r.json()["ends_on"] and nxt["offers_per_month"] == 4


def test_highlight_board_post_and_job(client, editor):
    post = {"kind": "sell", "title": "Hero bicycle for sale", "description": "Good condition, new tyres.", "contact_name": "Ravi",
            "contact_phone": "9848011111", "agree": True}
    refs = [client.post("/api/board", json={**post, "title": t}).json()["reference"] for t in ("Old cot for sale", "Hero bicycle for sale")]
    for row in client.get("/api/admin/board", headers=editor).json():
        client.post(f"/api/admin/board/{row['id']}/status/published", headers=editor)
    assert client.post("/api/highlight", json={"kind": "board", "reference": "BRD-NOPE", "payment_ref": "UPI 1234"}).status_code == 404
    assert client.post("/api/highlight", json={"kind": "board", "reference": refs[0], "payment_ref": "UPI 4321"}).status_code == 200
    assert any(t["key"] == "highlights" and t["count"] == 1 for t in client.get("/api/admin/today", headers=editor).json()["tasks"])
    req = client.get("/api/admin/highlights", headers=editor).json()[0]
    assert req["boost_ref"] == "UPI 4321" and req["title"] == "Old cot for sale"
    done = client.post(f"/api/admin/highlights/board/{req['id']}", headers=editor, json={"days": 7, "amount_rupees": 49}).json()
    assert done["boosted_until"] == str(local_today() + timedelta(days=6)) and done["requested_at"] is None
    board = client.get("/api/board").json()
    assert board[0]["title"] == "Old cot for sale" and board[0]["boosted_until"]  # highlighted first, though older
    # Jobs work the same way.
    job = {"title": "Shop assistant", "employer": "Sample Stores", "description": "Billing and stock, 9 to 6.", "contact_phone": "9848022222"}
    jref = client.post("/api/jobs", json=job).json()["reference"]
    jid = client.get("/api/admin/jobs", headers=editor).json()[0]["id"]
    client.post(f"/api/admin/jobs/{jid}/status/published", headers=editor)
    client.post("/api/highlight", json={"kind": "job", "reference": jref, "payment_ref": "UPI 999"})
    client.post(f"/api/admin/highlights/job/{jid}", headers=editor, json={"days": 15, "amount_rupees": 99})
    assert client.get("/api/jobs").json()[0]["boosted_until"]
    inc = client.get("/api/admin/income", headers=editor).json()["months"][0]["by_kind"]
    assert inc["highlight"] == 148


def test_views_taps_and_reports(client, editor, db):
    p = _shop(db)
    client.post("/api/admin/plans", headers=editor, json={"place_slug": p.slug, "plan": "plus", "months": 1})
    for _ in range(3):
        client.get("/api/places?limit=100")
    client.post("/api/promo/click", json={"kind": "place", "id": p.id})
    client.post("/api/promo/click", json={"kind": "place", "id": p.id})
    assert client.post("/api/promo/click", json={"kind": "nonsense", "id": 1}).status_code == 422
    stat = db.scalar(select(PromoStat).where(PromoStat.kind == "featured", PromoStat.target_id == p.id))
    assert stat.views == 3
    rep = client.get("/api/admin/promo-report", headers=editor).json()
    row = next(f for f in rep["featured"] if f["id"] == p.id)
    assert row["views"] == 3 and row["clicks"] == 2
    key = client.post(f"/api/admin/places/{p.slug}/owner-link", headers=editor).json()["url"].split("#", 1)[1]
    mine = client.get("/api/owner/report", headers={"X-Owner-Key": key}).json()
    assert mine["taps"] == 2 and mine["featured_views"] == 3 and mine["plan"]["plan"] == "plus"
    assert client.get("/api/admin/promo-report").status_code == 401


def test_prices_include_plans_and_highlights(client):
    pr = client.get("/api/site/prices").json()
    assert (pr["plan_plus"], pr["plan_premium"], pr["highlight_board"], pr["highlight_job"]) == (299, 599, 49, 99)
