"""Serves the built React app and adds Open Graph tags, so a link shared on WhatsApp or
Facebook shows the shop's name, landmark and photo instead of a bare URL.

Crawlers don't run JavaScript, so the tags must be in the HTML the server returns.
"""

from __future__ import annotations

import html
import json
import re
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse, Response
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
    "stories": ("Stories of our area", "Ashoka's edicts at Jonnagiri, diamonds in the fields after the monsoon, and gold from the hills, with sources."),
    "shops": ("Shop listings", "Find shops in Pattikonda by name or nearby landmark."),
    "market-prices": ("Today's tomato price", "Daily wholesale tomato prices at the Pattikonda market."),
    "share-photos": ("Share old photos of Pattikonda", "Help us collect old photographs of Pattikonda, credited to you."),
    "buses": ("Buses from Pattikonda", "Where to board and which service to check."),
    "cinemas": ("Movies in Pattikonda", "Confirmed shows at Pattikonda's theatres."),
    "education": ("Schools and colleges", "Schools and colleges in Pattikonda."),
    "contact": ("Contact us", "Suggest a listing, correct a location or offer a photo."),
    "emergency": ("Emergency numbers", "Ambulance, police, fire and helpline numbers, plus hospitals and pharmacies open now."),
    "services": ("Offices and services", "Government offices, banks, ATMs, hospitals and pharmacies in Pattikonda."),
    "notices": ("Town notices", "Power cuts, water supply timings and road closures in Pattikonda."),
    "events": ("Events", "Festivals, school events, the market day and local sports in Pattikonda."),
    "jobs": ("Local jobs", "Job vacancies in and around Pattikonda."),
    "map": ("Map", "Shops and places in Pattikonda on a map."),
    "temples": ("Temples in Pattikonda", "Temples in Pattikonda town: open now, pujas and upcoming festivals."),
    "visit": ("Places to visit near Pattikonda", "Temples, forts and pilgrimage places within reach of Pattikonda, with suggested trips."),
    "privacy": ("Privacy policy", "What Pattikonda collects, why, and your choices about ads and cookies."),
    "news": ("News", "Cricket, Telugu cinema and trending headlines."),
    "learn": ("Learn", "Plain-language guides to AI, online safety and checking what's trending, in English and Telugu."),
}


def _abs(url: str) -> str:
    return url if url.startswith("http") else get_settings().site_url.rstrip("/") + url


SCHEMA_TYPE = {"shops": "Store", "education": "School", "movies": "MovieTheater", "landmarks": "Place",
               "services": "LocalBusiness", "visit": "TouristAttraction"}
DAY_URIS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def place_jsonld(place: Place, url: str, image: str | None) -> dict | None:
    """schema.org data so search engines can show the address, hours and phone. Not for fictional demos."""
    if place.is_fictional:
        return None
    data: dict = {
        "@context": "https://schema.org",
        "@type": "HinduTemple" if place.category.slug in ("temples", "pattikonda-temples") else SCHEMA_TYPE.get(place.category.group_key, "LocalBusiness"),
        "name": place.name_en, "url": url,
        "address": {"@type": "PostalAddress", "streetAddress": place.address or place.landmark or None,
                    "addressLocality": place.locality or "Pattikonda", "addressRegion": "Andhra Pradesh",
                    "addressCountry": "IN"},
    }
    if place.name_te:
        data["alternateName"] = place.name_te
    if place.summary:
        data["description"] = place.summary
    if place.phone:
        data["telephone"] = place.phone
    if image:
        data["image"] = image
    if place.latitude is not None and place.longitude is not None:
        data["geo"] = {"@type": "GeoCoordinates", "latitude": place.latitude, "longitude": place.longitude}
    if place.opening_hours:
        data["openingHoursSpecification"] = [
            {"@type": "OpeningHoursSpecification", "dayOfWeek": [f"https://schema.org/{DAY_URIS[d]}" for d in r["days"]],
             "opens": r["opens"], "closes": r["closes"]} for r in place.opening_hours]
    data["address"] = {k: v for k, v in data["address"].items() if v}
    return data


def _meta_for(path: str, db: Session) -> tuple[str, str, str | None, bool, dict | None]:
    """(title, description, image_url, found, json_ld)"""
    parts = [p for p in path.strip("/").split("/") if p]
    if not parts:
        site = get_settings().site_url.rstrip("/")
        return SITE_NAME, DEFAULT_DESC, None, True, {
            "@context": "https://schema.org", "@type": "WebSite", "name": "Pattikonda", "alternateName": "పత్తికొండ",
            "url": site + "/",
            "potentialAction": {"@type": "SearchAction", "target": f"{site}/search?q={{query}}",
                                "query-input": "required name=query"},
        }
    if len(parts) == 3 and parts[0] == "visit" and parts[1] == "trips":
        from ..models import TripPlan

        tp = db.scalar(select(TripPlan).where(TripPlan.slug == parts[2], TripPlan.status == "published"))
        if not tp:
            return "Not found", DEFAULT_DESC, None, False, None
        return tp.title_en + (f" · {tp.title_te}" if tp.title_te else ""), tp.summary_en, None, True, None
    if len(parts) == 2 and parts[0] in ("shops", "education", "cinemas", "places", "visit", "temples"):
        place = db.scalar(svc.public_places_query().where(Place.slug == parts[1]))
        if not place:
            return "Not found", DEFAULT_DESC, None, False, None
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
        if cover and cover.is_static:
            image = "/" + cover.storage_key  # the original JPEG/PNG previews reliably on WhatsApp
        elif cover:
            storage = get_storage()
            key = og_key(cover.storage_key)
            image = storage.url(key) if storage.exists(key) else storage.url(cover.storage_key)
        return title, " · ".join(bits), image, True, place_jsonld(place, _abs("/" + path.strip("/")), _abs(image) if image else None)
    if len(parts) == 2 and parts[0] == "buses":
        r = db.scalar(select(BusRoute).where(BusRoute.slug == parts[1], BusRoute.status == "published"))
        if not r:
            return "Not found", DEFAULT_DESC, None, False, None
        return f"{r.origin} to {r.destination}", f"Board at {r.boarding_point}. Operator: {r.operator}.", None, True, None
    if len(parts) == 2 and parts[0] == "learn":
        a = db.scalar(select(Article).where(Article.slug == parts[1], Article.status == "published"))
        if not a:
            return "Not found", DEFAULT_DESC, None, False, None
        ld = {"@context": "https://schema.org", "@type": "Article", "headline": a.title_en, "description": a.summary_en,
              "inLanguage": ["en", "te"] if a.body_te else "en",
              "datePublished": a.published_at.isoformat() if a.published_at else None,
              "dateModified": a.updated_at.isoformat() if a.updated_at else None,
              "publisher": {"@type": "Organization", "name": "Pattikonda"}}
        return a.title_en + (f" · {a.title_te}" if a.title_te else ""), a.summary_en, None, True, {k: v for k, v in ld.items() if v}
    if len(parts) == 2 and parts[0] == "news" and parts[1] in ("cricket", "cinema", "trending"):
        label = {"cricket": "Cricket news", "cinema": "Telugu cinema news", "trending": "Trending"}[parts[1]]
        return label, "Headlines linking to the original publishers.", None, True, None
    if parts[0] in STATIC_PAGES:
        t, d = STATIC_PAGES[parts[0]]
        return t, d, None, True, None
    return SITE_NAME, DEFAULT_DESC, None, True, None


def render_index(index_html: str, path: str, db: Session) -> tuple[str, int]:
    title, desc, image, found, jsonld = _meta_for(path, db)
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
    if jsonld:
        # Escape "<" so the JSON can never close the script tag.
        tags += '\n<script type="application/ld+json">' + json.dumps(jsonld, ensure_ascii=False).replace("<", "\\u003c") + "</script>"
    out = re.sub(r"<title>.*?</title>", f"<title>{e(full_title)}</title>", index_html, count=1, flags=re.S)
    out = re.sub(r'<meta name="description"[^>]*>\s*', "", out, count=1)
    out = out.replace("</head>", f"{tags}\n</head>", 1)
    return out, 200 if found else 404


@router.get("/robots.txt", response_class=PlainTextResponse)
def robots():
    site = get_settings().site_url.rstrip("/")
    return (
        "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /list-your-shop/preview/\n"
        f"\nSitemap: {site}/sitemap.xml\n"
    )


STATIC_SITEMAP = ["", "about", "stories", "shops", "education", "cinemas", "buses", "market-prices", "news/cricket", "news/cinema",
                  "news/trending", "learn", "emergency", "services", "notices", "events", "jobs", "map", "share-photos",
                  "contact", "list-your-shop", "privacy", "visit", "temples"]


@router.get("/sitemap.xml")
def sitemap(db: Session = Depends(get_db)):
    site = get_settings().site_url.rstrip("/")
    urls: list[tuple[str, str | None]] = [(f"{site}/{p}", None) for p in STATIC_SITEMAP]
    for place in db.scalars(svc.public_places_query()).all():
        urls.append((site + svc.place_path(place), place.updated_at.date().isoformat()))
    for r in db.scalars(select(BusRoute).where(BusRoute.status == "published")).all():
        urls.append((f"{site}/buses/{r.slug}", r.updated_at.date().isoformat()))
    from ..models import TripPlan

    for tp in db.scalars(select(TripPlan).where(TripPlan.status == "published")).all():
        urls.append((f"{site}/visit/trips/{tp.slug}", tp.updated_at.date().isoformat()))
    for a in db.scalars(select(Article).where(Article.status == "published")).all():
        urls.append((f"{site}/learn/{a.slug}", a.updated_at.date().isoformat()))
    body = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for loc, mod in urls:
        body.append(f"<url><loc>{html.escape(loc)}</loc>" + (f"<lastmod>{mod}</lastmod>" if mod else "") + "</url>")
    body.append("</urlset>")
    return Response("\n".join(body), media_type="application/xml")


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
