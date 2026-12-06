"""Town stories from residents, scam alert of the week, festival countdown."""

from datetime import date, datetime, time, timedelta

from app import services as svc
from app.models import Event, Holiday
from app.routers.digest import week_of
from app.scam_alerts import ALERTS, alert_for

STORY = {"category": "heritage", "title": "How our village celebrates the Jatara",
         "body": "My grandmother told me how the whole village gathers for the Jatara. " * 60,
         "reporter_name": "Lakshmamma", "contact_phone": "98480 12345", "confirm": "true", "lang": "en"}


def test_town_story_is_checked_then_shown_as_told(client, editor):
    long_body = STORY["body"]
    assert 2500 < len(long_body) <= 5000
    # Long accounts are fine for town stories, not for ordinary news.
    assert client.post("/api/local-news", data={**STORY, "category": "town"}).status_code == 422
    r = client.post("/api/local-news", data=STORY)
    assert r.status_code == 201
    assert client.get("/api/local-news", params={"category": "heritage"}).json() == []  # not before an editor checks it
    row = next(n for n in client.get("/api/admin/local-news", headers=editor).json() if n["reference"] == r.json()["reference"])
    client.post(f"/api/admin/local-news/{row['id']}/status/published", headers=editor)
    pub = client.get("/api/local-news", params={"category": "heritage"}).json()
    assert pub[0]["reporter_name"] == "Lakshmamma" and pub[0]["category"] == "heritage" and "contact_phone" not in pub[0]


def test_scam_alert_turns_over_each_week():
    monday = date(2026, 12, 7)
    same_week = {alert_for(monday + timedelta(days=i))["key"] for i in range(7)}
    assert len(same_week) == 1
    weeks = [alert_for(monday + timedelta(weeks=i))["key"] for i in range(len(ALERTS))]
    assert len(set(weeks)) == len(ALERTS)  # every alert once before any repeats
    for a in ALERTS:
        assert all(a["title"]) and all(a["body"]) and a["more"].startswith("/")


def test_scam_alert_api_and_digest(client, editor):
    a = client.get("/api/scam-alert").json()
    assert a["title_te"] and a["body_kn"] and "1930" in a["help_en"]
    en = client.get("/api/admin/digest", headers=editor).json()["draft"]["text_en"]
    wk = alert_for(week_of(svc.local_today()))
    assert "Scam alert of the week" in en and wk["title_en"] in en and "1930" in en
    assert en.rstrip().endswith("/this-week")


def _at(d: date, hm: time):
    return datetime.combine(d, hm, svc.local_now().tzinfo)


def test_countdown_next_festivals(client, db):
    today = svc.local_today()
    assert client.get("/api/countdown").json() == []
    db.add_all([
        Event(kind="festival", title_en="Test Jatara", title_te="టెస్ట్ జాతర", venue="Temple street", status="published",
              starts_at=_at(today + timedelta(days=5), time(9)), ends_at=_at(today + timedelta(days=7), time(22))),
        Event(kind="festival", title_en="Draft fair", status="draft", starts_at=_at(today + timedelta(days=2), time(9))),
        Event(kind="market", title_en="Cattle fair", status="published", starts_at=_at(today + timedelta(days=1), time(9))),
        Event(kind="festival", title_en="Too far", status="published", starts_at=_at(today + timedelta(days=40), time(9))),
        Event(kind="festival", title_en="Already over", status="published", starts_at=_at(today - timedelta(days=3), time(9)),
              ends_at=_at(today - timedelta(days=2), time(9))),
    ])
    db.add(Holiday(day=today + timedelta(days=10), name_en="Test Sankranti", name_te="టెస్ట్ సంక్రాంతి", kind="festival",
                   source="test", status="published"))
    db.add(Holiday(day=today + timedelta(days=3), name_en="Bank closing", kind="bank", source="test", status="published"))
    db.commit()
    got = client.get("/api/countdown").json()
    assert [c["title_en"] for c in got] == ["Test Jatara", "Test Sankranti"]
    j = got[0]
    assert j["days_left"] == 5 and not j["live"] and j["ends"] == (today + timedelta(days=7)).isoformat() and j["time"] == "09:00"
    # While it is on, it says so (and the page asks for photos).
    db.add(Event(kind="festival", title_en="On now", status="published", all_day=True,
                 starts_at=_at(today, time(0)), ends_at=_at(today + timedelta(days=1), time(23))))
    db.commit()
    now = client.get("/api/countdown").json()[0]
    assert now["title_en"] == "On now" and now["live"] and now["days_left"] == 0 and now["time"] is None
