"""Tidy the temples, churches, mosques, bus stands and railway stations of a town's place list.

    python scripts/town_tidy.py kurnool adoni …     # rewrites data/places/city/<town>.json.gz

scripts/city_import.py does the same for the towns in TOWNS each time a list is rebuilt. Only places in the two
categories change; nothing is added, moved or renamed:

* The kind follows the name: Overture files many temples and dargahs as churches.
* Left out: entries that are not a place of worship or a stop by their own name (a pooja shop, a school, "Platform 1",
  a bus depot), or that Overture calls one while the name does not ("Ambedkar Nagar").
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
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOWNS = ("pattikonda", "adoni", "guntakal", "gooty", "kurnool", "anantapur")
SAME_M = 500

DARGAH = re.compile(r"darg[ah]*h?\b|dharga|astana-e", re.I)
MOSQUE = re.compile(r"masjid|masjeed|masid\b|mosque|eidgah|madarasa", re.I)
CHURCH = re.compile(r"church|cathedr|christ|gospel|baptist|jesus|yesu\b|jehovah|prayer h|prarthana|prardhana|bible|csi\b|parish|"
                    r"ministries|fellowship|shepherd|philadelphia|hosanna|\bipc\b|క్రీస్తు", re.I)
TEMPLE = re.compile(r"temple|devalay|devasthan|alayam|swam[iy]|swmay|gudi\b|anjan|mandir|\bmath\b|\bmutt\b|brindavan|ashram|peetham|peetam|"
                    r"\bsiva\b|\bshiva\b|\bjain\b|\bdevi\b|ఆలయం|ఆశ్రమం", re.I)
NOT_WORSHIP = re.compile(r"samagri|vidya mandir|samarakshana|\bsteps\b|utsava samithi", re.I)
# Overture's guess counts only when the name says so too: it files "Ambedkar Nagar" and "Ananthapuram" as temples.
SAYS_SO = re.compile("|".join(x.pattern for x in (DARGAH, MOSQUE, CHURCH, TEMPLE)) + r"|\bsri\b|\bsree\b|\blord\b|eswar|hazrat", re.I)
NOT_A_STOP = re.compile(r"^platform\b|\bdepot\b|^auto stand$|loco pilot", re.I)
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


def tidy(places: list[dict]) -> tuple[list[dict], list[str]]:
    """The places with the two categories tidied, and a line for each one left out."""
    out, gone, seen = [], [], []
    for p in sorted(places, key=lambda p: p["pos"] != "osm"):
        name, cat = p["name"].strip(), p["category"]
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
        data["places"], gone = tidy(data["places"])
        print(f"{town}: {before} -> {len(data['places'])}", *gone, sep="\n  ")
        with gzip.open(path, "wt", encoding="utf-8", compresslevel=9) as fh:
            json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
