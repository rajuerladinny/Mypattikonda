"""The alert when the Sankranti contest opens, the "photos waiting" message for admins, and the winner's photo."""

from datetime import date, datetime, timedelta

import pytest
from app import contest_alerts, locations, push, sankranti
from app import services as svc
from app.models import ContestEntry, ContestVote, PushSubscription
from app.routers import contest

from .test_contest import _send

MONDAY = date(2027, 1, 11)
FCM = "https://fcm.googleapis.com/fcm/send/"
KEYS = {"p256dh": "B" + "x" * 86, "auth": "authsecret123"}


def _at(day: date, hour: int) -> datetime:
    return datetime(day.year, day.month, day.day, hour, 5, tzinfo=svc.local_now().tzinfo)


@pytest.fixture
def sent(monkeypatch):
    out = []
    monkeypatch.setattr(sankranti, "WEEK", MONDAY)
    monkeypatch.setattr(contest.svc, "local_today", lambda: MONDAY)
    monkeypatch.setattr(push, "_deliver", lambda sub, vapid, subject, payload, ttl=0: out.append((sub.endpoint[len(FCM):], payload)) or "sent")
    return out


def _phone(client, name, topics, lang="te", town="pattikonda"):
    assert client.post("/api/push/subscribe", json={"endpoint": FCM + name, "keys": KEYS, "topics": topics, "lang": lang},
                       headers={"X-Location": town}).status_code == 204


def test_opening_goes_once_to_festival_phones_in_their_language(client, db, editor, sent):
    _phone(client, "te", ["events"])
    _phone(client, "en", ["events", "notices"], "en")
    _phone(client, "other", ["prices"])
    _phone(client, "kn", ["events"], "kn", "bengaluru")
    _phone(client, "blr-en", ["events"], "en", "bengaluru")
    for when in (_at(MONDAY, 9), _at(MONDAY, 20), _at(MONDAY - timedelta(days=1), 10), _at(MONDAY + timedelta(days=1), 10)):
        with locations.using("pattikonda"):
            assert contest_alerts.send_open(db, when) == 0
    for town in ("pattikonda", "bengaluru"):
        with locations.using(town):
            assert [contest_alerts.send_open(db, _at(MONDAY, h)) for h in (10, 11)] == [1, 0]
    got = {who: (p["title"], p["body"], p["url"]) for who, p in sent}
    assert len(sent) == 4 and set(got) == {"te", "en", "kn", "blr-en"}
    assert got["te"] == ("🌸 ముగ్గుల ఫోటో పోటీ మొదలైంది", "మీ ఇంటి ముందు వేసిన ముగ్గు ఫోటో పంపండి, నచ్చిన దానికి ఓటు వేయండి. ఆదివారం వరకు.", "/sankranti")
    assert got["kn"][0] == "🌸 ರಂಗೋಲಿ ಫೋಟೋ ಸ್ಪರ್ಧೆ ಆರಂಭ" and got["kn"][2] == "/bengaluru/sankranti"
    assert got["en"][0] == "🌸 Muggulu photo contest is open" and got["blr-en"][0] == "🌸 Rangoli photo contest is open"


def test_no_opening_alert_where_the_contest_is_switched_off(client, db, editor, sent):
    _phone(client, "te", ["events"])
    client.put("/api/admin/contest", json={"on": False}, headers=editor)
    db.expire_all()
    with locations.using("pattikonda"):
        assert contest_alerts.send_open(db, _at(MONDAY, 10)) == 0
    assert sent == []


def test_admins_hear_about_waiting_photos_in_every_town(client, db, editor, sent, monkeypatch):
    monkeypatch.setattr(locations, "published", lambda: [locations.get("pattikonda"), locations.get("adoni")])
    ask = lambda on, who="boss", **h: client.post("/api/admin/contest/reminder", json={"endpoint": FCM + who, **KEYS, "on": on}, headers={**editor, **h})  # noqa: E731
    assert client.post("/api/admin/contest/reminder", json={"endpoint": FCM + "x", **KEYS, "on": True}).status_code == 401
    _phone(client, "boss", ["notices"], "en")
    assert ask(None).json() == {"on": False} and ask(True).json() == {"on": True}
    status = lambda: client.post("/api/push/status", json={"endpoint": FCM + "boss"}).json()  # noqa: E731
    assert status()["topics"] == ["notices"]  # not one of the public choices
    _phone(client, "boss", ["prices"], "en")  # changing those keeps the reminder
    assert ask(None).json() == {"on": True} and ask(None, **{"X-Location": "adoni"}).json() == {"on": True}
    _phone(client, "resident", ["photo_check", "events"], "en")  # nobody else can add themselves
    with locations.using("pattikonda"):
        assert contest_alerts.remind(db, _at(MONDAY, 12)) == 0  # nothing waiting
        for town, n in (("pattikonda", 1), ("adoni", 2)):
            with locations.using(town):
                db.add_all([ContestEntry(week=MONDAY, name="Sita", storage_key=f"{town}{i}", variants=[], width=8, height=6, sender_hash=f"s{i}", status="pending") for i in range(n)])
                db.commit()
        assert contest_alerts.remind(db, _at(MONDAY, 10)) == 0
        assert [contest_alerts.remind(db, _at(MONDAY, h)) for h in (12, 13, 19, 20)] == [1, 0, 1, 0]
    assert [who for who, _ in sent] == ["boss", "boss"]
    assert sent[0][1]["title"] == "📸 3 photos waiting for you" and sent[0][1]["body"].startswith("Adoni 2 · Pattikonda 1")
    assert sent[0][1]["url"] == "/adoni/admin?tab=Photo%20contest"
    rows = client.get("/api/admin/contest/waiting", headers=editor).json()
    assert [(r["slug"], r["count"], r["path"]) for r in rows] == [("adoni", 2, "/adoni/admin?tab=Photo%20contest"), ("pattikonda", 1, "/admin?tab=Photo%20contest")]
    tasks = {t["key"]: t for t in client.get("/api/admin/today", headers=editor).json()["tasks"]}
    assert tasks["photos"]["count"] == 1
    assert ask(False).json() == {"on": False} and status()["topics"] == ["prices"]
    assert ask(True, "new").json() == {"on": True} and ask(False, "new").json() == {"on": False}
    assert db.query(PushSubscription).filter_by(endpoint=FCM + "new").count() == 0


def test_only_a_finished_weeks_winning_photo_is_handed_out(client, db, sent, monkeypatch):
    assert _send(client).status_code == 201 and _send(client).status_code == 201
    first, second = db.query(ContestEntry).order_by(ContestEntry.id).all()
    first.status = second.status = "approved"
    db.add(ContestVote(week=MONDAY, entry_id=second.id, voter_hash="v", ip_hash="i"))
    db.commit()
    get = lambda e: client.get(f"/api/contest/winners/{e}/photo")  # noqa: E731
    assert get(second.id).status_code == 404  # the week is still on
    monkeypatch.setattr(contest.svc, "local_today", lambda: MONDAY + timedelta(days=7))
    r = get(second.id)
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/") and len(r.content) > 50
    assert get(first.id).status_code == 404 and get(999999).status_code == 404
