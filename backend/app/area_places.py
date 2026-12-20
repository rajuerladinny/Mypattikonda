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
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import locations
from .models import AreaPlace, ShopPosition

DATA = Path(__file__).resolve().parents[2] / "data" / "places"
# Most trusted first. owner (one-time pin link), editor, photo (an editor's photo of the board) and residents come from shop_positions, the rest from the file.
TRUST = ("owner", "editor", "photo", "residents", "pilot", "osm", "overture", "estimate")
SAVED_ACCURACY = {"owner": 15, "editor": 15, "photo": 20, "residents": 30}
EXACT = 50  # metres: good enough to measure walking distance from an apartment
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
    return {"list": p["list"], "name": p["name"], "category": p["category"], "type": p["type"],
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


def section_counts(db: Session) -> dict[str, int]:
    """How many shown area places the current town's Shops, Education and Doctors pages carry."""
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
}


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
