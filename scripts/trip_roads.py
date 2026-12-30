"""Road distances for the legs of the suggested trips (town -> first stop -> ... -> home) from each town to its places
to visit, and from each place to the closest ones, into data/trip-roads.json.

The trips, stops and places come from the live site, so an editor's trip or place is measured too. Every leg is measured by two
route planners and kept only when both agree (see road_distances.py); a distance page's own number is used where there is
one. The trip page keeps the straight line for a leg that isn't here. Run by hand after changing a trip (two or three
minutes; legs already in the file are kept, unless --all):

    python3 scripts/trip_roads.py
"""

from __future__ import annotations

import json
import math
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import road_distances as roads

SITE = "https://mana-ooru.com/api"
FILE = roads.FILE.with_name("trip-roads.json")
START = {"bengaluru": [12.9778, 77.57225]}  # Kempegowda bus station (Majestic); other towns: the bus stand in distances.json

NEXT = 4  # one more than the page shows: by road the third and the fourth can change places
ROAD_END = {"erra-matti-dibbalu": [17.869684, 83.435193]}  # the hills are 700 m from the road: where the car stops
VIA = {"srisailam": "dornala"}  # the main road; the planners would take a forest track that is closed to visitors


def _live(town: str, path: str):
    req = urllib.request.Request(SITE + path, headers={"User-Agent": "town-list-tool/1.0", "X-Location": town})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def _closest(places: list[dict]) -> list[list[dict]]:
    """Each place with the ones its own page names under "Where to go next" (visit_near.py)."""
    there = [p for p in places if p.get("latitude") is not None]
    near = lambda p, q: (p["latitude"] - q["latitude"]) ** 2 + (math.cos(math.radians(p["latitude"])) * (p["longitude"] - q["longitude"])) ** 2  # noqa: E731
    return [[p, q] for p in there for q in sorted((q for q in there if q is not p), key=lambda q: near(p, q))[:NEXT]]


def _measure(way: list[list[float]]) -> tuple[list[float], list[float]]:
    with ThreadPoolExecutor(2) as ex:
        a, b = ex.submit(roads.osrm, way), ex.submit(roads.valhalla, way)
        return a.result(), b.result()


def _save(legs: dict) -> None:
    rows = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in sorted(legs.items()))
    FILE.write_text(f'{{\n "measured": "{date.today().isoformat()}",\n "legs": {{\n{rows}\n }}\n}}\n', encoding="utf-8")


def main() -> int:
    data = json.loads(roads.FILE.read_text(encoding="utf-8"))
    towns = {k: p["point"] for k, p in data["places"].items() if p.get("town")} | START
    points = {p["visit"]: p["point"] for p in data["places"].values() if p.get("visit")}
    points |= ROAD_END
    own = {p["visit"]: k for k, p in data["places"].items() if p.get("visit")}
    paged = {frozenset((p["a"], p["b"])) for p in data["pairs"] if "slug" not in p}
    old = json.loads(FILE.read_text(encoding="utf-8"))["legs"] if FILE.exists() and "--all" not in sys.argv else {}
    legs, wanted = {}, {}
    for town, start in towns.items():
        places = _live(town, "/places?group=visit&limit=100")["items"]
        ways = [([town], [s["place"] for s in trip["stops"]], [town]) for trip in _live(town, "/trips")]
        ways += [([town], [place], []) for place in places]  # there, not back
        ways += [([], pair, []) for pair in _closest(places)]
        for out, stops, home in ways:
            for p in stops:
                if p["slug"] not in points and p.get("latitude") is not None:
                    points[p["slug"]] = [p["latitude"], p["longitude"]]
            names = [*out, *(p["slug"] for p in stops), *home]
            for a, b in zip(names, names[1:]):
                if frozenset((own.get(a, a), own.get(b, b))) in paged or a == b:
                    continue
                key = " > ".join(sorted((a, b)))
                if key in old:
                    legs[key] = old[key]
                elif (pa := start if a == town else points.get(a)) and (pb := start if b == town else points.get(b)):
                    wanted[key] = [pa, *(data["junctions"][VIA[x]] for x in (a, b) if x in VIA), pb]
    print(f"{len(legs)} kept, {len(wanted)} to measure", flush=True)
    for key, way in wanted.items():
        try:
            a, b = _measure(way)
        except SystemExit as far:
            print(f"LEFT OUT {key}: {far}", flush=True)
            continue
        if found := roads.agreed(a, b):
            km = sum(found[0]) / 2
            legs[key] = {"km": roads.tidy(km) if km >= 10 else round(km, 1), "checks": [round(x, 1) for x in found[0]]}
            _save(legs)  # as it goes: a stopped run picks up where it was
        else:
            print(f"NOT AGREED {key}: {[round(x, 1) for x in a + b]}", flush=True)
    _save(legs)
    return 0


if __name__ == "__main__":
    sys.exit(main())
