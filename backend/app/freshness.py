"""How new the information from outside is, whatever our own jobs say.

A job can finish without a problem while nothing new arrives: every news site may refuse it, or a price feed may stop
publishing. So each source is judged by the newest thing it gave us, not by when we last asked.
"""

from __future__ import annotations

import gzip
import re
from datetime import date, datetime, time, timedelta, timezone
from functools import lru_cache

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import area_places, weather
from .config import get_settings
from .mandi import API_SOURCE
from .models import MarketPrice, NewsFeed, NewsItem, SiteSetting, TtdPage
from .runtime_health import IST, monitor

ALARM_KEY = "alarm_check"
ALARM_CHECK_DAYS = 90  # after this long, ask an admin to test the alarm email again
LIMITS = {
    "news": timedelta(hours=36),
    "prices": timedelta(days=5),  # markets rest on Sundays and festivals
    "fee_check": timedelta(days=3),
    "weather": timedelta(hours=6),
    "maps": timedelta(days=75),  # Overture publishes monthly; our refresh runs once a month and waits for a merge
}


def _source(name: str, now: datetime, newest: datetime | None, asked: datetime | None = None, *, on: bool = True,
            of: int = 0, failing: int = 0) -> dict:
    if not on:
        state = "off"
    elif newest is None:
        state = "none"
    elif now - newest > LIMITS[name]:
        state = "late"
    else:
        state = "failing" if failing else "fresh"
    return {"name": name, "state": state, "newest": newest.isoformat() if newest else None,
            "asked": asked.isoformat() if asked else None, "of": of, "failing": failing,
            "limit_hours": int(LIMITS[name].total_seconds() // 3600)}


def _start_of(day: date | None) -> datetime | None:
    return datetime.combine(day, time(), IST) if day else None


@lru_cache(maxsize=1)
def _oldest_map_release() -> date | None:
    """The oldest map release among the city lists, read from the first bytes of each file."""
    days = []
    for path in area_places.CITY.glob("*.json.gz"):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            found = re.search(r'"release":\s*"(\d{4}-\d\d-\d\d)', f.read(2000))
        if found:
            days.append(date.fromisoformat(found[1]))
    return min(days, default=None)


def sources(db: Session, now: datetime | None = None) -> list[dict]:
    now = now or datetime.now(timezone.utc)
    s = get_settings()
    feeds, failing, asked = db.execute(select(func.count(), func.count(NewsFeed.last_error), func.max(NewsFeed.last_fetched_at))
                                       .where(NewsFeed.enabled)).one()
    news = db.scalar(select(func.max(NewsItem.published_at)).join(NewsFeed, NewsFeed.id == NewsItem.feed_id)
                     .where(NewsFeed.enabled, NewsItem.published_at <= now))  # some sites date articles in the future
    prices = db.scalar(select(func.max(MarketPrice.price_date)).where(MarketPrice.source == API_SOURCE))
    prices_asked = monitor.last_success("prices")
    pages, page_errors, pages_asked = db.execute(select(func.count(), func.count(TtdPage.error), func.max(TtdPage.checked_at))).one()
    pages_read = db.scalar(select(func.max(TtdPage.checked_at)).where(TtdPage.error.is_(None)))
    sky = db.scalar(select(func.max(SiteSetting.value["fetched_at"].astext)).where(
        SiteSetting.key.like(weather.CACHE_KEY + "%"), SiteSetting.value.has_key("fetched_at")))
    return [
        _source("news", now, news, asked, on=s.news_auto_refresh, of=feeds, failing=failing),
        _source("prices", now, _start_of(prices), prices_asked, on=bool(s.data_gov_api_key)),
        _source("fee_check", now, pages_read, pages_asked, on=s.news_auto_refresh, of=pages, failing=page_errors),
        _source("weather", now, datetime.fromisoformat(sky) if sky else None),
        _source("maps", now, _start_of(_oldest_map_release())),
    ]


def late(items: list[dict]) -> list[str]:
    return [x["name"] for x in items if x["state"] in ("late", "none")]


def alarm(db: Session, now: datetime | None = None) -> dict:
    """When an admin last confirmed that a test of the outage alarm reached their inbox."""
    row = db.get(SiteSetting, ALARM_KEY)
    at = (row.value or {}).get("received_at") if row else None
    now = now or datetime.now(timezone.utc)
    return {"received_at": at, "due": at is None or now - datetime.fromisoformat(at) > timedelta(days=ALARM_CHECK_DAYS)}


def alarm_received(db: Session, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    db.merge(SiteSetting(key=ALARM_KEY, value={"received_at": now.isoformat()}))
    db.commit()
    return alarm(db, now)
