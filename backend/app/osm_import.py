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
import unicodedata

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import locations
from . import services as svc
from .models import Category, Place

SOURCE = "OpenStreetMap contributors (ODbL)"
MAX_PLACES = 1500
SAME_PLACE_METRES = 150

# (OSM key, value or "*") → our category. Checked in order; the first match wins.
RULES: list[tuple[str, str, str]] = [
    ("amenity", "hospital", "hospitals"), ("amenity", "clinic", "hospitals"), ("amenity", "doctors", "hospitals"),
    ("amenity", "dentist", "hospitals"), ("healthcare", "laboratory", "diagnostic-labs"),
    ("healthcare", "*", "hospitals"), ("amenity", "pharmacy", "pharmacies"), ("shop", "chemist", "pharmacies"),
    ("amenity", "veterinary", "veterinary"), ("shop", "pet", "pet-care"), ("shop", "pet_grooming", "pet-care"),
    ("amenity", "police", "police"),
    ("amenity", "bank", "banks-atms"), ("amenity", "atm", "banks-atms"), ("office", "insurance", "insurance"),
    ("amenity", "school", "schools"), ("amenity", "kindergarten", "tuition-preschools"),
    ("amenity", "prep_school", "tuition-preschools"), ("amenity", "training", "tuition-preschools"),
    ("amenity", "college", "colleges"), ("amenity", "university", "colleges"),
    ("amenity", "post_office", "post-offices"), ("amenity", "fuel", "petrol-bunks"),
    ("amenity", "cinema", "cinemas"), ("shop", "mall", "malls-entertainment"), ("leisure", "amusement_arcade", "malls-entertainment"),
    ("amenity", "restaurant", "restaurants"), ("amenity", "fast_food", "restaurants"), ("amenity", "food_court", "restaurants"),
    ("amenity", "cafe", "cafes-juice"), ("shop", "beverages", "cafes-juice"), ("shop", "tea", "cafes-juice"),
    ("shop", "bakery", "bakeries"), ("shop", "confectionery", "bakeries"), ("shop", "pastry", "bakeries"),
    ("amenity", "townhall", "government-offices"), ("amenity", "courthouse", "government-offices"),
    ("office", "government", "government-offices"),
    ("tourism", "hotel", "hotels-lodges"), ("tourism", "guest_house", "hotels-lodges"), ("tourism", "hostel", "pg-stays"),
    ("amenity", "marketplace", "landmarks"), ("amenity", "place_of_worship", "places-of-worship"),
    ("historic", "fort", "forts-heritage"), ("historic", "castle", "forts-heritage"),
    ("leisure", "park", "parks"), ("leisure", "playground", "parks"),
    ("leisure", "fitness_centre", "gyms-yoga"), ("leisure", "sports_centre", "gyms-yoga"),
    ("amenity", "bus_station", "transport-stops"), ("railway", "station", "transport-stops"), ("amenity", "taxi", "transport-stops"),
    ("building", "apartments", "apartments"), ("landuse", "residential", "apartments"),  # landuse: apartment-like names only
    ("shop", "hairdresser", "salons"), ("shop", "beauty", "salons"), ("shop", "massage", "salons"),
    ("shop", "car_repair", "auto-repair"), ("shop", "motorcycle_repair", "auto-repair"), ("shop", "tyres", "auto-repair"),
    ("shop", "car", "auto-repair"), ("shop", "motorcycle", "auto-repair"),
    ("shop", "greengrocer", "fruit-veg-flowers"), ("shop", "florist", "fruit-veg-flowers"), ("shop", "fruit", "fruit-veg-flowers"),
    ("shop", "stationery", "stationery-gifts"), ("shop", "gift", "stationery-gifts"), ("shop", "books", "stationery-gifts"),
    ("shop", "shoes", "footwear"),
    ("shop", "mobile_phone", "mobile-shops"), ("shop", "clothes", "clothing"), ("shop", "tailor", "clothing"),
    ("shop", "jewelry", "jewellers"),
    ("shop", "convenience", "kirana"), ("shop", "supermarket", "kirana"), ("shop", "general", "kirana"),
    ("shop", "agrarian", "seeds-fertilisers"), ("shop", "*", "other-retailers"),
]
# A named "residential" area is often a whole layout or village ("HAL 2nd Stage", "Kodigehalli"). Only names
# that sound like a single apartment complex count as apartments.
APARTMENT_NAME = re.compile(r"apartment|\bapts?\b|residen|enclave|tower|heights|homes|villas?\b|meadows|"
                            r"gardens?\b|court\b|nest\b|county|greens|pride|paradise|elite|splendou?r|"
                            r"prestige|sobha|brigade|purva|mantri|godrej|salarpuria|shriram|adarsh|ds-max|dsmax", re.I)
KEYS = sorted({k for k, _, _ in RULES})
PHONE = re.compile(r"^\+?[0-9][0-9 \-]{6,18}$")


def query(lat: float, lon: float, radius_m: int) -> str:
    """Only the tag values we map (e.g. building=apartments, not every named building), plus all shops."""
    parts = ""
    for k in KEYS:
        values = sorted({v for key, v, _ in RULES if key == k})
        if "*" in values:
            parts += f'nwr(around:{radius_m},{lat},{lon})["{k}"]["name"];'
        else:
            joined = "|".join(values)
            parts += f'nwr(around:{radius_m},{lat},{lon})["{k}"~"^({joined})$"]["name"];'
    return f"[out:json][timeout:120];({parts});out center tags {MAX_PLACES * 2};"


# Public Overpass servers, tried in order when one is down or refuses (the main one often answers 502).
MIRRORS = ("https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter")


def fetch(lat: float, lon: float, radius_m: int, client: httpx.Client | None = None) -> list[dict]:
    from .config import get_settings
    from .weather import _user_agent

    client = client or httpx.Client(timeout=150, headers={"User-Agent": _user_agent()})
    urls = [get_settings().overpass_url] + [u for u in MIRRORS if u != get_settings().overpass_url]
    body = {"data": query(lat, lon, radius_m)}
    last: Exception | None = None
    for url in urls:
        try:
            r = client.post(url, data=body)
            r.raise_for_status()
            data = r.json()
            if "elements" not in data:  # e.g. {"error": "...banned..."} with status 200
                raise ValueError(str(data.get("error") or data.get("remark") or "no elements")[:200])
            return data["elements"]
        except (httpx.HTTPError, ValueError) as exc:
            last = exc
    raise last if last else ValueError("No Overpass server answered.")


def category_for(tags: dict) -> str | None:
    for key, value, cat in RULES:
        v = tags.get(key)
        if v and (value == "*" or v == value):
            if key == "landuse" and not APARTMENT_NAME.search(tags.get("name:en") or tags.get("name") or ""):
                continue
            return cat
    return None


def _metres(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat = math.radians((a[0] + b[0]) / 2)
    return math.hypot((a[0] - b[0]) * 111_320, (a[1] - b[1]) * 111_320 * math.cos(lat))


def _norm(name: str) -> str:
    # Keep Indic letters and combining marks distinct for Kannada and Telugu names.
    return "".join(c for c in unicodedata.normalize("NFKC", name).casefold()
                   if c.isalnum() or unicodedata.category(c).startswith("M"))


def _phone(tags: dict) -> str | None:
    raw = (tags.get("phone") or tags.get("contact:phone") or "").split(";")[0].strip()
    return raw if PHONE.match(raw) else None


def _address(tags: dict) -> str | None:
    bits = [tags.get(k) for k in ("addr:housenumber", "addr:street", "addr:place", "addr:suburb", "addr:city", "addr:postcode")]
    out = ", ".join(b for b in bits if b)
    return out or None


def plan(db: Session, elements: list[dict], *, boundary: tuple[float, float, float] | None = None) -> dict:
    """What would be added (and what is skipped), without saving anything."""
    existing = db.scalars(select(Place)).all()
    have_refs = {p.source.split("openstreetmap.org/")[-1] for p in existing if p.source and "openstreetmap.org/" in p.source}
    near = [(_norm(p.name_en), (p.latitude, p.longitude)) for p in existing if p.latitude is not None and p.longitude is not None]
    names = {_norm(p.name_en) for p in existing}
    add, skipped = [], {"already_listed": 0, "no_category": 0, "no_location": 0}
    if boundary:
        skipped["outside"] = 0
    seen_here = set()
    for el in elements:
        tags = el.get("tags") or {}
        name = (tags.get("name:en") or tags.get("name") or "").strip()
        cat = category_for(tags)
        lat = el.get("lat", (el.get("center") or {}).get("lat"))
        lon = el.get("lon", (el.get("center") or {}).get("lon"))
        ref = f"{el.get('type')}/{el.get('id')}"
        if not cat or len(name) < 2 or not _norm(name):
            skipped["no_category"] += 1
            continue
        if not (isinstance(lat, (int, float)) and isinstance(lon, (int, float)) and -90 <= lat <= 90 and -180 <= lon <= 180):
            skipped["no_location"] += 1
            continue
        if boundary and svc.haversine_km(boundary[0], boundary[1], lat, lon) > boundary[2]:
            skipped["outside"] += 1
            continue
        key = _norm(name)
        if ref in have_refs or ref in seen_here or any(n == key and _metres(pt, (lat, lon)) < SAME_PLACE_METRES for n, pt in near):
            skipped["already_listed"] += 1
            continue
        seen_here.add(ref)
        near.append((key, (lat, lon)))
        te = (tags.get("name:te") or tags.get("name:kn") or "").strip() or None
        add.append({"ref": ref, "name_en": name, "name_te": te, "category": cat, "latitude": lat, "longitude": lon,
                    "locality": (tags.get("addr:suburb") or tags.get("addr:place") or "").strip() or None,
                    "phone": _phone(tags), "address": _address(tags), "website": tags.get("website") or None,
                    "same_name_elsewhere": key in names})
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
        db.add(Place(slug=slug, name_en=a["name_en"], name_te=a["name_te"], category=cat, locality=a.get("locality") or town,
                     latitude=a["latitude"], longitude=a["longitude"], phone=a["phone"], address=a["address"],
                     website=a["website"], status="draft",
                     source=f"{SOURCE}: https://www.openstreetmap.org/{a['ref']}"))
        n += 1
    db.commit()
    return n
