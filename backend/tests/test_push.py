import json
from datetime import datetime, timedelta, timezone

import pytest
from pywebpush import WebPushException

from app import push
from app.models import PushSubscription

FCM = "https://fcm.googleapis.com/fcm/send/abc123"
MOZ = "https://updates.push.services.mozilla.com/wpush/v2/xyz"
KEYS = {"p256dh": "B" + "x" * 86, "auth": "authsecret123"}


@pytest.fixture
def sent(monkeypatch):
    calls = []

    def fake(sub, data=None, **kw):
        calls.append((sub["endpoint"], json.loads(data), kw))
        if "gone" in sub["endpoint"]:
            class R:
                status_code = 410
            raise WebPushException("gone", response=R())
        return None

    monkeypatch.setattr(push, "webpush", fake)
    return calls


def test_config_generates_and_keeps_a_key(client):
    a = client.get("/api/push/config").json()
    b = client.get("/api/push/config").json()
    assert a["public_key"] == b["public_key"] and len(a["public_key"]) == 87
    assert [t["slug"] for t in a["topics"]] == ["week", "event_eve", "notices", "prices", "events", "exams", "morning", "missing", "tirumala", "deadlines", "weather"]


def test_subscribe_update_status_unsubscribe(client, db):
    r = client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS, "topics": ["notices", "bogus"], "lang": "te"})
    assert r.status_code == 204
    st = client.post("/api/push/status", json={"endpoint": FCM}).json()
    assert st == {"subscribed": True, "topics": ["notices"], "lang": "te", "area": None}
    client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS, "topics": ["prices", "events"]})
    assert client.post("/api/push/status", json={"endpoint": FCM}).json()["topics"] == ["events", "prices"]
    # No topics = unsubscribe
    client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS, "topics": []})
    assert client.post("/api/push/status", json={"endpoint": FCM}).json()["subscribed"] is False
    client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS})
    assert client.post("/api/push/unsubscribe", json={"endpoint": FCM}).status_code == 204
    assert db.query(PushSubscription).count() == 0


def test_only_real_push_services_accepted(client):
    for bad in ("http://fcm.googleapis.com/x", "https://evil.example.com/push", "https://fcm.googleapis.com.evil.com/x",
                "https://169.254.169.254/latest"):
        r = client.post("/api/push/subscribe", json={"endpoint": bad, "keys": KEYS})
        assert r.status_code == 422, bad


def test_admin_send_in_each_language_and_cleanup(client, editor, writer, sent, db):
    client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS, "topics": ["events"], "lang": "te"})
    client.post("/api/push/subscribe", json={"endpoint": MOZ, "keys": KEYS, "topics": ["events", "notices"]})
    client.post("/api/push/subscribe", json={"endpoint": MOZ + "gone", "keys": KEYS, "topics": ["events"]})
    assert client.get("/api/admin/push").status_code == 401
    stats = client.get("/api/admin/push", headers=writer).json()
    assert stats == {"subscribers": 3, "by_topic": {"rentals": 0, "week": 0, "event_eve": 0, "notices": 1, "prices": 0, "events": 3, "exams": 0, "morning": 0, "missing": 0, "tirumala": 0, "deadlines": 0, "weather": 0, "tithi": 0, "games": 0},
                     "by_area": {}}
    body = {"topic": "events", "title_en": "Ugadi tomorrow", "title_te": "రేపు ఉగాది", "body_en": "Fair at 6 pm", "url": "/events"}
    r = client.post("/api/admin/push/send", headers=editor, json=body).json()
    assert r == {"sent": 2, "removed": 1, "failed": 0}
    by = {e: p for e, p, _ in sent}
    assert by[FCM]["title"] == "రేపు ఉగాది" and by[FCM]["body"] == "Fair at 6 pm"  # Telugu body missing -> English
    assert by[MOZ]["title"] == "Ugadi tomorrow" and by[MOZ]["url"] == "/events"
    assert sent[0][2]["vapid_claims"]["sub"].startswith("mailto:")
    assert db.query(PushSubscription).count() == 2
    assert client.post("/api/admin/push/send", headers=editor, json={**body, "url": "https://evil.example"}).status_code == 422
    assert client.post("/api/admin/push/send", headers=editor, json={**body, "topic": "x"}).status_code == 422


def test_publishing_a_notice_notifies_once(client, editor, sent):
    client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS, "topics": ["notices"]})
    now = datetime.now(timezone.utc)
    n = client.post("/api/admin/notices", headers=editor, json={
        "kind": "power", "title_en": "Power cut 10am-2pm", "title_te": "కరెంట్ కోత", "area": "Main Bazaar",
        "starts_at": now.isoformat(), "ends_at": (now + timedelta(hours=4)).isoformat()}).json()
    assert sent == []  # drafts don't notify
    client.post(f"/api/admin/notices/{n['id']}/status/published", headers=editor)
    assert len(sent) == 1 and sent[0][1]["title"] == "Power cut 10am-2pm" and sent[0][1]["body"] == "Main Bazaar"
    assert sent[0][1]["url"] == "/notices"
    client.post(f"/api/admin/notices/{n['id']}/status/published", headers=editor)
    assert len(sent) == 1


def test_todays_tomato_price_notifies_once(client, editor, sent):
    from app.services import local_today
    client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS, "topics": ["prices"], "lang": "te"})
    today = local_today().isoformat()
    body = {"min_rupees": 12, "max_rupees": 20, "modal_rupees": 16.5, "commodity": "tomato"}
    client.put(f"/api/admin/market-prices/{today}", headers=editor, json=body)
    client.put(f"/api/admin/market-prices/{today}", headers=editor, json=body)  # correction: no second alert
    client.put(f"/api/admin/market-prices/{today}", headers=editor, json={**body, "commodity": "onion"})
    assert len(sent) == 1
    assert sent[0][1]["title"] == "నేటి టమాటా ధర: ₹16.5/కిలో"


def test_push_key_never_in_activity_log(client, editor, db):
    from app.audit import current_editor_id
    from app.models import AuditLog
    current_editor_id.set(1)
    try:
        push.public_key(db)  # generated while an editor is "signed in"
    finally:
        current_editor_id.set(None)
    assert not [a for a in db.query(AuditLog).all() if a.entity == "site_settings"]


BLR = {"X-Location": "bengaluru"}


def test_city_area_notices_reach_only_that_area(client, editor, sent):
    """Bengaluru: a water cut in Whitefield goes to Whitefield phones; a city-wide notice goes to all."""
    for end, area in ((FCM, "whitefield"), (MOZ, "jayanagar"), (MOZ + "2", None), (MOZ + "3", "no-such-area")):
        client.post("/api/push/subscribe", headers=BLR, json={"endpoint": end, "keys": KEYS, "topics": ["notices"], "area": area})
    assert client.post("/api/push/status", headers=BLR, json={"endpoint": FCM}).json()["area"] == "whitefield"
    assert client.post("/api/push/status", headers=BLR, json={"endpoint": MOZ + "3"}).json()["area"] is None
    assert client.get("/api/admin/push", headers={**editor, **BLR}).json()["by_area"] == {"whitefield": 1, "jayanagar": 1}
    base = {"topic": "notices", "title_en": "Water supply off", "url": "/notices"}
    r = client.post("/api/admin/push/send", headers={**editor, **BLR}, json={**base, "area": "whitefield"}).json()
    assert r["sent"] == 1 and sent[-1][0] == FCM and sent[-1][1]["url"] == "/bengaluru/notices"
    sent.clear()
    assert client.post("/api/admin/push/send", headers={**editor, **BLR}, json=base).json()["sent"] == 4
    assert client.post("/api/admin/push/send", headers={**editor, **BLR}, json={**base, "area": "nowhere"}).status_code == 422


def test_area_ignored_in_a_town(client, editor, sent):
    """In a town (Pattikonda and its villages) every phone still gets every notice."""
    client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS, "topics": ["notices"], "area": "whitefield"})
    assert client.post("/api/push/status", json={"endpoint": FCM}).json()["area"] is None


def test_publishing_an_area_notice_in_a_city(client, editor, sent):
    for end, area in ((FCM, "whitefield"), (MOZ, "jayanagar")):
        client.post("/api/push/subscribe", headers=BLR, json={"endpoint": end, "keys": KEYS, "topics": ["notices"], "area": area})
    now = datetime.now(timezone.utc)
    n = client.post("/api/admin/notices", headers={**editor, **BLR}, json={
        "kind": "water", "title_en": "No water supply today", "town_slug": "whitefield", "starts_at": now.isoformat()}).json()
    client.post(f"/api/admin/notices/{n['id']}/status/published", headers={**editor, **BLR})
    assert [e for e, _, _ in sent] == [FCM]


def test_a_new_alert_address_takes_every_alert_with_it(client, db):
    """The browser changed the phone's address: sign-ups in both towns move, with their choices."""
    new, new_keys = MOZ, {"p256dh": "C" + "y" * 86, "auth": "newsecret456"}
    for town, topics in (("pattikonda", ["prices"]), ("adoni", ["events"])):
        client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS, "topics": topics}, headers={"X-Location": town})
    assert client.post("/api/push/renew", json={"old_endpoint": FCM, "endpoint": new, "keys": new_keys}).status_code == 204
    for town, topics in (("pattikonda", ["prices"]), ("adoni", ["events"])):
        def status(endpoint):
            return client.post("/api/push/status", json={"endpoint": endpoint}, headers={"X-Location": town}).json()
        assert status(new)["topics"] == topics and not status(FCM)["subscribed"]
    assert {(s.p256dh, s.auth) for s in db.query(PushSubscription)} == {(new_keys["p256dh"], new_keys["auth"])}


def test_renewing_keeps_a_fresh_sign_up_and_refuses_other_servers(client):
    client.post("/api/push/subscribe", json={"endpoint": FCM, "keys": KEYS, "topics": ["prices"]})
    client.post("/api/push/subscribe", json={"endpoint": MOZ, "keys": KEYS, "topics": ["events"]})
    assert client.post("/api/push/renew", json={"old_endpoint": FCM, "endpoint": MOZ, "keys": KEYS}).status_code == 204
    assert client.post("/api/push/status", json={"endpoint": MOZ}).json()["topics"] == ["events"]
    for old, status_code in ((FCM, 422), ("https://fcm.googleapis.com/fcm/send/unknown", 422)):
        assert client.post("/api/push/renew", json={"old_endpoint": old, "endpoint": "https://evil.example.com/x", "keys": KEYS}).status_code == status_code
    assert client.post("/api/push/renew", json={"old_endpoint": "https://fcm.googleapis.com/fcm/send/unknown", "endpoint": MOZ, "keys": KEYS}).status_code == 204
