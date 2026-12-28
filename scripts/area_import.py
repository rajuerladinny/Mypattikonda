"""Build an area's place list (data/places/<area>.json) from OpenStreetMap and Overture Maps Places.

    backend/.venv/bin/python scripts/area_import.py --area hebbal --town bengaluru --name Hebbal \
        --anchor 13.0358,77.5970 --radius 5 --osm cache/hebbal-osm.json --overture cache/hebbal-overture.csv \
        --out data/places/hebbal.json

* OpenStreetMap: fetched through the public Overpass API (cached in --osm), mapped with the site's own rules
  (backend/app/osm_import.py). © OpenStreetMap contributors, ODbL.
* Overture Maps Places: a CSV made by scripts/overture_fetch.py (CDLA-Permissive-2.0 / Apache-2.0 / CC0 per record).
* Duplicates (the same name close by, in either source) are merged. OSM's position wins (≈30 m); Overture alone ≈50 m.
* Confidence: in both sources, or OSM alone (a named, tagged feature someone mapped) → "high";
  Overture alone with its confidence ≥ 0.9 → "medium"; anything else goes to the review file, not the list.
* --compare <existing area file> measures the result against a hand-checked list instead of writing it.
* --rescue <existing area file> adds the apartments the file is missing, marked "check": true. Overture often files
  an apartment block as a "historic site", "real estate" or "construction" business; its name ("… Apartments",
  "… Enclave", "… Meadows") gives it away. The site shows a "check" place only after residents (or an editor)
  confirm it really is an apartment there.

Nothing is taken from Google Maps. Phone numbers, hours and websites are not copied into the list.
"""

from __future__ import annotations

import argparse
from datetime import date
import csv
import json
import math
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.osm_import import APARTMENT_NAME, category_for, fetch  # noqa: E402

SAME_PLACE_M = 100
EDUCATION = {"schools", "colleges", "tuition-preschools"}
RETAIL = {"kirana", "bakeries", "salons", "restaurants", "auto-repair", "pharmacies", "cafes-juice", "fruit-veg-flowers",
          "stationery-gifts", "gyms-yoga", "pet-care", "home-hardware", "malls-entertainment",
          "repairs-services"}
# Categories the site's local lists show, with the place type used when nothing more specific is known.
DEFAULT_TYPE = {
    "kirana": "grocery", "bakeries": "bakery", "salons": "salon", "restaurants": "restaurant", "auto-repair": "mechanic",
    "pharmacies": "pharmacy", "cafes-juice": "cafe", "fruit-veg-flowers": "produce", "hospitals": "clinic",
    "schools": "school", "transport-stops": "bus", "hotels-lodges": "hotel", "stationery-gifts": "stationery",
    "gyms-yoga": "gym", "places-of-worship": "temple", "parks": "park", "banks-atms": "bank", "pet-care": "grooming",
    "tuition-preschools": "preschool", "malls-entertainment": "mall", "apartments": "apartment", "colleges": "college",
    "home-hardware": "hardware", "repairs-services": "repair",
}
# Home & hardware. backend/app/osm_import.py files these OpenStreetMap shops as "other-retailers" (the town lists
# have no such category), so the area import reads the shop tag itself.
HARDWARE_OSM = {"hardware": "hardware", "doityourself": "hardware", "paint": "hardware", "electrical": "electrical",
                "lighting": "lighting", "building_materials": "hardware", "tiles": "hardware", "bathroom_furnishing": "hardware",
                "plumbing": "hardware", "trade": "hardware", "glaziery": "hardware", "furniture": "furniture",
                "interior_decoration": "furniture", "curtain": "furniture", "flooring": "hardware"}
# Tailors, laundry & repairs. OpenStreetMap tags these shop= or craft=; backend/app/osm_import.py has no such
# category, so the area import reads the tags itself.
REPAIRS_OSM = {("shop", "tailor"): "tailor", ("craft", "tailor"): "tailor", ("shop", "laundry"): "laundry",
               ("shop", "dry_cleaning"): "laundry", ("shop", "mobile_phone"): "mobile", ("craft", "electronics_repair"): "mobile",
               ("shop", "repair"): "repair", ("craft", "key_cutter"): "keys", ("craft", "shoemaker"): "keys",
               ("shop", "shoe_repair"): "keys", ("craft", "electrician"): "electrician", ("craft", "plumber"): "plumber"}
# Overture files tailors and phone shops under broad categories ("shopping", "fashion and apparel", "electronics");
# in those, a clear word in the name decides.
REPAIRS_SOURCES = {"shopping", "fashion_and_apparel_store", "electronics_store", "home_service", "technical_service",
                   "specialty_store", "professional_service", "retail", "", "laundry_service", "mobile_phone_store"}
REPAIRS_NAME = [(re.compile(r"tailor|stitch|alteration", re.I), "tailor"),
                (re.compile(r"laundr|ironing|\biron\b|dry ?clean|wash ?(and|&|n) ?(fold|iron)", re.I), "laundry"),
                (re.compile(r"mobile|phone|\bcell\b|smartphone", re.I), "mobile"),
                (re.compile(r"\bkeys?\b|cobbler|shoe repair", re.I), "keys"),
                (re.compile(r"electrician|electrical (service|works?)|electric works?", re.I), "electrician"),
                (re.compile(r"plumb", re.I), "plumber")]
NOT_A_REPAIR_SHOP = re.compile(r"car wash|bike wash|auto|motor|vehicle|garage|hotel|resort|hospital|school|bank|"
                               r"\bapps?\b|application|software|development|saas|\bweb\b|institute|academy", re.I)


def repairs_type(source: str, name: str) -> str | None:
    if source not in REPAIRS_SOURCES or NOT_A_REPAIR_SHOP.search(name):
        return None
    if source == "laundry_service":
        return "laundry"
    return next((t for rx, t in REPAIRS_NAME if rx.search(name)), None)


# A company office, factory or depot filed as a store, not a shop a resident walks into.
NOT_A_SHOP = re.compile(r"private limited|\bpvt\b|\bltd\b|\blimited\b|corporat|head ?office|\boffice\b|factory|manufactur|"
                        r"warehouse|godown|industries|exports?\b|\bllp\b", re.I)
# Overture files appliance showrooms, nurseries and design studios as "hardware, home and garden" too: an Overture-only
# shop needs one of these words in its name to count as Home & hardware.
HARDWARE_NAME = re.compile(r"hardware|\bpaints?\b|colou?r|electricals?\b|electric\b|plumbing|sanitar|\btiles?\b|ceramic|granite|marble|"
                           r"ply ?woods?\b|plywoods?|glass|timber|laminate|\bpvc\b|doors?\b|aluminium|\btools?\b|pumps?\b|lights?\b|"
                           r"lighting|furniture|furnitures|furnish|interiors?\b|curtains?\b|blinds\b|sofas?\b|mattress|decor\b|steel", re.I)
NOT_A_HARDWARE_SHOP = re.compile(r"construction|engineering|\bcivil\b|painting service|\bworks\b|contractor|nursery|"
                                 r"electronics|appliances?\b", re.I)
HARDWARE_TYPE = [(re.compile(r"lights?\b|lighting|lamps?\b", re.I), "lighting"), (re.compile(r"electric", re.I), "electrical"),
                 (re.compile(r"furniture|furnish|interior|modular|decor|sofa|mattress|curtain", re.I), "furniture")]
OSM_TYPE = [  # (key, value, type), first match wins
    ("amenity", "hospital", "hospital"), ("amenity", "dentist", "dental"), ("healthcare", "laboratory", "lab"),
    ("healthcare", "physiotherapist", "physio"), ("amenity", "atm", "atm"), ("shop", "supermarket", "supermarket"),
    ("shop", "dairy", "dairy"), ("shop", "convenience", "general"), ("amenity", "cafe", "cafe"), ("shop", "tea", "tea"),
    ("shop", "beverages", "juice"), ("shop", "confectionery", "cakes"), ("shop", "pastry", "cakes"),
    ("shop", "motorcycle_repair", "bike"), ("shop", "motorcycle", "bike"), ("shop", "gift", "gift"),
    ("leisure", "fitness_centre", "gym"), ("railway", "station", "rail"), ("station", "subway", "metro"),
    ("tourism", "guest_house", "stay"), ("amenity", "kindergarten", "preschool"), ("amenity", "training", "tuition"),
    ("religion", "christian", "church"), ("religion", "muslim", "mosque"),
]
# Overture basic_category → our category (and type). Apartments come from names (see APARTMENT_NAME).
OVERTURE = {
    "convenience_store": ("kirana", "general"),  # food_and_beverage_store is too loose (KFC is one): names decide
    "supermarket": ("kirana", "supermarket"), "grocery_store": ("kirana", "grocery"),
    "bakery": ("bakeries", "bakery"), "personal_or_beauty_service": ("salons", "salon"),
    "restaurant": ("restaurants", "restaurant"), "casual_eatery": ("restaurants", "restaurant"),
    "fast_food_restaurant": ("restaurants", "restaurant"), "automotive_service": ("auto-repair", "mechanic"),
    "pharmacy_and_drug_store": ("pharmacies", "pharmacy"), "cafe": ("cafes-juice", "cafe"),
    "coffee_shop": ("cafes-juice", "cafe"), "smoothie_juice_bar": ("cafes-juice", "juice"),
    "hospital": ("hospitals", "hospital"), "dental_clinic": ("hospitals", "dental"),
    "pediatric_clinic": ("hospitals", "clinic"), "primary_care_or_general_clinic": ("hospitals", "clinic"),
    "walk_in_clinic": ("hospitals", "clinic"), "diagnostics_imaging_or_lab_service": ("hospitals", "lab"),
    "physical_medicine_and_rehabilitation": ("hospitals", "physio"),
    "elementary_school": ("schools", "school"), "high_school": ("schools", "school"), "middle_school": ("schools", "school"),
    "preschool": ("tuition-preschools", "preschool"), "tutoring_service": ("tuition-preschools", "tuition"),
    "college_university": ("colleges", "college"), "train_station": ("transport-stops", "rail"),
    "hotel": ("hotels-lodges", "hotel"), "flowers_and_gifts_store": ("stationery-gifts", "gift"),
    "books_music_and_video_store": ("stationery-gifts", "stationery"), "gym": ("gyms-yoga", "gym"),
    "fitness_studio": ("gyms-yoga", "gym"), "hindu_place_of_worship": ("places-of-worship", "temple"),
    "christian_place_of_worship": ("places-of-worship", "church"), "muslim_place_of_worship": ("places-of-worship", "mosque"),
    "park": ("parks", "park"), "bank_or_credit_union": ("banks-atms", "bank"), "atm": ("banks-atms", "atm"),
    "animal_or_pet_service": ("pet-care", "grooming"), "shopping_mall": ("malls-entertainment", "mall"),
    "apartment": ("apartments", "apartment"),
    "hardware_home_and_garden_store": ("home-hardware", "hardware"),
}
APARTMENT_SOURCES = {"apartment", "real_estate_service", ""}
# Overture's broad categories say little ("shopping", "restaurant"); a clear word in the name says more.
GENERIC = {"", "shopping", "restaurant", "casual_eatery", "food_and_beverage_store", "specialty_store", "health_care",
           "retail", "professional_service", "personal_care_and_beauty_store"}
NAME_RULES = [
    (re.compile(r"bakery|bakers?\b|\bcakes?\b|pastry|patisserie|iyengar", re.I), "bakeries", "bakery"),
    (re.compile(r"pharma|medicals?\b|chemists?\b|drug ?house|apollo pharmacy|medplus", re.I), "pharmacies", "pharmacy"),
    (re.compile(r"dental|dentist", re.I), "hospitals", "dental"),
    (re.compile(r"hospital|clinic|diagnostic|nursing home|polyclinic", re.I), "hospitals", "clinic"),
    (re.compile(r"super ?market|provision|kirana|general stores?|departmental|daily ?needs|fresh mart|\bmart\b", re.I), "kirana", "grocery"),
    (re.compile(r"salon|beauty|parlou?r|unisex|barber|spa\b", re.I), "salons", "salon"),
    (re.compile(r"juice|chai|\btea\b|coffee|caf[eé]", re.I), "cafes-juice", "cafe"),
    (re.compile(r"vegetables?|fruits?|flowers?|florist", re.I), "fruit-veg-flowers", "produce"),
    (re.compile(r"hardware|\bpaints?\b|electricals?\b|plumbing|sanitary|sanitar(y|ies)|\btiles\b|plywood|ply ?woods?\b|"
                r"glass and|timber", re.I), "home-hardware", "hardware"),
]


# Names that say "apartment block" more surely than APARTMENT_NAME alone, and names that say "business".
HOME_WORDS = re.compile(r"woods\b|palms\b|springs\b|nilay|nivas|vista\b|lake ?view|block\b|phase\b", re.I)
NOT_HOME = re.compile(r"hotel|lodge|\bpg\b|paying guest|hostel|\boyo\b|co-?living|school|college|clinic|hospital|store|mart\b|"
                      r"bakery|salon|restaurant|caf[eé]|realty|real estate|propert|developer|builder|construction|interior|"
                      r"office|associates|enterprises?|agency|agencies|consult|plots?\b|layout|bbmp|services?\b|finance|bank|"
                      r"furniture|furnish|hardware|tiles|traders|trade\b|solutions|technolog|events?\b|caterer|bar\b|kitchen|biryani|"
                      r"\borg\b|group\b|pvt|ltd|labs?\b|projects|installation|wood ?works|toy|mantapa|kalyana|orphan|ashrama|"
                      r"home ?stay|spot on|commercial|entry gate|ice plant|\bford\b|mobile|applications|capgemini|microsoft|"
                      r"unilever|awfis|mbrdi|\bsap\b|cowork|\bit park|tech park|garden layout|showroom|insurance|agent\b|glass|plywood|"
                      r"fashion|cent(re|er)\b|academy|brew|\bmall\b|\bvr bengaluru|magic garden|presidential tower|tech ?park|\bgate\b|"
                      r"solution|welfare|society|\btcs\b|igate|cowrks|regus|trust\b|outlet|theat(er|re)|cinema|computer|"
                      r"health|glow|club\b|pharmacy|\bfish\b|samskara|appnest|fitness|\bgym\b|\bmma\b|garage|\bauto\b|"
                      r"automo|repair|food court|motioncounty", re.I)
RESCUE_MIN_CONFIDENCE = 0.3  # below this an Overture point is too often a stale or wrong pin
# Overture categories an apartment block is never filed under on purpose, but often by mistake.
NEVER_HOME_SOURCES = {"hotel", "lodging", "resort", "motel", "restaurant", "casual_eatery", "bar", "cafe", "school", "hospital"}


def looks_like_apartment(name: str, category: str) -> bool:
    """An apartment block Overture filed under another category (a "historic site", "real estate", "construction")."""
    return (category not in NEVER_HOME_SOURCES and bool(APARTMENT_NAME.search(name) or HOME_WORDS.search(name))
            and not NOT_HOME.search(name))


def metres(a: tuple[float, float], b: tuple[float, float]) -> float:
    p = math.radians
    h = math.sin(p(b[0] - a[0]) / 2) ** 2 + math.cos(p(a[0])) * math.cos(p(b[0])) * math.sin(p(b[1] - a[1]) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def norm(name: str) -> str:
    s = unicodedata.normalize("NFKC", name).casefold()
    s = re.sub(r"\b(the|sri|shri|shree|apartments?|apts?|pvt|ltd|private|limited)\b", " ", s)
    return "".join(c for c in s if c.isalnum())


def same_name(a: str, b: str) -> bool:
    return a == b or (min(len(a), len(b)) >= 6 and (a in b or b in a))


def band(m: float) -> int:
    return 100 if m <= 100 else int(math.ceil(m / 250) * 250)


def list_for(category: str) -> str:
    return "education" if category in EDUCATION else "retail" if category in RETAIL else "places"


def from_osm(elements: list[dict], anchor, radius_m) -> list[dict]:
    out = []
    for el in elements:
        tags = el.get("tags") or {}
        name = (tags.get("name:en") or tags.get("name") or "").strip()
        lat = el.get("lat", (el.get("center") or {}).get("lat"))
        lon = el.get("lon", (el.get("center") or {}).get("lon"))
        repair = next((t for (k, v), t in REPAIRS_OSM.items() if tags.get(k) == v), None)
        if repair:  # the name says more than a broad tag ("Electrical Service" tagged as a phone shop)
            repair = None if NOT_A_REPAIR_SHOP.search(name) else next((t for rx, t in REPAIRS_NAME if rx.search(name)), repair)
        cat = "home-hardware" if tags.get("shop") in HARDWARE_OSM else "repairs-services" if repair else category_for(tags)
        if not name or not norm(name) or lat is None or lon is None:
            continue
        if cat in (None, "other-retailers") and APARTMENT_NAME.search(name) and tags.get("building") in ("apartments", "residential"):
            cat = "apartments"
        if cat == "apartments" and not APARTMENT_NAME.search(name):
            continue  # a named residential area is usually a whole layout or village
        if cat not in DEFAULT_TYPE:
            continue
        d = metres(anchor, (lat, lon))
        if d > radius_m:
            continue
        typ = HARDWARE_OSM[tags["shop"]] if cat == "home-hardware" else repair if cat == "repairs-services" else next(
            (t for k, v, t in OSM_TYPE if tags.get(k) == v and (k != "religion" or cat == "places-of-worship")), DEFAULT_TYPE[cat])
        locality = (tags.get("addr:street") or tags.get("addr:suburb") or tags.get("addr:place") or "").strip()
        out.append({"id": f"osm-{el['type']}-{el['id']}", "name": name, "category": cat, "type": typ, "lat": lat, "lon": lon,
                    "dist": d, "locality": locality, "src": {"osm"}, "conf": 1.0})
    return out


def from_overture(path: Path, anchor, radius_m) -> list[dict]:
    out = []
    with path.open(newline="", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            name = (r["name"] or "").strip()
            if not name or not norm(name):
                continue
            c = r["category"] or ""
            by_name = next(((cat_, t) for rx, cat_, t in NAME_RULES if rx.search(name)), None) if c in GENERIC else None
            misfiled = False
            repair = repairs_type(c, name)
            if repair:
                cat, typ = "repairs-services", repair
            elif c in APARTMENT_SOURCES and APARTMENT_NAME.search(name) and not NOT_HOME.search(name):
                cat, typ = "apartments", "apartment"
            elif c not in OVERTURE and not by_name and looks_like_apartment(name, c):
                cat, typ, misfiled = "apartments", "apartment", True
            elif by_name:
                cat, typ = by_name
            elif c in OVERTURE and c != "apartment":
                cat, typ = OVERTURE[c]
            else:
                continue
            if cat == "home-hardware":
                typ = next((t for rx, t in HARDWARE_TYPE if rx.search(name)), typ)
            lat, lon = float(r["lat"]), float(r["lon"])
            d = metres(anchor, (lat, lon))
            if d > radius_m:
                continue
            out.append({"id": "ovt-" + r["id"][:24], "name": name, "category": cat, "type": typ, "lat": lat, "lon": lon,
                        "dist": d, "locality": "", "src": {"overture"}, "conf": float(r["confidence"] or 0), "misfiled": misfiled,
                        # Overture gave no category at all; ours is only a guess from the name (a Coorg OYO became a café)
                        "guessed": not c})
    return out


def merge(rows: list[dict]) -> list[dict]:
    """OSM rows first, so an OSM position and id win when the same place is in both sources."""
    kept: list[dict] = []
    for r in sorted(rows, key=lambda r: ("osm" not in r["src"], -r["conf"])):
        key = norm(r["name"])
        twin = next((k for k in kept if same_name(norm(k["name"]), key) and metres((k["lat"], k["lon"]), (r["lat"], r["lon"])) <= SAME_PLACE_M), None)
        if twin is None:
            kept.append(dict(r))
        else:
            twin["src"] = twin["src"] | r["src"]
            twin["conf"] = max(twin["conf"], r["conf"])
            twin["misfiled"] = twin.get("misfiled", False) and r.get("misfiled", False)
            twin["guessed"] = twin.get("guessed", False) and r.get("guessed", False)
    return kept


def confidence(r: dict) -> str | None:
    if "osm" in r["src"]:
        return "high"
    if r.get("misfiled"):
        return None  # only its name says apartment: residents check it first
    return "medium" if r["conf"] >= 0.9 else None


def place(r: dict, area_name: str) -> dict:
    osm = "osm" in r["src"]
    out = {"id": r["id"], "name": r["name"], "category": r["category"], "type": r["type"],
           "area": r["locality"] or area_name, "band": band(r["dist"]), "list": list_for(r["category"]),
           "lat": round(r["lat"], 6), "lon": round(r["lon"], 6), "pos": "osm" if osm else "overture", "acc": 30 if osm else 50,
           "confidence": confidence(r) or "low", "sources": sorted(r["src"])}
    return out


def compare(found: list[dict], hand: dict) -> None:
    """How many of a hand-checked list the import finds (same OSM id, or same name within 300 m / anywhere if unplaced)."""
    places = hand["places"]
    hit, by_cat, positions = 0, Counter(), 0
    for p in places:
        key = norm(p["name"])
        m = next((f for f in found if f["id"] == p["id"]), None) or next(
            (f for f in found if same_name(norm(f["name"]), key)
             and ("lat" not in p or metres((p["lat"], p["lon"]), (f["lat"], f["lon"])) <= 300)), None)
        by_cat[(p["category"], m is not None)] += 1
        if m:
            hit += 1
            positions += "lat" not in p
    print(f"hand list: {len(places)} places; import finds {hit} ({100 * hit // len(places)}%), "
          f"and gives a position to {positions} of the {sum('lat' not in p for p in places)} without one")
    for cat in sorted({c for c, _ in by_cat}, key=lambda c: -(by_cat[(c, True)] + by_cat[(c, False)])):
        print(f"  {cat:22} found {by_cat[(cat, True)]:3} of {by_cat[(cat, True)] + by_cat[(cat, False)]:3}")
    names = {norm(p["name"]) for p in places}
    new = [f for f in found if not any(same_name(norm(f["name"]), n) for n in names)]
    print(f"places the import has that the hand list doesn't: {len(new)}  {dict(Counter(f['category'] for f in new).most_common(8))}")


def _missing(merged: list[dict], data: dict, category: str):
    """Rows of one category the area file doesn't have yet (not the same id, nor the same name), nearest first."""
    have = [norm(p["name"]) for p in data["places"]]
    ids = {p["id"] for p in data["places"]}
    for r in sorted(merged, key=lambda r: r["dist"]):
        key = norm(r["name"])
        if r["category"] != category or r["id"] in ids or len(key) < 4 or any(same_name(key, h) for h in have):
            continue
        have.append(key)
        yield r


def rescue(merged: list[dict], area_file: Path, area_name: str, today: str) -> list[dict]:
    """Apartments the area file is missing, appended to it marked "check": true (residents confirm them on the site)."""
    data = json.loads(area_file.read_text(encoding="utf-8"))
    found = []
    for r in _missing(merged, data, "apartments"):
        if confidence(r) or NOT_HOME.search(r["name"]) or ("osm" not in r["src"] and r["conf"] < RESCUE_MIN_CONFIDENCE):
            continue
        p = place(r, area_name)
        p.pop("confidence")
        p["check"] = True
        found.append(p)
    note = (f"Apartments the map data files under another category (often \"historic site\" or \"real estate\"), found by "
            f"their names by scripts/area_import.py --rescue, {today}. Overture Maps Places (CDLA-Permissive-2.0). "
            "Marked check: shown on the site only after residents or an editor confirm each one.")
    return _append(area_file, found, note)


# --fill: names that aren't the category's shop whatever the map data files them under (web addresses, a chocolate or
# optician's shop filed as a restaurant or clinic, a cycle shop as a grocery, a car company's technical centre…).
FILL_SKIP = re.compile(r"\b(allahabad|andhra) bank\b|\.(com|in|live|net|org)\b|cafeteria|lenskart|optic|chocolate|cycle mart|snooker|\bshoe|"
                       r"samsung|technical cent|computer hardware|jewel|catering services|\d{6,}|"
                       # OYO and homestay listings: often pinned in the wrong city (a Coorg OYO sat in Kodigehalli)
                       r"\boyo\b|home ?stay", re.I)
PLACE_WORDS = re.compile(r"\b(nagar|layout|colony|road|cross|main|block|phase|stage)\b", re.I)


def only_a_place_name(name: str) -> bool:
    """"Ramamurthy Nagar": a street or area name filed as a shop."""
    return bool(PLACE_WORDS.search(name)) and len(PLACE_WORDS.sub(" ", name).split()) <= 1


FILL_SHOWN = 0.5  # --fill: Overture's confidence from which a shop is listed straight away; below, residents check it


def fill(merged: list[dict], area_file: Path, area_name: str, today: str, category: str) -> list[dict]:
    """Shops of one category the area file is missing. In OpenStreetMap, or Overture at least FILL_SHOWN sure: listed.
    Overture less sure (down to RESCUE_MIN_CONFIDENCE): marked "check" for residents. Company offices are left out."""
    data = json.loads(area_file.read_text(encoding="utf-8"))
    found = []
    for r in _missing(merged, data, category):
        osm = "osm" in r["src"]
        if NOT_A_SHOP.search(r["name"]) or FILL_SKIP.search(r["name"]) or only_a_place_name(r["name"]):
            continue
        if category == "home-hardware" and (NOT_A_HARDWARE_SHOP.search(r["name"]) or not (osm or HARDWARE_NAME.search(r["name"]))):
            continue
        if not osm and r["conf"] < RESCUE_MIN_CONFIDENCE:
            continue
        p = place(r, area_name)
        p.pop("confidence")
        if p["type"] == "lab" and re.match(r"dr\b", r["name"], re.I):
            p["type"] = "clinic"  # a doctor Overture files under "diagnostics"
        if not osm and (r["conf"] < FILL_SHOWN or r.get("guessed")):
            p["check"] = True  # residents confirm it first: Overture unsure, or the kind is only guessed from the name
        found.append(p)
    note = (f"{category} shops from OpenStreetMap (© OpenStreetMap contributors, ODbL) and Overture Maps Places "
            f"(CDLA-Permissive-2.0), added by scripts/area_import.py --fill {category}, {today}. Not visited by Mana Ooru; "
            f"positions are the map data's (≈30 m OSM, ≈50 m Overture). Places Overture is less than {int(FILL_SHOWN * 100)}% "
            "sure of are marked check: shown only after residents or an editor confirm them. Company offices are left out.")
    return _append(area_file, found, note)


def _append(area_file: Path, found: list[dict], note: str) -> list[dict]:
    if not found:
        return []
    raw = area_file.read_text(encoding="utf-8")
    data = json.loads(raw)
    data["notes"].append(note)
    for p in found:
        p["batch"] = len(data["notes"]) - 1
    if '\n    {"id"' in raw:  # one place per line (the hand-kept lists): keep that layout
        lines = raw.rstrip("\n").split("\n")
        end = max(i for i, l in enumerate(lines) if l.startswith('    {"id"'))
        notes_end = next(i for i, l in enumerate(lines) if l == "  ],")
        lines[notes_end - 1] += ","
        lines.insert(notes_end, "    " + json.dumps(note, ensure_ascii=False))
        end += 1
        lines[end] += ","
        lines[end + 1:end + 1] = ["    " + json.dumps(p, ensure_ascii=False, separators=(",", ":")) + ("," if i < len(found) - 1 else "")
                                  for i, p in enumerate(found)]
        out = "\n".join(lines) + ("\n" if raw.endswith("\n") else "")
    else:
        data["places"].extend(found)
        out = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    assert json.loads(out)["places"][-len(found):] == found
    area_file.write_text(out, encoding="utf-8")
    return found


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--area", required=True)
    ap.add_argument("--town", required=True)
    ap.add_argument("--name", required=True, help="the area's display name, also used as the locality fallback")
    ap.add_argument("--anchor", required=True, help="lat,lon of the area's anchor (bands are measured from it)")
    ap.add_argument("--anchor-name", default="")
    ap.add_argument("--radius", type=float, default=5.0, help="km")
    ap.add_argument("--osm", type=Path, required=True,
                    help="Overpass result cache (fetched when missing), or {\"node/1\": {lat, lon, tags}} from the OSM map API")
    ap.add_argument("--overture", type=Path, help="CSV from scripts/overture_fetch.py")
    ap.add_argument("--out", type=Path)
    ap.add_argument("--compare", type=Path)
    ap.add_argument("--rescue", type=Path, help="an existing area file: append the apartments it is missing, marked check")
    ap.add_argument("--fill", metavar="CATEGORY", help="with --into: append that category's shops the area file is missing")
    ap.add_argument("--into", type=Path, help="the area file --fill appends to")
    a = ap.parse_args()
    anchor = tuple(float(x) for x in a.anchor.split(","))
    radius_m = int(a.radius * 1000)
    if not a.osm.exists():
        a.osm.parent.mkdir(parents=True, exist_ok=True)
        a.osm.write_text(json.dumps(fetch(anchor[0], anchor[1], radius_m)), encoding="utf-8")
    raw = json.loads(a.osm.read_text(encoding="utf-8"))
    if isinstance(raw, dict):  # {"node/123": {"lat", "lon", tag: value…}}: tiles saved from the OSM map API
        raw = [{"type": k.split("/")[0], "id": int(k.split("/")[1]), "lat": v["lat"], "lon": v["lon"],
                "tags": {t: x for t, x in v.items() if t not in ("lat", "lon")}} for k, v in raw.items()]
    rows = from_osm(raw, anchor, radius_m)
    print(f"OpenStreetMap: {len(rows)} named places in our categories")
    if a.overture:
        ov = from_overture(a.overture, anchor, radius_m)
        print(f"Overture: {len(ov)} named places in our categories")
        rows += ov
    merged = merge(rows)
    good = [place(r, a.name) for r in merged if confidence(r)]
    review = [place(r, a.name) for r in merged if not confidence(r)]
    good.sort(key=lambda p: (p["band"], p["category"], p["name"]))
    both = sum(len(r["src"]) > 1 for r in merged)
    print(f"merged: {len(merged)} places ({both} in both sources); list {len(good)}, review {len(review)}")
    print("by category:", dict(Counter(p["category"] for p in good).most_common()))
    if a.rescue:
        found = rescue(merged, a.rescue, a.name, date.today().isoformat())
        print(f"rescue: {len(found)} apartments added to {a.rescue} for residents to check")
        for p in found:
            print(f"  {p['band']:>5} m  {p['name']}")
        return
    if a.fill:
        found = fill(merged, a.into, a.name, date.today().isoformat(), a.fill)
        print(f"fill: {len(found)} {a.fill} added to {a.into}, {sum(1 for p in found if p.get('check'))} marked check")
        for p in found:
            print(f"  {p['band']:>5} m  {'check ' if p.get('check') else 'listed'}  {p['type']:9} {p['name']}")
        return
    if a.compare:
        compare(good, json.loads(a.compare.read_text(encoding="utf-8")))
        return
    if not a.out:
        return
    data = {"area": a.area, "town": a.town,
            "anchor": {"name": a.anchor_name or a.name, "lat": anchor[0], "lon": anchor[1]},
            "about": f"{a.name}: places within {a.radius:g} km, imported from OpenStreetMap and Overture Maps Places by "
                     "scripts/area_import.py. Positions only; not visited or verified by Mana Ooru.",
            "notes": ["OpenStreetMap © OpenStreetMap contributors (ODbL).",
                      "Overture Maps Places (CDLA-Permissive-2.0; Apache-2.0 / CC0 for some records)."],
            "places": good}
    a.out.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    review_path = a.out.parent / "review" / a.out.name  # a subfolder, so the server doesn't load it as an area
    review_path.parent.mkdir(exist_ok=True)
    review_path.write_text(json.dumps(review, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {a.out} and {review_path}")


if __name__ == "__main__":
    main()
