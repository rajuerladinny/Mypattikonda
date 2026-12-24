"""Alerts for pilot shops: the shop hears of requests, the resident hears the answer, a price alert goes once."""
import json
from datetime import timedelta

import pytest
from sqlalchemy import select

from app import push, retention, services
from app.models import StockAlert
from app.routers import stock, stock_alerts
from tests.test_stock import ASK, ITEM, add, shop  # noqa: F401 - shop is a fixture

FCM = "https://fcm.googleapis.com/fcm/send/"
KEYS = {"p256dh": "B" + "x" * 86, "auth": "authsecret123"}


def phone(name="one", lang="en", **more):
    return {"endpoint": FCM + name, "keys": KEYS, "lang": lang, **more}


@pytest.fixture
def sent(monkeypatch):
    calls = []
    monkeypatch.setattr(push, "webpush", lambda sub, data=None, **kw: calls.append((sub["endpoint"][len(FCM):], json.loads(data))))
    return calls


def test_shop_hears_of_requests_and_resident_hears_the_answer(client, shop, editor, sent):  # noqa: F811
    slug, head = shop
    iid = add(client, head)[0]["id"]
    assert client.post("/api/owner/stock/alerts", json=phone()).status_code == 401
    assert client.post("/api/owner/stock/alerts", headers=head, json={**phone(), "endpoint": "https://example.com/x"}).status_code == 422
    for _ in range(2):  # twice on the same phone is still one alert
        assert client.post("/api/owner/stock/alerts", headers=head, json=phone("counter", "te")).status_code == 204
    assert client.post("/api/owner/stock/alerts/status", headers=head, json={"endpoint": FCM + "counter"}).json() == {"on": True}
    assert {(who, n["title"]) for who, n in sent} == {("counter", "అలర్ట్‌లు వస్తాయి")}  # one straight away, so the owner sees that it works
    sent.clear()

    made = client.post(f"/api/places/{slug}/reservations", json={**ASK, "item_id": iid}).json()
    assert len(sent) == 1 and sent[0][0] == "counter"
    note = sent[0][1]
    assert note["title"].startswith("కొత్త అభ్యర్థన") and note["body"] == "2 × Toor dal, 500 g · ₹180" and note["url"].endswith("/owner")
    assert "Asha" not in str(note) and "98765" not in str(note)

    on = f"/api/reservations/{made['reference']}/alerts"
    assert client.post(on, json=phone("asha", key="x" * 20)).status_code == 404
    assert client.post(on, json=phone("asha", key=made["key"])).status_code == 204
    rid = client.get("/api/owner/stock", headers=head).json()["reservations"][0]["id"]
    client.post(f"/api/owner/stock/reservations/{rid}/accept", headers=head, json={})
    assert sent[1][0] == "asha" and "is keeping your item" in sent[1][1]["title"] and sent[1][1]["url"].endswith(f"/shops/{slug}")
    client.post(f"/api/owner/stock/reservations/{rid}/collected", headers=head, json={})
    assert len(sent) == 2  # nothing to say
    assert client.post(on, json=phone("asha", key=made["key"])).status_code == 409

    # A new owner link ends the alerts set with the old one.
    client.post(f"/api/admin/places/{slug}/owner-link", headers=editor)
    client.post(f"/api/places/{slug}/reservations", json={**ASK, "item_id": iid})
    assert len(sent) == 2


def test_cancelling_tells_the_shop_and_alerts_can_be_turned_off(client, shop, sent):  # noqa: F811
    slug, head = shop
    ask = {**ASK, "item_id": add(client, head)[0]["id"]}
    for n in range(stock_alerts.MAX_PHONES_PER_SHOP):
        client.post("/api/owner/stock/alerts", headers=head, json=phone(f"p{n}"))
    assert client.post("/api/owner/stock/alerts", headers=head, json=phone("extra")).status_code == 409
    for n in range(1, 5):
        client.post("/api/owner/stock/alerts/off", headers=head, json={"endpoint": f"{FCM}p{n}"})
    assert [(who, n["title"]) for who, n in sent] == [(f"p{n}", "Alerts are on") for n in range(stock_alerts.MAX_PHONES_PER_SHOP)]
    sent.clear()
    made = client.post(f"/api/places/{slug}/reservations", json=ask).json()
    client.post(f"/api/reservations/{made['reference']}/cancel", json={"key": made["key"]})
    assert [(who, n["title"]) for who, n in sent] == [("p0", "New request: please answer"), ("p0", "A request was cancelled")]


def test_price_alert_goes_once_when_in_stock_at_that_price(client, shop, sent, db):  # noqa: F811
    slug, head = shop
    iid = add(client, head)[0]["id"]
    url, edit = f"/api/places/{slug}/items/{iid}/price-alert", f"/api/owner/stock/items/{iid}"
    assert client.post(url, json=phone(below_paise=9000)).status_code == 422  # already that price
    assert client.post(url, json=phone(below_paise=8000)).status_code == 201
    assert client.post(url, json=phone(below_paise=8500)).status_code == 201  # replaces the first
    mine = client.post("/api/stock-price-alerts/list", json={"endpoint": FCM + "one"}).json()
    assert [(a["below_paise"], a["item"]) for a in mine] == [(8500, "Toor dal, 500 g")]
    client.put(edit, headers=head, json={**ITEM, "paise": 8800})
    client.put(edit, headers=head, json={**ITEM, "paise": 8000, "stock": "out"})
    assert sent == []
    until = (services.local_today() + timedelta(days=2)).isoformat()
    client.put(edit, headers=head, json={**ITEM, "offer_paise": 8450, "offer_until": until})
    assert [n["title"] for _, n in sent] == ["Toor dal is now ₹84.50"]
    client.put(edit, headers=head, json={**ITEM, "paise": 8000})
    assert len(sent) == 1 and client.post("/api/stock-price-alerts/list", json={"endpoint": FCM + "one"}).json() == []

    client.post(url, json=phone(below_paise=7000))
    aid = client.post("/api/stock-price-alerts/list", json={"endpoint": FCM + "one"}).json()[0]["id"]
    client.post(f"/api/stock-price-alerts/{aid}/delete", json={"endpoint": FCM + "other"})
    assert len(db.scalars(select(StockAlert)).all()) == 1  # not that phone's to remove
    retention.run(db, services.local_today() + timedelta(days=92))
    assert db.scalars(select(StockAlert)).all() == []


def test_a_phone_that_is_gone_is_forgotten(client, shop, monkeypatch, db):  # noqa: F811
    slug, head = shop
    iid = add(client, head)[0]["id"]
    client.post("/api/owner/stock/alerts", headers=head, json=phone())
    monkeypatch.setattr(push, "_deliver", lambda *a, **k: "gone")
    assert client.post(f"/api/places/{slug}/reservations", json={**ASK, "item_id": iid}).status_code == 201
    assert db.scalars(select(StockAlert)).all() == []
    monkeypatch.setattr(push, "_vapid", lambda db: 1 / 0)
    client.post("/api/owner/stock/alerts", headers=head, json=phone())
    assert client.post(f"/api/places/{slug}/reservations", json={**ASK, "item_id": iid}).status_code == 201  # a failed alert never blocks a request
    assert stock.MAX_OPEN_PER_PHONE == 3


def test_price_opt_out_leaves_the_other_phone_subscribed(client, shop, sent):  # noqa: F811
    slug, head = shop
    iid = add(client, head)[0]["id"]
    url = f"/api/places/{slug}/items/{iid}/price-alert"
    first = client.post(url, json=phone("one", below_paise=8500))
    assert first.status_code == 201
    assert client.post(url, json=phone("two", below_paise=8500)).status_code == 201
    remove = f"/api/stock-price-alerts/{first.json()['id']}/delete"
    for _ in range(2):
        assert client.post(remove, json={"endpoint": FCM + "one"}).status_code == 204
    edit = f"/api/owner/stock/items/{iid}"
    client.put(edit, headers=head, json={**ITEM, "paise": 8500, "stock": "out"}).raise_for_status()
    assert not sent
    client.put(edit, headers=head, json={**ITEM, "paise": 8500}).raise_for_status()
    assert [who for who, _ in sent] == ["two"]
