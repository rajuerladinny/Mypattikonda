"""One place, one entry: finds a place that a city's list has twice under nearly the same name.

    python scripts/same_place.py            # rewrites data/places/city/<town>.json.gz for every town
    python scripts/same_place.py --check    # only says what it would do (exit 1 when there is something)

scripts/city_import.py does the same each time a list is rebuilt. Two entries become one only when they are the same
kind of place, very close (SAME_NAME_M, or SPELLING_M when the spelling differs), and their names differ in nothing but
spelling ("Jyoti Mall", "Jyothi Mall"), "&", capitals or a "Sri". Different numbers, initials or words mean two places.

data/places/city/same-places.json comes first: the pairs the owner has seen, with the name to show ("same"), and pairs
that look alike but are two places ("apart"). OpenStreetMap's entry is the one kept, since its position is better.
The file's "same" ({dropped id: kept id}) tells the server which entries went for this reason: one that an owner,
an editor or a resident has added something to stays on the site (app/area_places.sync_city).
"""

from __future__ import annotations

import gzip
import json
import math
import re
import sys
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from pathlib import Path

CITY = Path(__file__).resolve().parents[1] / "data" / "places" / "city"
SAME_NAME_M, SPELLING_M, ATM_M = 75, 60, 30
CELL = 0.002  # degrees, more than SAME_NAME_M
FILLER = re.compile(r"\b(the|sri|shri|shree|sree|pvt|ltd|private|limited|and)\b")
EM = re.compile(r"\be\.? ?m\b\.?")  # how schools shorten "English Medium"
# Letters written in more than one way when Telugu, Kannada or Urdu names are spelt in English.
SPELT = (("restaurent", "restaurant"), ("speciality", "specialty"), ("swamy", "swami"), ("sh", "s"), ("th", "t"), ("dh", "d"),
         ("bh", "b"), ("gh", "g"), ("ph", "f"), ("w", "v"), ("ee", "i"), ("oo", "u"), ("aa", "a"), ("y", "i"), ("z", "s"), ("ii", "i"))


def words(name: str) -> list[str]:
    return re.findall(r"[^\W_]+", FILLER.sub(" ", EM.sub("english medium", name.casefold()).replace("&", " ").replace("'", "").replace("’", "")))


def sound(name: str) -> str:
    s = "".join(words(name))
    for a, b in SPELT:
        s = s.replace(a, b)
    return re.sub(r"(.)\1+", r"\1", s)


def metres(a: dict, b: dict) -> float:
    x = math.radians(b["lon"] - a["lon"]) * math.cos(math.radians(a["lat"]))
    return 6371000 * math.hypot(x, math.radians(b["lat"] - a["lat"]))


def same(a: dict, b: dict) -> bool:
    """Surely one place? Any doubt is a no."""
    if a["category"] != b["category"]:
        return False
    one, two = words(a["name"]), words(b["name"])
    if not one or not two or re.findall(r"\d+", a["name"]) != re.findall(r"\d+", b["name"]):
        return False
    alike, far = "".join(one) == "".join(two), metres(a, b)
    if not alike:
        initials = [[w for w in ws if len(w) <= 2] for ws in (one, two)]
        if (initials[0] != initials[1] or min(len("".join(one)), len("".join(two))) < 8 or sound(a["name"]) != sound(b["name"])
                or SequenceMatcher(None, "".join(one), "".join(two)).ratio() < 0.9):
            return False
    if "atm" in one and far > ATM_M:
        return False
    return far <= (SAME_NAME_M if alike else SPELLING_M)


def by_hand(town: str) -> tuple[dict[str, dict], set[frozenset]]:
    data = json.loads((CITY / "same-places.json").read_text(encoding="utf-8"))
    return data["same"].get(town, {}), {frozenset(p["ids"]) for p in data["apart"].get(town, [])}


def merge(places: list[dict], town: str) -> tuple[list[dict], dict[str, str], list[str]]:
    """The places with each one once, {dropped id: kept id}, and a line for each one dropped."""
    seen, apart = by_hand(town)
    have = {p["id"]: p for p in places}
    into: dict[str, str] = {}
    names: dict[str, str] = {}
    lines = []

    def end(i: str) -> str:
        while i in into:
            i = into[i]
        return i

    def drop(gone: str, kept: str, name: str) -> None:
        into[gone] = kept
        names[kept] = name
        lines.append(f"twice: {have[gone]['name']} = {name} ({have[kept]['area']})")

    for i, p in seen.items():
        if i in have and p["keep"] in have:
            drop(i, p["keep"], p["name"])
    used = Counter(w for p in places for w in words(p["name"]))

    def better(p: dict) -> tuple:  # the spelling most used in this list, not in capitals only
        ws = words(p["name"])
        return sum(math.log(1 + used[w]) for w in ws) / len(ws) - 0.6 * (p["name"].isupper() or p["name"].islower()), len(p["name"])

    grid = defaultdict(list)
    for p in places:
        grid[int(p["lat"] / CELL), int(p["lon"] / CELL), p["category"]].append(p)
    for (i, j, cat), group in grid.items():
        near = [q for di in (-1, 0, 1) for dj in (-1, 0, 1) for q in grid.get((i + di, j + dj, cat), ())]
        for a in group:
            for b in near:
                if a["id"] >= b["id"] or end(a["id"]) == end(b["id"]) or frozenset((a["id"], b["id"])) in apart or not same(a, b):
                    continue
                if a["id"] in into or b["id"] in into:  # the one it became is close enough itself, or it is left alone
                    a2, b2 = have[end(a["id"])], have[end(b["id"])]
                    if not same(a2, b2):
                        continue
                else:
                    a2, b2 = a, b
                kept, gone = sorted((a2, b2), key=lambda p: (p["pos"] != "osm", [-x for x in better(p)]))
                drop(gone["id"], kept["id"], names.get(kept["id"]) or max((a2, b2), key=better)["name"])
    out = [{**p, "name": names[p["id"]]} if p["id"] in names else p for p in places if p["id"] not in into]
    return out, {i: end(i) for i in into}, lines


def main() -> None:
    check, found = "--check" in sys.argv, 0
    for path in sorted(CITY.glob("*.json.gz")):
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            data = json.load(fh)
        before = len(data["places"])
        places, gone, lines = merge(data["places"], data["town"])
        print(f"{data['town']}: {before} -> {len(places)}", *lines, sep="\n  ")
        found += len(lines)
        if gone and not check:
            data = {**data, "places": places, "same": data.get("same", {}) | gone}
            with gzip.open(path, "wt", encoding="utf-8", compresslevel=9) as fh:
                json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    if check and found:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
