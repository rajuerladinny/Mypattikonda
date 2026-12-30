"""The answers at the top of an area page: a hospital, medical shop, school, bank and grocery store close by,
and how far the railway station, bus station or metro is.

The lists behind these pages are broad: "hospitals" holds dental clinics and laboratories, "schools" holds coaching
centres and a study-abroad office, "banks" holds gold-loan shops. So a place is named here only when its own name says
what it is; otherwise the line is left out. (Many "Apollo Pharmacy <place>" pins
stand in another town than the one they name, so those are not used either.) Because of this it is "close by", never "the nearest". All distances are straight lines, and the page says so."""

from __future__ import annotations

import re
from functools import cache
from html import escape as e

from . import distances, locations, metro_map, metro_stations

_I = re.IGNORECASE
# category: (the name must say this, and must not say this)
RULES: dict[str, tuple[re.Pattern, re.Pattern]] = {
    "hospitals": (re.compile(r"\bhospitals?\b|nursing home|health cent(?:re|er)\b", _I),
                  re.compile(r"dental|dentist|\beyes?\b|vision|netra|skin|hair|physio|ayur|homoeo|homeo|unani|veterinary|\bvet\b|\bpets?\b|animal|"
                             r"fertility|ivf|cosmetic|diagnos|\blabs?\b|scan|opticals?|pharmac|canteen|parking|gate|equipment|supplier|"
                             r"hearing|psychiatr|de-?addiction|piles|laser|kidney|cancer|heart|ortho|consult|academy|college|cattle|poultry|\bzoo\b|blood|bus stop|naturopath|"
                             r"oncolog|\bbest\b|doctor in|\||chest|leprosy|\btb\b|cos den", _I)),
    "pharmacies": (re.compile(r"pharmacy\b|medicals\b|medical (?:store|shop|hall|and general)|chemist|druggist|drug house|medplus", _I),
                   re.compile(r"college|equipment|academy|clinic|hospital|lab\b|veterinary|\bvet\b|\bpets?\b|distribut|agenc|wholesale|herbal|ayur|limited|"
                              r"apollo pharmacy .+", _I)),
    "schools": (re.compile(r"\bschools?\b|vidyalaya|vidya ?niketan|vidya ?mandir|\bzphs\b|\bmpps\b", _I),
                re.compile(r"pre-?school|play ?school|kids|kinder|montessori|driving|music|dance|art\b|arts\b|abroad|consult|coaching|"
                           r"tuition|tutorial|yoga|swim|cricket|sports|language|design|fashion|beauty|cook|computer|aviation|business school|"
                           r"uniform|books?\b|hostel|bus\b|van\b|school of|ground|parking|canteen", _I)),
    "banks-atms": (re.compile(r"\bbank\b", _I),
                   re.compile(r"loans?\b|processing|blood|bank (?:colony|street|road)|coaching|insurance|customer service|\bcsp\b|mitra|"
                              r"regional office|zonal|training|employees|retired|food bank|eye bank", _I)),
    "kirana": (re.compile(r"super ?market|super ?mart|hyper ?market|provisions?|kirana|general stores?|grocer|d-?mart\b|reliance (?:fresh|smart)|"
                          r"ratnadeep|^more$", _I),
               re.compile(r"distribut|wholesale|agenc|fish|meat|chicken|furniture|electr|medical|sweets|bakery|cement|mobile", _I)),
}
ORDER = tuple(RULES)
# What each line is called, in English, Kannada and Telugu; the same words as frontend AreaAnswers.tsx.
KIND = {
    "hospitals": ("Hospital", "ಆಸ್ಪತ್ರೆ", "ఆసుపత్రి"), "pharmacies": ("Medical shop", "ಔಷಧ ಅಂಗಡಿ", "మందుల షాపు"),
    "schools": ("School", "ಶಾಲೆ", "బడి"), "banks-atms": ("Bank or ATM", "ಬ್ಯಾಂಕ್ ಅಥವಾ ಎಟಿಎಂ", "బ్యాంకు లేదా ఏటీఎం"),
    "kirana": ("Groceries", "ದಿನಸಿ", "కిరాణా"), "railway": ("Main railway station", "ಮುಖ್ಯ ರೈಲು ನಿಲ್ದಾಣ", "ప్రధాన రైల్వే స్టేషన్"),
    "bus": ("Main bus station", "ಮುಖ್ಯ ಬಸ್ ನಿಲ್ದಾಣ", "ప్రధాన బస్ స్టేషన్"), "metro": ("Metro", "ಮೆಟ್ರೋ", "మెట్రో"),
}
HEAD = ("Close to {area}", "{area} ಹತ್ತಿರದಲ್ಲೇ", "{area} దగ్గరలోనే")
NOTE = ("Straight-line distance from the middle of {area}; the road is longer. Check before you go.",
        "{area} ಮಧ್ಯದಿಂದ ನೇರ ದೂರ; ರಸ್ತೆ ದೂರ ಹೆಚ್ಚು. ಹೋಗುವ ಮುನ್ನ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
        "{area} మధ్య నుంచి నేరు దూరం; రోడ్డు దూరం ఎక్కువ. వెళ్లే ముందు కనుక్కోండి.")
MORE = (" More with distance and map.", " ಇನ್ನಷ್ಟು ಸ್ಥಳಗಳು, ದೂರ ಮತ್ತು ನಕ್ಷೆಯೊಂದಿಗೆ.", " ఇంకా చాలా, దూరం, మ్యాప్‌తో.")
UNITS = (("m", "km"), ("ಮೀ", "ಕಿಮೀ"), ("మీ.", "కి.మీ."))
TOWN_STATION = {"gooty": "gooty-junction-railway-station", "adoni": "adoni-railway-station", "guntakal": "guntakal-railway-station",
                "anantapur": "anantapur-railway-station", "kurnool": "kurnool-railway-station",
                "vijayawada": "vijayawada-railway-station", "visakhapatnam": "visakhapatnam-railway-station",
                "hyderabad": ("secunderabad-railway-station", "nampally-railway-station", "kacheguda-railway-station",
                              "lingampally-railway-station")}  # a city with several main ones: the nearest
BUS_STATION = {"vijayawada": "pandit-nehru-bus-station", "visakhapatnam": "dwaraka-bus-station"}
BUS_STATIONS = {"hyderabad": ("hyderabad", "jubilee-bus-station")}  # places of data/distances.json: the nearest
METRO_MAX_M = 5000  # further than this, the nearest metro station is no answer


def says_so(category: str, name: str) -> bool:
    """Does the place's own name say it is a hospital (school, bank …)?"""
    yes, no = RULES[category]
    return bool(yes.search(name)) and not no.search(name) and len(name) <= 60


# "Hospitals" in the maps holds hospitals, clinics, dentists, laboratories, single doctors and animal hospitals. The area
# lists show each on its own, by what the place's own name says, else by the map's kind.
CARE = ("hospital", "clinic", "dental", "lab", "doctor", "animal")
_HOSPITAL = re.compile(r"\bhospitals?\b|hospitals?$|nursing home", _I)
_NO_WARD = re.compile(r"canteen|parking|\bgate\b|equipment|supplier|bus stop|college|academy", _I)
_DENTAL = re.compile(r"\bdent(?:al|ist|ists|istry)\b|\boral\b|orthodont|\btooth\b|\bteeth\b", _I)
_ANIMAL = re.compile(r"veterinary|\bvet\b|\bpets?\b|\banimals?\b|poultry|cattle", _I)
_LAB = re.compile(r"diagnos|\blabs?\b|laborator|\bscans?\b|imaging|patholog", _I)
_DOCTOR = re.compile(r"^dr\b", _I)
_PRACTICE = re.compile(r"clinic|cent(?:re|er)\b|\bcare\b", _I)
_PHARMACY = re.compile(r"\bpharmacy\b", _I)


def kind(category: str, type_: str, name: str) -> str:
    """The group a place is shown in: one of CARE for hospitals, else the map's own kind."""
    if category != "hospitals":
        return type_
    if _ANIMAL.search(name):
        return "animal"
    if type_ == "dental" or _DENTAL.search(name):
        return "dental"
    if _HOSPITAL.search(name) and not _NO_WARD.search(name):
        return "hospital"
    if _DOCTOR.search(name) and not _PRACTICE.search(name) and not _LAB.search(name):
        return "doctor"
    return "lab" if type_ == "lab" or _LAB.search(name) else "clinic"


def misfiled(category: str, name: str) -> bool:
    """A medical shop the map files under hospitals ("Apollo Pharmacy"): not shown among them."""
    return category == "hospitals" and bool(_PHARMACY.search(name)) and not (_HOSPITAL.search(name) or _PRACTICE.search(name))


def named(near: dict[str, list[tuple]]) -> list[tuple]:
    """For each everyday kind, the first place whose own name says what it is. ``near`` holds each category's
    (…, …, place) rows, nearest first (area_places)."""
    return [t for c in ORDER if (t := next((t for t in near.get(c, ()) if says_so(c, t[2].name)), None))]


_BUS_STATION = re.compile(r"\bbus (?:station|stand|complex)\b|\brtc complex\b", _I)


MAIN_M = 400  # the map's pin and the measured point of the same bus stand


def is_bus_station(place) -> bool:
    return place.type == "stand" and bool(_BUS_STATION.search(place.name))


def bus_station(stops: list[tuple], main: dict | None = None) -> tuple | None:
    """The town's main bus stand where it is known (``main``, distances.town_place), else the nearest bus station; never
    a single roadside stop."""
    from .area_places import _metres

    stands = [t for t in stops if is_bus_station(t[2])]
    if main:
        at = [(m, t) for t in stands if (m := _metres(*main["point"], t[3], t[4])) <= MAIN_M]
        if at:
            return min(at, key=lambda x: x[0])[1]
    return next(iter(stands), None)


@cache
def _metro(town: str) -> list:
    if data := metro_map.of(town):
        return [(s["name"], s["name_local"], s["lat"], s["lon"]) for s in data["stations"]]
    if town != "bengaluru":
        return []
    return [(s["name"], s["name_local"], s["lat"], s["lon"], s["slug"]) for s in metro_stations.data()["stations"]]


@cache
def _bus(town: str) -> dict | None:
    from .town_landmarks import LANDMARKS

    slug = BUS_STATION.get(town)
    return next((x for x in LANDMARKS.get(town, ()) if x.get("slug") == slug), None) if slug else None


def travel(lat: float, lon: float) -> list[dict]:
    """The town's railway station and main bus station, or the nearest metro station, in a straight line."""
    from .area_places import _metres

    town, out = locations.here().slug, []
    if stations := _metro(town):
        name, local, a, b, *page = min(stations, key=lambda s: _metres(lat, lon, s[2], s[3]))
        if (d := _metres(lat, lon, a, b)) <= METRO_MAX_M:
            out.append({"kind": "metro", "name": name, "name_local": local, "dist": int(d), **({"slug": page[0]} if page else {})})

    def nearest(kind: str, keys: tuple[str, ...], words: str) -> None:
        p = min(map(distances.place, keys), key=lambda x: _metres(lat, lon, *x["point"]))
        out.append({"kind": kind, "name": p[words][0], "name_local": p[words][1], "dist": int(_metres(lat, lon, *p["point"])),
                    **({"several": True} if len(keys) > 1 else {})})  # the page then says which one it is

    if keys := TOWN_STATION.get(town):
        nearest("railway", (keys,) if isinstance(keys, str) else keys, "name")
    if keys := BUS_STATIONS.get(town):
        nearest("bus", keys, "from")
    if b := _bus(town):
        out.append({"kind": "bus", "name": b["name_en"], "name_local": b["name_te"], "dist": int(_metres(lat, lon, b["latitude"], b["longitude"]))})
    return out


def _n(lang: str) -> int:
    return {"kn": 1, "te": 2}.get(lang, 0)


def dist(m: int, lang: str = "en") -> str:
    """"350 m", "1.2 km": the same rounding as the page itself."""
    metre, km = UNITS[_n(lang)]
    return f"{m // 50 * 50 or 50} {metre}" if m < 1000 else f"{m / 1000:.1f} {km}"


def sentence(area: str, answers: list[dict], lang: str, room: int = 125) -> str | None:
    """The page's description: as many of the names as search results have room for. None with fewer than two."""
    text, n = HEAD[_n(lang)].format(area=area) + ":", 0
    for p in answers:
        longer = text + (", " if n else " ") + f"{p['name']} ({dist(p['dist'], lang)})"
        if len(longer) > room:
            break
        text, n = longer, n + 1
    return text + "." + MORE[_n(lang)] if n > 1 else None


def listing(lead: str, places: list[dict], end: str, lang: str = "en", room: int = 145) -> tuple[str, int]:
    """A list page's description, "Schools near X, nearest first: A (50 m), B (300 m) and more.", and how many it names."""
    text, n = lead, 0
    for p in places[:3]:
        longer = text + (", " if n else ": ") + f"{p['name']} ({dist(p['dist'], lang)})"
        if len(longer) > room:
            break
        text, n = longer, n + 1
    return text + end, n


COUNTED = {  # {n} places, then the closest by name
    "en": ("{n} {what} within {km} km of {area}. Close by", ". Map, distance and route."),
    "kn": ("{area} ಇಂದ {km} ಕಿಮೀ ಒಳಗೆ {n} {what}. ಹತ್ತಿರದಲ್ಲಿ", ". ನಕ್ಷೆ, ದೂರ ಮತ್ತು ದಾರಿ."),
    "te": ("{area} నుంచి {km} కి.మీ. లోపు {n} {what}. దగ్గర్లో", ". మ్యాప్, దూరం, దారి."),
}


def counted(what: str, area: str, km: int, total: int, places: list[dict], lang: str = "en") -> str | None:
    """"118 pharmacies within 3 km of X. Close by: A (250 m), B (300 m). Map, distance and route." None without a name."""
    lead, end = COUNTED[lang]
    if lang == "en":
        what = what[:1].lower() + what[1:]
    text, n = listing(lead.format(n=total, what=what, km=km, area=area), places, end, lang, room=130)
    return text if n else None


def block(area: str, answers: list[dict], rides: list[dict], lang: str, link, station=None) -> str:
    """The same card as text, for search engines. ``link(category, words)`` makes the link to a category's page,
    ``station(slug, words)`` the one to a metro station's."""
    def ride(r: dict) -> str:
        words = (r["name_local"] if n else None) or r["name"]
        return station(r["slug"], words) if station and r.get("slug") else e(words)

    if not answers and not rides:
        return ""
    n = _n(lang)
    rows = [f"<li>{link(p['category'], KIND[p['category']][n])}: {e(p['name'])} · ≈ {dist(p['dist'], lang)}</li>" for p in answers]
    rows += [f"<li>{e(KIND[r['kind']][n])}: {ride(r)} · ≈ {dist(r['dist'], lang)}</li>" for r in rides]
    return f"<section><h2>{e(HEAD[n].format(area=area))}</h2><ul>{''.join(rows)}</ul><p>{e(NOTE[n].format(area=area))}</p></section>"
