"""Tells Bing which public pages are new or changed (IndexNow, https://www.indexnow.org), so it needn't find out by itself.

Once an hour the pages in our sitemaps are compared with what Bing was told, and up to PER_ROUND addresses are sent:
changed pages first, then those it was never told about, a few of every town at a time. The rounds are small on purpose:
Bing opens what it hears about, and the server is small. Only the addresses in the sitemaps are sent, nothing about people.
Only the live site does this (`on`). Google doesn't take part in IndexNow; it reads the sitemaps.
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
from datetime import datetime, timedelta, timezone
from itertools import zip_longest
from urllib.parse import urlsplit

import httpx
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from . import locations
from .config import get_settings
from .models import SiteSetting, ToldBing

log = logging.getLogger(__name__)
ENDPOINT = "https://www.bing.com/indexnow"
PER_ROUND = 100
EVERY_SECONDS = 3600
FIRST_WAIT_SECONDS = 600  # a new version has better things to do in its first minutes
STATE = "indexnow"
LOCK = 7_462_001  # an old and a new version overlap for a minute during a deploy


def on() -> bool:
    s = get_settings()
    site = urlsplit(s.site_url)
    return s.environment == "production" and site.scheme == "https" and not (site.hostname or "").endswith(".onrender.com")


def key() -> str:
    """Proves that the message comes from this site: Bing finds the same key at key_path(). Public by design; the secret
    it is made from can't be worked out from it."""
    return hmac.new(get_settings().secret_key.encode(), b"indexnow", hashlib.sha256).hexdigest()[:32]


def key_path() -> str:
    return f"/indexnow-{key()}.txt"


def listed(db: Session) -> list[tuple[str, str | None]]:
    """(address, day it changed) of every page in the sitemaps: a page of each town in turn, area pages last."""
    from .routers import pages

    towns = []
    for areas in (False, True):
        for town in locations.published():
            with locations.using(town):
                towns.append((areas, [(a, day) for found, day in pages.listed(db, areas) for a in found]))
    return [page for areas in (False, True)
            for row in zip_longest(*(rows for kind, rows in towns if kind is areas)) for page in row if page]


def waiting(db: Session) -> list[tuple[str, str | None]]:
    """What Bing hasn't been told yet, in the order it will be."""
    told = {page: day for page, day in db.execute(select(ToldBing.page, ToldBing.changed))}
    changed, new = [], []
    for page, day in listed(db):
        if page not in told:
            new.append((page, day))
        elif day and day > (told[page] or ""):
            changed.append((page, day))
    return changed + new


def tell(db: Session, client: httpx.Client | None = None) -> int:
    """One round. Returns how many addresses Bing accepted; what it didn't is sent again next time."""
    if not db.scalar(select(func.pg_try_advisory_xact_lock(LOCK))):
        return 0
    now = datetime.now(timezone.utc)
    state = db.get(SiteSetting, STATE)
    if state and now - datetime.fromisoformat(state.value["at"]) < timedelta(seconds=EVERY_SECONDS * 0.9):
        return 0  # the version before this one did it
    pages = waiting(db)[:PER_ROUND]
    if not pages:
        return 0
    site = get_settings().site_url.rstrip("/")
    message = {"host": urlsplit(site).hostname, "key": key(), "keyLocation": site + key_path(), "urlList": [site + p for p, _ in pages]}
    try:
        with client or httpx.Client(timeout=20, headers={"User-Agent": "ManaOoru/1.0"}) as c:
            status = c.post(ENDPOINT, json=message).status_code
    except httpx.HTTPError:
        status = 0  # no answer
    accepted = status in (200, 202)
    if accepted:
        stmt = insert(ToldBing).values([{"page": p, "changed": day, "told_at": now} for p, day in pages])
        db.execute(stmt.on_conflict_do_update(index_elements=["page"], set_={"changed": stmt.excluded.changed, "told_at": stmt.excluded.told_at}))
    else:
        log.warning("Bing did not accept our list of pages: %s", status or "no answer")
    db.merge(SiteSetting(key=STATE, value={"at": now.isoformat(), "status": status}))
    db.commit()
    return len(pages) if accepted else 0


def report(db: Session, pages: set[str]) -> dict:
    """For Admin -> Stats -> Found on Google. `pages`: every address in the sitemaps, as found.address writes it."""
    from .found import address

    told = {address(*p.partition("?")[::2]) for p in db.scalars(select(ToldBing.page))}
    state = db.get(SiteSetting, STATE)
    return {"on": on(), "pages": len(pages), "told": len(pages & told),
            "at": state.value["at"] if state else None, "accepted": state.value["status"] in (200, 202) if state else None}


def _once() -> None:
    from .db import SessionLocal

    with SessionLocal() as db:
        tell(db)


async def loop() -> None:
    from .runtime_health import tracked

    await asyncio.sleep(FIRST_WAIT_SECONDS)
    while True:
        try:
            await asyncio.to_thread(tracked("bing", _once))
        except Exception:  # noqa: BLE001 - tried again next hour
            log.exception("Bing could not be told about new pages")
        await asyncio.sleep(EVERY_SECONDS)
