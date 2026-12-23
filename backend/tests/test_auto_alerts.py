"""Alerts the site works out by itself: Ekadashi/Purnima/Amavasya and heat/heavy-rain warnings."""

from datetime import date, datetime, time

from app import auto_alerts, locations, panchang, push, weather
from app import services as svc

PTK = (15.40, 77.50)  # Pattikonda


def _at(day: str, hour: int) -> datetime:
    return datetime.combine(date.fromisoformat(day), time(hour, 0), tzinfo=svc.local_now().tzinfo)


def test_special_days_match_printed_calendars():
    got = {(d["date"], d["kind"]) for d in panchang.special_days(date(2025, 10, 15), 85, *PTK)}
    assert ("2025-10-17", "ekadashi") in got  # Rama Ekadashi
    assert ("2025-10-21", "amavasya") in got  # Deepavali (Lakshmi puja) Amavasya
    assert ("2025-11-05", "purnima") in got  # Kartika Purnima
    assert ("2025-12-30", "ekadashi") in got  # Vaikuntha Ekadashi
    assert ("2026-01-03", "purnima") in got
    names = {d["date"]: d["name"]["en"] for d in panchang.special_days(date(2025, 12, 29), 6, *PTK)}
    assert names == {"2025-12-30": "Pushya Shukla Ekadashi", "2026-01-03": "Pushya Purnima"}
    # about two Ekadashis, one Purnima and one Amavasya a month, never the same tithi on two days running
    days = panchang.special_days(date(2026, 1, 1), 365, *PTK)
    kinds = [d["kind"] for d in days]
    assert 23 <= kinds.count("ekadashi") <= 26 and 12 <= kinds.count("purnima") <= 13 and 12 <= kinds.count("amavasya") <= 13
    dates = [date.fromisoformat(d["date"]) for d in days]
    assert all((b - a).days >= 3 for a, b in zip(dates, dates[1:]))


def test_special_api_follows_the_switch(client, editor):
    assert "tithi" not in [t["slug"] for t in client.get("/api/push/config").json()["topics"]]
    assert client.get("/api/panchang/special").json() == {"enabled": False, "days": []}
    client.put("/api/admin/panchang", headers=editor, json={"on": True, "compared_with": "Printed panchangam, 1-7 Dec"})
    assert "tithi" in [t["slug"] for t in client.get("/api/push/config").json()["topics"]]  # now offered
    r = client.get("/api/panchang/special?days=40").json()
    assert r["enabled"] and len(r["days"]) >= 3 and r["days"][0]["in_days"] >= 0
    assert {d["kind"] for d in r["days"]} == {"ekadashi", "purnima", "amavasya"}


FORECAST = {"days": [
    {"date": "2027-04-20", "min_c": 27, "max_c": 41, "rain_mm": 0, "rain_prob": 0, "symbol": "clearsky_day"},
    {"date": "2027-04-21", "min_c": 29, "max_c": 43, "rain_mm": 0, "rain_prob": 0, "symbol": "clearsky_day"},
    {"date": "2027-04-22", "min_c": 30, "max_c": 46, "rain_mm": 34.2, "rain_prob": 90, "symbol": "rain"},
    {"date": "2027-04-23", "min_c": 30, "max_c": 47, "rain_mm": 0, "rain_prob": 0, "symbol": "clearsky_day"},
]}


def test_weather_warnings_from_the_forecast():
    w = weather.warnings(FORECAST, "2027-04-20")
    assert [(x["date"], x["kind"]) for x in w] == [("2027-04-21", "heat"), ("2027-04-22", "severe_heat"), ("2027-04-22", "heavy_rain")]
    assert w[0]["title"]["te"] == "చాలా వేడి రోజు" and "water" in w[0]["tips"]["en"]
    assert weather.warnings(None) == [] and weather.warnings({"days": []}) == []


def test_weather_alerts_evening_before_and_once(db, monkeypatch):
    sent = []
    monkeypatch.setattr(push, "send_topic", lambda db, topic, title, body, url="/", tag=None, area_id=None:
                        sent.append((locations.here().slug, topic, title["en"], url)))
    assert auto_alerts.send_weather(db, _at("2027-04-20", 14), FORECAST) == 0  # afternoon: nothing
    assert auto_alerts.send_weather(db, _at("2027-04-20", 18), FORECAST) == 1  # tomorrow is very hot
    assert sent[-1] == ("pattikonda", "weather", "🥵 Tomorrow: Very hot day (43°C)", "/weather")
    assert auto_alerts.send_weather(db, _at("2027-04-20", 19), FORECAST) == 0  # never twice
    assert auto_alerts.send_weather(db, _at("2027-04-21", 7), FORECAST) == 0  # already warned last evening
    assert auto_alerts.send_weather(db, _at("2027-04-21", 18), FORECAST) == 2  # heat and rain for the 22nd
    assert sent[-1][2] == "🌧️ Tomorrow: Heavy rain likely (34 mm)"
    with locations.using("bengaluru"):
        assert auto_alerts.send_weather(db, _at("2027-04-20", 18), FORECAST) == 1  # each town its own


def test_tithi_alert_only_when_switched_on(client, editor, db, monkeypatch):
    sent = []
    monkeypatch.setattr(push, "send_topic", lambda db, topic, title, body, url="/", tag=None, area_id=None:
                        sent.append((topic, title, url)))
    eve = _at("2025-12-29", 19)  # the evening before Vaikuntha Ekadashi
    assert auto_alerts.send_tithi(db, eve) == 0  # panchangam not switched on yet
    client.put("/api/admin/panchang", headers=editor, json={"on": True, "compared_with": "Printed panchangam"})
    db.expire_all()
    assert auto_alerts.send_tithi(db, _at("2025-12-29", 9)) == 0  # only in the evening
    assert auto_alerts.send_tithi(db, eve) == 1
    assert auto_alerts.send_tithi(db, eve) == 0
    topic, title, url = sent[0]
    assert topic == "tithi" and url == "/timings"
    assert title["en"] == "🪔 Tomorrow: Pushya Shukla Ekadashi" and title["te"].startswith("🪔 రేపు: పుష్య")
    assert auto_alerts.send_tithi(db, _at("2025-12-31", 19)) == 0  # 1 January is an ordinary day


def test_weather_api_has_warnings(client, db, monkeypatch):
    from app.models import SiteSetting
    db.add(SiteSetting(key=weather.cache_key(), value={**FORECAST, "current": {}, "rain_alert": None,
                                                       "fetched_at": svc.local_now().isoformat(), "attribution": "x"}))
    db.commit()
    monkeypatch.setattr(svc, "local_today", lambda: date(2027, 4, 22))
    w = client.get("/api/weather").json()["warnings"]
    assert [x["kind"] for x in w] == ["severe_heat", "heavy_rain", "severe_heat"]


def test_event_eve_opt_in_calendar_and_duplicate_prevention(db, monkeypatch):
    from datetime import timedelta
    from app.models import Event, PushSubscription
    from app.routers.push import SubscribeIn

    assert "event_eve" not in SubscribeIn(endpoint="https://example.test", keys={"auth": "a"*16, "p256dh": "b"*60}).topics
    now = _at("2034-01-10", 18)
    tomorrow = now + timedelta(days=1)
    db.add_all([
        Event(title_en="Fair", title_te="సంత", starts_at=tomorrow, status="published"),
        Event(title_en="Weekly", starts_at=tomorrow - timedelta(days=7), weekly_weekday=tomorrow.weekday(), status="published"),
        Event(title_en="Hidden", starts_at=tomorrow, status="draft"),
        Event(title_en="Later", starts_at=_at("2034-01-12", 0), status="published"),
        Event(title_en="Earlier", starts_at=now, ends_at=tomorrow, status="published"),
    ])
    db.commit()
    sent = []
    monkeypatch.setattr(push, "send_topic", lambda db, topic, title, body, **kw: sent.append((topic, body, kw)))
    assert auto_alerts.send_event_eve(db, now) == 0
    db.add(PushSubscription(endpoint="https://example.test/events", auth="sample", p256dh="sample", topics=["event_eve"]))
    db.commit()
    assert auto_alerts.send_event_eve(db, now - timedelta(minutes=1)) == 0
    assert auto_alerts.send_event_eve(db, now) == 1
    assert auto_alerts.send_event_eve(db, now + timedelta(hours=1)) == 0
    assert len(sent) == 1
    topic, body, options = sent[0]
    assert topic == "event_eve" and body["en"] == "Fair · Weekly" and "సంత" in body["te"]
    assert options["url"] == "/events" and options["ttl"] == 21600
