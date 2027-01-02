"""Serves the built React app and adds Open Graph tags, so a link shared on WhatsApp or
Facebook shows the shop's name, landmark and photo instead of a bare URL.

Crawlers don't run JavaScript, so the tags must be in the HTML the server returns.
"""

from __future__ import annotations

import html
from collections.abc import Iterator
from datetime import timedelta
import json
import re
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, FileResponse, HTMLResponse, PlainTextResponse, RedirectResponse, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .brand import urls as brand_urls
from .ooru import details as town_details
from .. import locations, main_copy, mandi, page_data, page_facts, seo, tell_bing, titles, villages
from .. import services as svc
from ..config import get_settings
from ..db import get_db
from ..models import Article, BusRoute, Place
from ..storage import get_storage, og_key

router = APIRouter(include_in_schema=False)
e = html.escape



def _abs(url: str) -> str:
    return url if url.startswith("http") else get_settings().site_url.rstrip("/") + url


SCHEMA_TYPE = {"shops": "Store", "education": "School", "movies": "MovieTheater", "landmarks": "Place",
               "services": "LocalBusiness", "visit": "TouristAttraction"}
DAY_URIS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def place_jsonld(place: Place, url: str, image: str | None, lang: str = "en") -> dict | None:
    """schema.org data so search engines can show the address, hours and phone. Not for fictional demos."""
    if place.is_fictional:
        return None
    data: dict = {
        "@context": "https://schema.org",
        "@type": "HinduTemple" if place.category.slug in ("temples", "pattikonda-temples") else SCHEMA_TYPE.get(place.category.group_key, "LocalBusiness"),
        "name": place.name_te if lang == "te" and place.name_te else place.name_en, "url": url,
        "address": {"@type": "PostalAddress", "streetAddress": place.address or place.landmark or None,
                    "addressLocality": place.locality or locations.here().name_en, "addressRegion": locations.here().state,
                    "addressCountry": "IN"},
    }
    if place.name_te:
        data["alternateName"] = place.name_en if data["name"] == place.name_te else place.name_te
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


def place_image(place: Place) -> str | None:
    """Share-preview image for a listing: its cover photo (the original file for repository photos)."""
    card = svc.place_card(place)
    cover = next((p for p in place.photos if p.id == card.cover.id), None) if card.cover else None
    if cover and cover.is_static:
        return "/" + cover.storage_key  # the original JPEG/PNG previews reliably on WhatsApp
    if cover:
        storage = get_storage()
        key = og_key(cover.storage_key)
        return storage.url(key) if storage.exists(key) else storage.url(cover.storage_key)
    return None


def wants_low_data(request: Request) -> bool:
    """Low data mode (frontend lowData.tsx): the visitor's own choice, else the phone's "save data" setting."""
    chosen = request.cookies.get("low_data")
    return chosen == "1" if chosen in ("0", "1") else request.headers.get("save-data", "").lower() == "on"


def served_lang(path: str, lang: str) -> str:
    """Telugu towns get Telugu pages for search engines too. Kannada towns (Bengaluru) get Kannada pages
    for the section pages that have Kannada text (seo.KN_PAGES); other pages are English there."""
    return ("te" if lang == "te" and locations.here().second_lang == "te"
            else "kn" if lang == "kn" and seo.kn_text(path) is not None else "en")


def main_copy_header(db: Session, path: str, lang: str) -> dict[str, str]:
    """Tells search engines where the main copy of a page shared by several towns is (see main_copy.py). Sent as a header
    and not in the page: phones share the address written in the page, and that has to stay the reader's own town."""
    main = main_copy.main_town(db, path)
    if main is None:
        return {}
    lang = served_lang(path, lang)
    with locations.using(main):
        return {"Link": f'<{seo.url_for("/" + path.strip("/"), lang)}>; rel="canonical"'}


# As in HeroSlides.tsx (SIZES): with another value the browser would fetch the photo twice.
# Towns whose home page opens with the city of lights, not a photo: the same list as frontend/src/components/lightsTowns.ts.
LIGHTS = {"gurugram"}
HERO_SIZES = "(max-width: 640px) 320px, (min-width: 1200px) 1200px, 100vw"


def render_index(index_html: str, path: str, db: Session, lang: str = "en", low_data: bool = False, *,
                 market: str | None = None, crop: str | None = None) -> tuple[str, int]:
    telugu_town = locations.here().second_lang == "te"
    kannada_page = seo.kn_text(path) is not None
    lang = served_lang(path, lang)
    page = seo.build(path, db, lang, market=market, crop=crop) if market or crop else seo.build(path, db, lang)
    norm = "/" + path.strip("/")
    canonical_path = page.canonical_path or (norm if norm != "/" else "/")
    town = locations.here()
    # A title says "Mana Ooru" when there is room, so this site is told apart from other apps of that name, and names
    # the town unless the page is the same in every town (Tirumala, a scheme).
    named = town.name_en in page.title or town.name_te in page.title
    if any(b in page.title for b in ("Mana Ooru", "మన ఊరు", "ನಮ್ಮ ಊರು")):
        endings = [""]
    elif named or main_copy.is_shared(canonical_path):
        endings = [" · Mana Ooru", ""]
    else:
        endings = [f" · Mana Ooru {town.name_en}", f" · {town.name_te if lang != 'en' else town.name_en}"]
    full_title = titles.fit(page.title, endings)
    shared_title = page.title + endings[0]  # a link sent on WhatsApp has room for the whole title, in both languages
    site_name = f"Mana Ooru {town.name_en} · mana-ooru.com"
    url = seo.url_for(canonical_path, lang)
    brand = brand_urls(town)
    image = _abs(page.image or brand["share"] + ("" if lang == "en" else f"&lang={lang}"))
    if (trip := norm.removeprefix("/journey/")) in seo.TRIPS or (norm in ("/trips", "/trips/my") and (trip := "trips")):
        image = _abs(brand["share"] + f"&card={trip}&lang=" + lang)
    elif norm == "/whatsapp-sim":
        image += "&card=whatsapp-sim"
    elif norm.startswith(("/near/", "/metro/")) and page.found and not page.image:
        image += "&card=" + canonical_path.strip("/")
    tags = [
        f'<meta name="description" content="{e(page.description)}" />',
        f'<meta property="og:site_name" content="{e(site_name)}" />',
        # Tells the app which town this page is for (other towns' pages are under /<town>/).
        f'<meta name="ooru" content="{e(town.slug)}" />',
        # The town's name and district, so the app shows the right ones from its first moment instead of after /api/location.
        '<script type="application/json" id="ooru-town">' + json.dumps(town_details(town), ensure_ascii=False).replace("<", "\\u003c") + "</script>",
        '<meta property="og:type" content="website" />',
        f'<meta property="og:title" content="{e(shared_title)}" />',
        f'<meta property="og:description" content="{e(page.description)}" />',
        f'<meta property="og:url" content="{e(url)}" />',
        f'<meta property="og:image" content="{e(image)}" />',
        # The size lets WhatsApp and Facebook show the big picture the first time a link is shared.
        *([] if page.image else ['<meta property="og:image:width" content="1200" />', '<meta property="og:image:height" content="630" />']),
        f'<meta property="og:image:alt" content="{e(shared_title)}" />',
        f'<meta property="og:locale" content="{ {"te": "te_IN", "kn": "kn_IN"}.get(lang, "en_IN") }" />',
        *([f'<meta property="og:locale:alternate" content="{"en_IN" if lang == "te" else "te_IN"}" />'] if telugu_town else []),
        *([f'<meta property="og:locale:alternate" content="{"en_IN" if lang == "kn" else "kn_IN"}" />'] if kannada_page else []),
        '<meta name="twitter:card" content="summary_large_image" />',
    ]
    if canonical_path == "/" and town.slug == locations.DEFAULT_SLUG and page.found and not low_data:
        # The home page's top photo is a CSS background the browser would only find after the app has
        # run; asking for it here makes it the first image to arrive (it is the largest thing on screen).
        tags.append('<link rel="preload" as="image" href="/assets/pattikonda-market.webp" fetchpriority="high" />')
    start = page_data.answers(db, home=canonical_path == "/")
    photo = page_data.first_photo(start) if canonical_path == "/" and town.slug not in {locations.DEFAULT_SLUG, *LIGHTS} and not low_data else None
    if photo and photo["variants"]:
        # The same for the other towns' first photo, in the size the app will ask for.
        sizes = ", ".join(f'{v["url"]} {v["width"]}w' for v in photo["variants"])
        tags.append(f'<link rel="preload" as="image" href="{e(photo["src"])}" imagesrcset="{e(sizes)}" imagesizes="{HERO_SIZES}" fetchpriority="high" />')
    if page.noindex or not page.found:
        tags.append('<meta name="robots" content="noindex, follow" />')
    elif main_copy.main_town(db, canonical_path) is None:  # a copy names its main page in a header instead (main_copy_header)
        tags += [
            f'<link rel="canonical" href="{e(url)}" />',
        ]
        second = "te" if telugu_town else "kn" if seo.kn_text(canonical_path) else None
        if second:
            tags += [
                f'<link rel="alternate" hreflang="en-IN" href="{e(seo.url_for(canonical_path, "en"))}" />',
                f'<link rel="alternate" hreflang="{second}-IN" href="{e(seo.url_for(canonical_path, second))}" />',
                f'<link rel="alternate" hreflang="x-default" href="{e(seo.url_for(canonical_path, "en"))}" />',
            ]
    for ld in page.jsonld:
        # Escape "<" so the JSON can never close the script tag.
        tags.append('<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("<", "\\u003c") + "</script>")
    out = re.sub(r"<title>.*?</title>", f"<title>{e(full_title)}</title>", index_html, count=1, flags=re.S)
    # This town's own icon, home-screen app and app name (the built file has Pattikonda's).
    # Google shows one icon for the whole address, taken from its first page. That page is the first town's, so it carries
    # the site's own icon (a green pin), not the town's; the town's emblem stays in the header and the home-screen app.
    icon = ('<link rel="icon" href="/site-icon-192.png" type="image/png" sizes="192x192" /><link rel="icon" href="/favicon.svg" type="image/svg+xml" />'
            if town.slug == locations.DEFAULT_SLUG else f'<link rel="icon" href="{brand["logo"]}" type="image/svg+xml" />')
    out = re.sub(r'<link rel="icon"[^>]*>', icon, out, count=1)
    out = re.sub(r'<link rel="manifest"[^>]*>', f'<link rel="manifest" href="{brand["manifest"]}" />', out, count=1)
    out = re.sub(r'<link rel="apple-touch-icon"[^>]*>', f'<link rel="apple-touch-icon" href="{brand["apple"]}" />', out, count=1)
    out = re.sub(r'<meta name="apple-mobile-web-app-title"[^>]*>', f'<meta name="apple-mobile-web-app-title" content="{e(town.name_en)}" />', out, count=1)
    out = re.sub(r'<meta name="description"[^>]*>\s*', "", out, count=1)
    out = re.sub(r'<html lang="[^"]*"', f'<html lang="{lang}"' + (" data-low-data" if low_data else ""), out, count=1)
    out = out.replace("</head>", "\n".join(tags) + "\n</head>", 1)
    out = out.replace('<div id="root"></div>', f'<div id="root">{seo.snapshot(page, lang, canonical_path)}</div>', 1)
    # At the end of the page, so the code and styles named above it start loading first.
    out = out.replace("</body>", page_data.script(start + page_data.of_page(db, canonical_path)) + "</body>", 1)
    return out, 200 if page.found else 404


@router.get("/robots.txt", response_class=PlainTextResponse)
def robots():
    site = get_settings().site_url.rstrip("/")
    return (
        "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /search\n"
        # Pages load their content from /api/, so Google must be able to read it to see each page as people
        # do (detail pages are empty without it). The data is marked noindex; private parts stay closed.
        "Disallow: /api/admin\nDisallow: /api/owner\nDisallow: /api/push\nDisallow: /api/ads/*/click\n"
        "Disallow: /list-your-shop/preview/\nDisallow: /events/submit\nDisallow: /jobs/post\nDisallow: /rentals/post\nDisallow: /property/post\nDisallow: /property/manage\nDisallow: /property/dealer\nDisallow: /owner\nDisallow: /ad-report\nDisallow: /clinic-token\nDisallow: /society\nDisallow: /issues/mine\n"
        # The same pages of the other towns (/adoni/admin…).
        "Disallow: /*/admin\nDisallow: /*/search\nDisallow: /*/list-your-shop/preview/\nDisallow: /*/events/submit\n"
        "Disallow: /*/jobs/post\nDisallow: /*/rentals/post\nDisallow: /*/property/post\nDisallow: /*/property/manage\nDisallow: /*/property/dealer\nDisallow: /*/owner\nDisallow: /*/ad-report\nDisallow: /*/clinic-token\nDisallow: /*/society\nDisallow: /*/home-services/my\nDisallow: /*/issues/mine\nDisallow: /*/home-services/b/\n"
        f"\nSitemap: {site}/sitemap.xml\n"
    )


STATIC_SITEMAP = ["", "market-prices", "temples", "visit", "stories", "about", "shops", "doctors", "emergency", "weather",
                  "buses", "notices", "updates", "issues", "events", "services", "education", "cinemas", "jobs", "learn", "news/cricket",
                  "news/cinema", "news/trending", "news/tech", "news/jobs", "news/agri", "tech", "agri", "nipah", "90s", "home-services", "map", "alerts", "share-photos", "list-your-shop", "contact", "privacy",
                  "board", "rentals", "property", "plots", "blood", "schemes", "exams", "whatsapp-sim", "towns", "terms", "today", "timings", "holidays", "this-week", "trains", "pilgrimage", "temple-trip", "tirumala", "mantralayam-route", "deadlines", "local-news", "sports", "offers", "advertise", "weddings", "farmers", "farm-hire", "banks", "directory", "guides", "ask", "polls", "journey", "trips", "gold"]


def _xml(root: str, namespaces: str, rows: list[str]) -> Response:
    return Response("\n".join(['<?xml version="1.0" encoding="UTF-8"?>', f"<{root} {namespaces}>", *rows, f"</{root}>"]),
                    media_type="application/xml", headers={"Cache-Control": "public, max-age=3600"})


SITEMAP_NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'


@router.get("/sitemap.xml")
def sitemap_index(db: Session = Depends(get_db)):
    """The list of sitemaps: one per live town, and one for a city's area pages (thousands of them). Search engines
    fetch each when they need it, and Search Console counts them separately. Towns still being prepared (drafts) are left out."""
    from .. import area_places

    site = get_settings().site_url.rstrip("/")
    rows = []
    for town in locations.published():
        rows.append(f"<sitemap><loc>{site}/sitemap-{town.slug}.xml</loc></sitemap>")
        with locations.using(town):
            if area_places.near_pages(db):
                rows.append(f"<sitemap><loc>{site}/sitemap-{town.slug}-areas.xml</loc></sitemap>")
    return _xml("sitemapindex", SITEMAP_NS, rows)


@router.get("/sitemap-{name}.xml")
def town_sitemap(name: str, db: Session = Depends(get_db)):
    """Every public page of a live town, each with its English and Telugu address (hreflang); for a Kannada town,
    its English address plus a Kannada one where the page has Kannada text."""
    areas = name.endswith("-areas")
    town = locations.get(name.removesuffix("-areas"))
    if town is None or town.status != "published":
        raise HTTPException(404, "No such sitemap.")
    site = get_settings().site_url.rstrip("/")
    rows = []
    with locations.using(town):
        for found, mod in listed(db, areas):
            en, *other = (site + a for a in found)
            lastmod = f"<lastmod>{mod}</lastmod>" if mod else ""
            if not other:  # English only (see render_index)
                rows.append(f"<url><loc>{html.escape(en)}</loc>{lastmod}</url>")
                continue
            [local] = other
            second = local.rpartition("=")[2]
            alts = (f'<xhtml:link rel="alternate" hreflang="en-IN" href="{html.escape(en)}"/>'
                    f'<xhtml:link rel="alternate" hreflang="{second}-IN" href="{html.escape(local)}"/>'
                    f'<xhtml:link rel="alternate" hreflang="x-default" href="{html.escape(en)}"/>')
            for loc in (en, local):
                rows.append(f"<url><loc>{html.escape(loc)}</loc>{lastmod}{alts}</url>")
    return _xml("urlset", SITEMAP_NS + ' xmlns:xhtml="http://www.w3.org/1999/xhtml"', rows)


def listed(db: Session, areas: bool) -> Iterator[tuple[list[str], str | None]]:
    """What the current town's sitemap says: each page's addresses (see below) and the day it changed, if known."""
    for path, mod in _area_pages(db) if areas else _town_pages(db):
        if not main_copy.main_town(db, path):  # only the main copy of a shared page is listed
            yield addresses(locations.here(), path), mod


def addresses(town: locations.Here, path: str) -> list[str]:
    """A page's English address and, where it has that text, its Telugu or Kannada one. Call inside the town."""
    en = locations.path(path)
    second = "te" if town.second_lang == "te" else "kn" if seo.kn_text(path) else None
    return [en, f"{en}?lang={second}"] if second else [en]


def _area_pages(db: Session) -> list[tuple[str, str | None]]:
    """Area pages of the whole-city list (B3): "Pharmacies near Hoodi"."""
    from .. import area_places

    pages = area_places.near_pages(db)
    urls: list[tuple[str, str | None]] = [("/near", None)] if pages else []
    for area in pages:
        urls.append((f"/near/{area['slug']}", None))
        urls.extend((f"/near/{area['slug']}/{c}", None) for c in area["counts"])
    return urls


def section_paths(db: Session) -> list[str]:
    """The current town's section pages that have something to show ("" is the home page)."""
    from ..seo import empty_pages
    from .contest import state as contest_state
    from .games import state as games_state
    from .metro import state as metro_state
    from .quiz import state as quiz_state
    from .site import studio_ready
    from .. import distances, metro_stations, sankranti, shivaratri, ugadi

    empty = empty_pages(db)
    paths = ([p for p in STATIC_SITEMAP if p not in empty]
            + [p for p, state in (("metro", metro_state), ("play", games_state), ("quiz", quiz_state), ("photo-contest", contest_state)) if state(db)["on"]]
            + (["sankranti"] if svc.local_today() <= sankranti.LISTED_UNTIL else [])
            + (["shivaratri"] if svc.local_today() <= shivaratri.LISTED_UNTIL else [])
            + (["ugadi"] if svc.local_today() <= ugadi.LISTED_UNTIL else [])
            + (["metro"] if metro_stations.here() and not metro_state(db)["on"] else [])
            + (["distance"] if distances.of_town(locations.here().slug) else [])
            + (["get-a-website"] if studio_ready(db) else []))
    return [p for p in paths if p not in seo.SOUTH] if seo.far() else paths


def _town_pages(db: Session) -> list[tuple[str, str | None]]:
    """(path, last modified) of the current town's public pages."""
    from .. import distances, metro_stations
    from ..models import BankBranch, Guide, Scheme, Town, TripPlan

    today = svc.local_today().isoformat()
    daily = ("", "notices", "updates", "weather", "play", "photo-contest")
    quiet = page_facts.unlisted(db)
    urls: list[tuple[str, str | None]] = [("/" + p, today if p in daily else None) for p in section_paths(db) if p not in quiet]
    urls += [("/trips/my", None), *(("/journey/" + trip, None) for trip in seo.TRIPS)]
    urls += [(f"/distance/{distances.slug(p)}", None) for p in distances.pairs() if p["town"] == locations.here().slug]
    urls += [(p, None) for p in metro_stations.paths()]
    for place in db.scalars(svc.public_places_query()).all():
        if not place.is_fictional:
            urls.append((svc.place_path(place), place.updated_at.date().isoformat()))
    for r in db.scalars(select(BusRoute).where(BusRoute.status == "published", BusRoute.departures.any())).all():  # with times
        urls.append((f"/buses/{r.slug}", r.updated_at.date().isoformat()))
    for g in db.scalars(select(Guide).where(Guide.status == "published")).all():
        urls.append((f"/guides/{g.slug}", g.updated_at.date().isoformat()))
    for b in db.scalars(select(BankBranch).where(BankBranch.status == "published")).all():
        urls.append((f"/banks/{b.ifsc}", b.updated_at.date().isoformat()))
    for tp in db.scalars(select(TripPlan).where(TripPlan.status == "published")).all():
        urls.append((f"/visit/trips/{tp.slug}", tp.updated_at.date().isoformat()))
    for a in db.scalars(select(Article).where(Article.status == "published")).all():
        urls.append((f"/learn/{a.slug}", a.updated_at.date().isoformat()))
    for sc in db.scalars(select(Scheme).where(Scheme.status == "published")).all():
        urls.append((f"/schemes/{sc.slug}", sc.updated_at.date().isoformat()))
    for t in db.scalars(select(Town).where(Town.status == "published")).all():
        urls.append((f"/towns/{t.slug}", max(t.updated_at.date().isoformat(), villages.checked() or "")))
    # a page per crop that has had a price at the town's market in the last 30 days
    from .. import market_page
    from ..models import MarketPrice
    market = market_page.shown(db)
    since = svc.local_today() - timedelta(days=market_page.DAYS - 1)
    root = market_page.data(db, market)
    if root["crop"]["price"] is not None:
        urls = [(u, root["crop"]["date"] if u == "/market-prices" else d) for u, d in urls]
    for slug, last in db.execute(select(MarketPrice.commodity, func.max(MarketPrice.price_date))
                                 .where(MarketPrice.market == (market if market_page.in_town(market) else locations.here().mandi_market),
                                        MarketPrice.price_date >= since,
                                        MarketPrice.price_date <= svc.local_today())
                                 .group_by(MarketPrice.commodity)).all():
        if slug == "tomato" and root["opens"] == "tomato" and not root["basket"]:
            continue
        if slug in mandi.COMMODITIES:
            urls.append((f"/market-prices/{slug}", last.isoformat()))
    return urls


@router.get("/indexnow-{key}.txt", response_class=PlainTextResponse)
def indexnow_key(key: str):
    """How Bing checks that a list of new pages came from us (app/tell_bing.py)."""
    if key != tell_bing.key():
        raise HTTPException(404, "Not found.")
    return key


@router.get("/.well-known/assetlinks.json")
def assetlinks():
    """Digital Asset Links: proves the Android app and this website belong together, so the app can
    show the site without a browser bar. Empty until ANDROID_PACKAGE and ANDROID_CERT_SHA256 are set."""
    s = get_settings()
    prints = [p.strip().upper() for p in (s.android_cert_sha256 or "").split(",") if p.strip()]
    if not s.android_package or not prints:
        return JSONResponse([], headers={"Cache-Control": "public, max-age=300"})
    return JSONResponse([{"relation": ["delegate_permission/common.handle_all_urls"],
                          "target": {"namespace": "android_app", "package_name": s.android_package,
                                     "sha256_cert_fingerprints": prints}}],
                        headers={"Cache-Control": "public, max-age=3600"})


@router.get("/.well-known/security.txt")
def security_txt():
    """How to report a security problem (RFC 9116)."""
    site = get_settings().site_url.rstrip("/")
    expires = (svc.local_today().replace(day=1) + timedelta(days=370)).isoformat()
    return Response(f"Contact: {site}/contact\nExpires: {expires}T00:00:00Z\nPreferred-Languages: en, te\n"
                    f"Canonical: {site}/.well-known/security.txt\n", media_type="text/plain")


# Short addresses people are likely to type, sent to the real page.
ALIASES = {"prices": "/market-prices", "price": "/market-prices", "tomato-price": "/market-prices"}


# Exact old addresses only. Missing categories, demo listings and other cities stay 404.
_OLD_CITY_LINKS = {
    ("pattikonda", path): "bengaluru" for path in (
        "places/cubbon-park", "places/lalbagh", "visit/dodda-basavana-gudi", "visit/melukote-cheluvanarayana",
        "visit/srirangapatna-ranganathaswamy", "visit/bhoga-nandeeshwara", "visit/ghati-subramanya",
        "visit/tipu-sultan-summer-palace",
    )
}
_OLD_CITY_LINKS["bengaluru", "learn/spot-upi-and-online-scams"] = "pattikonda"


def _old_city_link(db: Session, path: str) -> str | None:
    slug = _OLD_CITY_LINKS.get((locations.here().slug, path))
    town = locations.get(slug) if slug else None
    if town and town.status == "published":
        with locations.using(town):
            target = seo.build(path, db, "en")
            if target.found and not target.noindex:
                return locations.path("/" + path)
    return None


@router.get("/{path:path}")
def spa(path: str, request: Request, db: Session = Depends(get_db)):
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
    if path.strip("/") == "journey" and (trip := request.query_params.get("trip")) in seo.TRIPS:
        return RedirectResponse(locations.path(f"/journey/{trip}") + "?" + request.url.query, status_code=302)
    if (alias := ALIASES.get(path.strip("/"))) is not None:
        query = f"?{request.url.query}" if request.url.query else ""
        return RedirectResponse(locations.path(alias) + query, status_code=301)
    if path.startswith("distance/"):
        from .. import distances

        if right := distances.turned(path[len("distance/"):].strip("/")):  # asked for the other way round
            query = f"?{request.url.query}" if request.url.query else ""
            return RedirectResponse(locations.path(f"/distance/{right}") + query, status_code=301)
    if (m := re.fullmatch(r"near/([a-z0-9-]{1,80})(/[a-z-]{1,40})?/?", path)) is not None:
        from .. import area_places

        if (to := area_places.near_alias(db, m.group(1))) is not None:  # another spelling of an area with a page
            query = f"?{request.url.query}" if request.url.query else ""
            return RedirectResponse(locations.path(f"/near/{to}{m.group(2) or ''}") + query, status_code=301)
    body, code = render_index((root / "index.html").read_text(encoding="utf-8"), path, db, request.query_params.get("lang", "en"),
                               wants_low_data(request), market=request.query_params.get("market"), crop=request.query_params.get("crop"))
    if code == 404 and (destination := _old_city_link(db, path.strip("/"))):
        lang = request.query_params.get("lang")
        query = f"?lang={lang}" if lang in ("en", "kn", "te") else ""
        return RedirectResponse(destination + query, status_code=301)
    main = main_copy_header(db, path, request.query_params.get("lang", "en")) if code == 200 else {}
    return HTMLResponse(body, status_code=code, headers={"Cache-Control": "no-cache", **main})
