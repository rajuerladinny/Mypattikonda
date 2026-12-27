"""Board exam timetables: well-formed data, each state's own boards, text for search engines and the opt-in reminder.
The dates in these tests are made up."""

import json
from datetime import date, datetime

import pytest

from app import auto_alerts, exam_timetables, push
from app.models import PushSubscription
from app.services import local_now
from tests.test_seo import site  # noqa: F401  (fixture)

PAPERS = [{"id": "a", "day": "2034-03-15", "from": "09:30", "to": "12:45", "name": ["English", "ఇంగ్లిష్", "ಇಂಗ್ಲಿಷ್"]},
          {"id": "b", "day": "2034-03-17", "from": "09:30", "to": "12:45", "name": ["Mathematics", "గణితం", "ಗಣಿತ"]}]


@pytest.fixture
def dates(monkeypatch):
    made_up = json.loads(json.dumps(exam_timetables.all_boards()))
    for b in made_up:
        b["papers"] = PAPERS if b["id"] in ("exam_ap_ssc", "exam_ka_sslc") else []
    monkeypatch.setattr(exam_timetables, "all_boards", lambda: made_up)


def test_the_real_timetables_are_well_formed():
    ids = [b["id"] for b in exam_timetables.all_boards()]
    assert len(set(ids)) == len(ids) and all(len(i) <= 20 for i in ids)
    for b in exam_timetables.all_boards():
        assert b["site"].startswith("https://") and all(b["name"]) and all(b["short"])
        assert not b["papers"] or (b["issued"] and b["source"]), "say which official timetable the dates were copied from"
        assert [p["day"] for p in b["papers"]] == sorted(p["day"] for p in b["papers"])
        assert len({p["id"] for p in b["papers"]}) == len(b["papers"])
        for p in b["papers"]:
            assert date.fromisoformat(p["day"]).month in exam_timetables.MONTH and p["from"] < p["to"] and all(p["name"])


def test_each_state_gets_its_own_boards(client, dates):
    ap = client.get("/api/exam-timetables").json()
    assert [b["id"] for b in ap] == ["exam_ap_ssc", "exam_ap_inter1", "exam_ap_inter2"] and len(ap[0]["papers"]) == 2
    ka = client.get("/api/exam-timetables", headers={"X-Location": "bengaluru"}).json()
    assert [b["id"] for b in ka] == ["exam_ka_sslc", "exam_ka_puc2"]


def test_search_engines_get_every_paper(client, site, dates, monkeypatch):  # noqa: F811
    r = client.get("/exams").text
    assert "Fri, 17 March 2034, 9:30 am – 12:45 pm: Mathematics" in r and "<title>AP 10th class (SSC) and Inter exam time table 2034" in r
    assert "గణితం" in client.get("/exams?lang=te").text
    assert "ಗಣಿತ" in client.get("/bengaluru/exams?lang=kn").text
    assert client.get("/api/sections").json()["exams"] == 2


def test_the_reminder_goes_the_evening_before_once_to_those_who_asked(client, db, dates, monkeypatch):
    sent = []
    monkeypatch.setattr(push, "send_topic", lambda db, topic, title, body, **kw: sent.append((topic, title, body, kw)))
    at = lambda d, h: datetime(2034, 3, d, h, tzinfo=local_now().tzinfo)  # noqa: E731
    assert "exam_ap_ssc" in [t["slug"] for t in client.get("/api/push/config").json()["topics"]]
    assert exam_timetables.send_eve(db, at(16, 18)) == 0  # nobody asked
    keys = {"p256dh": "B" + "x" * 86, "auth": "authsecret123"}
    end = "https://fcm.googleapis.com/fcm/send/exam"
    assert client.post("/api/push/subscribe", json={"endpoint": end, "keys": keys, "topics": ["exam_ap_ssc", "nonsense"]}).status_code == 204
    assert client.post("/api/push/status", json={"endpoint": end}).json()["topics"] == ["exam_ap_ssc"]
    assert exam_timetables.send_eve(db, at(16, 17)) == 0 and exam_timetables.send_eve(db, at(15, 18)) == 0
    assert exam_timetables.send_eve(db, at(16, 18)) == 1 and exam_timetables.send_eve(db, at(16, 19)) == 0
    topic, title, body, kw = sent[0]
    assert topic == "exam_ap_ssc" and title["en"] == "📝 10th class: exam tomorrow, 9:30 am" and body["te"].startswith("గణితం.")
    assert kw["url"] == "/exams" and kw["ttl"] == 6 * 3600 and len(sent) == 1


def test_nobody_gets_the_reminder_without_choosing_it(db):
    from app.routers.push import SubscribeIn

    chosen = SubscribeIn(endpoint="https://example.test", keys={"auth": "a" * 16, "p256dh": "b" * 60}).topics
    assert not set(chosen) & set(exam_timetables.topics())
    assert db.query(PushSubscription).count() == 0 and auto_alerts.EVENING.start == 18
