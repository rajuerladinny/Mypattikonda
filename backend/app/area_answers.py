"""The answers at the top of an area page: a hospital, medical shop, school, bank and grocery store close by,
and how far the railway station, bus station or metro is.

The lists behind these pages are broad: "hospitals" holds dental clinics and laboratories, "schools" holds coaching
centres and a study-abroad office, "banks" holds gold-loan shops. So a place is named here only when its own name says
what it is; otherwise the line is left out. (Many "Apollo Pharmacy <place>" pins
stand in another town than the one they name, so those are not used either.) Because of this it is "close by", never "the nearest". All distances are straight lines, and the page says so."""

from __future__ import annotations

import json
import re
from functools import cache
from pathlib import Path

from . import distances, locations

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
TOWN_STATION = {"gooty": "gooty-junction-railway-station", "adoni": "adoni-railway-station", "guntakal": "guntakal-railway-station",
                "anantapur": "anantapur-railway-station", "kurnool": "kurnool-railway-station",
                "vijayawada": "vijayawada-railway-station", "visakhapatnam": "visakhapatnam-railway-station"}
BUS_STATION = {"vijayawada": "pandit-nehru-bus-station", "visakhapatnam": "dwaraka-bus-station"}
METRO_MAX_M = 5000  # further than this, the nearest metro station is no answer


def says_so(category: str, name: str) -> bool:
    """Does the place's own name say it is a hospital (school, bank …)?"""
    yes, no = RULES[category]
    return bool(yes.search(name)) and not no.search(name) and len(name) <= 60


@cache
def _metro() -> list:
    return json.loads((Path(__file__).resolve().parents[2] / "data" / "metro-stations.json").read_text(encoding="utf-8"))["stations"]


@cache
def _bus(town: str) -> dict | None:
    from .town_landmarks import LANDMARKS

    slug = BUS_STATION.get(town)
    return next((x for x in LANDMARKS.get(town, ()) if x.get("slug") == slug), None) if slug else None


def travel(lat: float, lon: float) -> list[dict]:
    """The town's railway station and main bus station, or Bengaluru's nearest metro station, in a straight line."""
    from .area_places import _metres

    town, out = locations.here().slug, []
    if town == "bengaluru":
        name, kn, a, b = min(_metro(), key=lambda s: _metres(lat, lon, s[2], s[3]))
        if (d := _metres(lat, lon, a, b)) <= METRO_MAX_M:
            out.append({"kind": "metro", "name": name, "name_local": kn, "dist": int(d)})
    if key := TOWN_STATION.get(town):
        p = distances.place(key)
        out.append({"kind": "railway", "name": p["name"][0], "name_local": p["name"][1], "dist": int(_metres(lat, lon, *p["point"]))})
    if b := _bus(town):
        out.append({"kind": "bus", "name": b["name_en"], "name_local": b["name_te"], "dist": int(_metres(lat, lon, b["latitude"], b["longitude"]))})
    return out
