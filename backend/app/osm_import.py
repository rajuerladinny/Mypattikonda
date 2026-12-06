"""Town starter from OpenStreetMap: draft listings for a new town in one step, for editors to check.

Launching a town used to mean typing every hospital, bank, school and shop by hand. This asks
OpenStreetMap (through the public Overpass API) for named places within a few kilometres of the
town's centre, maps them to our categories and adds them as **drafts**: nothing is shown until an
editor checks it (phone numbers in particular) and publishes it. Places already listed are skipped,
by their OpenStreetMap id or by the same name close by, so it is safe to run again later.

OpenStreetMap data is © OpenStreetMap contributors, under the Open Database Licence (ODbL). Each
listing keeps its source link, and its page credits OpenStreetMap.
"""

from __future__ import annotations

import math
import re

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import locations
from . import services as svc
from .models import Category, Place

SOURCE = "OpenStreetMap contributors (ODbL)"
MAX_PLACES = 600
SAME_PLACE_METRES = 150

# (OSM key, value or "*") → our category. Checked in order; the first match wins.
RULES: list[tuple[str, str, str]] = [
    ("amenity", "hospital", "hospitals"), ("amenity", "clinic", "hospitals"), ("amenity", "doctors", "hospitals"),
    ("healthcare", "*", "hospitals"), ("amenity", "pharmacy", "pharmacies"), ("shop", "chemist", "pharmacies"),
    ("amenity", "veterinary", "veterinary"), ("amenity", "police", "police"),
    ("amenity", "bank", "banks-atms"), ("amenity", "atm", "banks-atms"),
    ("amenity", "school", "schools"), ("amenity", "kindergarten", "schools"),
    ("amenity", "college", "colleges"), ("amenity", "university", "colleges"),
    ("amenity", "post_office", "post-offices"), ("amenity", "fuel", "petrol-bunks"),
    ("amenity", "cinema", "cinemas"),
    ("amenity", "restaurant", "restaurants"), ("amenity", "fast_food", "restaurants"), ("amenity", "cafe", "restaurants"),
    ("amenity", "townhall", "government-offices"), ("amenity", "courthouse", "government-offices"),
    ("office", "government", "government-offices"),
    ("tourism", "hotel", "hotels-lodges"), ("tourism", "guest_house", "hotels-lodges"),
    ("amenity", "marketplace", "landmarks"), ("amenity", "place_of_worship", "landmarks"),
    ("historic", "fort", "forts-heritage"), ("historic", "castle", "forts-heritage"),
    ("shop", "mobile_phone", "mobile-shops"), ("shop", "clothes", "clothing"), ("shop", "jewelry", "jewellers"),
    ("shop", "convenience", "kirana"), ("shop", "supermarket", "kirana"), ("shop", "general", "kirana"),
    ("shop", "agrarian", "seeds-fertilisers"), ("shop", "*", "other-retailers"),
]
KEYS = sorted({k for k, _, _ in RULES})
PHONE = re.compile(r"^\+?[0-9][0-9 \-]{6,18}$")


def query(lat: float, lon: float, radius_m: int) -> str:
    parts = "".join(f'nwr(around:{radius_m},{lat},{lon})["{k}"]["name"];' for k in KEYS)
    return f"[out:json][timeout:60];({parts});out center tags {MAX_PLACES * 2};"


def fetch(lat: float, lon: float, radius_m: int, client: httpx.Client | None = None) -> list[dict]:
    from .config import get_settings
    from .weather import _user_agent

    client = client or httpx.Client(timeout=90, headers={"User-Agent": _user_agent()})
    r = client.post(get_settings().overpass_url, data={"data": query(lat, lon, radius_m)})
    r.raise_for_status()
    return r.json().get("elements", [])


def category_for(tags: dict) -> str | None:
    for key, value, cat in RULES:
        v = tags.get(key)
        if v and (value == "*" or v == value):
            return cat
    return None


def _metres(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat = math.radians((a[0] + b[0]) / 2)
    return math.hypot((a[0] - b[0]) * 111_320, (a[1] - b[1]) * 111_320 * math.cos(lat))


def _norm(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", name.lower())


def _phone(tags: dict) -> str | None:
    raw = (tags.get("phone") or tags.get("contact:phone") or "").split(";")[0].strip()
    return raw if PHONE.match(raw) else None


def _address(tags: dict) -> str | None:
    bits = [tags.get(k) for k in ("addr:housenumber", "addr:street", "addr:place", "addr:suburb", "addr:city", "addr:postcode")]
    out = ", ".join(b for b in bits if b)
    return out or None


def plan(db: Session, elements: list[dict]) -> dict:
    """What would be added (and what is skipped), without saving anything."""
    existing = db.scalars(select(Place)).all()
    have_refs = {p.source.split("openstreetmap.org/")[-1] for p in existing if p.source and "openstreetmap.org/" in p.source}
    near = [(_norm(p.name_en), (p.latitude, p.longitude)) for p in existing if p.latitude is not None]
    names = {_norm(p.name_en) for p in existing}
    add, skipped = [], {"already_listed": 0, "no_category": 0, "no_location": 0}
    seen_here: set[tuple[str, str]] = set()
    for el in elements:
        tags = el.get("tags") or {}
        name = (tags.get("name:en") or tags.get("name") or "").strip()
        cat = category_for(tags)
        lat = el.get("lat", (el.get("center") or {}).get("lat"))
        lon = el.get("lon", (el.get("center") or {}).get("lon"))
        ref = f"{el.get('type')}/{el.get('id')}"
        if not cat or len(name) < 2:
            skipped["no_category"] += 1
            continue
        if lat is None or lon is None:
            skipped["no_location"] += 1
            continue
        key = (_norm(name), cat)
        if ref in have_refs or key in seen_here or any(n == key[0] and _metres(pt, (lat, lon)) < SAME_PLACE_METRES for n, pt in near):
            skipped["already_listed"] += 1
            continue
        seen_here.add(key)
        te = (tags.get("name:te") or tags.get("name:kn") or "").strip() or None
        add.append({"ref": ref, "name_en": name, "name_te": te, "category": cat, "latitude": lat, "longitude": lon,
                    "phone": _phone(tags), "address": _address(tags), "website": tags.get("website") or None,
                    "same_name_elsewhere": key[0] in names})
        if len(add) >= MAX_PLACES:
            break
    by_cat: dict[str, int] = {}
    for a in add:
        by_cat[a["category"]] = by_cat.get(a["category"], 0) + 1
    return {"add": add, "by_category": dict(sorted(by_cat.items(), key=lambda x: -x[1])), "skipped": skipped}


def save(db: Session, items: list[dict]) -> int:
    cats = {c.slug: c for c in db.scalars(select(Category)).all()}
    taken = set(db.scalars(select(Place.slug)).all())
    town = locations.here().name_en
    n = 0
    for a in items:
        cat = cats.get(a["category"])
        if cat is None:
            continue
        slug, i = svc.slugify(a["name_en"]) or "listing", 2
        base = slug
        while slug in taken:
            slug, i = f"{base}-{i}", i + 1
        taken.add(slug)
        db.add(Place(slug=slug, name_en=a["name_en"], name_te=a["name_te"], category=cat, locality=town,
                     latitude=a["latitude"], longitude=a["longitude"], phone=a["phone"], address=a["address"],
                     website=a["website"], status="draft",
                     source=f"{SOURCE}: https://www.openstreetmap.org/{a['ref']}"))
        n += 1
    db.commit()
    return n
