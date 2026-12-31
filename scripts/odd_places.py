"""Places that look wrong in a town's list, for a person to check. It changes nothing.

    python scripts/odd_places.py bengaluru hyderabad …        # prints: town, why, id, name, where it is pinned
    python scripts/odd_places.py --csv odd.csv                 # every town, as a table

Two kinds of mistake that the maps make, looked for in every town by the same rules:

* **kind**: a company, factory or milk booth filed as a restaurant, a hospital, a grocery shop … Its name says one of the
  words in OTHER and none of the words that the category's own places use.
* **place**: a branch whose name ends with one area ("… - HSR Layout, 27th Main") pinned in another, FAR_M or more from
  every area of that name in the town. The pin or the name is wrong; which one, only a person can say.

What is agreed to be wrong goes into data/places/city/left-out.json with its reason; town_tidy.py then leaves it out, also
after the monthly refresh.
"""

from __future__ import annotations

import csv
import gzip
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

try:
    from town_tidy import TOWNS, left_out, metres
except ImportError:  # imported as scripts.odd_places
    from scripts.town_tidy import TOWNS, left_out, metres

CITY = Path(__file__).resolve().parents[1] / "data" / "places" / "city"
ALL = ("bengaluru", *TOWNS)
FAR_M = 6000
_I = re.I

FIRM = r"\b(?:pvt|private|p) ?\.? ?(?:ltd|limited)\b|\bltd\b|\bllp\b|\bindustr(?:y|ies)\b|\bmanufactur|\bdistribut(?:or|er)s?\b|\bexports?\b|\btechnolog(?:y|ies)\b|\bsoftware\b|\bsolutions\b|\bconsultan|\bengineer(?:s|ing)\b"
FOOD = (r"restaurant|resto|hotel|cafe|café|coffee|kitchen|food|biriyani|biryani|bir[iy]+ani|tiffin|mess\b|dhaba|bhavan|bhawan|darshini|sagar|"
        r"bar\b|pub\b|brew|grill|pizza|burger|chicken|bak(?:e|ery)|sweets|juice|tea\b|chai|canteen|cater|eat|dine|dining|dosa|idl[iy]|"
        r"shake|ganache|paratha|confection|cream|udupi|upah|veg\b|bistro|barbe|bbq|momo|chinese|tandoor|ice ?cream|kfc|mcdonald|domino|subway|swiggy|cloud")
# For each category: what a wrong entry says, and what a right one says (then it is not reported).
OTHER = {
    "restaurants": (re.compile(FIRM + r"|\bmilk (?:products|parlou?r|booth|dairy)\b|\bdairy\b|\bfloor|\bhardware\b|\btextile|\bgarment|\bchemicals?\b|\breal estate\b|\bproperties\b|\bconstruction", _I),
                    re.compile(FOOD, _I)),
    "hospitals": (re.compile(FIRM + r"|\binsurance\b|\bsurgicals?\b|\bequipments?\b|\bparking\b|\bcanteen\b", _I),
                  re.compile(r"hospital|clinic|health|care\b|dental|diagnos|labs?\b|laborator|surgical cent|nursing|medical cent|physio|eye|doctor|\bdr\b", _I)),
    "pharmacies": (re.compile(r"\bpharma(?:ceuticals?|chem)\b|\bdistribut|\bagenc(?:y|ies)\b|\bmanufactur|\blaborator(?:y|ies)\b", _I),
                   re.compile(r"pharmacy|medicals\b|medical (?:store|shop|hall)|chemist|druggist|medplus", _I)),
    "salons": (re.compile(FIRM, _I), re.compile(r"salon|saloon|parlou?r|barber|spa\b|hair|beaut|unisex|makeover|studio", _I)),
    "gyms-yoga": (re.compile(FIRM, _I), re.compile(r"gym|fitness|yoga|\bfit\b|cross ?fit|cult|zumba|pilates|workout|studio", _I)),
    "bakeries": (re.compile(FIRM, _I), re.compile(r"bak(?:e|ery|ers)|cake|sweet|bread|pastr|dessert|confection|iyengar", _I)),
    "kirana": (re.compile(FIRM, _I), re.compile(r"super|mart|market|provision|kirana|store|grocer|fresh|bazaa?r|traders?|retail", _I)),
    "schools": (re.compile(FIRM + r"|\bdriving\b|\bschool bus\b", _I), re.compile(r"vidya|high school|public school|primary|convent|international school", _I)),
}
# Area names that are also ordinary words, dishes or people's names, so they do not say where a branch is.
SKIP = re.compile(r"^(?:.{1,4}|\d.*|.*\b(?:block|phase|stage|main|cross|sector|extension)|market|colony|garden|town|temple|lake|palace|central|station|new town|old town|city|"
                  r"bengaluru|bangalore|hyderabad|secunderabad|gurugram|gurgaon|vijayawada|visakhapatnam|vizag|india)$", _I)
SPLIT = re.compile(r"\s[-–|@]\s|\s*,\s*|\s*\(|\bat\b", _I)
CHAINS = {"banks-atms", "restaurants", "pharmacies", "hospitals", "salons", "gyms-yoga", "bakeries", "kirana", "schools", "tuition-preschools"}


ELSEWHERE = re.compile(r"\b(?:hosur|mysuru|mysore|tumkur|chennai|coimbatore|noida|delhi|warangal|nellore|tirupati)$", _I)


def words(text: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", text.lower()))


def says_other(category: str, name: str) -> bool:
    """Does the name say it is some other kind of place than its category?"""
    if category not in OTHER:
        return False
    other, own = OTHER[category]
    return bool(other.search(name)) and not own.search(name)


def says_road(name: str) -> bool:
    return bool(re.search(r"\b(?:road|rd|highway|main|old|new|ayurved\w*|sandal\w*|royal)\b", name, _I))


def branch_of(name: str, areas: dict[str, list[dict]]) -> str | None:
    """The area a branch's name gives after a dash, comma, bracket or "at" ("Bank of Baroda - HSR Layout")."""
    for part in SPLIT.split(name)[1:]:
        said = words(part or "")
        if said in areas:
            return said
    return None


def odd(places: list[dict], localities: list[dict]) -> list[tuple[dict, str, str]]:
    """(place, "kind" or "place", what is wrong)."""
    areas: dict[str, list[dict]] = defaultdict(list)
    for a in localities:
        if not SKIP.match(a["name"]):
            areas[words(a["name"])].append(a)
    out = []
    for p in places:
        name, pinned = " ".join(p["name"].split()), words(p.get("area") or "").replace(" ", "")
        if says_other(p["category"], name):
            out.append((p, "kind", f"does not look like {p['category']}"))
        elif p["category"] in CHAINS and (said := branch_of(name, areas)):
            if pinned and (said.replace(" ", "") in pinned or pinned in words(name).replace(" ", "")):
                continue  # another area of the same name, and the place is in that one
            far = min(metres(p, a) for a in areas[said])
            if far >= FAR_M:
                out.append((p, "place", f"named after {areas[said][0]['name']}, pinned {far / 1000:.0f} km away"))
        elif p["category"] in CHAINS and (m := ELSEWHERE.search(name)) and not says_road(name):
            out.append((p, "place", f"named after {m[0].title()}, another town"))
    return out


def load(town: str) -> dict:
    with gzip.open(CITY / f"{town}.json.gz", "rt", encoding="utf-8") as fh:
        return json.load(fh)


def main() -> None:
    args = sys.argv[1:]
    table = None
    if args[:1] == ["--csv"]:
        table, args = args[1], args[2:]
    rows = []
    for town in args or ALL:
        data = load(town)
        gone = {*data.get("hidden", ()), *data.get("same", {}), *left_out(town)}
        rows += [(town, why, p["category"], p["name"], p.get("area") or "", what, p["id"], p["lat"], p["lon"])
                 for p, why, what in odd([p for p in data["places"] if p["id"] not in gone], data["localities"])]
    head = ("town", "mistake", "list", "name", "pinned in", "what", "id", "lat", "lon")
    if table:
        with open(table, "w", newline="", encoding="utf-8-sig") as fh:
            csv.writer(fh).writerows([head, *rows])
    else:
        for r in rows:
            print(*r[:7], sep="\t")
    print(f"{len(rows)} to check", file=sys.stderr)


if __name__ == "__main__":
    main()
