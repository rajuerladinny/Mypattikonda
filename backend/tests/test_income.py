"""Milestone 3: shop offers, morning card sponsor, featured listings and the income ledger."""

from datetime import timedelta

from sqlalchemy import select

from app.models import Payment, Place
from app.services import local_today


def _shop(db):
    return db.scalars(select(Place).where(Place.status == "published").order_by(Place.name_en)).all()


def test_owner_offer_waits_for_editor_and_records_payment(client, editor, writer, db):
    slug = _shop(db)[0].slug
    key = client.post(f"/api/admin/places/{slug}/owner-link", headers=editor).json()["url"].split("#", 1)[1]
    owner = {"X-Owner-Key": key}
    today = local_today()
    body = {"title": "Diwali sale: 20% off", "details": "On all items", "starts_on": str(today),
            "ends_on": str(today + timedelta(days=6)), "payment_ref": "UPI 4321"}
    assert client.post("/api/owner/offers", headers={"X-Owner-Key": "bad"}, json=body).status_code == 401
    too_long = {**body, "ends_on": str(today + timedelta(days=40))}
    assert client.post("/api/owner/offers", headers=owner, json=too_long).status_code == 422
    assert client.post("/api/owner/offers", headers=owner, json=body).status_code == 201
    mine = client.get("/api/owner/offers", headers=owner).json()
    assert mine["offers"][0]["status"] == "draft" and mine["prices"]["offer_week"] == 99
    assert client.get("/api/offers").json() == []
    assert any(t["key"] == "offers" and t["count"] == 1 for t in client.get("/api/admin/today", headers=editor).json()["tasks"])

    oid = client.get("/api/admin/offers?status_filter=draft", headers=writer).json()[0]["id"]
    client.post(f"/api/admin/offers/{oid}/publish", headers=writer, json={"amount_rupees": 99})
    live = client.get("/api/offers").json()
    assert live[0]["title"] == "Diwali sale: 20% off" and live[0]["place"]["slug"] == slug
    shop = db.scalar(select(Place).where(Place.slug == slug))
    assert live[0]["place"]["latitude"] == shop.latitude
    assert live[0]["place"]["longitude"] == shop.longitude
    assert client.get(f"/api/offers?place={slug}").json()[0]["id"] == oid
    assert client.get("/api/sections").json()["offers"] == 1
    feed = client.get("/api/live").json()["items"]
    assert any(i["kind"] == "offer" and i["tag"] == "sponsored" and "Diwali" in i["title_en"] for i in feed)
    pay = db.scalar(select(Payment).where(Payment.kind == "offer"))
    assert pay.amount_rupees == 99 and pay.reference == "UPI 4321"

    client.post(f"/api/admin/offers/{oid}/archive", headers=writer, json={"note": "Ended early"})
    assert client.get("/api/offers").json() == []


def test_sponsor_on_morning_card_and_no_double_booking(client, editor, db):
    today = local_today()
    slug = _shop(db)[0].slug
    body = {"sponsor_name": "Sri Lakshmi Jewellers", "sponsor_name_te": "శ్రీ లక్ష్మి జ్యువెలర్స్", "tagline": "Gold and silver since 1985",
            "place_slug": slug, "starts_on": str(today), "ends_on": str(today + timedelta(days=6)), "amount_rupees": 699, "reference": "UPI 1"}
    assert client.post("/api/admin/sponsors", json=body).status_code == 401
    assert client.post("/api/admin/sponsors", headers=editor, json=body).status_code == 201
    clash = client.post("/api/admin/sponsors", headers=editor, json={**body, "sponsor_name": "Other", "starts_on": str(today + timedelta(days=3))})
    assert clash.status_code == 409 and "Lakshmi" in clash.json()["detail"]
    sp = client.get("/api/today").json()["sponsor"]
    assert sp["name"] == "Sri Lakshmi Jewellers" and sp["link"].endswith(slug)
    assert client.get("/api/admin/income", headers=editor).json()["months"][0]["by_kind"] == {"sponsor": 699}
    sid = client.get("/api/admin/sponsors", headers=editor).json()[0]["id"]
    client.post(f"/api/admin/sponsors/{sid}/archive", headers=editor)
    assert client.get("/api/today").json()["sponsor"] is None


def test_featured_listing_shows_first(client, editor, db):
    shops = _shop(db)
    last = shops[-1].slug
    assert client.get("/api/places?limit=100").json()["items"][0]["slug"] != last
    r = client.post(f"/api/admin/places/{last}/feature", headers=editor, json={"months": 12, "amount_rupees": 499})
    assert r.status_code == 200 and r.json()["featured_until"] > str(local_today() + timedelta(days=360))
    first = client.get("/api/places?limit=100").json()["items"][0]
    assert first["slug"] == last and first["featured"] is True
    assert client.get("/api/admin/featured", headers=editor).json()[0]["slug"] == last
    client.delete(f"/api/admin/places/{last}/feature", headers=editor)
    assert client.get("/api/places?limit=100").json()["items"][0]["slug"] != last


def test_income_ledger_prices_and_permissions(client, editor, writer):
    assert client.get("/api/admin/income").status_code == 401
    assert client.post("/api/admin/payments", headers=writer, json={"kind": "wish", "amount_rupees": 99, "payer": "Ravi"}).status_code == 201
    client.post("/api/admin/payments", headers=writer, json={"kind": "ad", "amount_rupees": 1500, "payer": "Big Bazaar"})
    inc = client.get("/api/admin/income", headers=writer).json()
    assert inc["months"][0]["total"] == 1599 and inc["covers_hosting"] is True and len(inc["payments"]) == 2
    pid = inc["payments"][0]["id"]
    assert client.delete(f"/api/admin/payments/{pid}", headers=writer).status_code == 403  # admins only
    assert client.delete(f"/api/admin/payments/{pid}", headers=editor).status_code == 204
    assert client.put("/api/admin/site/prices", headers=writer, json={"offer_week": 149, "sponsor_day": 199, "sponsor_week": 999, "featured_year": 599}).status_code == 403
    client.put("/api/admin/site/prices", headers=editor, json={"offer_week": 149, "sponsor_day": 199, "sponsor_week": 999, "featured_year": 599})
    assert client.get("/api/site/prices").json()["featured_year"] == 599
