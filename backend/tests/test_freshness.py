"""A job that finished is not news that arrived: sources are judged by the newest thing they gave us."""
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import update

from app import freshness, mandi, news, runtime_health as rh
from app.config import get_settings
from app.models import MarketPrice, NewsFeed, NewsItem, SiteSetting, TtdPage

NOW = datetime.now(timezone.utc)
ALARM = "/api/admin/runtime-health/alarm-received"


@pytest.fixture(autouse=True)
def switched_on(monkeypatch):
    monkeypatch.setattr(get_settings(), "news_auto_refresh", True)
    monkeypatch.setattr(get_settings(), "data_gov_api_key", "test")


def state(db, name, now=NOW):
    return next(s for s in freshness.sources(db, now) if s["name"] == name)


def add_news(db, ago):
    feed = db.query(NewsFeed).filter_by(enabled=True).first()
    db.add(NewsItem(feed_id=feed.id, section=feed.section, title="T", url=f"https://example.com/{ago}", published_at=NOW - ago))
    db.commit()


def test_a_news_job_that_succeeds_with_every_site_refusing_is_not_fresh(db, monkeypatch):
    stats = rh.RuntimeHealth()
    monkeypatch.setattr(rh, "monitor", stats)
    add_news(db, timedelta(hours=40))
    refuse = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(503)))
    rh.tracked("news", lambda: news.refresh_all(db, refuse))()
    assert stats.jobs["news"]["last_success"] and stats.jobs["news"]["failures"] == 0  # our job is fine
    got = state(db, "news")
    assert got["state"] == "late" and got["failing"] == got["of"] > 0 and got["asked"] > got["newest"]
    assert "news" in freshness.late(freshness.sources(db, NOW))
    add_news(db, timedelta(hours=2))
    assert state(db, "news")["state"] == "failing" and "news" not in freshness.late(freshness.sources(db, NOW))
    db.execute(update(NewsFeed).values(last_error=None))
    add_news(db, timedelta(days=-3))  # dated in the future: must not hide a silence
    assert state(db, "news")["state"] == "fresh"
    assert state(db, "news", NOW + timedelta(hours=35))["state"] == "late"


def test_prices_count_from_the_market_day_and_only_from_the_feed(db):
    assert state(db, "prices")["state"] == "none"
    today = NOW.astimezone(rh.IST).date()
    row = dict(market="Adoni", commodity="tomato", min_paise=1, max_paise=2)
    db.add(MarketPrice(price_date=today, source="An editor", **row))
    db.add(MarketPrice(price_date=today - timedelta(days=9), source=mandi.API_SOURCE, **row))
    db.commit()
    assert state(db, "prices")["state"] == "late"
    db.add(MarketPrice(price_date=today - timedelta(days=2), source=mandi.API_SOURCE, **row))
    db.commit()
    assert state(db, "prices")["state"] == "fresh"


def test_fee_pages_count_from_the_last_page_really_read(db):
    db.add(TtdPage(url="https://a.example", amounts=[], checked_at=NOW - timedelta(days=1)))
    db.add(TtdPage(url="https://b.example", amounts=[], checked_at=NOW, error="HTTP 500"))
    db.commit()
    got = state(db, "fee_check")
    assert (got["state"], got["failing"], got["of"]) == ("failing", 1, 2)
    db.execute(update(TtdPage).values(error="HTTP 500"))
    db.commit()
    assert state(db, "fee_check")["state"] == "none"


def test_weather_maps_and_switched_off_sources(db, monkeypatch):
    db.add(SiteSetting(key="weather_cache@adoni", value={"fetched_at": (NOW - timedelta(hours=7)).isoformat()}))
    db.commit()
    assert state(db, "weather")["state"] == "late"
    db.add(SiteSetting(key="weather_cache@kurnool", value={"fetched_at": (NOW - timedelta(minutes=5)).isoformat()}))
    db.commit()
    assert state(db, "weather")["state"] == "fresh"
    maps = state(db, "maps", datetime(2026, 12, 22, tzinfo=timezone.utc))
    assert maps["newest"].startswith("20")
    released = datetime.fromisoformat(maps["newest"])
    assert state(db, "maps", released + timedelta(days=74))["state"] == "fresh"
    assert state(db, "maps", released + timedelta(days=76))["state"] == "late"
    monkeypatch.setattr(get_settings(), "news_auto_refresh", False)
    monkeypatch.setattr(get_settings(), "data_gov_api_key", None)
    off = {s["name"] for s in freshness.sources(db, NOW) if s["state"] == "off"}
    assert off == {"news", "prices", "fee_check"} and not off & set(freshness.late(freshness.sources(db, NOW)))


def test_alarm_receipt_is_admins_only_and_runs_out(client, db, editor, writer):
    assert client.post(ALARM).status_code in (401, 403)
    assert client.post(ALARM, headers=writer).status_code == 403
    assert client.get("/api/admin/runtime-health", headers=editor).json()["alarm"] == {"received_at": None, "due": True}
    assert client.post(ALARM, headers=editor).json()["due"] is False
    body = client.get("/api/admin/runtime-health", headers=editor).json()
    assert body["alarm"]["due"] is False and {s["name"] for s in body["sources"]} == set(freshness.LIMITS)
    assert freshness.alarm(db, datetime.now(timezone.utc) + timedelta(days=91))["due"] is True
    public = client.get("/api/health/status").json()
    assert isinstance(public["late_sources"], list) and "alarm" not in public and "sources" not in public
