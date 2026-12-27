"""Being found: which of our pages Google and Bing have read, and how people arrive (Admin -> Stats -> Found on Google).

A search engine must read a page before it can show it, so "read" is the first thing to check when a page is missing
from the results. It does not prove the page is shown: only Search Console knows that.

Anyone can call themselves Googlebot, so a visit counts only when the address it came from belongs to the search engine
(its name in DNS, checked both ways, as Google and Bing describe). The addresses stay in memory until then and are
never stored. Reads are gathered in memory and saved every 15 minutes, so a big crawl costs one small write, not
thousands.
"""

from __future__ import annotations

import logging
import re
import socket
from datetime import datetime, timedelta, timezone
from threading import Lock
from time import monotonic
from urllib.parse import parse_qs

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session
from starlette.requests import Request

from . import locations
from . import services as svc
from .models import Arrival, SearchRead
from .ratelimit import client_ip

log = logging.getLogger(__name__)

BOTS = {"google": (re.compile(r"Googlebot/", re.I), (".googlebot.com", ".google.com")),
        "bing": (re.compile(r"bingbot/", re.I), (".search.msn.com",))}
SOURCES = ("google", "bing", "duckduckgo", "yahoo", "ai", "whatsapp", "facebook", "instagram", "youtube")
SEARCH_ENGINES = SOURCES[:4]
MAX_WAITING = 30_000  # pages held in memory between saves; more than the whole site has
MAX_CHECKS = 200  # new addresses looked up per round
NOT_PAGES = ("/api/", "/assets/", "/media/", "/icons/", "/.well-known/")


def address(path: str, query: str = "") -> str:
    """One name per page: no slash at the end, and only the language kept from what follows the question mark."""
    lang = (parse_qs(query).get("lang") or [""])[0]
    return ((path.rstrip("/") or "/") + (f"?lang={lang}" if lang in ("te", "kn") else ""))[:300]


class Waiting:
    """What the search engines read since the last save."""

    def __init__(self) -> None:
        self.lock = Lock()
        self.reads: dict[tuple[str, str, str], list] = {}  # (bot, ip, page) -> [times, first, last, status]
        self.known: dict[tuple[str, str], bool] = {}  # (bot, ip) -> really that search engine?

    def add(self, bot: str, ip: str, page: str, status: int, times: int = 1, first: datetime | None = None, last: datetime | None = None) -> None:
        now = datetime.now(timezone.utc)
        first, last = first or now, last or now
        with self.lock:
            row = self.reads.get((bot, ip, page))
            if row is None:
                if self.known.get((bot, ip)) is not False and len(self.reads) < MAX_WAITING:
                    self.reads[bot, ip, page] = [times, first, last, status]
                return
            if last >= row[2]:
                row[2:] = [last, status]
            row[0] += times
            row[1] = min(row[1], first)

    def check(self) -> None:
        """Look up the new addresses. Slow (it asks DNS), so only from the background job."""
        with self.lock:
            new = list(dict.fromkeys((bot, ip) for bot, ip, _ in self.reads if (bot, ip) not in self.known))[:MAX_CHECKS]
        for bot, ip in new:
            answer = genuine(ip, BOTS[bot][1])
            if answer is not None:  # no answer from DNS: ask again next time
                with self.lock:
                    if len(self.known) > 5000:
                        self.known.clear()
                    self.known[bot, ip] = answer

    def take(self) -> dict[tuple[str, str, str], list]:
        """Everything whose address is checked; the rest waits. Pretenders are dropped."""
        with self.lock:
            ready = {k: v for k, v in self.reads.items() if self.known.get(k[:2])}
            false = sum(self.known.get(k[:2]) is False for k in self.reads)
            self.reads = {k: v for k, v in self.reads.items() if k[:2] not in self.known}
        if false:  # many of these while Google itself is never seen would mean we read the visitor's address wrongly
            log.warning("%d pages were read under a search engine's name by someone else", false)
        return ready

    def put_back(self, rows: dict[tuple[str, str, str], list]) -> None:
        for (bot, ip, page), (times, first, last, status) in rows.items():
            self.add(bot, ip, page, status, times, first, last)


waiting = Waiting()


def genuine(ip: str, names: tuple[str, ...]) -> bool | None:
    """Does this address belong to the search engine? Its name must be theirs, and that name must lead back to it.
    None when DNS did not answer."""
    try:
        host = socket.gethostbyaddr(ip)[0].rstrip(".").lower()
        if not host.endswith(names):
            return False
        return ip in {a[4][0] for a in socket.getaddrinfo(host, None)}
    except socket.herror as exc:  # 1: there is no such name; 2 and up: try again
        return False if exc.errno == 1 else None
    except (socket.gaierror, OSError):
        return None


class CrawlerReads:
    """Notes which page a search engine asked for and what it was answered. People's visits pass straight through."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"].startswith(NOT_PAGES):
            return await self.app(scope, receive, send)
        agent = next((v.decode("latin-1") for k, v in scope["headers"] if k == b"user-agent"), "")
        bot = next((b for b, (pattern, _) in BOTS.items() if pattern.search(agent)), None)
        if bot is None:
            return await self.app(scope, receive, send)
        page, ip = address(scope["path"], scope.get("query_string", b"").decode("latin-1")), client_ip(Request(scope))

        async def note(message):
            if message["type"] == "http.response.start":
                waiting.add(bot, ip, page, message["status"])
            await send(message)

        await self.app(scope, receive, note)


def save(db: Session, look_up: bool = True) -> int:
    """Move the checked reads into the table. If the database refuses, they are kept for the next round."""
    if look_up:
        waiting.check()
    taken = waiting.take()
    pages: dict[tuple[str, str], dict] = {}
    for (bot, _, page), (times, first, last, status) in taken.items():
        row = pages.setdefault((bot, page), {"bot": bot, "page": page, "reads": 0, "first_read": first, "last_read": last, "status": status})
        row["reads"] += times
        row["first_read"] = min(row["first_read"], first)
        if last >= row["last_read"]:
            row["last_read"], row["status"] = last, status
    rows = [pages[k] for k in sorted(pages)]  # always the same order, so two processes never wait for each other
    try:
        for i in range(0, len(rows), 1000):
            stmt = insert(SearchRead).values(rows[i:i + 1000])
            new = stmt.excluded
            db.execute(stmt.on_conflict_do_update(index_elements=["bot", "page"], set_={
                "reads": SearchRead.reads + new.reads, "last_read": new.last_read, "status": new.status}))
        db.commit()
    except Exception:
        db.rollback()
        waiting.put_back(taken)
        raise
    return len(rows)


def arrived(db: Session, source: str, path: str) -> None:
    """One more person opened this page from a search engine or an app, or from an alert ("alert"). Only the name of the source is kept."""
    stmt = insert(Arrival).values(day=svc.local_today(), source=source, path=path[:200], people=1)
    db.execute(stmt.on_conflict_do_update(constraint="uq_arrival", set_={"people": Arrival.people + 1}))


_offered: tuple[float, dict[str, set[str]]] | None = None
OFFERED_SECONDS = 600


def offered(db: Session) -> dict[str, set[str]]:
    """Every address in the sitemaps, by town. Kept for ten minutes: there are thousands."""
    from .main_copy import main_town
    from .routers import pages

    global _offered
    if _offered is None or monotonic() - _offered[0] > OFFERED_SECONDS:
        towns = {}
        for town in locations.published():
            with locations.using(town):
                towns[town.slug] = {address(*a.partition("?")[::2]) for p, _ in [*pages._town_pages(db), *pages._area_pages(db)] if not main_town(db, p)
                                    for a in pages.addresses(town, p)}
        _offered = (monotonic(), towns)
    return _offered[1]


def report(db: Session, days: int) -> dict:
    since_day = svc.local_today() - timedelta(days=days - 1)
    recent = datetime.now(timezone.utc) - timedelta(days=days)
    a = Arrival.__table__  # the whole site: an ORM select would be narrowed to one town
    town_of = {t.id: t for t in locations.published()}
    people: dict[str, dict[str, int]] = {}
    for loc, source, n in db.execute(select(a.c.location_id, a.c.source, func.sum(a.c.people)).where(a.c.day >= since_day, a.c.source.in_(SOURCES))
                                     .group_by(a.c.location_id, a.c.source)):
        if loc in town_of:
            people.setdefault(town_of[loc].slug, {})[source] = int(n)
    top = db.execute(select(a.c.location_id, a.c.path, func.sum(a.c.people).label("n"))
                     .where(a.c.day >= since_day, a.c.source.in_(SEARCH_ENGINES), a.c.location_id.in_(town_of))
                     .group_by(a.c.location_id, a.c.path).order_by(func.sum(a.c.people).desc(), a.c.path).limit(10)).all()
    reads = db.execute(select(SearchRead.bot, SearchRead.page, SearchRead.last_read, SearchRead.status)).all()
    good = {bot: {r.page: r.last_read for r in reads if r.bot == bot and r.status in (200, 304)} for bot in BOTS}
    ours = offered(db)
    everything = set().union(*ours.values()) if ours else set()
    return {
        "days": days,
        "counting_since": db.scalar(select(func.min(SearchRead.first_read))),
        "bots": {bot: {
            "last_visit": max((r.last_read for r in reads if r.bot == bot), default=None),
            "sitemap": max((t for p, t in good[bot].items() if p.startswith("/sitemap")), default=None)} for bot in BOTS},
        "towns": [{"slug": t.slug, "name_en": t.name_en, "name_te": t.name_te, "second_lang": t.second_lang, "pages": len(ours.get(t.slug, ())),
                   "google": sum(p in good["google"] for p in ours.get(t.slug, ())),
                   "google_recent": sum(p in good["google"] and good["google"][p] >= recent for p in ours.get(t.slug, ())),
                   "bing": sum(p in good["bing"] for p in ours.get(t.slug, ())),
                   "people": people.get(t.slug, {})} for t in locations.published()],
        "landing": [{"path": locations.path(p, town_of[loc]), "people": int(n)} for loc, p, n in top],
        # Pages we ask Google to read, but which it was refused: these need a look.
        "refused": [{"page": r.page, "status": r.status, "at": r.last_read} for r in sorted(reads, key=lambda r: r.last_read, reverse=True)
                    if r.bot == "google" and r.page in everything and r.status >= 400][:10],
    }
