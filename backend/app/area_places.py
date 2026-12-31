"""Area reference lists: data/places/<area>.json, the one source the site bundles and the server loads.

Each file names one town's area (Kodigehalli in Bengaluru so far) and its places, each with where its
position came from (``pos``) and how far off it may be (``acc``, metres). ``sync`` copies the files into
the area_places table at start-up (app.bootstrap): new places are added, changed ones updated, and places
gone from the file kept but marked inactive (except apartments residents added on the site, ``added-`` ids). A place marked "check" (found only by its name) waits for residents
or an editor to confirm it (app/routers/positions.py); ``resolved`` gives each place's best position: a saved
ShopPosition (an editor, or two residents, standing there) beats the file. See data/places/README.md.
"""

from __future__ import annotations

import json
import re
from collections import OrderedDict
from functools import lru_cache
from pathlib import Path
from threading import Lock

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import area_answers, distances, locations
from .models import AreaPlace, ShopPosition

DATA = Path(__file__).resolve().parents[2] / "data" / "places"
# Most trusted first. owner (one-time pin link), editor, photo (an editor's photo of the board) and residents come from shop_positions, the rest from the file.
TRUST = ("owner", "editor", "photo", "residents", "pilot", "osm", "overture", "estimate")
SAVED_ACCURACY = {"owner": 15, "editor": 15, "photo": 20, "residents": 30}
EXACT = 50  # metres: good enough to measure walking distance from an apartment
AREA_LABELS = ("Kodigehalli", "Ayyappa Nagar")  # labels area lists give places that have no street or locality of their own
ADDED = "added-"  # ref_id prefix of apartments residents added on the site (not in the file, never retired by sync)


@lru_cache
def files() -> dict[str, dict]:
    """Every area file, by area slug."""
    out = {}
    for path in sorted(DATA.glob("*.json")) if DATA.is_dir() else []:
        data = json.loads(path.read_text(encoding="utf-8"))
        out[data["area"]] = data
    return out


def _row(p: dict) -> dict:
    return {"list": p["list"], "name": tidy_name(p["name"]), "category": p["category"], "type": p["type"],
            "locality": p.get("area", ""), "band": int(p["band"]), "lat": p.get("lat"), "lon": p.get("lon"),
            "pos_source": p.get("pos"), "pos_accuracy": p.get("acc"), "check": bool(p.get("check"))}


def shown(r: AreaPlace) -> bool:
    """On the site: a listed place, or a "check" place residents (or an editor) confirmed."""
    return r.active and (not r.check or r.decided == "confirmed")


def sync(db: Session) -> list[str]:
    done = []
    for area, data in files().items():
        town = locations.get(data["town"])
        if town is None:
            continue
        with locations.using(town):
            have = {r.ref_id: r for r in db.scalars(select(AreaPlace).where(AreaPlace.area == area))}
            added = changed = gone = 0
            seen = set()
            for p in data["places"]:
                seen.add(p["id"])
                want = _row(p)
                row = have.get(p["id"])
                if row is None:
                    db.add(AreaPlace(ref_id=p["id"], area=area, location_id=town.id, active=True, **want))
                    added += 1
                elif not row.active or any(getattr(row, k) != v for k, v in want.items()):
                    for k, v in want.items():
                        setattr(row, k, v)
                    row.active = True
                    changed += 1
            for ref, row in have.items():
                if ref not in seen and row.active and not ref.startswith(ADDED):
                    row.active = False
                    gone += 1
            db.commit()
        if added or changed or gone:
            done.append(f"area {area}: {added} added, {changed} updated, {gone} retired")
    return done


def resolved(db: Session, area: str) -> list[dict]:
    """Active places of an area in the current town, each with its best position and where it came from."""
    saved = {p.ref_id: p for p in db.scalars(select(ShopPosition))}
    out = []
    for r in db.scalars(select(AreaPlace).where(AreaPlace.area == area, AreaPlace.active.is_(True)).order_by(AreaPlace.id)):
        if not shown(r):
            continue
        s = saved.get(r.ref_id)
        if s is not None:
            lat, lon, pos, acc = s.lat, s.lon, s.source, SAVED_ACCURACY.get(s.source, 30)
        else:
            lat, lon, pos, acc = r.lat, r.lon, r.pos_source, r.pos_accuracy
        out.append({"id": r.ref_id, "name": r.name, "category": r.category, "band": r.band, "list": r.list,
                    "lat": round(lat, 5) if lat is not None else None, "lon": round(lon, 5) if lon is not None else None,
                    "pos": pos if lat is not None else None, "acc": acc if lat is not None else None})
    return out


def coverage(places: list[dict]) -> dict:
    """How many places per category have an exact position, a rough estimate or none, and which to visit next."""
    cats: dict[str, dict[str, int]] = {}
    for p in places:
        c = cats.setdefault(p["category"], {"exact": 0, "estimate": 0, "none": 0})
        c["none" if p["pos"] is None else "exact" if (p["acc"] or 0) <= EXACT else "estimate"] += 1
    total = {k: sum(c[k] for c in cats.values()) for k in ("exact", "estimate", "none")}
    walk = sorted((p for p in places if p["pos"] is None or (p["acc"] or 0) > EXACT), key=lambda p: (p["band"], p["name"]))
    return {"total": total, "categories": dict(sorted(cats.items())),
            "walk": [{"id": p["id"], "name": p["name"], "category": p["category"], "band": p["band"], "pos": p["pos"]}
                     for p in walk]}


# ---------- area lists on the town's section pages (search engines) ----------

# The area whose list a town's Shops, Education and Doctors pages carry for search engines (one per town; other
# areas, such as Ayyappa Nagar, stay off until the owner opens them).
SEO_AREA = {"bengaluru": "kodigehalli"}


def _seo_rows(db: Session) -> list[AreaPlace]:
    area = SEO_AREA.get(locations.here().slug)
    if area is None:
        return []
    return [r for r in db.scalars(select(AreaPlace).where(AreaPlace.area == area, AreaPlace.active.is_(True),
                                                          AreaPlace.gone_on.is_(None))) if shown(r)]


# Which section page shows an area category: education and healthcare have their own pages, apartments and
# home services are not shops; everything else (including categories outside app.pilot.GROUPS) is under Shops.
def section_of(category: str) -> str | None:
    from .pilot import GROUP_OF

    group = GROUP_OF.get(category)
    if group in ("residential", "home-services"):
        return None
    return {"education": "education", "healthcare": "doctors"}.get(group or "", "shops")


# What the section pages of every other town list from its own map list: category by category, in no page twice (the
# app's lists: frontend/src/components/cityText.ts). Bengaluru's pages have the hand-checked Kodigehalli lists instead.
TOWN_SECTIONS: dict[str, tuple[str, ...]] = {
    "shops": ("kirana", "restaurants", "hotels-lodges", "bakeries", "cafes-juice", "fruit-veg-flowers", "home-hardware",
              "stationery-gifts"),
    "doctors": ("hospitals", "pharmacies"),
    "education": ("schools", "colleges", "tuition-preschools"),
    "services": ("banks-atms", "petrol-bunks", "post-offices", "police", "salons", "auto-repair", "repairs-services", "gyms-yoga", "pet-care"),
    "temples": ("places-of-worship",),
    "buses": ("transport-stops",),
    "cinemas": ("cinemas",),
}


def _town_rows(categories: tuple[str, ...]) -> list | None:
    """The WHERE of the current town's places on the map, or None where its pages have no such list."""
    here = locations.here().slug
    city = None if here in SEO_AREA else city_of(here)
    if city is None:
        return None
    return [AreaPlace.area == city["area"], AreaPlace.category.in_(categories), AreaPlace.active.is_(True),
            AreaPlace.gone_on.is_(None), AreaPlace.decided.is_distinct_from("hidden"),
            AreaPlace.check.is_(False) | (AreaPlace.decided == "confirmed")]  # the same rule as shown()


def _town_categories(db: Session, categories: tuple[str, ...]) -> dict[str, int]:
    where = _town_rows(categories)
    if where is None:
        return {}
    return {cat: n for cat, n in db.execute(select(AreaPlace.category, func.count()).where(*where).group_by(AreaPlace.category))}


def town_counts(db: Session) -> dict[str, int]:
    """How many places of the town's map list each section page shows."""
    n = _town_categories(db, tuple(c for cats in TOWN_SECTIONS.values() for c in cats))
    return {section: sum(n.get(c, 0) for c in cats) for section, cats in TOWN_SECTIONS.items()} if n else {}


def town_groups(db: Session, section: str, per_group: int = 25) -> list[tuple[str, int, list[AreaPlace]]]:
    """(category, places in it, the nearest to the centre) for one of the town's section pages, the biggest first."""
    counts = _town_categories(db, TOWN_SECTIONS[section])
    where = _town_rows(TOWN_SECTIONS[section]) or []
    return [(cat, n, list(db.scalars(select(AreaPlace).where(*where, AreaPlace.category == cat)
                                     .order_by(AreaPlace.band, AreaPlace.name).limit(per_group))))
            for cat, n in sorted(counts.items(), key=lambda c: (-c[1], c[0]))]


# The two sections with one category each are listed by kind instead: (English, Telugu), in the order shown.
KINDS: dict[str, dict[str, tuple[str, str]]] = {
    "temples": {"temple": ("Temples", "గుడులు"), "mosque": ("Mosques", "మసీదులు"), "church": ("Churches", "చర్చిలు"),
                "dargah": ("Dargahs", "దర్గాలు")},
    "buses": {"stand": ("Bus stands", "బస్టాండ్లు"), "bus": ("Bus stops", "బస్ స్టాపులు"), "rail": ("Railway stations", "రైల్వే స్టేషన్లు")},
}


def town_kinds(db: Session, section: str, per_group: int = 25) -> list[tuple[str, int, list[AreaPlace]]]:
    """Like town_groups, by kind of place, for a section in KINDS."""
    where = _town_rows(TOWN_SECTIONS[section])
    if where is None:
        return []
    rows: dict[str, list[AreaPlace]] = {}
    for r in db.scalars(select(AreaPlace).where(*where).order_by(AreaPlace.band, AreaPlace.name)):
        rows.setdefault(r.type, []).append(r)
    return [(kind, len(rows[kind]), rows[kind][:per_group]) for kind in KINDS[section] if kind in rows]


def section_counts(db: Session) -> dict[str, int]:
    """How many shown area places the current town's section pages carry."""
    if town := town_counts(db):
        return town
    out: dict[str, int] = {}
    for r in _seo_rows(db):
        section = section_of(r.category)
        if section:
            out[section] = out.get(section, 0) + 1
    return out


# Headings of area categories on the section pages: (English, Kannada). The Kannada follows the app's own labels
# (frontend/src/components/shopDirectory.ts) where it has one; to be checked by a native speaker.
CATEGORY_LABELS: dict[str, tuple[str, str]] = {
    "kirana": ("Grocery and provision stores", "ದಿನಸಿ ಅಂಗಡಿಗಳು"),
    "restaurants": ("Restaurants and tiffin centres", "ಹೋಟೆಲ್ ಮತ್ತು ಉಪಾಹಾರ ಗೃಹಗಳು"),
    "cafes-juice": ("Cafés, tea and juice shops", "ಕೆಫೆ, ಚಹಾ ಮತ್ತು ಜ್ಯೂಸ್ ಅಂಗಡಿಗಳು"),
    "bakeries": ("Bakeries and sweet shops", "ಬೇಕರಿ ಮತ್ತು ಸಿಹಿ ಅಂಗಡಿಗಳು"),
    "fruit-veg-flowers": ("Vegetable, fruit and flower shops", "ಹಣ್ಣು, ತರಕಾರಿ ಮತ್ತು ಹೂವಿನ ಅಂಗಡಿಗಳು"),
    "pharmacies": ("Pharmacies and medical stores", "ಔಷಧಾಲಯಗಳು"),
    "hospitals": ("Hospitals and clinics", "ಆಸ್ಪತ್ರೆ ಮತ್ತು ಕ್ಲಿನಿಕ್‌ಗಳು"),
    "schools": ("Schools", "ಶಾಲೆಗಳು"),
    "colleges": ("Colleges and PU colleges", "ಕಾಲೇಜುಗಳು"),
    "tuition-preschools": ("Preschools, play schools and tuition centres", "ಪೂರ್ವಶಾಲೆ ಮತ್ತು ಟ್ಯೂಷನ್ ಕೇಂದ್ರಗಳು"),
    "salons": ("Salons, barbers and beauty parlours", "ಸಲೂನ್ ಮತ್ತು ಬ್ಯೂಟಿ ಪಾರ್ಲರ್‌ಗಳು"),
    "auto-repair": ("Bike and car mechanics", "ಬೈಕ್ ಮತ್ತು ಕಾರ್ ಮೆಕ್ಯಾನಿಕ್‌ಗಳು"),
    "repairs-services": ("Repair shops and services", "ರಿಪೇರಿ ಅಂಗಡಿಗಳು ಮತ್ತು ಸೇವೆಗಳು"),
    "home-hardware": ("Hardware, paint and home stores", "ಹಾರ್ಡ್‌ವೇರ್ ಮತ್ತು ಮನೆ ಸಾಮಗ್ರಿ ಅಂಗಡಿಗಳು"),
    "gyms-yoga": ("Gyms and yoga centres", "ಜಿಮ್ ಮತ್ತು ಯೋಗ ಕೇಂದ್ರಗಳು"),
    "banks-atms": ("Banks and ATMs", "ಬ್ಯಾಂಕ್ ಮತ್ತು ಎಟಿಎಂಗಳು"),
    "stationery-gifts": ("Stationery and gift shops", "ಸ್ಟೇಷನರಿ ಮತ್ತು ಉಡುಗೊರೆ ಅಂಗಡಿಗಳು"),
    "pet-care": ("Pet shops and vets", "ಸಾಕುಪ್ರಾಣಿ ಅಂಗಡಿ ಮತ್ತು ಪಶುವೈದ್ಯರು"),
    "hotels-lodges": ("Hotels and lodges", "ವಸತಿ ಗೃಹಗಳು"),
    "places-of-worship": ("Temples, churches and mosques", "ದೇವಾಲಯ, ಚರ್ಚ್ ಮತ್ತು ಮಸೀದಿಗಳು"),
    "malls-entertainment": ("Malls and entertainment", "ಮಾಲ್ ಮತ್ತು ಮನರಂಜನೆ"),
    "parks": ("Parks", "ಉದ್ಯಾನಗಳು"),
    "transport-stops": ("Bus stops and Metro stations", "ಬಸ್ ನಿಲ್ದಾಣ ಮತ್ತು ಮೆಟ್ರೋ ನಿಲ್ದಾಣಗಳು"),
    "petrol-bunks": ("Petrol bunks", "ಪೆಟ್ರೋಲ್ ಬಂಕ್‌ಗಳು"),
    "post-offices": ("Post offices", "ಅಂಚೆ ಕಚೇರಿಗಳು"),
    "police": ("Police stations", "ಪೊಲೀಸ್ ಠಾಣೆಗಳು"),
    "cinemas": ("Cinemas", "ಚಿತ್ರಮಂದಿರಗಳು"),
}


# The same headings in Telugu, for Hyderabad's area pages. To be checked by a native speaker.
CATEGORY_TE: dict[str, str] = {
    "kirana": "కిరాణా దుకాణాలు", "restaurants": "హోటళ్లు, టిఫిన్ సెంటర్లు", "cafes-juice": "కాఫీ, టీ, జ్యూస్ షాపులు",
    "bakeries": "బేకరీలు, స్వీట్ షాపులు", "fruit-veg-flowers": "పండ్లు, కూరగాయలు, పూల దుకాణాలు",
    "pharmacies": "మందుల షాపులు", "hospitals": "ఆసుపత్రులు, క్లినిక్‌లు", "schools": "బడులు",
    "colleges": "కాలేజీలు", "tuition-preschools": "ప్రీస్కూళ్లు, ట్యూషన్ సెంటర్లు", "salons": "సెలూన్లు, బ్యూటీ పార్లర్లు",
    "auto-repair": "బైక్, కార్ మెకానిక్‌లు", "repairs-services": "రిపేర్ షాపులు, సేవలు",
    "home-hardware": "హార్డ్‌వేర్, పెయింట్, ఇంటి సామాన్ల దుకాణాలు", "gyms-yoga": "జిమ్‌లు, యోగా కేంద్రాలు",
    "banks-atms": "బ్యాంకులు, ఏటీఎంలు", "stationery-gifts": "స్టేషనరీ, గిఫ్ట్ షాపులు", "pet-care": "పెట్ షాపులు, పశువైద్యులు",
    "hotels-lodges": "హోటళ్లు, లాడ్జీలు", "places-of-worship": "గుడులు, చర్చిలు, మసీదులు",
    "malls-entertainment": "మాల్స్, వినోదం", "parks": "పార్కులు", "transport-stops": "బస్ స్టాపులు, మెట్రో స్టేషన్లు",
    "petrol-bunks": "పెట్రోల్ బంకులు", "post-offices": "పోస్టాఫీసులు", "police": "పోలీస్ స్టేషన్లు", "cinemas": "సినిమా థియేటర్లు",
}


PLAIN_ONE = {"bus": "bus", "churches": "church", "pharmacies": "pharmacy"}


def counted(n: int, label: str) -> str:
    """"7 banks and ATMs", "1 bank or ATM": an English heading in the middle of a sentence."""
    words = [w if w.isupper() or w[:2].isupper() or w == "Metro" else w.lower() for w in label.split(" ")]
    if n == 1:
        words = ["or" if w == "and" else PLAIN_ONE.get(w) or (w[:-1] if w.endswith("s") and not w.endswith("ss") else w) for w in words]
    return f"{n:,} {' '.join(words)}"


def short_label(label: str) -> str:
    """"Hospitals" for "Hospitals and clinics", but all of "Bike and car mechanics"."""
    first = label.split(" and ")[0].split(",")[0]
    return first if first.endswith("s") else label


def tidy_name(name: str) -> str:
    """The maps have names such as "Bus Station  , Tenali": one space after a comma, none before it."""
    return re.sub(r"\s*,\s*", ", ", re.sub(r"\s+", " ", name)).strip(" ,") if re.search(r"\s,|\s\s", name) else name


def category_label(category: str, lang: str = "en") -> str:
    """A category's heading in English, Kannada or Telugu."""
    en, kn = CATEGORY_LABELS.get(category, (category.replace("-", " ").capitalize(), category.replace("-", " ")))
    return CATEGORY_TE.get(category, en) if lang == "te" else kn if lang == "kn" else en


def section_groups(db: Session, section: str, per_group: int = 25) -> list[tuple[str, str, int, list[AreaPlace]]]:
    """(English heading, Kannada heading, places in the category, nearest places) for one section page, the biggest
    category first; nearest first within it, at most ``per_group`` each."""
    rows: dict[str, list[AreaPlace]] = {}
    for r in _seo_rows(db):
        if section_of(r.category) == section:
            rows.setdefault(r.category, []).append(r)
    out = []
    for cat, places in sorted(rows.items(), key=lambda kv: (-len(kv[1]), kv[0])):
        en, kn = CATEGORY_LABELS.get(cat, (cat.replace("-", " ").capitalize(), cat.replace("-", " ")))
        places.sort(key=lambda r: (r.band, r.name.lower()))
        out.append((en, kn, len(places), places[:per_group]))
    return out


# ---------- whole-city lists (data/places/city/<town>.json.gz) ----------
# A city's places from scripts/city_import.py (Overture Maps, plus OpenStreetMap when fetched): tens of thousands of
# rows, so not bundled by the site. They load into area_places as one more area ("<town>-city"), so "Not here",
# "I'm here" positions and the rest work for them as for the hand-checked area lists, and /api/nearby answers for
# any point in the city, merging in the area lists (which win: they carry the checks and the OSM places).

CITY = DATA / "city"

# Area names in the map data that the owner corrected: the wrong name → the real area. The wrong one leaves the
# "choose your area" list and the area pages (its old address redirects), and places labelled with it get the real one.
AREA_FIXES = {"A Adugodi": "Adugodi"}


def fix_areas(data: dict) -> dict:
    """A city file with AREA_FIXES applied (scripts/city_import.py writes files this way; older files are fixed here).
    Each locality also gets ``name_local``: its name in the city's own language (``lang``: Kannada in Bengaluru, Telugu
    in Hyderabad; files without ``lang`` are Kannada)."""
    lang = data.get("lang") or "kn"
    data["localities"] = [loc | {"name_local": loc.get(f"name_{lang}")} for loc in data.get("localities", [])
                          if loc["name"] not in AREA_FIXES]
    for p in data.get("places", []):
        if p.get("area") in AREA_FIXES:
            p["area"] = AREA_FIXES[p["area"]]
    _saved_names(data)
    _known_names(data)
    return data


def known_areas(town: str | None) -> dict:
    """data/places/city/known-areas.json for one town: well-known areas that get a page of their own whatever the rules
    below say, and the usual spelling of areas the map data spells its own way."""
    path = CITY / "known-areas.json"
    return json.loads(path.read_text(encoding="utf-8")).get(town, {}) if town and path.exists() else {}


@lru_cache
def border(town: str) -> list[list[float]] | None:
    """The edge of a town's list, [lat, lon] around it, where a district border cuts it (data/places/city/borders.json)."""
    path = CITY / "borders.json"
    ring = json.loads(path.read_text(encoding="utf-8")).get(town, {}).get("ring") if path.exists() else None
    out: list[list[float]] = []
    for lat, lon in ring or []:  # a corner every 300 m or so is enough to draw it
        if not out or _metres(lat, lon, *out[-1]) > 300:
            out.append([round(lat, 4), round(lon, 4)])
    return out or None


def saved_pages(town: str | None) -> dict:
    """data/places/city/near-pages.json for one town: every area page that has been live (search engines have it), so
    new map data can never take it away. {"pages": {slug: [area's map name, local name, lat, lon, "category category"]},
    "also": {other spelling's slug: slug}}. scripts/near_pages.py adds to it from the live site; nothing is taken out."""
    path = CITY / "near-pages.json"
    return json.loads(path.read_text(encoding="utf-8")).get(town, {}) if town and path.exists() else {}


def _saved_names(data: dict) -> None:
    """An area with a saved page stays in the city's list, with its local name, when the map data drops either."""
    by_name = {loc["name"]: loc for loc in data["localities"]}
    for name, local, lat, lon, _cats in saved_pages(data.get("town")).get("pages", {}).values():
        loc = by_name.get(name)
        if loc is None:
            loc = by_name[name] = {"name": name, "lat": lat, "lon": lon, "name_local": None}
            data["localities"].append(loc)
        loc["name_local"] = loc["name_local"] or local


def _known_names(data: dict) -> None:
    """Write known_areas into a city's localities: ``name`` stays the map data's (places and saved choices use it),
    ``page_name`` is the one an area page shows, ``page_slug`` the address of a page that is added for it."""
    known = known_areas(data.get("town"))
    if not known:
        return
    by_name = {loc["name"]: loc for loc in data["localities"]}
    for a in known.get("areas", []):
        loc = by_name.get(a["map"])
        if loc is None:
            if "lat" not in a:  # the area left the map data
                continue
            loc = {"name": a["map"], "lat": a["lat"], "lon": a["lon"], "name_local": None}
            data["localities"].append(loc)
        loc |= {"page_name": a["name"], "page_slug": slugify(a["name"]),
                "name_local": a["local"] if a.get("replace") else loc["name_local"] or a.get("local")}
    for name, usual in known.get("spelling", {}).items():
        if name in by_name:
            by_name[name]["page_name"] = usual


NEARBY_MAX_M = 5000
TOWN_MAX_M = 10000  # a town small enough to list from its centre to its edge
TOWN_MAX_PLACES = 5000


def reach(radius_m: int) -> int:
    """How far /api/nearby really looks: 5 km in a big city (thousands of places), all of a smaller town."""
    city = city_of(locations.here().slug)
    return radius_m if city and city["count"] <= TOWN_MAX_PLACES else min(radius_m, NEARBY_MAX_M)


@lru_cache
def city_files() -> dict[str, dict]:
    import gzip

    out = {}
    for path in sorted(CITY.glob("*.json.gz")) if CITY.is_dir() else []:
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            data = fix_areas(json.load(fh))
        out[data["area"]] = data
    return out


@lru_cache
def _city_meta() -> tuple[dict, ...]:
    """Each city file without its places (anchor, localities): what the web server keeps in memory. The places
    themselves are read only by sync_city, at start-up (app.bootstrap, its own process)."""
    import gzip

    out = []
    for path in sorted(CITY.glob("*.json.gz")) if CITY.is_dir() else []:
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            data = fix_areas(json.load(fh))
        out.append({k: v for k, v in data.items() if k != "places"} | {"count": len(data["places"])})
    return tuple(out)


_checked_names: dict[str, dict[str, str]] = {}  # town → {area's English name: the name an editor checked}
_with_names: dict[str, tuple[dict, dict]] = {}


def city_of(town_slug: str) -> dict | None:
    """A city's list without its places, with the area names editors checked (load_names) in place of the file's."""
    city = next((d for d in _city_meta() if d["town"] == town_slug), None)
    fixes = _checked_names.get(town_slug)
    if city is None or not fixes:
        return city
    hit = _with_names.get(town_slug)
    if hit is None or hit[0] is not city:
        locs = [loc | {"name_local": fixes[loc["name"]], "name_map": loc.get("name_local")} if loc["name"] in fixes else loc
                for loc in city["localities"]]
        hit = _with_names[town_slug] = (city, city | {"localities": locs})
    return hit[1]


def load_names(db: Session) -> None:
    """Read the checked area names of every city: at start-up, and after an editor saves one. A finished area page
    shows the new name at once; an area named for the first time gets its page when the list is next made (six hours)."""
    global _checked_names
    from .models import AreaName, Location

    fresh: dict[str, dict[str, str]] = {}
    for slug, name, local in db.execute(select(Location.slug, AreaName.name, AreaName.name_local)
                                        .join(Location, Location.id == AreaName.location_id).execution_options(all_locations=True)):
        fresh.setdefault(slug, {})[name] = local
    before = _checked_names
    _checked_names = fresh
    _with_names.clear()
    if fresh != before:  # the places kept for finished pages carry the old names
        with _near_kept_lock:
            _near_kept.clear()
    for town in {*before, *fresh}:
        hit = _near_cache.get(town)
        if hit:
            local = {loc["name"]: loc.get("name_local") for loc in (city_of(town) or {}).get("localities", [])}
            for page in hit[1]:
                page["name_local"] = local.get(page["map_name"]) or page["name_local"]


def _touched(db: Session, refs: set[str]) -> set[str]:
    """Of the entries we left out ourselves (twice in the list, a name that says nothing, a closed bank), those that an owner,
    an editor or a resident has added something to in the current town: they stay on the site."""
    from .models import OwnerInvite, PinLink, PlaceClaim, ShopPositionTip, TimingReport

    if not refs:
        return set()
    found: set[str] = set()
    for col in (ShopPosition.ref_id, ShopPositionTip.ref_id, PlaceClaim.ref_id, OwnerInvite.ref_id, PinLink.ref_id, TimingReport.place):
        found |= set(db.scalars(select(col).where(col.in_(refs))))
    return found


def sync_city(db: Session) -> list[str]:
    """Like sync, for the big city files: compares plain tuples and writes in bulk (50,000 rows in seconds)."""
    from sqlalchemy import insert, update

    cols = ("list", "name", "category", "type", "locality", "band", "lat", "lon", "pos_source", "pos_accuracy", "check")
    done = []
    for area, data in city_files().items():
        town = locations.get(data["town"])
        if town is None:
            continue
        with locations.using(town):
            have = {r.ref_id: r for r in db.execute(select(AreaPlace.id, AreaPlace.ref_id, AreaPlace.active,
                                                           *(getattr(AreaPlace, c) for c in cols))
                                                    .where(AreaPlace.area == area))}
            new, changed, seen = [], [], set()
            for p in data["places"]:
                if p["name"].casefold() == "#na":  # a blank cell in the map data, not a name
                    continue
                seen.add(p["id"])
                want = _row(p)
                row = have.get(p["id"])
                if row is None:
                    new.append({"ref_id": p["id"], "area": area, "location_id": town.id, "active": True, **want})
                elif not row.active or any(getattr(row, c) != want[c] for c in cols):
                    changed.append({"id": row.id, "active": True, "name_key": None, **want})  # fill_keys spells it again
            keep = _touched(db, {*data.get("same", ()), *data.get("hidden", ())} - seen)
            retired = [r.id for ref, r in have.items() if ref not in seen and r.active and not ref.startswith(ADDED) and ref not in keep]
            for i in range(0, len(new), 5000):
                db.execute(insert(AreaPlace), new[i:i + 5000])
            if changed:
                db.execute(update(AreaPlace), changed)
            if retired:
                db.execute(update(AreaPlace).where(AreaPlace.id.in_(retired)).values(active=False))
            db.commit()
        if new or changed or retired:
            done.append(f"city {area}: {len(new)} added, {len(changed)} updated, {len(retired)} retired")
    return done


def fill_keys(db: Session) -> int:
    """How each name sounds, for the rows that don't have it yet (all of them on the first start, then only new ones)."""
    from sqlalchemy import text

    from .soundkey import key

    done = 0
    while rows := db.execute(text("select id, name from area_places where name_key is null limit 5000")).all():
        db.execute(text("update area_places p set name_key = k.name_key from unnest(cast(:ids as int[]), cast(:keys as text[])) as k(id, name_key) where p.id = k.id"),
                   {"ids": [r.id for r in rows], "keys": [key(r.name) for r in rows]})
        db.commit()
        done += len(rows)
    return done


LOCALITY_CELL = 0.02  # about 2 km
LOCALITY_REACH_M = 3000


@lru_cache(maxsize=8)
def _locality_grid(town_slug: str) -> dict[tuple[int, int], list[tuple[float, float, str]]]:
    city = city_of(town_slug)
    grid: dict[tuple[int, int], list[tuple[float, float, str]]] = {}
    for loc in city["localities"] if city else []:
        grid.setdefault((int(loc["lat"] // LOCALITY_CELL), int(loc["lon"] // LOCALITY_CELL)), []).append((loc["lat"], loc["lon"], loc["name"]))
    return grid


_local_names: dict[str, tuple[dict, dict[str, str]]] = {}


def local_name(name: str | None) -> str | None:
    """An area's name in the current town's own language ("Jalahalli" is ಜಾಲಹಳ್ಳಿ), as an editor or the map gives it; None
    where we have none. Never spelled out by us: a page then shows the English name."""
    town = locations.here().slug
    city = city_of(town)
    if city is None or not name:
        return None
    hit = _local_names.get(town)
    if hit is None or hit[0] is not city:  # a new list, or a name an editor has just checked
        hit = _local_names[town] = (city, {loc["name"]: loc["name_local"] for loc in city["localities"] if loc.get("name_local")})
    return hit[1].get(name)


def nearest_locality(town_slug: str, lat: float, lon: float) -> str | None:
    """The closest neighbourhood of the city list (within 3 km), for places whose own label is only the area's name."""
    grid = _locality_grid(town_slug)
    ci, cj = int(lat // LOCALITY_CELL), int(lon // LOCALITY_CELL)
    best = min(((_metres(lat, lon, a, b), n) for i in range(ci - 2, ci + 3) for j in range(cj - 2, cj + 3)
                for a, b, n in grid.get((i, j), ())), default=None)
    return best[1] if best and best[0] <= LOCALITY_REACH_M else None


def _metres(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    import math

    p = math.radians
    h = math.sin(p(lat2 - lat1) / 2) ** 2 + math.cos(p(lat1)) * math.cos(p(lat2)) * math.sin(p(lon2 - lon1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


@lru_cache(maxsize=20000)
def _norm(name: str) -> str:
    import re
    import unicodedata

    s = unicodedata.normalize("NFKC", name).casefold()
    s = re.sub(r"\b(the|sri|shri|shree|apartments?|apts?|pvt|ltd|private|limited)\b", " ", s)
    return "".join(c for c in s if c.isalnum())


def _around(db: Session, lat: float, lon: float, radius_m: int, categories: list[str] | None = None) -> list[tuple]:
    """Every shown place within radius_m of a point as (metres, curated, row, lat, lon, pos, acc), area lists first.
    Reads only the columns the lists need: a 3 km circle in a big city is thousands of rows."""
    import math

    # Keep the outermost metres of the circle using the same radius as _metres.
    dlat = math.degrees(radius_m / 6371000)
    dlon = dlat / max(0.01, math.cos(math.radians(abs(lat) + dlat)))

    def in_box(model):
        return (model.lat.between(lat - dlat, lat + dlat) &
                model.lon.between(lon - dlon, lon + dlon))

    P, S = AreaPlace, ShopPosition
    here = locations.here().id
    q = select(P.id, P.ref_id, P.area, P.list, P.name, P.category, P.type, P.locality, P.lat, P.lon, P.pos_source, P.pos_accuracy,
               S.lat.label("slat"), S.lon.label("slon"), S.source.label("ssource")).where(
        P.active.is_(True), P.gone_on.is_(None), P.decided.is_distinct_from("hidden"),
        P.check.is_(False) | (P.decided == "confirmed"))  # the same rule as shown()
    if categories:
        q = q.where(P.category.in_(categories))
    saved = (S.ref_id == P.ref_id) & (S.location_id == here)
    rows = {r.id: r for r in db.execute(q.outerjoin(S, saved).where(in_box(P)))}
    # Saved pins may be inside even if the imported position is missing or outside. A separate query: an OR here
    # would stop Postgres from using the position index.
    rows.update({r.id: r for r in db.execute(q.join(S, saved).where(in_box(S)))})
    found = []
    for r in rows.values():
        if r.area.endswith("-city") and area_answers.misfiled(r.category, r.name):
            continue
        plat, plon, pos, acc = ((r.slat, r.slon, r.ssource, SAVED_ACCURACY.get(r.ssource, 30)) if r.ssource
                                else (r.lat, r.lon, r.pos_source, r.pos_accuracy))
        d = _metres(lat, lon, plat, plon)
        if d <= radius_m:
            found.append((d, not r.area.endswith("-city"), r, plat, plon, pos, acc))
    found.sort(key=lambda t: (not t[1], t[2].id))
    return found


def _unique(found: list[tuple]) -> list[tuple]:
    """The same place in an area list and the city list (same name within 100 m) once, from the area list; nearest first."""
    out: list[tuple] = []
    kept: dict[str, list[tuple[float, float]]] = {}
    for t in found:
        key, plat, plon = _norm(t[2].name), t[3], t[4]
        if any(_metres(plat, plon, klat, klon) <= 100 for klat, klon in kept.get(key, ())):
            continue
        kept.setdefault(key, []).append((plat, plon))
        out.append(t)
    out.sort(key=lambda t: (int(t[0]), t[2].name))
    return out


def _public(t: tuple) -> dict:
    """One place of _around as the site shows it."""
    import math

    d, curated, r, plat, plon, pos, acc = t
    # Area lists label most places only with the area's name ("Kodigehalli"), wherever in its 5 km they are.
    generic = {_norm(a) for a in AREA_LABELS} | {_norm("near " + a) for a in AREA_LABELS}
    label = r.locality
    if curated and (not label or _norm(label) in generic):
        label = nearest_locality(locations.here().slug, plat, plon) or label
    return {"id": r.ref_id, "name": r.name, "category": r.category, "type": r.type, "list": r.list,
            "area": label, **({"area_local": own} if (own := local_name(label)) else {}), "lat": round(plat, 6), "lon": round(plon, 6), "pos": pos, "acc": acc,
            "dist": int(d), "band": 100 if d <= 100 else int(math.ceil(d / 250) * 250), "curated": curated,
            **({"kind": area_answers.kind(r.category, r.type, r.name)} if r.category == "hospitals" else {})}


def nearby(db: Session, lat: float, lon: float, radius_m: int, category: str | list[str] | None = None,
           limit: int | None = 300) -> list[dict]:
    """Places of the current town within radius_m of a point, nearest first: the city list and every area list,
    each with its best position (a saved one beats the file), hidden ones left out. The same place in an area list
    and the city list (same name within 100 m) is shown once, from the area list."""
    cats = [category] if isinstance(category, str) else category
    out = _unique(_around(db, lat, lon, radius_m, cats))
    return [_public(t) for t in (out[:limit] if limit else out)]


def _summary(found: list[tuple]) -> dict:
    counts: dict[str, int] = {}
    nearest: dict[str, tuple] = {}
    for t in _unique(found):
        cat = t[2].category
        counts[cat] = counts.get(cat, 0) + 1
        nearest.setdefault(cat, t)
    return {"counts": counts, "nearest": {c: _public(t) for c, t in nearest.items()}, "total": sum(counts.values())}


def nearby_summary(db: Session, lat: float, lon: float, radius_m: int) -> dict:
    """How many places of each category are within radius_m of a point, and the nearest one of each."""
    if radius_m == NEAR_RADIUS_M:  # an area page asks for its own centre: the page has just worked this out
        page = next((p for p in near_pages(db) if abs(p["lat"] - lat) < 1e-5 and abs(p["lon"] - lon) < 1e-5), None)
        if page is not None:
            return near_detail(db, page)["summary"]
    return _summary(_around(db, lat, lon, radius_m))


CLOSE_BY = ("hospitals", "pharmacies", "banks-atms", "transport-stops")


def bus_stations(db: Session, radius_m: int) -> list[tuple]:
    """(name, lat, lon) of the bus stations on the town's map, never single roadside stops; none where the town has no map list."""
    city = city_of(locations.here().slug)
    if city is None:
        return []
    near = _around(db, city["anchor"]["lat"], city["anchor"]["lon"], radius_m, ["transport-stops"])
    return [(t[2].name, t[3], t[4]) for t in _unique(near) if area_answers.is_bus_station(t[2])]


def close_by(db: Session, lat: float, lon: float, radius_m: int) -> list[dict]:
    """A hospital, medical shop, bank and the bus station near a point, by name, for a town's home page."""
    by_cat: dict[str, list[tuple]] = {c: [] for c in CLOSE_BY}
    for t in _around(db, lat, lon, radius_m, list(CLOSE_BY)):
        by_cat[t[2].category].append(t)
    near = {c: _unique(ts) for c, ts in by_cat.items()}
    bus = area_answers.bus_station(near.pop("transport-stops"), distances.town_place(locations.here().slug))
    return [_public(t) for t in area_answers.named(near) + ([bus] if bus else [])]


# ---------- area pages for search (B3): "Pharmacies near Hoodi" ----------
# A page per well-known neighbourhood of the city list, and per everyday category there, only where the open map
# data has enough real places: no empty or near-identical pages. Lists are the same /api/nearby the app uses.

NEAR_RADIUS_M = 3000
NEAR_MIN_TOTAL = 100  # places within NEAR_RADIUS_M for an area page
NEAR_MIN_CATEGORY = 10  # places of one category for its own page
NEAR_SAME_M = 400  # areas whose centres are this close make one page (the better-known name)
NEAR_CATEGORIES = ("pharmacies", "hospitals", "schools", "restaurants", "kirana", "bakeries", "salons", "gyms-yoga",
                   "tuition-preschools", "banks-atms")
NEAR_CACHE_S = 6 * 3600
# Areas everybody knows, per city: they get their page first, so a smaller neighbour a few hundred metres away
# (Kavuri Hills next to Madhapur) never takes their place. The same lists as the site's "Popular areas".
NEAR_PREFER: dict[str, tuple[str, ...]] = {
    "bengaluru": ("Whitefield", "KR Puram", "Hoodi", "Marathahalli", "Indiranagar", "Koramangala", "HSR Layout",
                  "Electronic City", "Hebbal", "Yelahanka", "Jayanagar", "Malleshwaram"),
    "hyderabad": ("Madhapur", "Gachibowli", "Kukatpally", "Ameerpet", "Banjara Hills", "Jubilee Hills", "Secunderabad",
                  "Kondapur", "Miyapur", "Dilsukh Nagar", "Uppal", "Begumpet"),
    "vijayawada": ("Patamata", "Labbipet", "Gunadala", "Auto Nagar", "Bhavanipuram", "Ajit Singh Nagar", "Kanuru",
                   "Gollapudi", "Machavaram", "Poranki", "Krishna Lanka", "Ramavarappadu"),
    "visakhapatnam": ("MVP Colony", "Dwaraka Nagar", "Gajuwaka", "Madhuravada", "Maddilapalem", "Rushikonda",
                      "Pendurthi", "Siripuram", "Marripalem", "Gopalapatnam", "Arilova", "Simhachalam"),
    "anantapur": ("Sai Nagar", "Kamalanagar", "Ashok Nagar", "Aravinda Nagar", "Ram Nagar", "Adimurthy Nagar", "Srinagar Colony",
                  "Old Town"),
    "gurugram": ("Cyber City", "DLF Phase 1", "DLF Phase 4", "Sector 14", "Sadar Bazar", "Sushant Lok Phase 1", "Sector 56",
                 "South City 1", "Palam Vihar", "Sector 31", "Sector 48", "Manesar"),
}
# "Popular areas" in the smaller towns: chosen by hand, but they don't decide which areas get a page.
_POPULAR_MORE: dict[str, tuple[str, ...]] = {
    "kurnool": ("Rajvihar", "B Camp", "C Camp", "Old Bus Stand Area", "Prakash Nagar", "Budhwar Pet", "Kotha Peta", "Kallur"),
    "adoni": ("Havanapet", "HBG Nagar", "SKD Colony", "Old Town", "Ambedkar Nagar"),
    "guntakal": ("P&T Colony", "Hanumesh Nagar", "Tilak Nagar", "Patha Guntakal", "Kasapuram"),
    "gooty": ("Railway Colony", "Sai Nagar", "Kothapeta", "Jangala Colony"),
}
POPULAR_MAX = 12


def popular_areas(db: Session, town: str) -> list[str]:
    """The areas offered before anything is typed, as the city list names them. A town nobody has chosen them for gets
    its best-known areas with a page, so a new town needs no list of its own."""
    chosen = NEAR_PREFER.get(town) or _POPULAR_MORE.get(town)
    if chosen:
        return list(chosen)
    return [p.get("map_name", p["name"]) for p in near_pages(db)[:POPULAR_MAX]]


_NOT_AN_AREA = r"\d|\b(ward|block|stage|phase|sector|cross|main|road|extension)\b"
_NUMBERED = {"gurugram"}  # people there say "Sector 14" and "DLF Phase 2": the numbered places are its areas
_near_cache: dict[str, tuple[float, list[dict]]] = {}
_near_building = Lock()


def slugify(name: str) -> str:
    import re

    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


NEAR_ALIAS_M = 2500  # two spellings of one area ("Bellandur", "Bellanduru") this close share one page
_near_alias: dict[str, dict[str, str]] = {}


def _alias_key(name: str) -> str:
    """One key for the spellings of an area name: "J.P Nagar"/"JP Nagar", "Shanti Nagar"/"Shanthinagar",
    "Bellandur"/"Bellanduru" (the Kannada final vowel), "Doddanekundi"/"Doddanekkundi" stays apart."""
    import re

    k = re.sub(r"[^a-z]", "", name.lower())
    k = k.replace("hally", "halli").replace("th", "t").replace("oo", "u").replace("ee", "i").replace("w", "v")
    return re.sub(r"[aeu]$", "", k)


# Areas whose page was live and then gave way to a better-known one next to it.
MOVED_AREAS = {"bengaluru": {"byrasandra": "jayanagar"}}  # 140 m apart


def near_alias(db: Session, slug: str) -> str | None:
    """The page an area's other spelling was folded into (for a redirect), or None."""
    pages = near_pages(db)
    if (moved := MOVED_AREAS.get(locations.here().slug, {}).get(slug)) and {p["slug"] for p in pages} & {slug, moved} == {moved}:
        return moved
    fixed = next((slugify(good) for bad, good in AREA_FIXES.items() if slugify(bad) == slug), None)
    return fixed or _near_alias.get(locations.here().slug, {}).get(slug)


def near_pages(db: Session) -> list[dict]:
    """The current town's area pages: {slug, name, name_local, lat, lon, total, counts}, best-known areas first.
    Kept for six hours. Building it takes seconds on the live server, so one request does it: the others wait for
    the first list, and use the old one while a newer one is made."""
    import time

    town = locations.here().slug

    def fresh():
        hit = _near_cache.get(town)
        return hit[1] if hit and time.monotonic() - hit[0] < NEAR_CACHE_S else None

    if (pages := fresh()) is not None:
        return pages
    old = _near_cache.get(town)
    if not _near_building.acquire(blocking=old is None):
        return old[1]
    try:
        pages = fresh()  # another request may have just finished it
        return pages if pages is not None else _build_near_pages(db, town)
    finally:
        _near_building.release()


def warm_near_pages() -> None:
    """Make every city's list at start-up, so the first visitor doesn't wait for it."""
    from .db import SessionLocal

    for city in _city_meta():
        town = locations.get(city["town"])
        if town is None or town.status != "published":
            continue
        with locations.using(town), SessionLocal() as db:
            near_pages(db)


def _build_near_pages(db: Session, town: str) -> list[dict]:
    """Counted on a ~550 m grid (good enough to decide which pages exist). Pages that have been live (saved_pages) come
    first and always stay, with their categories; the rules below only decide about new ones."""
    import math
    import re
    import time
    from collections import Counter

    from sqlalchemy import func, or_

    city = city_of(town)
    out: list[dict] = []
    if city:
        cell = 0.005
        grid: dict[tuple[int, int], Counter] = {}
        rows = db.execute(select(AreaPlace.lat, AreaPlace.lon, AreaPlace.category).where(
            AreaPlace.active.is_(True), AreaPlace.gone_on.is_(None), AreaPlace.lat.is_not(None), AreaPlace.lon.is_not(None),
            or_(AreaPlace.check.is_(False), AreaPlace.decided == "confirmed")))
        for lat, lon, cat in rows:
            grid.setdefault((int(lat // cell), int(lon // cell)), Counter())[cat] += 1
        # How many places the city list names after each area: a fair measure of how well known the name is.
        known = dict(db.execute(select(AreaPlace.locality, func.count()).where(AreaPlace.area == city["area"])
                                .group_by(AreaPlace.locality)).all())
        slugs = Counter(slugify(loc["name"]) for loc in city["localities"])
        extra = known_areas(town).get("areas", [])
        by_extra = {n for a in extra for n in (a["map"], *a.get("also", []))}  # added below, so they never take another's page
        order = {a["map"]: n for n, a in enumerate(extra)}
        by_name = {loc["name"]: loc for loc in city["localities"]}
        saved = saved_pages(town)
        reach = math.ceil(NEAR_RADIUS_M / 111320 / cell) + 1
        cands = []

        def around(loc: dict) -> Counter:
            i, j = int(loc["lat"] // cell), int(loc["lon"] // cell)
            counts: Counter = Counter()
            for a in range(i - reach, i + reach + 1):
                for b in range(j - reach, j + reach + 1):
                    c = grid.get((a, b))
                    if c and _metres(loc["lat"], loc["lon"], (a + 0.5) * cell, (b + 0.5) * cell) <= NEAR_RADIUS_M:
                        counts += c
            return counts

        def add(loc: dict, s: str, total: int, counts: Counter, keep: tuple[str, ...] = ()) -> None:
            out.append({"slug": s, "name": loc["name"], "name_local": loc["name_local"], "lat": loc["lat"], "lon": loc["lon"],
                        "total": total, "counts": {c: counts[c] for c in NEAR_CATEGORIES if c in keep or counts[c] >= NEAR_MIN_CATEGORY}})

        for s, (name, _local, lat, lon, cats) in saved.get("pages", {}).items():
            loc = by_name[name] | {"lat": lat, "lon": lon}
            counts = around(loc)
            add(loc, s, sum(counts.values()), counts, tuple(cats.split()))
        for loc in city["localities"]:
            s = slugify(loc["name"])
            if (s in saved.get("pages", {}) or not (loc.get("name_local") or city.get("lang") == "hi") or loc["name"] in by_extra or slugs[s] > 1 or s == town
                    or (town not in _NUMBERED and re.search(_NOT_AN_AREA, loc["name"], re.I))):
                continue
            counts = around(loc)
            total = sum(counts.values())
            if total >= NEAR_MIN_TOTAL:
                cands.append((known.get(loc["name"], 0), total, s, loc, counts))
        prefer = {n.casefold() for n in NEAR_PREFER.get(town, ())}
        cands.sort(key=lambda t: (t[3]["name"].casefold() not in prefer, -t[0], -t[1], t[2]))
        aliases: dict[str, str] = dict(saved.get("also", {}))
        for _known, total, s, loc, counts in cands:
            key = _alias_key(loc["name"])
            twin = next((p for p in out if p["name"] not in order and _alias_key(p["name"]) == key
                         and _metres(loc["lat"], loc["lon"], p["lat"], p["lon"]) < NEAR_ALIAS_M), None)
            if twin:  # another spelling of an area that already has a page: send its address there
                mine, theirs = (re.sub(r"[^a-z]", "", n.lower()) for n in (loc["name"], twin["name"]))
                if theirs[:-1] == mine and theirs[-1:] in ("a", "u") and twin["slug"] not in saved.get("pages", {}):
                    # the page takes the shorter, usual English spelling ("Bellandur", not "Bellanduru")
                    aliases = {k: (s if v == twin["slug"] else v) for k, v in aliases.items()} | {twin["slug"]: s}
                    twin.update(slug=s, name=loc["name"], name_local=loc["name_local"])
                else:
                    aliases[s] = twin["slug"]
                continue
            if any(_metres(loc["lat"], loc["lon"], p["lat"], p["lon"]) < NEAR_SAME_M for p in out if p["name"] not in order):
                continue
            add(loc, s, total, counts)
        for a in extra:  # well-known areas, beside their smaller neighbours: nobody's page goes away for them
            loc = by_name.get(a["map"])
            if loc is None or not loc.get("name_local"):
                continue
            if not any(p["slug"] == loc["page_slug"] for p in out):
                counts = around(loc)
                if (total := sum(counts.values())) >= NEAR_MIN_TOTAL:
                    add(loc, loc["page_slug"], total, counts)
            if any(p["slug"] == loc["page_slug"] and p["name"] == a["map"] for p in out):
                aliases |= {slugify(n): loc["page_slug"] for n in (a["map"], *a.get("also", []))}
        out.sort(key=lambda p: (order.get(p["name"], -1), p["name"].casefold() not in prefer, -known.get(p["name"], 0), -p["total"], p["slug"]))
        have = {p["slug"] for p in out}
        for p in out:  # the usual spelling is shown, and its address leads to the page; the page's own address stays
            p["map_name"] = p["name"]
            p["name"] = by_name[p["name"]].get("page_name", p["name"])
            aliases[slugify(p["name"])] = p["slug"]
        _near_alias[town] = {k: v for k, v in aliases.items() if k not in have}
    _near_cache[town] = (time.monotonic(), out)
    return out


def near_page(db: Session, slug: str) -> dict | None:
    return next((p for p in near_pages(db) if p["slug"] == slug), None)


NEAR_KEEP_S = 600  # a finished area page's places are reused this long (so a closed shop can linger for ten minutes)
NEAR_KEEP_MAX = 200  # and at most this many, so a crawler walking every page can't fill the memory
_near_kept: OrderedDict[tuple, tuple[float, list[dict], object]] = OrderedDict()
_near_kept_lock = Lock()


def _keep(db: Session, key: tuple, work):
    """work(), or its result from the last ten minutes. Never outlives the page list it was made for."""
    import time

    pages = near_pages(db)
    key = (locations.here().slug, *key)
    with _near_kept_lock:
        hit = _near_kept.get(key)
        if hit and hit[1] is pages and time.monotonic() - hit[0] < NEAR_KEEP_S:
            _near_kept.move_to_end(key)
            return hit[2]
    result = work()
    with _near_kept_lock:
        _near_kept[key] = (time.monotonic(), pages, result)
        _near_kept.move_to_end(key)
        while len(_near_kept) > NEAR_KEEP_MAX:
            _near_kept.popitem(last=False)
    return result


def near_detail(db: Session, page: dict) -> dict:
    """An area page's exact figures ("summary", as nearby_summary) and the five nearest places of each of its
    categories ("first"), and the one named at the top ("answers"), from one read of the places around it. Shared between requests: don't change it."""
    def work() -> dict:
        found = _around(db, page["lat"], page["lon"], NEAR_RADIUS_M)
        by_cat: dict[str, list[tuple]] = {c: [] for c in page["counts"]}
        for t in found:
            if t[2].category in by_cat:
                by_cat[t[2].category].append(t)
        near = {c: _unique(ts) for c, ts in by_cat.items()}
        answers = area_answers.named(near)
        return {"summary": _summary(found), "first": {c: [_public(t) for t in ts[:5]] for c, ts in near.items()},
                "answers": [_public(t) for t in answers]}
    return _keep(db, (page["slug"],), work)


NEAR_CLOSE_M = 1000  # the small map of a list page; the whole list's radius where fewer than NEAR_FEW are this close
NEAR_FEW, NEAR_DOTS = 5, 100
NEAR_ROWS = {"hospital": 4}  # rows shown of each group of hospitals; the others get two
NEAR_FIRST = 8  # rows shown of a list without groups


def near_category(db: Session, page: dict, category: str) -> dict:
    """One category's own page ("Hospitals near X"): how many, the closest one by name, the first of each group, the
    dots of the small map, and the 40 nearest ("list", for search engines). Shared between requests: don't change it."""
    def work() -> dict:
        found = nearby(db, page["lat"], page["lon"], NEAR_RADIUS_M, category, None)
        for p in found:
            p["kind"] = area_answers.kind(category, p["type"], p["name"])
        counts: dict[str, int] = {}
        for p in found:
            counts[p["kind"]] = counts.get(p["kind"], 0) + 1
        care = category == "hospitals"
        kinds = [k for k in area_answers.CARE if k in counts] if care else sorted(counts, key=lambda k: -counts[k])
        # Only a place whose own name says what it is stands at the top (area_answers.RULES), where the category has such a rule.
        sure = [p for p in found if category not in area_answers.RULES or area_answers.says_so(category, p["name"])]
        first = sure[0] if sure else None
        rows = ([p for k in kinds for p in [x for x in found if x["kind"] == k][:NEAR_ROWS.get(k, 2)]] if care else found[:NEAR_FIRST])
        close = [p for p in found if p["dist"] <= NEAR_CLOSE_M]
        reach = NEAR_CLOSE_M if len(close) >= NEAR_FEW else NEAR_RADIUS_M
        dots = [p for p in found if p["dist"] <= reach]
        return {"total": len(found), "close": len(close), "kinds": [{"kind": k, "count": counts[k]} for k in kinds], "grouped": care,
                "first": first, "nearest": first is not None and all(p["dist"] >= first["dist"] for p in found
                                                                      if not care or p["kind"] == "hospital"),
                "rows": rows, "reach": reach, "dots_total": len(dots),
                "dots": [[p["name"], round(p["lat"], 5), round(p["lon"], 5), p["kind"], p["dist"]] for p in dots[:NEAR_DOTS]],
                "sure": sure[:3], "list": found[:40]}
    return _keep(db, (page["slug"], category), work)


def near_list(db: Session, page: dict, category: str) -> list[dict]:
    """The 40 nearest places of one category, for its own page. Shared between requests: don't change it."""
    return near_category(db, page, category)["list"]


def near_neighbours(db: Session, page: dict, n: int = 8, category: str | None = None) -> list[dict]:
    """Other area pages nearest to this one (with a page for the category, when given)."""
    others = [p for p in near_pages(db) if p["slug"] != page["slug"] and (not category or category in p["counts"])]
    others.sort(key=lambda p: _metres(page["lat"], page["lon"], p["lat"], p["lon"]))
    return others[:n]


def _near_ready(db: Session) -> list[dict]:
    """The area pages, for a link on another page. That page must never wait for the whole list to be made (seconds on the
    live server): it uses the last one, however old, and leaves the links out while the first is being made."""
    town = locations.here().slug
    if not city_of(town):
        return []
    hit = _near_cache.get(town)
    if hit is None and _near_building.locked():
        return []
    return hit[1] if hit else near_pages(db)


def near_top(db: Session, n: int = 12, category: str | None = None) -> list[dict]:
    """The best-known areas with a page (with a page for the category, when given)."""
    pages = [p for p in _near_ready(db) if not category or category in p["counts"]]
    return [{k: p[k] for k in ("slug", "name", "name_local")} for p in pages[:n]]


def near_point(db: Session, lat: float, lon: float, n: int = 4) -> list[dict]:
    """The area pages closest to a place ("Around this temple"): only those whose own lists reach it."""
    found = sorted(((int(_metres(lat, lon, p["lat"], p["lon"])), p) for p in _near_ready(db)), key=lambda t: (t[0], t[1]["slug"]))
    return [{"slug": p["slug"], "name": p["name"], "name_local": p["name_local"], "dist": m} for m, p in found[:n] if m <= NEAR_RADIUS_M]


def near_index(db: Session) -> list[tuple[str, list[dict]]]:
    """The area pages A to Z, grouped by first letter: [("A", [{slug, name, name_local}, …]), …]."""
    out: dict[str, list[dict]] = {}
    for a in sorted(near_pages(db), key=lambda a: a["name"].casefold()):
        letter = a["name"][:1].upper()
        out.setdefault(letter if letter.isalpha() else "#", []).append(
            {"slug": a["slug"], "name": a["name"], "name_local": a["name_local"]})
    return sorted(out.items(), key=lambda kv: (kv[0] == "#", kv[0]))
