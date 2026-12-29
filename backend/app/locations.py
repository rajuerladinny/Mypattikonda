"""Mana Ooru: which town a request is for, and helpers for per-town code.

Every API request names its town in the ``X-Location`` header (the web app sends it on every call).
Without the header the request is for the default town (Pattikonda), so old links, the WhatsApp bot and
anything written before towns existed keep working. An unknown town is a clean 404, never a fallback,
so a typo can't show one town's data as another's.

The town list is tiny and read on every request, so it is kept in memory and reloaded every minute
(or at once with ``refresh()`` after an admin edits a town).
"""

from __future__ import annotations

import threading
from urllib.parse import parse_qs
import time
from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import MutableHeaders
from starlette.responses import JSONResponse, RedirectResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from .db import Here, SessionLocal, current_location
from .models import Location

DEFAULT_SLUG = "pattikonda"
# First parts of addresses that belong to pages or files, never to a town. A town can't take one of
# these names (checked when a town is added).
RESERVED = frozenset({
    "about", "stories", "contact", "report", "instagram", "search", "shops", "places", "education", "cinemas", "buses", "news", "learn",
    "market-prices", "temples", "visit", "emergency", "weather", "doctors", "privacy", "services", "notices", "updates",
    "alerts", "events", "jobs", "map", "delete-my-data", "share-photos", "list-your-shop", "terms", "posters", "today", "wishes",
    "board", "rentals", "property", "plots", "blood", "schemes", "exams", "towns", "owner", "your-shop", "send-timings", "ad-report", "clinic-token", "this-week", "trains", "pilgrimage", "temple-trip", "trips", "sankranti", "whatsapp-sim", "shivaratri", "ugadi", "distance", "issues", "tirumala", "mantralayam-route", "tech", "agri", "nipah", "90s", "neighbourhood", "home-services", "feedback", "deadlines", "metro", "play", "quiz", "me", "photo-contest", "get-a-website", "society", "timings", "holidays", "local-news", "sports", "offers", "shopping-list", "advertise",
    "weddings", "farmers", "farm-hire", "banks", "directory", "guides", "ask", "missing", "polls", "help-check", "journey", "add-place", "volunteer", "invite", "gold", "links", "pin", "near", "admin", "api",
    "media", "assets", "icons", "docs", "openapi.json", "robots.txt", "sitemap.xml", "sw.js", "manifest.webmanifest",
    "favicon.svg", "og-default.png", "ads.txt", "health", "well-known", ".well-known",
})
HEADER = b"x-location"
_TTL_SECONDS = 60

_lock = threading.Lock()
_cache: dict[str, Here] = {}
_loaded_at = 0.0


# Towns with a metro: their rail stops are called "Metro and rail".
METRO = frozenset({"bengaluru", "hyderabad", "gurugram"})

# The languages a town's pages can be read in. A Hindi town has Hindi names, but the site itself has no Hindi text yet.
PAGES_IN = {"te": "Telugu and English", "kn": "Kannada and English"}

# The towns the app starts with. Pattikonda is live; Adoni (pilot) and Bengaluru are drafts until
# editors have filled them in. Coordinates are town centres (Wikipedia / OpenStreetMap), used only for the weather
# forecast and "km from town" distances. Both are in Kurnool district.
STARTER_LOCATIONS = (
    {"slug": "pattikonda", "name_en": "Pattikonda", "name_te": "పత్తికొండ", "district": "Kurnool", "district_te": "కర్నూలు",
     "state": "Andhra Pradesh", "latitude": 15.39542, "longitude": 77.50140, "mandi_market": "Pattikonda",
     "mandi_district": "Kurnool", "status": "published", "sort_order": 0},
    {"slug": "adoni", "name_en": "Adoni", "name_te": "ఆదోని", "district": "Kurnool", "district_te": "కర్నూలు",
     "state": "Andhra Pradesh", "latitude": 15.63, "longitude": 77.28, "mandi_market": "Adoni",
     "mandi_district": "Kurnool", "status": "draft", "sort_order": 1},
    # A city, in Kannada and English, organised in areas. Draft until editors have filled it in.
    {"slug": "bengaluru", "name_en": "Bengaluru", "name_te": "ಬೆಂಗಳೂರು", "district": "Bengaluru Urban",
     "district_te": "ಬೆಂಗಳೂರು ನಗರ", "state": "Karnataka", "latitude": 12.97, "longitude": 77.59,
     "mandi_market": "Bangalore", "mandi_district": "Bangalore", "kind": "city", "second_lang": "kn",
     "status": "draft", "sort_order": 2},
    # The second city, in Telugu and English, organised in areas like Bengaluru (its place list: data/places/city).
    # Centre: Wikipedia's coordinates for Hyderabad. Market prices: Bowenpally vegetable market (Agmarknet).
    {"slug": "hyderabad", "name_en": "Hyderabad", "name_te": "హైదరాబాద్", "district": "Hyderabad",
     "district_te": "హైదరాబాద్", "state": "Telangana", "latitude": 17.385, "longitude": 78.4867,
     "mandi_market": "Bowenpally", "mandi_district": "Hyderabad", "kind": "city", "second_lang": "te",
     "status": "draft", "sort_order": 7},
    # More Telugu cities the same way. Centres: Wikipedia's coordinates. Vijayawada is in NTR district since 2022;
    # Agmarknet still files its market under Krishna district.
    {"slug": "vijayawada", "name_en": "Vijayawada", "name_te": "విజయవాడ", "district": "NTR",
     "district_te": "ఎన్టీఆర్", "state": "Andhra Pradesh", "latitude": 16.5144, "longitude": 80.6192,
     "mandi_market": "Vijayawada", "mandi_district": "NTR", "kind": "city", "second_lang": "te",
     "status": "draft", "sort_order": 8},
    {"slug": "visakhapatnam", "name_en": "Visakhapatnam", "name_te": "విశాఖపట్నం", "district": "Visakhapatnam",
     "district_te": "విశాఖపట్నం", "state": "Andhra Pradesh", "latitude": 17.6939, "longitude": 83.2922,
     "mandi_market": "Visakhapatnam", "mandi_district": "Visakhapatnam", "kind": "city", "second_lang": "te",
     "status": "draft", "sort_order": 9},
    # Rayalaseema towns, drafts until each has local editors. Guntakal, Gooty and Anantapur are in
    # Anantapur district (Anantapuramu); Agmarknet calls the district "Anantapur".
    {"slug": "kurnool", "name_en": "Kurnool", "name_te": "కర్నూలు", "district": "Kurnool", "district_te": "కర్నూలు",
     "state": "Andhra Pradesh", "latitude": 15.83, "longitude": 78.04, "mandi_market": "Kurnool",
     "mandi_district": "Kurnool", "kind": "city", "status": "draft", "sort_order": 3},
    {"slug": "guntakal", "name_en": "Guntakal", "name_te": "గుంతకల్లు", "district": "Anantapur", "district_te": "అనంతపురం",
     "state": "Andhra Pradesh", "latitude": 15.17, "longitude": 77.38, "mandi_market": "Guntakal",
     "mandi_district": "Anantapur", "status": "draft", "sort_order": 4},
    {"slug": "gooty", "name_en": "Gooty", "name_te": "గుత్తి", "district": "Anantapur", "district_te": "అనంతపురం",
     "state": "Andhra Pradesh", "latitude": 15.12, "longitude": 77.63, "mandi_market": "Gooty",
     "mandi_district": "Anantapur", "status": "draft", "sort_order": 5},
    {"slug": "anantapur", "name_en": "Anantapur", "name_te": "అనంతపురం", "district": "Anantapur", "district_te": "అనంతపురం",
     "state": "Andhra Pradesh", "latitude": 14.68, "longitude": 77.60, "mandi_market": "Anantapur",
     "mandi_district": "Anantapur", "kind": "city", "status": "draft", "sort_order": 6},
    # Beside Delhi: English pages with Hindi names. Centre: Wikipedia's coordinates. No price import until
    # the market's name in the price data is checked. Draft until the owner opens it.
    {"slug": "gurugram", "name_en": "Gurugram", "name_te": "गुरुग्राम", "district": "Gurugram", "district_te": "गुरुग्राम",
     "state": "Haryana", "latitude": 28.4595, "longitude": 77.0266, "mandi_market": "Gurgaon",
     "kind": "city", "second_lang": "hi", "status": "draft", "sort_order": 10},
)


# Known mistakes in starter values that already reached a database: (slug, field, wrong value, right value). A row is
# corrected only while it still holds the wrong value, so an editor's own change is never overwritten.
STARTER_FIXES = (
    # Agmarknet lists "Vijayawada APMC" under district NTR (split from Krishna in 2022), checked on data.gov.in.
    ("vijayawada", "mandi_district", "Krishna", "NTR"),
)


def pages_in(town: Here | None = None) -> str:
    """"Telugu and English", or just "English"."""
    return PAGES_IN.get((town or here()).second_lang, "English")


def ensure_starter_locations(db: Session) -> None:
    """Add the starter towns if they're missing (fresh databases and tests). Never edits existing ones, apart from the
    narrow STARTER_FIXES."""
    have = set(db.scalars(select(Location.slug)).all())
    for data in STARTER_LOCATIONS:
        if data["slug"] not in have:
            db.add(Location(**data))
    for slug, field, wrong, right in STARTER_FIXES:
        row = db.scalar(select(Location).where(Location.slug == slug))
        if row is not None and getattr(row, field) == wrong:
            setattr(row, field, right)
    db.flush()


def _snapshot(row: Location) -> Here:
    return Here(id=row.id, slug=row.slug, name_en=row.name_en, name_te=row.name_te, district=row.district, district_te=row.district_te,
                state=row.state, latitude=row.latitude, longitude=row.longitude, mandi_market=row.mandi_market,
                status=row.status, kind=row.kind, second_lang=row.second_lang, mandi_district=row.mandi_district,
                logo=(row.logo["motif"], row.logo["colour"]) if row.logo else None)


def refresh(db: Session | None = None) -> None:
    """Reload the town list now (after an admin adds or edits a town, and in tests)."""
    global _cache, _loaded_at
    own = db is None
    db = db or SessionLocal()
    try:
        rows = db.scalars(select(Location).order_by(Location.sort_order, Location.name_en)).all()
        fresh = {r.slug: _snapshot(r) for r in rows}
    finally:
        if own:
            db.close()
    with _lock:
        _cache, _loaded_at = fresh, time.monotonic()


def _stale() -> bool:
    return not _cache or time.monotonic() - _loaded_at > _TTL_SECONDS


def _all() -> dict[str, Here]:
    if _stale():
        refresh()
    return _cache


def get(slug: str) -> Here | None:
    return _all().get(slug.strip().lower())


def by_id(location_id: int | None) -> Here | None:
    return next((h for h in _all().values() if h.id == location_id), None) if location_id is not None else None


def published() -> list[Here]:
    return [h for h in _all().values() if h.status == "published"]


def everywhere() -> list[Here]:
    """Every town, drafts included (for background jobs that prepare data)."""
    return list(_all().values())


def default() -> Here:
    here = get(DEFAULT_SLUG)
    if here is None:  # a fresh database before migrations/seed: fail clearly
        raise RuntimeError(f"The default town '{DEFAULT_SLUG}' is missing. Run the database migrations.")
    return here


def here() -> Here:
    """The town of the running request or job."""
    h = current_location.get()
    return h if h is not None else default()


def prefix(town: Here | None = None) -> str:
    """Start of every page address of a town: "" for the default town (its addresses never change),
    "/adoni" for the others."""
    h = town or here()
    return "" if h.slug == DEFAULT_SLUG else f"/{h.slug}"


def path(page: str, town: Here | None = None) -> str:
    """"/buses" -> "/adoni/buses" (or "/buses" for the default town). Home is "/adoni/"."""
    p = prefix(town)
    return f"{p}/" if p and page in ("", "/") else f"{p}{page or '/'}"


def link(page: str, fragment: str = "") -> str:
    """Absolute link to a page of this town, e.g. a shop owner's private edit link."""
    from .config import get_settings

    return f"{get_settings().site_url.rstrip('/')}{path(page)}{'#' + fragment if fragment else ''}"


def key(name: str) -> str:
    """Site-setting key for something that differs per town (weather, facts, contact person…)."""
    return f"{name}@{here().slug}"


@contextmanager
def using(town: Here | str) -> Iterator[Here]:
    """Run a block of code for one town: ``with using("adoni"): ...`` (background jobs, scripts, tests)."""
    h = get(town) if isinstance(town, str) else town
    if h is None:
        raise LookupError(f"Unknown town: {town}")
    token = current_location.set(h)
    try:
        yield h
    finally:
        current_location.reset(token)


@contextmanager
def all_towns() -> Iterator[None]:
    """Run a block of code across every town, unfiltered (e.g. price alerts: one market serves many towns)."""
    token = current_location.set(None)
    try:
        yield
    finally:
        current_location.reset(token)


class LocationMiddleware:
    """Sets the request's town from the X-Location header (default: Pattikonda) for everything after it.

    Pure ASGI rather than BaseHTTPMiddleware, so the context variable reaches the endpoint (and the
    thread pool that runs sync endpoints) unchanged, and streaming responses aren't buffered."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app
        self.reloading = False

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        if _stale() and not (_cache and self.reloading):  # one reload at a time; the others go on with the list they have
            self.reloading = True  # off the event loop, so a slow database never blocks other requests
            try:
                await run_in_threadpool(refresh)
            finally:
                self.reloading = False
        # The header normally; ?ooru= for what the browser fetches by itself (images, beacons, shared links).
        asked = next((v.decode("latin-1") for k, v in scope["headers"] if k == HEADER), "").strip()
        if not asked and b"ooru=" in scope.get("query_string", b""):
            asked = (parse_qs(scope["query_string"].decode("latin-1")).get("ooru") or [""])[0].strip()
        h = get(asked) if asked else default()
        if h is None:
            await JSONResponse({"detail": "Unknown town."}, status_code=404)(scope, receive, send)
            return
        # Pages of other towns live under their own address: /adoni/buses is the "buses" page of Adoni.
        # The prefix is removed here, so everything after (page previews, the app) sees "/buses".
        req_path: str = scope["path"]
        if not req_path.startswith(("/api/", "/assets/", "/media/")):
            first = req_path.split("/", 2)[1] if req_path.count("/") >= 1 else ""
            town = get(first) if first and first not in RESERVED else None
            if town is not None:
                rest = req_path[len(first) + 1:] or "/"
                if town.slug == DEFAULT_SLUG:  # the default town has no prefix: one address per page
                    qs = scope.get("query_string", b"").decode("latin-1")
                    await RedirectResponse(rest + (f"?{qs}" if qs else ""), status_code=301)(scope, receive, send)
                    return
                h = town
                scope = {**scope, "path": rest, "raw_path": rest.encode("latin-1", "ignore")}

        async def send_varying(message) -> None:
            # Answers differ by town: shared caches (browsers, CDNs) must keep one copy per town.
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                vary = headers.get("vary")
                if not vary or "x-location" not in vary.lower():
                    headers["Vary"] = f"{vary}, X-Location" if vary else "X-Location"
            await send(message)

        token = current_location.set(h)
        try:
            await self.app(scope, receive, send_varying)
        finally:
            current_location.reset(token)
