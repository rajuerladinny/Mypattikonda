"""Road distance from each of our towns to the wholesale markets around it, into data/markets.json ("roads").

A length is kept only when two route planners agree (see road_distances.py); a distance page's own number is used where
there is one. The market page leaves a market without a distance off the "nearby" list. Lengths already in the file are kept,
unless --all. Market positions: town centres from Overture Maps divisions (from OpenStreetMap).

    python3 scripts/market_roads.py
"""

from __future__ import annotations

import json
import math
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import road_distances as roads

FILE = roads.FILE.with_name("markets.json")
START = {"bengaluru": [12.9778, 77.57225]}  # Kempegowda bus station; other towns: the bus stand in distances.json
TOWNS = ("pattikonda", "adoni", "guntakal", "gooty", "kurnool", "anantapur", "vijayawada", "visakhapatnam", "hyderabad", "bengaluru")
REACH, MOST = 90, 9  # straight km, and how many of the nearest; other towns of ours are always in, up to
NEARBY = 100  # km by road


def _line(a: list[float], b: list[float]) -> float:
    return math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * math.cos(math.radians(a[0])))


def main() -> int:
    data, known = json.loads(FILE.read_text(encoding="utf-8")), json.loads(roads.FILE.read_text(encoding="utf-8"))
    own = {frozenset((p["a"], p["b"])): p["km"] for p in known["pairs"] if "slug" not in p and "km" in p}
    found = {} if "--all" in sys.argv else data["roads"]
    legs = []
    for town in TOWNS:
        start = START.get(town) or known["places"][town]["point"]
        near = sorted((_line(start, m["point"]), k) for k, m in data["markets"].items() if "point" in m)
        ours = {k for k in data["markets"] if own.get(frozenset((town, k.lower())), NEARBY + 1) <= NEARBY}
        for k in dict.fromkeys([k for far, k in near if 0.3 < far <= REACH][:MOST] + sorted(ours)):
            if (km := own.get(frozenset((town, k.lower())))) is not None:
                found.setdefault(town, {})[k] = km
            elif k not in found.get(town, {}):
                legs.append((town, k, [start, data["markets"][k]["point"]]))
    with ThreadPoolExecutor(2) as ex:
        a, b = ex.submit(lambda: [roads.osrm(w) for *_, w in legs]), ex.submit(lambda: [roads.valhalla(w) for *_, w in legs])
        a, b = a.result(), b.result()
    for (town, k, _), x, y in zip(legs, a, b):
        both = roads.agreed(x, y)
        if both:
            found.setdefault(town, {})[k] = roads.tidy(sum(both[0]) / 2)
        else:
            print(f"NOT AGREED {town} - {k}: {x} {y}")
    data["roads"] = {t: dict(sorted(v.items(), key=lambda kv: kv[1])) for t, v in sorted(found.items())}
    data["measured"] = date.today().isoformat()
    FILE.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
