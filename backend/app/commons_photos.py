"""Photos for temples, forts and landmarks from Wikimedia Commons, added automatically with credit.

Once a week (with TOWN_AUTOFILL), each published place in the "visit" and "landmarks" groups that has a
location but no photo is looked up on Commons. A photo is used only when all of these hold:
- it was taken within 300 m of the place (Commons' own coordinates),
- its file name contains a distinctive word from the place's name ("Kasapuram", "Lepakshi"; never
  generic words like "temple" or "sri"), so a photo of the shop next door isn't used,
- its licence is free to reuse: CC0, public domain, CC BY or CC BY-SA. The author and licence are shown
  as the credit, and the Commons page is kept as the source.
Each place is looked up at most once every 90 days. Editors see the photos added in "Changed by residents"
(Re-check tab) and can remove one there under Photos.
"""

from __future__ import annotations

import html
import logging
import re
import time
from datetime import date, timedelta

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from . import locations
from . import services as svc
from .config import get_settings
from .models import Category, Photo, Place, SiteSetting
from .storage import get_storage, process_upload

log = logging.getLogger("pattikonda.commons")
API = "https://commons.wikimedia.org/w/api.php"
RADIUS_M = 300
PER_RUN = 15
RETRY_DAYS = 90
KEY = "commons_tried"
CREDIT_SUFFIX = "Wikimedia Commons"
FREE = re.compile(r"^(cc0|public domain|pd\b|cc by(-sa)? \d(\.\d)?)", re.I)
GENERIC = {"temple", "temples", "swamy", "swami", "sri", "shri", "sree", "gudi", "devalayam", "devasthanam", "fort", "hill",
           "konda", "kota", "the", "and", "near", "town", "main", "road", "lake", "statue", "church", "mosque", "masjid",
           "dargah", "mandir", "mutt", "math", "matha", "temple,", "anjaneya", "hanuman", "shiva", "siva", "vishnu",
           "venkateswara", "rama", "krishna", "lakshmi", "durga", "ganesha", "ganapati", "subramanya", "ranganatha"}


def _ua() -> str:
    return f"ManaOoru/1.0 (+{get_settings().site_url}) commons-photos"


def default_api(params: dict) -> dict:
    r = httpx.get(API, params={**params, "format": "json", "formatversion": 2}, headers={"User-Agent": _ua()}, timeout=15)
    r.raise_for_status()
    return r.json()


def default_download(url: str) -> bytes:
    r = httpx.get(url, headers={"User-Agent": _ua()}, timeout=30, follow_redirects=True)
    r.raise_for_status()
    return r.content


def distinctive_words(name: str) -> set[str]:
    words = {w.lower() for w in re.findall(r"[A-Za-z]{5,}", name)}
    return {w for w in words if w not in GENERIC}


def _text(v: str | None) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", v or ""))).strip()


def candidates(place: Place, api=default_api) -> list[dict]:
    """Freely licensed Commons photos near the place whose file name names it, nearest first."""
    words = distinctive_words(place.name_en)
    if not words:
        return []
    found = api({"action": "query", "list": "geosearch", "gscoord": f"{place.latitude}|{place.longitude}",
                 "gsradius": RADIUS_M, "gsnamespace": 6, "gslimit": 30})
    near = [g for g in found.get("query", {}).get("geosearch", [])
            if any(w in g["title"].lower() for w in words) and re.search(r"\.(jpe?g|png|webp)$", g["title"], re.I)]
    if not near:
        return []
    info = api({"action": "query", "titles": "|".join(g["title"] for g in near[:10]), "prop": "imageinfo",
                "iiprop": "url|extmetadata|size", "iiurlwidth": 1600})
    by_title = {p["title"]: p for p in info.get("query", {}).get("pages", [])}
    out = []
    for g in near[:10]:
        page = by_title.get(g["title"])
        ii = (page or {}).get("imageinfo") or []
        if not ii:
            continue
        meta = ii[0].get("extmetadata", {})
        licence = _text((meta.get("LicenseShortName") or {}).get("value"))
        if not FREE.match(licence):
            continue
        artist = _text((meta.get("Artist") or {}).get("value")) or "Unknown author"
        out.append({"title": g["title"], "dist": g.get("dist", 0), "url": ii[0].get("thumburl") or ii[0]["url"],
                    "page": ii[0].get("descriptionurl"), "licence": licence, "artist": artist[:80],
                    "licence_url": _text((meta.get("LicenseUrl") or {}).get("value")) or None})
    return sorted(out, key=lambda c: c["dist"])


def _tried(db: Session) -> dict[str, str]:
    row = db.get(SiteSetting, locations.key(KEY))
    return dict(row.value or {}) if row else {}


def run_town(db: Session, today: date | None = None, api=default_api, download=default_download, pause: float = 1.0) -> int:
    """Add at most one photo to each of up to PER_RUN photo-less landmarks. Returns how many were added."""
    today = today or svc.local_today()
    tried = _tried(db)
    fresh = today - timedelta(days=RETRY_DAYS)
    places = db.scalars(svc.public_places_query()  # already joins the category and loads the photos
                        .where(Category.group_key.in_(("visit", "landmarks")), Place.latitude.is_not(None), Place.owner_id.is_(None))
                        .order_by(Place.id)).all()
    todo = [p for p in places if not [x for x in p.photos if x.status != "archived"]
            and not (tried.get(str(p.id)) and date.fromisoformat(tried[str(p.id)]) > fresh)][:PER_RUN]
    added = 0
    for p in todo:
        tried[str(p.id)] = today.isoformat()
        try:
            for c in candidates(p, api)[:1]:
                processed = process_upload(download(c["url"]), get_storage())
                db.add(Photo(place_id=p.id, kind="landmark", storage_key=processed.storage_key, variants=processed.variants,
                             width=processed.width, height=processed.height, alt_text=p.name_en,
                             credit=f"{c['artist']} / {CREDIT_SUFFIX}, {c['licence']}"[:200],
                             caption=None, source_url=c["page"], permission_recorded=True,
                             permission_note=f"Free licence on Wikimedia Commons: {c['licence']} {c['licence_url'] or ''}".strip(),
                             status="published", sort_order=0, location_id=p.location_id))
                added += 1
        except Exception as exc:  # noqa: BLE001 - Commons busy, odd file: try this place again in 90 days
            log.warning("commons photo for %s failed: %s", p.slug, exc)
        if pause:
            time.sleep(pause)
    db.merge(SiteSetting(key=locations.key(KEY), value=tried))
    db.commit()
    return added


def recent(db: Session, since: date) -> list[Photo]:
    return db.scalars(select(Photo).where(Photo.credit.like(f"%/ {CREDIT_SUFFIX},%"), Photo.created_at >= since)
                      .options(selectinload(Photo.place))).all()
