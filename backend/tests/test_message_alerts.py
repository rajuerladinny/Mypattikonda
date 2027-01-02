"""Somebody writes from any town: an admin's phone hears of it, and one Inbox holds every town's messages."""

from datetime import timedelta

import pytest
from app import contest_alerts, locations, message_alerts, push
from app import services as svc
from app.models import AdminUser, Category, Place, PushSubscription, SiteSetting, Submission
from sqlalchemy import select

FCM = "https://fcm.googleapis.com/fcm/send/"
KEYS = {"p256dh": "B" + "x" * 86, "auth": "authsecret123"}
ADONI, BLR = {"X-Location": "adoni"}, {"X-Location": "bengaluru"}


@pytest.fixture
def phone(monkeypatch):
    """What reached which phone; phone.answer is what the push service says."""
    class Out(list):
        answer = "sent"
    out = Out()
    monkeypatch.setattr(push, "_deliver", lambda sub, vapid, subject, payload, ttl=0: out.append((sub.endpoint[len(FCM):], payload)) or out.answer)
    return out


def _switch(client, editor, on, who="boss", lang="en", **h):
    return client.post("/api/admin/messages/alerts", json={"endpoint": FCM + who, **KEYS, "on": on, "lang": lang}, headers={**editor, **h})


def _write(client, text="Please call me, I have a shop.", town="pattikonda", kind="other"):
    r = client.post("/api/submissions", json={"kind": kind, "message": text, "reply_contact": "9876500000"}, headers={"X-Location": town})
    assert r.status_code == 201
    return r.json()["reference"]


def _run(db, hour=12, days=0):
    db.expire_all()
    now = (svc.local_now() + timedelta(days=1 + days)).replace(hour=hour, minute=30)
    with locations.using("pattikonda"):
        return message_alerts.send_new(db, now)


def test_the_phone_hears_once_and_learns_nothing_private(client, db, editor, phone):
    _write(client, "Sent before the alerts were on")
    assert _switch(client, editor, None).json() == {"on": False} and _switch(client, editor, True).json() == {"on": True}
    assert [p["title"] for _, p in phone] == ["✉️ Message alerts are on"]  # at once, so the admin sees that it works
    assert _switch(client, editor, True).json() == {"on": True} and len(phone) == 1  # a second tap says nothing more
    phone.clear()
    _write(client, town="adoni")
    assert [_run(db, h) for h in (6, 21, 23)] == [0, 0, 0]  # asleep
    assert [_run(db), _run(db)] == [1, 0]
    who, told = phone[0]
    assert who == "boss" and told["title"] == "✉️ New message · Adoni" and told["url"] == "/admin?tab=Inbox"
    assert "shop" not in str(told) and "98765" not in str(told)


def test_several_towns_and_forms_make_one_message(client, db, editor, phone):
    _switch(client, editor, True, lang="te")
    phone.clear()
    _write(client)
    _write(client, town="adoni")
    assert client.post("/api/feedback", json={"rating": 4, "wants": []}, headers=ADONI).status_code == 201  # a tap on a face isn't a message
    assert client.post("/api/feedback", json={"rating": 2, "wants": [], "body": "Bus times are old"}, headers=ADONI).status_code == 201
    db.rollback()  # the time a row came is when its transaction began
    shops = db.scalar(select(Category).where(Category.group_key == "shops"))
    with locations.using("adoni"):
        db.add(Place(slug="ravi-store", category_id=shops.id, name_en="Ravi Store", source="Owner application", status="draft"))
        db.commit()
    assert _run(db) == 1
    assert phone[0][1]["title"] == "✉️ 4 కొత్త సందేశాలు" and phone[0][1]["body"] == "ఆదోని 3 · పత్తికొండ 1"
    rows = {(r["slug"], r["kind"]): (r["count"], r["path"]) for r in client.get("/api/admin/messages/waiting", headers=editor).json()}
    assert rows[("adoni", "feedback")] == (1, "/adoni/admin?tab=Feedback") and rows[("adoni", "shops")] == (1, "/adoni/admin?tab=Listings")
    assert rows[("pattikonda", "messages")] == (1, "/admin?tab=Inbox")


def test_a_message_that_reached_no_phone_is_tried_again(client, db, editor, phone):
    _switch(client, editor, True)
    _write(client)
    phone.answer = "failed"
    assert _run(db) == 0
    phone.answer = "sent"
    assert [_run(db), _run(db)] == [1, 0]


def test_nobody_asked_nothing_is_sent_or_kept(client, db, editor, phone):
    _write(client)
    assert _run(db) == 0 and not phone and db.get(SiteSetting, message_alerts.KEY) is None


def test_only_an_admin_of_every_town_can_ask(client, db, editor, phone):
    assert client.post("/api/admin/messages/alerts", json={"endpoint": FCM + "x", **KEYS, "on": True}).status_code == 401
    assert _switch(client, editor, True).status_code == 200
    for topics in (["message_check", "notices"], ["prices"]):  # the public form neither adds it nor takes it away
        for who in ("boss", "resident"):
            assert client.post("/api/push/subscribe", json={"endpoint": FCM + who, "keys": KEYS, "topics": topics}).status_code == 204
    db.expire_all()
    kept = {s.endpoint[len(FCM):]: sorted(s.topics) for s in db.scalars(select(PushSubscription))}
    assert kept == {"boss": ["message_check", "prices"], "resident": ["prices"]}
    # The photo reminder is a separate choice on the same phone.
    photo = lambda on: client.post("/api/admin/contest/reminder", json={"endpoint": FCM + "boss", **KEYS, "on": on}, headers=editor).json()["on"]  # noqa: E731
    assert photo(None) is False and photo(True) is True and contest_alerts.CHECKERS != message_alerts.READERS
    assert _switch(client, editor, False, **ADONI).json() == {"on": False} and photo(None) is True
    me = db.scalar(select(AdminUser).where(AdminUser.role == "admin"))
    me.location_id = locations.get("pattikonda").id
    db.commit()
    assert _switch(client, editor, True).status_code == 403 and client.get("/api/admin/messages/waiting", headers=editor).status_code == 403
    assert client.get("/api/admin/submissions?everywhere=true", headers=editor).status_code == 403
    assert client.get("/api/admin/submissions", headers=editor).status_code == 200
    me.location_id, me.role = None, "editor"
    db.commit()
    assert client.get("/api/admin/submissions?everywhere=true", headers=editor).status_code == 403


def test_one_inbox_for_every_town(client, db, editor):
    here, there = _write(client, "From Pattikonda, hello"), _write(client, "ಬೆಂಗಳೂರಿನಿಂದ ಸಂದೇಶ", "bengaluru")
    assert [m["reference"] for m in client.get("/api/admin/submissions", headers=editor).json()] == [here]
    rows = client.get("/api/admin/submissions?everywhere=true&status_filter=new", headers=editor).json()
    assert [(m["reference"], m["town"]["slug"]) for m in rows] == [(there, "bengaluru"), (here, "pattikonda")]
    assert client.patch(f"/api/admin/submissions/{there}", headers=editor, json={"status": "resolved"}).status_code == 404
    assert client.patch(f"/api/admin/submissions/{there}", headers={**editor, **BLR}, json={"status": "resolved"}).status_code == 200
    assert [m["reference"] for m in client.get("/api/admin/submissions?everywhere=true&status_filter=new", headers=editor).json()] == [here]
    with locations.all_towns():
        assert db.query(Submission).count() == 2


def test_a_listing_is_looked_up_in_the_town_the_message_is_for(client, db, editor):
    shops = db.scalar(select(Category).where(Category.group_key == "shops"))
    for town, name in (("adoni", "Sri Sai Medicals"), ("pattikonda", "Lakshmi Stores")):
        with locations.using(town):
            db.add(Place(slug="a-shop", category_id=shops.id, name_en=name, status="published"))
            db.commit()
    _write(client, "Please add Sri Sai Medicals near the bus stand", "adoni", "new_listing")
    _write(client, "Please add Sri Sai Medicals near the bus stand", "pattikonda", "new_listing")
    rows = client.get("/api/admin/submissions?everywhere=true", headers=editor).json()
    assert {m["town"]["slug"]: [p["name_en"] for p in m["possibly_listed"]] for m in rows} == {"adoni": ["Sri Sai Medicals"], "pattikonda": []}
