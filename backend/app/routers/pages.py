"""Serves the built React app and adds Open Graph tags, so a link shared on WhatsApp or
Facebook shows the shop's name, landmark and photo instead of a bare URL.

Crawlers don't run JavaScript, so the tags must be in the HTML the server returns.
"""

from __future__ import annotations

import html
import re
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import services as svc
from ..config import get_settings
from ..db import get_db
from ..models import Article, BusRoute, Place
from ..storage import get_storage, og_key

router = APIRouter(include_in_schema=False)

SITE_NAME = "Pattikonda · పత్తికొండ"
DEFAULT_DESC = "Shops, schools, cinemas, bus routes, tomato prices and the history of Pattikonda, Kurnool district."
STATIC_PAGES = {
    "about": ("Pattikonda, then and now", "The history of Pattikonda: how the name came, a sourced timeline and old photographs."),
    "shops": ("Shop listings", "Find shops in Pattikonda by name or nearby landmark."),
    "market-prices": ("Today's tomato price", "Daily wholesale tomato prices at the Pattikonda market."),
    "share-photos": ("Share old photos of Pattikonda", "Help us collect old photographs of Pattikonda, credited to you."),
    "buses": ("Buses from Pattikonda", "Where to board and which service to check."),
    "cinemas": ("Movies in Pattikonda", "Confirmed shows at Pattikonda's theatres."),
    "education": ("Schools and colleges", "Schools and colleges in Pattikonda."),
    "contact": ("Contact us", "Suggest a listing, correct a location or offer a photo."),
    "news": ("News", "Cricket, Telugu cinema and trending headlines."),
    "learn": ("Learn", "Plain-language guides to AI, online safety and checking what's trending, in English and Telugu."),
}


def _abs(url: str) -> str:
    return url if url.startswith("http") else get_settings().site_url.rstrip("/") + url


def _meta_for(path: str, db: Session) -> tuple[str, str, str | None, bool]:
    """(title, description, image_url, found)"""
    parts = [p for p in path.strip("/").split("/") if p]
    if not parts:
        return SITE_NAME, DEFAULT_DESC, None, True
    if len(parts) == 2 and parts[0] in ("shops", "education", "cinemas", "places"):
        place = db.scalar(svc.public_places_query().where(Place.slug == parts[1]))
        if not place:
            return "Not found", DEFAULT_DESC, None, False
        card = svc.place_card(place)
        title = place.name_en + (f" · {place.name_te}" if place.name_te else "")
        bits = [place.category.name_en]
        if place.landmark:
            bits.append(f"Near {place.landmark}")
        if place.summary:
            bits.append(place.summary)
        if place.is_fictional:
            bits.insert(0, "Demo (fictional)")
        image = None
        cover = next((p for p in place.photos if p.id == card.cover.id), None) if card.cover else None
        if cover:
            storage = get_storage()
            key = og_key(cover.storage_key)
            image = storage.url(key) if storage.exists(key) else storage.url(cover.storage_key)
        return title, " · ".join(bits), image, True
    if len(parts) == 2 and parts[0] == "buses":
        r = db.scalar(select(BusRoute).where(BusRoute.slug == parts[1], BusRoute.status == "published"))
        if not r:
            return "Not found", DEFAULT_DESC, None, False
        return f"{r.origin} to {r.destination}", f"Board at {r.boarding_point}. Operator: {r.operator}.", None, True
    if len(parts) == 2 and parts[0] == "learn":
        a = db.scalar(select(Article).where(Article.slug == parts[1], Article.status == "published"))
        if not a:
            return "Not found", DEFAULT_DESC, None, False
        return a.title_en + (f" · {a.title_te}" if a.title_te else ""), a.summary_en, None, True
    if len(parts) == 2 and parts[0] == "news" and parts[1] in ("cricket", "cinema", "trending"):
        label = {"cricket": "Cricket news", "cinema": "Telugu cinema news", "trending": "Trending"}[parts[1]]
        return label, "Headlines linking to the original publishers.", None, True
    if parts[0] in STATIC_PAGES:
        t, d = STATIC_PAGES[parts[0]]
        return t, d, None, True
    return SITE_NAME, DEFAULT_DESC, None, True


def render_index(index_html: str, path: str, db: Session) -> tuple[str, int]:
    title, desc, image, found = _meta_for(path, db)
    full_title = title if title == SITE_NAME else f"{title} · Pattikonda"
    url = _abs("/" + path.lstrip("/"))
    image = _abs(image or "/og-default.png")
    e = html.escape
    tags = "\n".join([
        f'<meta name="description" content="{e(desc)}" />',
        f'<meta property="og:site_name" content="{e(SITE_NAME)}" />',
        '<meta property="og:type" content="website" />',
        f'<meta property="og:title" content="{e(full_title)}" />',
        f'<meta property="og:description" content="{e(desc)}" />',
        f'<meta property="og:url" content="{e(url)}" />',
        f'<meta property="og:image" content="{e(image)}" />',
        '<meta name="twitter:card" content="summary_large_image" />',
        f'<link rel="canonical" href="{e(url)}" />',
    ])
    out = re.sub(r"<title>.*?</title>", f"<title>{e(full_title)}</title>", index_html, count=1, flags=re.S)
    out = re.sub(r'<meta name="description"[^>]*>\s*', "", out, count=1)
    out = out.replace("</head>", f"{tags}\n</head>", 1)
    return out, 200 if found else 404


@router.get("/{path:path}")
def spa(path: str, db: Session = Depends(get_db)):
    dist = get_settings().frontend_dist
    if dist is None:
        raise HTTPException(404)
    if path.startswith(("api/", "media/")):
        raise HTTPException(404)
    root = Path(dist).resolve()
    candidate = (root / path).resolve()
    if path and candidate.is_file() and root in candidate.parents:
        headers = {"Cache-Control": "no-cache"} if candidate.name in ("sw.js", "manifest.webmanifest") else None
        return FileResponse(candidate, headers=headers)
    body, code = render_index((root / "index.html").read_text(encoding="utf-8"), path, db)
    return HTMLResponse(body, status_code=code, headers={"Cache-Control": "no-cache"})
