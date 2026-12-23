"""Pilot shop stock: stale items need confirming, prices compare per unit, and only the shop confirms a reservation."""
from datetime import timedelta

import pytest
from sqlalchemy import select

from app import retention, services
from app.models import Place, ShopItem, ShopReservation
from app.routers import stock

ITEM = {"name": "Toor dal", "qty": 500, "unit": "g", "paise": 9000, "stock": "in"}
ASK = {"count": 2, "paise": 9000, "name": "Asha", "phone": "98765 43210"}


@pytest.fixture
def shop(client, editor, db):
    slug = db.scalar(select(Place.slug).where(Place.status == "published").order_by(Place.id))
    url = f"/api/admin/places/{slug}"
    assert client.post(url + "/stock-pilot/true", headers=editor).status_code == 409  # no checked owner yet
    key = client.post(url + "/owner-link", headers=editor).json()["url"].split("#")[1]
    head = {"X-Owner-Key": key}
    assert client.get("/api/owner/stock", headers=head).json() == {"pilot": False}
    assert client.post("/api/owner/stock/items", headers=head, json=ITEM).status_code == 403
    assert client.post(url + "/stock-pilot/true").status_code == 401
    assert client.post(url + "/stock-pilot/true", headers=editor).status_code == 200
    return slug, head


def add(client, head, **changes):
    r = client.post("/api/owner/stock/items", headers=head, json={**ITEM, **changes})
    assert r.status_code == 201, r.text
    return r.json()["items"]


def age(db, hours):
    for i in db.scalars(select(ShopItem)):
        i.confirmed_at = stock._now() - timedelta(hours=hours)
    db.commit()


def test_items_prices_and_offers(client, shop, editor):
    slug, head = shop
    add(client, head)
    today = services.local_today()
    add(client, head, name="Toor dal 1 kg", qty=1, unit="kg", paise=17000, offer_paise=16000, offer_until=today.isoformat())
    add(client, head, name="Toor dal loose", qty=250, paise=5000, offer_paise=100, offer_until=(today - timedelta(days=1)).isoformat())
    add(client, head, name="Coconut", qty=1, unit="pc", paise=4000)
    got = {i["name"]: i for i in client.get(f"/api/places/{slug}/items").json()["items"]}
    assert (got["Toor dal"]["per"], got["Toor dal"]["per_paise"]) == ("kg", 18000)
    assert (got["Toor dal 1 kg"]["paise"], got["Toor dal 1 kg"]["was_paise"], got["Toor dal 1 kg"]["per_paise"]) == (16000, 17000, 16000)
    assert (got["Toor dal loose"]["paise"], got["Toor dal loose"]["was_paise"]) == (5000, None)  # the offer has ended
    assert got["Coconut"]["per"] == "pc"
    found = client.get("/api/shop-items?q=dal").json()["items"]
    assert [i["name"] for i in found] == ["Toor dal 1 kg", "Toor dal", "Toor dal loose"]  # cheapest per kg first
    for bad in ({"qty": 0}, {"unit": "box"}, {"paise": 0}, {"offer_paise": 9000}, {"offer_paise": 8000}, {"name": "See www.example.com"}):
        assert client.post("/api/owner/stock/items", headers=head, json={**ITEM, **bad}).status_code == 422, bad
    assert client.get(f"/api/places/{slug}").json()["stock_pilot"] is True
    # Switching the shop off hides everything at once.
    client.post(f"/api/admin/places/{slug}/stock-pilot/false", headers=editor)
    assert client.get(f"/api/places/{slug}/items").json() == {"pilot": False, "fresh_hours": 24, "items": []}
    assert client.get("/api/shop-items").json()["items"] == []


def test_stale_stock_needs_confirming(client, shop, db):
    slug, head = shop
    iid = add(client, head)[0]["id"]
    ask = {**ASK, "item_id": iid}
    age(db, stock.FRESH_HOURS + 1)
    assert client.get(f"/api/places/{slug}/items").json()["items"][0]["state"] == "ask"
    r = client.post(f"/api/places/{slug}/reservations", json=ask)
    assert r.status_code == 409 and "confirmed" in r.json()["detail"]
    client.post("/api/owner/stock/confirm", headers=head, json={"ids": [iid]})
    assert client.get(f"/api/places/{slug}/items").json()["items"][0]["state"] == "in"
    assert client.post(f"/api/places/{slug}/reservations", json={**ask, "paise": 8000}).status_code == 409  # not the price now
    assert client.post(f"/api/places/{slug}/reservations", json=ask).status_code == 201
    client.put(f"/api/owner/stock/items/{iid}", headers=head, json={**ITEM, "stock": "out"})
    assert client.post(f"/api/places/{slug}/reservations", json=ask).status_code == 409


def test_only_the_shop_confirms_a_reservation(client, shop, db):
    slug, head = shop
    iid = add(client, head)[0]["id"]
    made = client.post(f"/api/places/{slug}/reservations", json={**ASK, "item_id": iid}).json()
    ref, key = made["reference"], {"key": made["key"]}
    assert (made["status"], made["paise"], made["hold_until"]) == ("requested", 18000, None)
    assert "9876543210" not in db.scalar(select(ShopReservation.phone_sealed))
    assert client.post(f"/api/reservations/{ref}", json={"key": "x" * 20}).status_code == 404

    seen = client.get("/api/owner/stock", headers=head).json()["reservations"][0]
    assert seen["phone"] == "9876543210"
    act = f"/api/owner/stock/reservations/{seen['id']}"
    assert client.post(act + "/accept", json={}).status_code == 401
    assert client.post(act + "/collected", headers=head, json={}).status_code == 409  # not accepted yet
    # A later price change doesn't touch what was asked for.
    client.put(f"/api/owner/stock/items/{iid}", headers=head, json={**ITEM, "paise": 9900})
    assert client.post(act + "/accept", headers=head, json={"hold_hours": 2, "note": "At the counter"}).status_code == 200
    now = client.post(f"/api/reservations/{ref}", json=key).json()
    assert (now["status"], now["paise"], now["shop_note"]) == ("accepted", 18000, "At the counter") and now["hold_until"]

    row = db.scalar(select(ShopReservation))
    row.hold_until = stock._now() - timedelta(minutes=1)
    db.commit()
    assert client.post(f"/api/reservations/{ref}", json=key).json()["status"] == "lapsed"
    assert client.post(act + "/collected", headers=head, json={}).status_code == 409
    assert client.get("/api/owner/stock", headers=head).json()["reservations"][0]["phone"] is None
    assert client.post(f"/api/reservations/{ref}/cancel", json=key).status_code == 409


def test_unanswered_requests_lapse_and_open_ones_are_limited(client, shop, db):
    slug, head = shop
    ask = {**ASK, "item_id": add(client, head)[0]["id"]}
    url = f"/api/places/{slug}/reservations"
    made = [client.post(url, json=ask).json() for _ in range(stock.MAX_OPEN_PER_PHONE)]
    assert client.post(url, json=ask).status_code == 429
    assert client.post(f"/api/reservations/{made[0]['reference']}/cancel", json={"key": made[0]["key"]}).json()["status"] == "cancelled"
    assert client.post(url, json=ask).status_code == 201
    for r in db.scalars(select(ShopReservation)):
        r.created_at = stock._now() - timedelta(hours=stock.ANSWER_HOURS, minutes=1)
    db.commit()
    assert client.post(f"/api/reservations/{made[1]['reference']}", json={"key": made[1]["key"]}).json()["status"] == "lapsed"
    rid = client.get("/api/owner/stock", headers=head).json()["reservations"][1]["id"]
    assert client.post(f"/api/owner/stock/reservations/{rid}/accept", headers=head, json={}).status_code == 409
    assert client.post(url, json=ask).status_code == 201  # lapsed ones no longer count
    for bad in ({"phone": "12345"}, {"count": 0}, {"count": 11}):
        assert client.post(url, json={**ask, **bad}).status_code == 422
    assert client.post(url, json={**ask, "website": "x"}).status_code == 201
    db.expire_all()
    before = len(db.scalars(select(ShopReservation)).all())
    retention.run(db, services.local_today() + timedelta(days=29))
    assert len(db.scalars(select(ShopReservation)).all()) == before
    retention.run(db, services.local_today() + timedelta(days=32))
    assert db.scalars(select(ShopReservation)).all() == []


def test_a_shop_only_reaches_its_own_rows(client, shop, editor, db):
    slug, head = shop
    iid = add(client, head)[0]["id"]
    client.post(f"/api/places/{slug}/reservations", json={**ASK, "item_id": iid})
    rid = client.get("/api/owner/stock", headers=head).json()["reservations"][0]["id"]
    other = db.scalar(select(Place.slug).where(Place.status == "published", Place.slug != slug).order_by(Place.id))
    key = client.post(f"/api/admin/places/{other}/owner-link", headers=editor).json()["url"].split("#")[1]
    client.post(f"/api/admin/places/{other}/stock-pilot/true", headers=editor)
    theirs = {"X-Owner-Key": key}
    assert client.get("/api/owner/stock", headers=theirs).json()["reservations"] == []
    assert client.put(f"/api/owner/stock/items/{iid}", headers=theirs, json=ITEM).status_code == 404
    assert client.delete(f"/api/owner/stock/items/{iid}", headers=theirs).status_code == 404
    assert client.post(f"/api/owner/stock/reservations/{rid}/accept", headers=theirs, json={}).status_code == 404
    client.post("/api/owner/stock/confirm", headers=theirs, json={"ids": [iid]})
    assert client.post(f"/api/places/{other}/reservations", json={**ASK, "item_id": iid}).status_code == 404
    assert {s["slug"] for s in client.get("/api/admin/stock-pilot", headers=editor).json()} == {slug, other}


def test_daily_review_is_per_item(client, shop, db):
    _, head = shop
    iid = add(client, head)[0]["id"]
    add(client, head, name="Other pack")
    age(db, 26)
    rows = client.get("/api/owner/stock", headers=head).json()["items"]
    assert all(row["review_today"] for row in rows)
    rows = client.post("/api/owner/stock/confirm", headers=head, json={"ids": [iid]}).json()["items"]
    assert len(rows) == 2 and all(row["review_today"] == (row["id"] != iid) for row in rows)
