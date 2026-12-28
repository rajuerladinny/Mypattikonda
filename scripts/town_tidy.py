"""Tidy a town's place list: places of worship, stops, and pins that are not a place in this town.

    python scripts/town_tidy.py kurnool adoni …     # rewrites data/places/city/<town>.json.gz

scripts/city_import.py does the same for the towns in TOWNS each time a list is rebuilt. Nothing is added, moved or
renamed:

* Left out anywhere, when the town is given: names that say nothing (VAGUE; places of worship may be nameless), banks
  that were merged into others (GONE_BANK), firms that come to your home and have no shop there (AT_HOME), and the
  entries looked at by hand in data/places/city/left-out.json, each with its reason (another town's branch, a class
  page). Also left out, in CITIES: places pinned to one exact spot that SPOT_MANY or more unrelated places share (the middle of an
  area, used when the map had no position), and a hospital's own doctors listed one by one. The six small towns were built before this, so theirs change at their next monthly refresh.

In the two categories places of worship and stops:

* The kind follows the name: Overture files many temples and dargahs as churches.
* Left out: entries that are not a place of worship or a stop by their own name (a pooja shop, a school, "Platform 1",
  a bus depot, a metro station still being built), or that Overture calls one while the name does not ("Ambedkar Nagar").
* Railway stations come from OpenStreetMap only. Overture repeats them a few hundred metres off, or puts them in the
  wrong place.
* The same place entered twice under one name within SAME_M is kept once, OpenStreetMap's entry first.
"""

from __future__ import annotations

import gzip
import json
import math
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOWNS = ("pattikonda", "adoni", "guntakal", "gooty", "kurnool", "anantapur", "vijayawada", "visakhapatnam", "hyderabad",
         "gurugram")
SAME_M = 500
CITIES = ("hyderabad", "gurugram")  # crowded() is for a list this big: in a small town the middle of the area is near enough

# Overture lists the areas these firms serve as if each were a shop.
AT_HOME = re.compile(r"^urban company\b|^asian paints beautiful homes painting service$|\bcuemath$", re.I)
# A name that says only what kind of place it is. ("Ration shop" and "Government school" stay: people look for those.)
VAGUE = re.compile(r"(temple|church|masjid|mosque|shop|(general|kirana|medical|tea|fancy|provision|cloth|mobile) (shop|store|stores)|"
                   r"tea|gym|bakery|hotel|restaurant|cafe|fast food|tiffins?|mess|guest house|homes & villas|hospital|clinic|school|college|"
                   r"abandoned building|park|ground|playground|bank|atm|salon|super ?market|apartments?|bus stop|\w)", re.I)
# Banks merged into others between 2015 and 2020; the map still shows some old signs.
GONE_BANK = re.compile(r"^(andhra|syndicate|corporation|allahabad|vijaya|dena|ing vysya|lakshmi vilas) bank\b|^oriental bank of commerce|"
                       r"^united bank of india|^centurion bank|^(sbh|lvb|ing)( atm)?$|^state bank of (hyderabad|mysore|travancore)", re.I)

# One exact spot (about a metre) shared by this many places of this many kinds is an area's centre, not where they are.
SPOT_MANY, SPOT_KINDS = 6, 4
DOCTOR = re.compile(r"^dr\b|\bdr\.? ?[a-z]|\b(physician|physiotherapist|diabetologist) - ", re.I)
DOCTORS_MANY = 3  # this many doctors within about ten metres: a hospital's staff, and the hospital is listed itself

# Police stations and post offices in CITIES: the words that only say what it is or name the city, and how far apart two
# entries of one of them can be on the map.
CIVIC = ("police", "post-offices")
CIVIC_WORDS = re.compile(r"\b(police|station|ps|post|office|branch|sub|india|hyderabad|gurugram|gurgaon|city|telangana|haryana|state|new|the|cyb)\b|[^a-z]", re.I)
CIVIC_M = 2500

DARGAH = re.compile(r"darg[ah]*h?\b|dharga|astana-e", re.I)
MOSQUE = re.compile(r"masjid|masjeed|masid\b|mosque|eidgah|madarasa", re.I)
CHURCH = re.compile(r"church|cathedr|christ|gospel|baptist|jesus|yesu\b|jehovah|prayer h|prarthana|prardhana|bible|csi\b|parish|"
                    r"ministries|fellowship|shepherd|philadelphia|hosanna|\bipc\b|worship cent|house of worship|salvation army|matha shrine|"
                    r"thambi shrine|క్రీస్తు", re.I)
TEMPLE = re.compile(r"temple|devalay|devasthan|alayam|swam[iy]|swmay|gudi\b|anjan|mandir|\bmath\b|\bmutt\b|brindavan|ashram|peetham|peetam|"
                    r"\bsiva\b|\bshiva\b|\bjain\b|\bdevi\b|ఆలయం|ఆశ్రమం|దేవస్థాన|దేవాలయ|పీఠం", re.I)
NOT_WORSHIP = re.compile(r"samagri|vidya mandir|samarakshana|\bsteps\b|utsava samithi", re.I)
# Overture's guess counts only when the name says so too: it files "Ambedkar Nagar" and "Ananthapuram" as temples.
SAYS_SO = re.compile("|".join(x.pattern for x in (DARGAH, MOSQUE, CHURCH, TEMPLE)) + r"|\bsri\b|\bsree\b|\blord\b|eswar|hazrat", re.I)
NOT_A_STOP = re.compile(r"^platform\b|\bdepot\b|^auto stand$|loco pilot|\(u/c\)|under construction", re.I)
STAND = re.compile(r"bus (station|stand)", re.I)


def worship_type(name: str, kind: str) -> str:
    """The kind of place of worship its name says, else the one the map gives."""
    for pattern, says in ((DARGAH, "dargah"), (MOSQUE, "mosque"), (CHURCH, "church"), (TEMPLE, "temple")):
        if pattern.search(name):
            return says
    return kind


COMMON = re.compile(r"\b(the|sri|shri|sree|shree|lord|temple|devalayam|devasthanam|alayam|swamy|swami|masjid|masjeed|mosque|church)\b", re.I)


def plain(name: str) -> str:
    return "".join(c for c in COMMON.sub(" ", unicodedata.normalize("NFKC", name).casefold()) if c.isalnum())


def metres(a: dict, b: dict) -> float:
    x = math.radians(b["lon"] - a["lon"]) * math.cos(math.radians(a["lat"]))
    return 6371000 * math.hypot(x, math.radians(b["lat"] - a["lat"]))


def left_out(town: str) -> dict[str, str]:
    """The entries of a town looked at by hand and left out: {id: "name: reason"}."""
    return json.loads((ROOT / "data" / "places" / "city" / "left-out.json").read_text(encoding="utf-8")).get(town, {})


def right_names(places: list[dict], town: str) -> list[dict]:
    """The places with the names and kinds from data/places/city/right-names.json, where the map still has the old name."""
    now = json.loads((ROOT / "data" / "places" / "city" / "right-names.json").read_text(encoding="utf-8")).get(town, {})
    return [{**p, **{k: v for k, v in now[p["id"]].items() if k in ("name", "category", "type")}}
            if p["id"] in now and p["name"] == now[p["id"]]["was"] else p for p in places]


def why_not(p: dict, by_hand: dict[str, str]) -> str:
    """Why an entry is left out in every town, or ""."""
    name, cat = p["name"].strip(), p["category"]
    if p["id"] in by_hand:
        return f"looked at by hand: {by_hand[p['id']]}"
    if cat == "banks-atms" and GONE_BANK.search(name):
        return f"a bank that is no more: {name}"
    if cat != "places-of-worship" and VAGUE.fullmatch(name):
        return f"a name that says nothing: {name}"
    return ""


def basics(places: list[dict], town: str) -> tuple[list[dict], list[str]]:
    """Only what every town leaves out, for a city that tidy() is not made for (Bengaluru)."""
    by_hand = left_out(town)
    why = {p["id"]: w for p in places if (w := why_not(p, by_hand))}
    return [p for p in places if p["id"] not in why], list(why.values())


def crowded(places: list[dict]) -> dict[str, str]:
    """{id: why} for Overture's places at an area's centre point, and for a hospital's doctors listed one by one."""
    spots, near, why = defaultdict(list), defaultdict(list), {}
    for p in places:
        if p["pos"] == "osm":
            continue
        if DOCTOR.search(p["name"]) and p["category"] == "hospitals":
            near[round(p["lat"], 4), round(p["lon"], 4)].append(p)
        else:
            spots[round(p["lat"], 5), round(p["lon"], 5)].append(p)
    for group in spots.values():
        if len(group) >= SPOT_MANY and len({p["category"] for p in group}) >= SPOT_KINDS:
            why |= {p["id"]: f"pinned to the middle of an area, not to where it is: {p['name']}" for p in group}
    for group in near.values():
        if len(group) >= DOCTORS_MANY:
            why |= {p["id"]: f"a doctor of a hospital: {p['name']}" for p in group}
    return why


def tidy(places: list[dict], town: str = "") -> tuple[list[dict], list[str]]:
    """The tidied places, and a line for each one left out."""
    out, gone, seen, by_hand = [], [], [], left_out(town)
    ids: set[str] = set()  # one entry can come in two categories (a pharmacy "opposite the post office"): the first stays
    crowd = crowded(places) if town in CITIES else {}
    for p in sorted(places, key=lambda p: (p["pos"] != "osm", len(p["name"]) if p["category"] in CIVIC and town in CITIES else 0)):
        name, cat = p["name"].strip(), p["category"]
        if p["pos"] == "osm" and ";" in name:  # OpenStreetMap puts two names for one place this way: keep the first
            name = name.split(";")[0].strip()
            p = {**p, "name": name}
        why = f"in two categories: {name}" if p["id"] in ids else ""
        ids.add(p["id"])
        if p["id"] in crowd and p["id"] not in by_hand:
            why = crowd[p["id"]]
        elif town and AT_HOME.search(name):
            why = f"comes to your home, no shop: {name}"
        elif town:
            why = why_not(p, by_hand) or why
        if why:
            gone.append(why)
            continue
        if cat == "places-of-worship":
            if NOT_WORSHIP.search(name) or (p["pos"] != "osm" and not SAYS_SO.search(name)):
                gone.append(f"not a place of worship: {name}")
                continue
            p = p | {"type": worship_type(name, p["type"])}
        elif cat == "transport-stops":
            if NOT_A_STOP.search(name) or (p["type"] == "rail" and p["pos"] != "osm"):
                gone.append(f"not a stop, or a station not on OpenStreetMap: {name}")
                continue
            if p["type"] == "bus" and STAND.search(name):
                p = p | {"type": "stand"}
        elif cat in CIVIC and town in CITIES:
            what = CIVIC_WORDS.sub("", name.lower())
            if not what or what == "traffic":
                gone.append(f"a name that says nothing: {name}")
            elif any(k == what and q["category"] == cat and metres(q, p) <= CIVIC_M for k, q in seen):
                gone.append(f"twice: {name}")
            else:
                seen.append((what, p))
                out.append(p)
            continue
        else:
            out.append(p)
            continue
        key = plain(name)
        if key and any(k == key and q["type"] == p["type"] and metres(q, p) <= SAME_M for k, q in seen):
            gone.append(f"twice: {name}")
            continue
        seen.append((key, p))
        out.append(p)
    order = {p["id"]: i for i, p in enumerate(places)}
    return sorted(out, key=lambda p: order[p["id"]]), gone


def main() -> None:
    for town in sys.argv[1:] or TOWNS:
        path = ROOT / "data" / "places" / "city" / f"{town}.json.gz"
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            data = json.load(fh)
        before = len(data["places"])
        data["places"], gone = tidy(data["places"], town)
        print(f"{town}: {before} -> {len(data['places'])}", *gone, sep="\n  ")
        with gzip.open(path, "wt", encoding="utf-8", compresslevel=9) as fh:
            json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
