"""Petrol bunks, post offices, police stations and cinemas for a town's place list, from the same open map data.

    python scripts/town_civic.py kurnool --osm cache/kurnool-osm.json --overture cache/kurnool-overture.csv

rewrites these four categories in data/places/city/<town>.json.gz and nothing else. scripts/city_import.py calls rows()
for the towns in town_tidy.TOWNS each time a list is rebuilt. scripts/area_import.py has no such categories because
Overture's own are too loose here (a paint shop is a "gas_station", a function hall a "movie_theater"), so:

* A place counts only when its own name says what it is. Offices, quarters and camps of the police are not stations; a
  courier is not a post office. A petrol bunk or cinema someone mapped in OpenStreetMap counts under any name.
* Overture places need the same 50% confidence as the rest of the list (area_import.FILL_SHOWN).
* The same place entered twice is kept once (same()), OpenStreetMap's entry first, then the surest one.

No name is changed and nothing comes from Google Maps. Nobody has visited these places: a cinema may have closed.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import area_import as ai  # noqa: E402

CATEGORIES = {"petrol-bunks": "petrol", "post-offices": "post", "police": "police", "cinemas": "cinema"}
AMENITY = {"fuel": "petrol-bunks", "post_office": "post-offices", "police": "police", "cinema": "cinemas"}

BRANDS = (("hp", r"hindustan pet|\bhpc?l?\b"), ("indianoil", r"indian? ?oil|\biocl?\b"), ("bharat", r"bharat pet|\bbpcl\b|\bbcpl\b"),
          ("reliance", r"reliance"), ("nayara", r"nayara|essar"), ("shell", r"\bshell\b"), ("cng", r"\bcng\b|ag&p"))
PETROL = re.compile("|".join(rx for _b, rx in BRANDS) + r"|petrol|filling|\bfuels?\b|\bbunk\b", re.I)
POST = re.compile(r"\bpost ?office\b|\bindia post\b", re.I)
POLICE = re.compile(r"police (station|outpost)|town (police|ps\b)|traffic police", re.I)
NOT_A_STATION = re.compile(r"special police|quarters|training|head ?quarters|receiving", re.I)  # SPF guards factories
CINEMA = re.compile(r"theat(re|er)|talkies|takies|cinema|\bcine\b|cinemax|movie land|\b70 ?mm\b|\bdts\b|^v meg", re.I)
NOT_A_CINEMA = re.compile(r"open air|function hall|\broad\b", re.I)
OVERTURE = {"gas_station": ("petrol-bunks", PETROL, None), "movie_theater": ("cinemas", CINEMA, NOT_A_CINEMA),
            "theatre_venue": ("cinemas", CINEMA, NOT_A_CINEMA), "music_venue": ("cinemas", CINEMA, NOT_A_CINEMA)}


def category(source: str, name: str) -> str | None:
    """The category of an Overture place, or None. Police stations and post offices are known by name: Overture files
    them under government offices and couriers too."""
    if source in OVERTURE:
        cat, says, no = OVERTURE[source]
        return cat if says.search(name) and not (no and no.search(name)) else None
    if POST.search(name):
        return "post-offices"
    return "police" if source in ("police_station", "government_office") and is_station(name) else None


def is_station(name: str) -> bool:
    return bool(POLICE.search(name)) and not NOT_A_STATION.search(name)


def brand(name: str) -> str | None:
    return next((b for b, rx in BRANDS if re.search(rx, name, re.I)), None)


def number(name: str) -> int | None:
    """Which town station: "II Town", "Two Town", "2 town", "4th Town"."""
    words = {"i": 1, "one": 1, "ii": 2, "two": 2, "iii": 3, "three": 3, "iv": 4, "four": 4}
    m = re.search(r"\b(iv|i{1,3}|one|two|three|four|\d)(?:st|nd|rd|th)?[ -]town\b|\b(one|two|three|four)-?town\b", name, re.I)
    if not m:
        return None
    word = (m[1] or m[2]).lower()
    return int(word) if word.isdigit() else words[word]


PLAIN = re.compile(r"theatre|theater|theaters|talkies|takies|cinemas?|cine|complex|sri|dts|ac|the|v|uv|mega|megha|celluloids|4k|70mm", re.I)


def own_words(name: str, town: str) -> set[str]:
    """What tells one cinema from another: "V Mega Dwaraka Complex" is {"dwarka"}."""
    return {w.replace("dwaraka", "dwarka") for w in re.findall(r"\w+", name.lower()) if not PLAIN.fullmatch(w) and w != town}


def same(a: dict, b: dict, town: str = "") -> bool:
    """Whether two entries of one category are the same place."""
    m, x, y = ai.metres((a["lat"], a["lon"]), (b["lat"], b["lon"])), a["name"], b["name"]
    if a["category"] == "petrol-bunks":  # bunks of two companies often face each other
        return m <= (150 if a["brand"] and a["brand"] == b["brand"] else 60 if a["brand"] == b["brand"] else 0)
    if a["category"] == "police":
        p, q = number(x), number(y)
        if p and q:
            return p == q and m <= 500
        apart = re.compile(r"traffic|crime", re.I)  # these share a building with a town station
        return m <= 60 and bool(apart.search(x)) == bool(apart.search(y))
    if a["category"] == "cinemas":  # twin theatres (Gowri and Ganga) are 12 m apart
        return m <= 10 or (m <= 600 and bool(own_words(x, town) & own_words(y, town)))
    return m <= 100 and ai.same_name(ai.norm(x), ai.norm(y))


def once(found: list[dict], town: str = "") -> list[dict]:
    """Each place once. Names chain ("V Mega" stands at "Anand Cine Complex", which is entered twice), so entries are
    grouped first and the best of each group is kept."""
    # A bunk without its company's name is the one beside it, if any; it never joins two of different companies.
    named = [r for r in found if r["category"] != "petrol-bunks" or r["brand"]]
    found = named + [r for r in found if r not in named and not any(ai.metres((r["lat"], r["lon"]), (o["lat"], o["lon"])) <= 60 for o in named)]
    groups: list[list[dict]] = []
    for r in found:
        hit = [g for g in groups if any(same(r, o, town) for o in g)]
        groups = [g for g in groups if g not in hit] + [[r, *(o for g in hit for o in g)]]

    def best(r: dict) -> tuple:  # the BIG Cinemas chain ended in 2014: the hall's other name is the one in use
        return ("osm" not in r["src"], "big cinemas" in r["name"].lower(), -r["conf"], r["id"])
    return [min(g, key=best) for g in groups]


def rows(elements: list[dict], overture: Path, anchor, radius_m: int, town: str = "") -> list[dict]:
    """The places of the four categories, in the shape of area_import.from_osm()."""
    found = []

    def add(ref, name, cat, lat, lon, src, conf, locality="", company=""):
        by = brand(name) or brand(company) if cat == "petrol-bunks" else None
        kind = "cng" if by == "cng" else CATEGORIES[cat]
        d = ai.metres(anchor, (lat, lon))
        if ai.norm(name) and d <= radius_m:
            found.append({"id": ref, "name": name, "category": cat, "type": kind, "lat": lat, "lon": lon, "dist": d,
                          "locality": locality, "src": {src}, "conf": conf, "brand": by})

    for el in elements:
        tags = el.get("tags") or {}
        cat, name = AMENITY.get(tags.get("amenity", "")), (tags.get("name:en") or tags.get("name") or "").strip()
        if not cat or (cat == "police" and not is_station(name)) or (cat == "post-offices" and not re.search(r"\bpost\b", name, re.I)):
            continue
        at = el if "lat" in el else el["center"]
        add(f"osm-{el['type']}-{el['id']}", name, cat, at["lat"], at["lon"], "osm", 1.0,
            (tags.get("addr:street") or tags.get("addr:suburb") or tags.get("addr:place") or "").strip(),
            f"{tags.get('brand', '')} {tags.get('operator', '')}")
    with overture.open(newline="", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            name, conf = (r["name"] or "").strip(), float(r["confidence"] or 0)
            cat = category(r["category"] or "", name) if conf >= ai.FILL_SHOWN else None
            if cat:
                add("ovt-" + r["id"][:24], name, cat, float(r["lat"]), float(r["lon"]), "overture", conf)
    return [r for cat in CATEGORIES for r in once([f for f in found if f["category"] == cat], town)]


def main() -> None:
    import city_import as ci

    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("town")
    ap.add_argument("--osm", type=Path, required=True)
    ap.add_argument("--overture", type=Path, required=True)
    ap.add_argument("--localities", type=Path)
    a = ap.parse_args()
    path = ROOT / "data" / "places" / "city" / f"{a.town}.json.gz"
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        data = json.load(fh)
    elements = json.loads(a.osm.read_text(encoding="utf-8"))
    elements = elements.get("elements", []) if isinstance(elements, dict) else elements
    anchor = (data["anchor"]["lat"], data["anchor"]["lon"])
    found = rows(elements, a.overture, anchor, int(data["radius_km"] * 1000 * math.sqrt(2)), a.town)
    new = ci.placed(found, ci.localities(elements, a.localities, data["lang"]), data["anchor"]["name"])
    data["places"] = sorted([p for p in data["places"] if p["category"] not in CATEGORIES] + new,
                            key=lambda p: (p["band"], p["category"], p["name"]))
    for p in new:
        print(f"{a.town} {p['category']:13} {p['type']:7} {p['pos']:8} {p['name']} — {p['area']}")
    with gzip.open(path, "wt", encoding="utf-8", compresslevel=9) as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
