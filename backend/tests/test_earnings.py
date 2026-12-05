"""Income per town: the local editor's share is fixed when a sale is recorded, statements, payouts."""

from sqlalchemy import select

from app import services as svc
from app.models import Payment


def _pay(client, who, amount, payer="Sri Sai Mobiles"):
    r = client.post("/api/admin/payments", headers=who, json={"kind": "featured", "amount_rupees": amount, "payer": payer})
    assert r.status_code == 201, r.text


def _rows(client, who, month=None):
    return {r["name"]: r for r in client.get("/api/admin/earnings", headers=who, params={"month": month} if month else None).json()["rows"]}


def test_share_fixed_per_sale_and_payouts(client, editor, writer, db):
    _pay(client, writer, 300)  # before a rate is set: no share
    assert client.put("/api/admin/earnings/share", headers=editor, json={"percent": 20}).status_code == 200
    _pay(client, writer, 1000)
    _pay(client, editor, 500)  # recorded by an admin: no share
    assert client.put("/api/admin/earnings/share", headers=editor, json={"percent": 30}).status_code == 200
    _pay(client, writer, 100)  # the new rate counts from now on; the 1000 keeps 20%
    assert sorted(db.scalars(select(Payment.share_pct)).all(), key=lambda v: v or 0) == [None, None, 20, 30]

    rows = _rows(client, editor)
    assert rows["Writer"] == {"editor_id": rows["Writer"]["editor_id"], "name": "Writer", "sales": 1100, "share": 230, "paid": 0, "due": 230}
    assert "Ed" not in rows
    d = client.get("/api/admin/earnings", headers=editor).json()
    assert d["income"] == 1900 and d["share_pct"] == 30 and [e["name"] for e in d["editors"]] == ["Writer"]

    eid = rows["Writer"]["editor_id"]
    month = svc.local_today().isoformat()[:7]
    pay = {"editor_id": eid, "month": month, "amount_rupees": 500, "reference": "UPI-778899"}
    assert client.post("/api/admin/earnings/payouts", headers=editor, json=pay).status_code == 409  # more than due
    assert client.post("/api/admin/earnings/payouts", headers=editor, json={**pay, "amount_rupees": 200}).json()["due"] == 30
    assert _rows(client, editor)["Writer"]["due"] == 30

    # The editor sees only their own statement and can't change the rate or record payouts
    mine = client.get("/api/admin/earnings", headers=writer).json()
    assert list(_rows(client, writer)) == ["Writer"] and mine["is_admin"] is False and mine["editors"] == []
    assert [p["amount_rupees"] for p in mine["payouts"]] == [200]
    assert client.put("/api/admin/earnings/share", headers=writer, json={"percent": 50}).status_code == 403
    assert client.post("/api/admin/earnings/payouts", headers=writer, json=pay).status_code == 403
    assert client.put("/api/admin/earnings/share", headers=editor, json={"percent": 61}).status_code == 422
    assert client.get("/api/admin/earnings", headers=editor, params={"month": "2026-13"}).status_code == 422
    assert _rows(client, editor, "2020-01") == {}

    town = next(t for t in client.get("/api/admin/locations", headers=editor).json() if t["slug"] == "pattikonda")
    assert town["health"]["income_month"] == 1900


def test_other_town_has_its_own_rate(client, editor, writer):
    adoni = {**editor, "X-Location": "adoni"}
    client.put("/api/admin/earnings/share", headers=editor, json={"percent": 25})
    assert client.get("/api/admin/earnings", headers=adoni).json()["share_pct"] == 0
    assert client.get("/api/admin/earnings", headers=adoni).json()["income"] == 0


def test_listing_fee_reaches_the_ledger_once(client, editor, db):
    from tests.test_merchant import _apply

    slug = _apply(client)["place"]["slug"]
    token = client.get(f"/api/admin/places/{slug}", headers=editor).json()["preview_token"]
    client.post(f"/api/admin/places/{slug}/verify-contact", headers=editor)
    client.post(f"/api/merchant/drafts/{token}/approve")
    for _ in range(2):
        assert client.post(f"/api/admin/places/{slug}/payments", headers=editor, json={"payment_reference": "UPI-555"}).status_code == 200
    rows = db.scalars(select(Payment).where(Payment.kind == "listing")).all()
    assert [(p.amount_rupees, p.reference) for p in rows] == [(499, "UPI-555")]
