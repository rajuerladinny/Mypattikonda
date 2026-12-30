import json

import pytest

from app import mandi, push
from app import services as svc
from app.models import PriceAlert

FCM = "https://fcm.googleapis.com/fcm/send/price-test"
KEYS = {"p256dh": "B" + "x" * 86, "auth": "authsecret123"}


@pytest.fixture
def sent(monkeypatch):
    calls = []
    monkeypatch.setattr(push, "webpush", lambda sub, data=None, **kw: calls.append(json.loads(data)))
    return calls


def _subscribe(client, lang="en"):
    client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS, "topics": ["notices"], "lang": lang})


def _price(client, editor, modal, commodity="tomato", market="Pattikonda", day=None):
    day = day or svc.local_today().isoformat()
    return client.put(f"/api/admin/market-prices/{day}", headers=editor, json={
        "min_rupees": modal - 2, "max_rupees": modal + 2, "modal_rupees": modal, "commodity": commodity, "market": market})


def test_alert_fires_once_when_price_crosses(client, editor, sent):
    _subscribe(client)
    r = client.post("/api/push/price-alerts", json={"endpoint": FCM, "commodity": "tomato", "direction": "above", "amount": 20})
    assert r.status_code == 201 and r.json()["threshold_en"] == "₹20/kg"
    assert _price(client, editor, 18).status_code == 200
    assert [s for s in sent if "Tomato is above" in s["title"]] == []
    _price(client, editor, 24)  # correction above the line: alert
    alerts = [s for s in sent if "Tomato is above" in s["title"]]
    assert len(alerts) == 1 and alerts[0]["title"] == "Tomato is above ₹20/kg: now ₹24/kg"
    assert alerts[0]["url"] == "/market-prices?crop=tomato&market=Pattikonda"
    _price(client, editor, 25)  # same day again: no repeat
    assert len([s for s in sent if "Tomato is above" in s["title"]]) == 1


def test_below_alert_in_telugu_per_quintal_and_other_market(client, editor, sent):
    _subscribe(client, lang="te")
    client.post("/api/push/price-alerts", json={"endpoint": FCM, "commodity": "groundnut", "market": "Adoni",
                                                 "direction": "below", "amount": 6000})
    # The admin form sends rupees per kg (₹58/kg = ₹5,800/quintal)
    _price(client, editor, 65, commodity="groundnut", market="Pattikonda")  # different market: nothing
    _price(client, editor, 58, commodity="groundnut", market="Adoni")
    assert len(sent) == 1
    assert sent[0]["title"] == "వేరుశనగ ధర క్వింటాలుకు ₹6,000 కిందికి: క్వింటాలుకు ₹5,800"
    assert "ఆదోని" in sent[0]["body"]


def test_old_days_never_alert(client, editor, sent):
    _subscribe(client)
    client.post("/api/push/price-alerts", json={"endpoint": FCM, "commodity": "tomato", "direction": "above", "amount": 10})
    from datetime import timedelta
    old = (svc.local_today() - timedelta(days=10)).isoformat()
    _price(client, editor, 30, day=old)
    assert sent == []


def test_alert_limits_and_ownership(client, sent, db):
    assert client.post("/api/push/price-alerts", json={"endpoint": FCM, "commodity": "tomato", "direction": "above",
                                                        "amount": 20}).status_code == 404  # alerts not on
    _subscribe(client)
    bad = {"endpoint": FCM, "commodity": "gold", "direction": "above", "amount": 5}
    assert client.post("/api/push/price-alerts", json=bad).status_code == 422
    for i in range(5):
        assert client.post("/api/push/price-alerts", json={"endpoint": FCM, "commodity": "tomato", "direction": "above",
                                                            "amount": 10 + i}).status_code == 201
    assert client.post("/api/push/price-alerts", json={"endpoint": FCM, "commodity": "tomato", "direction": "above",
                                                        "amount": 30}).status_code == 409
    mine = client.post("/api/push/price-alerts/list", json={"endpoint": FCM}).json()
    assert len(mine) == 5
    other = "https://fcm.googleapis.com/fcm/send/someone-else"
    client.post("/api/push/subscribe", json={"endpoint": other, "keys": KEYS})
    assert client.post(f"/api/push/price-alerts/{mine[0]['id']}/delete", json={"endpoint": other}).status_code == 404
    assert client.post(f"/api/push/price-alerts/{mine[0]['id']}/delete", json={"endpoint": FCM}).status_code == 204
    # Turning alerts off removes the price alerts too
    client.post("/api/push/unsubscribe", json={"endpoint": FCM})
    assert db.query(PriceAlert).count() == 0


AGMARK = """Sl no.,District Name,Market Name,Commodity,Variety,Grade,Min Price (Rs./Quintal),Max Price (Rs./Quintal),Modal Price (Rs./Quintal),Price Date
1,Kurnool,Pattikonda,Tomato,Local,FAQ,1200,2000,1600,{d}
2,Kurnool,Adoni,Groundnut,Local,FAQ,5600,6400,6000,{d}
3,Kurnool,Kurnool,Onion,Local,FAQ,1500,2200,1800,{d}
4,Kurnool,Koilkuntla,Onion,Local,FAQ,1500,2200,1800,{d}
"""


def test_import_keeps_three_markets(client, editor):
    d = svc.local_today().strftime("%d %b %Y")
    r = client.post("/api/admin/market-prices/import", headers=editor,
                    files={"file": ("r.csv", AGMARK.format(d=d).encode(), "text/csv")})
    assert r.status_code == 200, r.text
    assert r.json()["markets"] == ["Adoni", "Kurnool", "Pattikonda"]
    assert [m["name"] for m in client.get("/api/markets").json()] == ["Pattikonda", "Adoni", "Kurnool"]
    assert [c["slug"] for c in client.get("/api/commodities", params={"market": "Adoni"}).json()] == ["groundnut"]
    adoni = client.get("/api/market-prices", params={"commodity": "groundnut", "market": "Adoni"}).json()
    assert adoni["unit"] == "quintal" and adoni["latest"]["modal_rupees"] == 60
    assert mandi.market_name("Kurnool(Uzhavar Sandhai)") == "Kurnool" and mandi.market_name("Koilkuntla") is None


def test_unknown_market_rejected(client, editor):
    assert _price(client, editor, 10, market="Mumbai").status_code == 422


def test_one_time_alert_for_a_market_without_reports(client, editor, sent):
    _subscribe(client)
    body = {"endpoint": FCM, "commodity": "paddy", "market": "Adoni", "direction": "above", "once_available": True}
    url = "/api/push/price-alerts"
    first = client.post(url, json=body).json()
    assert first["once_available"] and client.post(url, json=body).json()["id"] == first["id"]
    _price(client, editor, 24, "paddy", "Adoni")
    _price(client, editor, 25, "paddy", "Adoni")
    assert len(sent) == 1 and "Paddy price available" in sent[0]["title"]
    assert not client.post(url + "/list", json={"endpoint": FCM}).json()
