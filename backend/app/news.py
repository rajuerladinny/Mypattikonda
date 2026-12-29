"""Headline fetcher for the Cricket, Telugu cinema and Trending tabs.

Reads public RSS/Atom feeds and stores only the headline, a short plain-text summary, the
source name and a link to the original article. Full article text and images are never copied.

    python -m app.news            # refresh all enabled feeds once (run every 30 min from cron)

With NEWS_AUTO_REFRESH=true the API process refreshes in the background instead.
"""

from __future__ import annotations

import asyncio
import html
import logging
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse

import httpx
from sqlalchemy import delete, literal_column, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .db import SessionLocal
from .models import NewsFeed, NewsItem

log = logging.getLogger("pattikonda.news")

USER_AGENT = "PattikondaHeadlines/1.0 (+headline links only)"
SUMMARY_MAX = 280
KEEP_DAYS = 7
MAX_PER_FEED = 40
# Avoid repeated requests to a publisher that has returned HTTP 429.
RATE_LIMIT_PAUSE = timedelta(hours=2)
ATOM = "{http://www.w3.org/2005/Atom}"


def _text(el: ET.Element | None) -> str:
    return "".join(el.itertext()).strip() if el is not None else ""


def clean_summary(raw: str, title: str = "") -> str | None:
    """HTML -> short plain text. Drops the summary if it only repeats the headline."""
    text = html.unescape(re.sub(r"<[^>]+>", " ", html.unescape(raw or "")))
    text = re.sub(r"\s+", " ", text).strip()
    if not text or text.lower().startswith(title.lower()[:60]) and len(text) <= len(title) + 40:
        return None
    if len(text) > SUMMARY_MAX:
        text = text[: SUMMARY_MAX].rsplit(" ", 1)[0].rstrip(",;:") + "…"
    return text


def _date(value: str) -> datetime | None:
    value = (value or "").strip()
    if not value:
        return None
    try:
        d = parsedate_to_datetime(value)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _safe_url(url: str) -> str | None:
    url = (url or "").strip()
    parsed = urlparse(url)
    return url if parsed.scheme in ("http", "https") and parsed.netloc else None


def parse_feed(xml_bytes: bytes) -> list[dict]:
    """Parse RSS 2.0 or Atom into [{title, url, summary, source_name, published_at}]."""
    root = ET.fromstring(xml_bytes)
    now = datetime.now(timezone.utc)
    out: list[dict] = []
    if root.tag == f"{ATOM}feed":
        for e in root.findall(f"{ATOM}entry"):
            link = next((l.get("href") for l in e.findall(f"{ATOM}link") if l.get("rel") in (None, "alternate")), None)
            title = _text(e.find(f"{ATOM}title"))
            out.append({
                "title": title, "url": link,
                "summary": clean_summary(_text(e.find(f"{ATOM}summary")) or _text(e.find(f"{ATOM}content")), title),
                "source_name": _text(e.find(f"{ATOM}author/{ATOM}name")) or None,
                "published_at": _date(_text(e.find(f"{ATOM}published")) or _text(e.find(f"{ATOM}updated"))) or now,
            })
    else:
        channel = root.find("channel")
        channel_title = _text(channel.find("title")) if channel is not None else ""
        for it in root.iter("item"):
            title = _text(it.find("title"))
            source = _text(it.find("source")) or None
            # Google News style "Headline - Publisher": keep the headline, record the publisher.
            if source and title.endswith(f" - {source}"):
                title = title[: -len(source) - 3].strip()
            out.append({
                "title": title, "url": _text(it.find("link")),
                "summary": clean_summary(_text(it.find("description")), title),
                "source_name": source or channel_title or None,
                "published_at": _date(_text(it.find("pubDate"))) or now,
            })
    return [i for i in out if i["title"] and _safe_url(i["url"] or "")][:MAX_PER_FEED]


# Social media posts sometimes appear in news feeds; they're not news, so they're skipped.
SOCIAL_SOURCES = {"instagram", "facebook", "youtube", "x", "twitter", "threads", "tiktok", "sharechat", "moj", "pinterest"}


def is_social(source_name: str | None) -> bool:
    return (source_name or "").strip().lower().removesuffix(".com") in SOCIAL_SOURCES


def store_items(db: Session, feed: NewsFeed, items: list[dict]) -> int:
    items = [i for i in items if not is_social(i.get("source_name"))]
    if not items:
        return 0
    now = datetime.now(timezone.utc)
    rows = [{
        "feed_id": feed.id, "section": feed.section, "title": i["title"][:500], "summary": i["summary"],
        "url": i["url"], "source_name": (i["source_name"] or feed.name)[:160], "language": feed.language,
        "published_at": min(i["published_at"], now), "rank": n, "seen_at": now,
    } for n, i in enumerate(items)]
    rows = list({r["url"]: r for r in reversed(rows)}.values())  # a feed can repeat a link; keep its first place
    stmt = insert(NewsItem).values(rows)
    # A headline already stored keeps everything except its place in the feed, which is refreshed each fetch.
    # Only the same feed moves it, so two feeds sharing a link don't fight over it.
    stmt = stmt.on_conflict_do_update(index_elements=["url"], set_={"rank": stmt.excluded.rank, "seen_at": stmt.excluded.seen_at},
                                      where=NewsItem.feed_id == stmt.excluded.feed_id)
    inserted = db.execute(stmt.returning(literal_column("xmax = 0"))).scalars().all()
    return sum(bool(x) for x in inserted)


def prune(db: Session) -> None:
    db.execute(delete(NewsItem).where(NewsItem.published_at < datetime.now(timezone.utc) - timedelta(days=KEEP_DAYS)))


def refresh_feed(db: Session, feed: NewsFeed, client: httpx.Client) -> int:
    try:
        r = client.get(feed.url)
        r.raise_for_status()
        added = store_items(db, feed, parse_feed(r.content))
        feed.last_error = None
    except Exception as exc:  # noqa: BLE001 - record any failure on the feed for editors
        added = 0
        if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code == 429:
            feed.last_error = f"HTTP 429: {exc}"[:500]
        else:
            feed.last_error = f"{type(exc).__name__}: {exc}"[:500]
        log.warning("feed %s failed: %s", feed.url, exc)
    feed.last_fetched_at = datetime.now(timezone.utc)
    db.commit()
    return added


def _recent_429(feed: NewsFeed, now: datetime) -> bool:
    """Persist a host cooldown across refresh cycles and app restarts, without a migration."""
    error = feed.last_error or ""
    limited = error.startswith("HTTP 429:") or "Client error '429 " in error
    if not limited or feed.last_fetched_at is None:
        return False
    fetched = feed.last_fetched_at
    if fetched.tzinfo is None:  # older data or fixtures may have naive UTC timestamps
        fetched = fetched.replace(tzinfo=timezone.utc)
    return now - fetched < RATE_LIMIT_PAUSE


def refresh_all(db: Session, client: httpx.Client | None = None) -> dict[str, int]:
    own = client is None
    client = client or httpx.Client(timeout=10, follow_redirects=True, headers={"User-Agent": USER_AGENT})
    try:
        feeds = db.scalars(select(NewsFeed).where(NewsFeed.enabled).order_by(NewsFeed.id)).all()
        now = datetime.now(timezone.utc)
        # Publishers rate-limit the client's IP, not individual RSS search terms.
        # Once one feed gets a 429, avoid hitting other feeds at that host this cycle.
        blocked_hosts = {urlparse(f.url).netloc.lower() for f in feeds if _recent_429(f, now)}
        results: dict[str, int] = {}
        for feed in feeds:
            host = urlparse(feed.url).netloc.lower()
            if host in blocked_hosts:
                results[feed.name] = 0
                continue  # Keep the previous items, last attempt time and error intact.
            results[feed.name] = refresh_feed(db, feed, client)
            if _recent_429(feed, now):
                blocked_hosts.add(host)
        prune(db)
        db.commit()
        return results
    finally:
        if own:
            client.close()


async def refresh_loop(every_minutes: int = 30) -> None:
    from .runtime_health import tracked

    while True:
        try:
            await asyncio.to_thread(tracked("news", _refresh_once))
        except Exception:  # noqa: BLE001
            log.exception("news refresh failed")
        await asyncio.sleep(every_minutes * 60)


def _refresh_once() -> None:
    with SessionLocal() as db:
        refresh_all(db)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    with SessionLocal() as db:
        for name, n in refresh_all(db).items():
            print(f"{name}: {n} new")
