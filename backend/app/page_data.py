"""Small answers the app needs first, written into the page itself.

A home page used to ask about thirty separate questions once its code had arrived. On a slow phone line that took
seconds, and buttons for empty pages showed until the counts came. The same answers now travel inside the page
(``<script id="page-data">``); the app puts them where the requests would have (frontend pageData.ts).

Only public answers, exactly as their own address gives them. Left out on purpose: anything with people's names or
numbers (posts, property), so it isn't copied into pages that search engines keep, and long lists further down the page.
A question that fails is left out too, and the app then asks it as before."""

from __future__ import annotations

import json
import logging
import re
import threading
import time
from collections.abc import Callable

from fastapi import HTTPException, Response
from fastapi.encoders import jsonable_encoder
from pydantic import TypeAdapter
from sqlalchemy.orm import Session

from . import bus_page, locations, market_page, train_page, visit_list
from . import schemas as s
from .routers import ads, bot, community, deadlines, directory, holidays, live, local, panchang, positions, public, safety, site
from .routers import ooru

KEEP_SECONDS = 60
MOST_BYTES = 6000  # a longer answer would hold up the page itself, so the app asks for it afterwards
# Writes that only count something: they don't change what pages show.
COUNTERS = ("/api/stats/", "/api/ads/", "/api/share", "/api/promo/", "/api/client-errors", "/api/push/")

# (the app's name for the answer, the address it comes from, how to work it out, its model)
Item = tuple[list, str, Callable[[Session], object], object]
EVERY_PAGE: list[Item] = [
    (["sections"], "/sections", lambda db: site.sections(db), None),
    (["ooru-list"], "/locations", lambda db: ooru.list_locations(Response()), None),
    (["weather"], "/weather", lambda db: community.weather(db), None),
    (["wa-links"], "/whatsapp/links", lambda db: bot.links(db), None),
    (["site-config"], "/site-config", lambda db: ads.site_config(db), ads.SiteConfigOut),
    (["popular-pages"], "/site/popular-pages", lambda db: site.popular_pages(Response(), db), None),
    (["timings", 1], "/timings?days=1", lambda db: community.timings(1), None),
]
HOME: list[Item] = [
    (["slides"], "/slides", lambda db: public.list_slides(db), list[s.SlideOut]),
    (["history"], "/history", lambda db: public.get_history(db), s.HistoryOut),
    (["town-facts"], "/town-facts", lambda db: directory.at_a_glance(Response(), db), None),
    (["ticker"], "/ticker", lambda db: live.ticker(Response(), db), None),
    (["news", "health", "alert"], "/news?section=health&limit=1", lambda db: public.news("health", None, 1, db), s.NewsOut),
    (["price-summary", ""], "/market-prices/summary", lambda db: local.price_summary(None, db), None),
    (["price-week"], "/market-prices/week", lambda db: local.price_week(None, db), None),
    (["holidays", "next"], "/holidays", lambda db: holidays.holidays(None, db), None),
    (["panchang", 1], "/panchang?days=1", lambda db: panchang.public_panchang(1, db), None),
    (["panchang", "special", 3], "/panchang/special?days=3", lambda db: panchang.special(3, db), None),
    (["deadlines", "soon"], "/deadlines/soon", lambda db: deadlines.deadlines_soon(db), None),
    (["studio"], "/studio", lambda db: site.studio(db), None),
    (["countdown"], "/countdown", lambda db: safety.countdown(db), None),
    (["scam-alert"], "/scam-alert", lambda db: safety.scam_alert(), None),
    (["towns"], "/towns", lambda db: local.towns(db), list[local.VillageOut]),
    (["bus-routes"], "/bus-routes", lambda db: public.list_bus_routes(None, db), list[s.BusRouteOut]),
]

_lock = threading.Lock()
_kept: dict[tuple[str, bool], tuple[float, list]] = {}
_writes = 0


def forget() -> None:
    """Something was saved: the next page works its answers out again."""
    global _writes
    with _lock:
        _writes += 1
        _kept.clear()


def written(method: str, path: str) -> None:
    if method not in ("GET", "HEAD", "OPTIONS") and path.startswith("/api/") and not path.startswith(COUNTERS):
        forget()


def _answer(db: Session, item: Item):
    _, address, work, model = item
    try:
        value = work(db)
        if model is not None:
            return TypeAdapter(model).dump_python(TypeAdapter(model).validate_python(value, from_attributes=True), mode="json")
        return jsonable_encoder(value)
    except HTTPException:
        return None  # nothing to show yet (no forecast, no market): the app asks and handles it as before
    except Exception:  # noqa: BLE001  (never the reason a page doesn't open)
        logging.getLogger("uvicorn.error").exception("Page data %s could not be prepared", address)
        db.rollback()
        return None


def answers(db: Session, home: bool) -> list:
    """[[name, answer], …] for this town, kept for a minute."""
    key = (locations.here().slug, home)
    kept = _kept.get(key)
    if kept and time.monotonic() - kept[0] < KEEP_SECONDS:
        return kept[1]
    before = _writes
    found = []
    for item in EVERY_PAGE + (HOME if home else []):
        value = _answer(db, item)
        if value is not None and len(json.dumps(value, ensure_ascii=False).encode()) <= MOST_BYTES:
            found.append([item[0], value])
    with _lock:
        if _writes == before:  # nothing was saved while working these out
            _kept[key] = (time.monotonic(), found)
    return found


def of_page(db: Session, path: str) -> list:
    """The answer one page is about, for area pages ("Pharmacies near Hoodi"): search engines open thousands of them, and
    one that had to ask a busy server again could look like a page that doesn't exist."""
    if path.strip("/") == "emergency":  # so the list below it isn't pushed down when they arrive
        found = _answer(db, (["places", {"category": ["hospitals", "police"]}], "/places", lambda db: public.list_places(
            q=None, category=["hospitals", "police"], near_lat=None, near_lng=None, radius_km=None, area=None, limit=30, offset=0, db=db), s.PlaceList))
        return [] if found is None else [[["places", {"category": ["hospitals", "police"]}], found]]
    if path.strip("/") == "buses":
        found = _answer(db, (["bus-page"], "/buses/page", bus_page.data, None))
        return [] if found is None else [[["bus-page"], found]]
    if path.strip("/") == "trains":
        found = _answer(db, (["train-page", ""], "/trains/page", train_page.data, None))
        return [] if found is None else [[["train-page", ""], found]]
    if path.strip("/") == "visit":
        found = _answer(db, (["visit-page"], "/visit/page", visit_list.data, None))
        return [] if found is None else [[["visit-page"], found]]
    if m := re.fullmatch(r"/?visit/([a-z0-9-]{1,120})/?", path):
        slug = m[1]
        asked = [(["place", slug], f"/places/{slug}", lambda db: public.get_place(slug, db), s.PlaceDetail),
                 (["visit-place", slug], f"/visit/places/{slug}", lambda db: public.visit_place_data(slug, db), None)]
        return [[item[0], found] for item in asked if (found := _answer(db, item)) is not None]
    if m := re.fullmatch(r"/?market-prices(?:/([a-z-]{1,40}))?/?", path):
        crop = m[1] or ""
        found = _answer(db, (["market-page", "", crop], "/market-prices/page", lambda db: market_page.data(db, None, crop), None))
        return [] if found is None else [[["market-page", "", crop], found]]
    if path.strip("/") == "shops":
        found = _answer(db, (["shops-page"], "/nearby/shops", lambda db: positions.shops_near(None, None, db), None))
        return [] if found is None else [[["shops-page"], found]]
    if (m := re.fullmatch(r"/?near/([a-z0-9-]{1,80})(?:/([a-z-]{1,40}))?/?", path)) is None:
        return []
    value = _answer(db, (["near", m[1]], f"/near/{m[1]}", lambda db: positions.near_area(m[1], db), None))
    if value is None:
        return []
    out = [[["near", m[1]], value]]
    if m[2] and (rows := _answer(db, (["near-list", m[1], m[2]], f"/near/{m[1]}/{m[2]}",
                                      lambda db: positions.near_kind_list(m[1], m[2], db), None))) is not None:
        out.append([["near-list", m[1], m[2]], rows])
    return out


def script(found: list) -> str:
    body = {"town": locations.here().slug, "at": int(time.time() * 1000), "data": found}
    # Escape "<" so the JSON can never close the script tag.
    return '<script type="application/json" id="page-data">' + json.dumps(body, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c") + "</script>"


def first_photo(found: list) -> dict | None:
    """The photo a town's home page opens with: its largest thing on a phone. Old photos of its stories come before
    the slides, so without that answer it isn't known. A town whose slides are all of draft places opens with the picture
    of its About page (useHeroSlides in home/parts.tsx)."""
    by = {json.dumps(k): v for k, v in found}
    history, slides = by.get('["history"]'), by.get('["slides"]')
    if history is None or slides is None or any(x.get("photo") for x in history.get("stories", [])):
        return None
    if slides:
        return slides[0]["photo"]
    cover = (by.get('["town-facts"]') or {}).get("cover")
    return cover["photo"] if cover else None
