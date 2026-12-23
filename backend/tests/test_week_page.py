"""This week's page writes itself in every town, and never touches what an editor saved or hid."""

from datetime import date, datetime, timedelta

import pytest
from sqlalchemy import null, select

from app import locations, page_facts, week_page, weather
from app import services as svc
from app.models import Deadline, Notice, SiteSetting, WeeklyDigest

NOW = datetime.combine(date(2026, 12, 23), datetime.min.time(), svc.local_now().tzinfo).replace(hour=10)  # a Wednesday
MONDAY = date(2026, 12, 21)


def _forecast(rain=0.0, hot=29):
    days = [{"date": (NOW.date() + timedelta(days=i)).isoformat(), "min_c": 18 + i % 2, "max_c": hot if i == 2 else 29,
             "rain_mm": rain if i == 1 else 0.3, "rain_prob": None, "symbol": "clearsky_day"} for i in range(7)]
    return {"current": {"temp_c": 25, "symbol": None}, "days": days, "rain_alert": None, "stale": False}


@pytest.fixture
def week(monkeypatch, db):
    """Wednesday 23 December 2026, no forecast unless a test gives one."""
    monkeypatch.setattr(svc, "local_now", lambda: NOW)
    monkeypatch.setattr(svc, "local_today", lambda: NOW.date())
    sky = {"now": None}
    monkeypatch.setattr(weather, "get_forecast", lambda *_a, **_k: sky["now"])
    return sky


def _last_date(db, title, day, **more):
    db.add(Deadline(kind="scheme", title_en=title, last_day=day, source_url="https://scholarships.gov.in/", checked_on=NOW.date(),
                    status="published", state=null(), **more))  # no state: it applies everywhere
    db.commit()


def test_a_page_with_last_dates_and_weather_appears_by_itself(client, db, week):
    week["now"] = _forecast(rain=12, hot=43)
    _last_date(db, "Test scholarship", date(2026, 12, 31), title_te="టెస్ట్ స్కాలర్‌షిప్", title_kn="ಟೆಸ್ಟ್ ವಿದ್ಯಾರ್ಥಿವೇತನ")
    _last_date(db, "Too far away", date(2027, 1, 4))
    _last_date(db, "Closed on Monday", MONDAY)
    assert week_page.write(db, NOW) == "new"
    d = client.get("/api/this-week").json()["digest"]
    en, te = d["text_en"], d["text_te"]
    assert d["by_site"] and d["week_start"] == "2026-12-21" and d["status"] == "published"
    assert "Thu 31 Dec:\n• Test scholarship" in en and "/deadlines" in en and "Too far" not in en and "Closed on Monday" not in en
    assert "• Wed 23 – Sun 27: 18–43°C" in en and "• Rain likely: Thu 24 (12 mm)" in en and "• Very hot day: Fri 25 (43°C)" in en
    assert "MET Norway" in en and "గురు 31 డిసెంబర్:\n• టెస్ట్ స్కాలర్‌షిప్" in te and "వర్షం అవకాశం" in te
    assert en.index("Last dates") < en.index("Weather") < en.index("Scam alert")
    assert week_page.write(db, NOW) is None  # nothing changed
    assert page_facts.filled(db)["this-week"]
    with locations.using("bengaluru"):
        assert week_page.write(db, NOW) == "new"
        kn = db.scalar(select(WeeklyDigest)).text_te
        assert "ಟೆಸ್ಟ್ ವಿದ್ಯಾರ್ಥಿವೇತನ" in kn and "ಡಿಸೆಂಬರ್" in kn and "ಮಳೆ ಸಾಧ್ಯತೆ" in kn


def test_it_follows_changes_through_the_week(db, week):
    n = Notice(kind="power", title_en="Power cut on Friday", body_en="From 10 to 2.", status="published", starts_at=NOW + timedelta(days=2))
    db.add(n)
    db.commit()
    assert week_page.write(db, NOW) == "new"
    week["now"] = _forecast()
    assert week_page.write(db, NOW) == "refreshed"
    page = db.scalar(select(WeeklyDigest))
    assert "Power cut on Friday" in page.text_en and "Little or no rain" in page.text_en
    n.status = "archived"
    db.commit()
    assert week_page.write(db, NOW) == "refreshed" and "Power cut" not in db.scalar(select(WeeklyDigest)).text_en
    week["now"] = None  # nothing left to say: the page goes, not just its news
    week_page.write(db, NOW)
    assert db.scalar(select(WeeklyDigest)) is None


def test_a_quiet_week_gets_no_page_and_an_old_forecast_is_not_used(db, week):
    assert week_page.write(db, NOW) is None
    week["now"] = {**_forecast(), "stale": True}
    assert week_page.write(db, NOW) is None and db.scalar(select(WeeklyDigest)) is None


def test_special_days_only_once_the_calendar_is_switched_on(db, week):
    week["now"] = _forecast()
    week_page.write(db, NOW)
    assert "Special days" not in db.scalar(select(WeeklyDigest)).text_en
    db.add(SiteSetting(key="panchang_on", value={"on": True, "compared_with": "a printed one"}))
    db.commit()
    assert week_page.write(db, NOW) == "refreshed"
    assert "Special days" in db.scalar(select(WeeklyDigest)).text_en  # the full moon of 23 or 24 December


def test_an_editors_words_and_a_hidden_week_stay(client, editor, db, week):
    week["now"] = _forecast()
    week_page.write(db, NOW)
    url = f"/api/admin/digest/{MONDAY}"
    client.post(f"{url}/status/draft", headers=editor)  # hidden
    assert client.get("/api/this-week").json()["digest"] is None
    assert week_page.write(db, NOW) is None and client.get("/api/this-week").json()["digest"] is None
    client.post(f"{url}/status/published", headers=editor)
    client.put(url, headers=editor, json={"text_en": "📰 In the editor's own words"})
    db.expire_all()
    assert week_page.write(db, NOW) is None
    d = client.get("/api/this-week").json()["digest"]
    assert d["text_en"] == "📰 In the editor's own words" and d["by_site"] is False


def test_monday_starts_at_five_and_draft_towns_wait(db, week):
    week["now"] = _forecast()
    midnight = datetime.combine(MONDAY, datetime.min.time(), NOW.tzinfo)
    assert week_page.write(db, midnight.replace(hour=4)) is None
    week_page.run_all_towns()
    assert db.scalar(select(WeeklyDigest)) is not None
    with locations.using("hyderabad"):
        assert db.scalar(select(WeeklyDigest)) is None
