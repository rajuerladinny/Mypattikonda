"""Road distances, driving times and the route line of a city's day plans, written into data/city-days/<town>.json.

The places, days, times and words in that file are written by hand; this fills in "road" (each day's legs: kilometres and
minutes, and the line to draw) and "from" (each place from the start). Two OpenStreetMap route planners measure every leg
(road_distances.py). A length both agree on within 5% (or 200 metres) is kept to 100 metres, within 10% to a whole
kilometre; anything else stops the run. Minutes are for a clear road. Run by hand after changing a place or a day (about a minute):

    python3 scripts/city_days.py gurugram
"""

from __future__ import annotations

import json
import math
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import road_distances as roads

FOLDER = roads.FILE.with_name("city-days")


def thinned(line: list[list[float]], off: float = 25) -> list[list[float]]:
    """The line without the points it can lose while staying within ``off`` metres of the road."""
    keep, todo = {0, len(line) - 1}, [(0, len(line) - 1)]
    xy = [(lon * 111_320 * math.cos(math.radians(line[0][0])), lat * 110_850) for lat, lon in line]
    while todo:
        a, b = todo.pop()
        (ax, ay), (bx, by) = xy[a], xy[b]
        long = math.hypot(bx - ax, by - ay)
        gaps = [(abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / long if long > 1 else math.hypot(x - ax, y - ay), i)
                for i, (x, y) in enumerate(xy[a + 1:b], a + 1)]
        if gaps and max(gaps)[0] > off:
            i = max(gaps)[1]
            keep.add(i)
            todo += [(a, i), (i, b)]
    return [[round(line[i][0], 4), round(line[i][1], 4)] for i in sorted(keep)]


def way(points: list[list[float]]) -> tuple[list[list[float]], list[list[float]]]:
    """[km, minutes] of each leg, and the line, from the first planner."""
    r = roads._ask("https://routing.openstreetmap.de/routed-car/route/v1/driving/" + ";".join(f"{lon},{lat}" for lat, lon in points)
                   + "?overview=full&geometries=geojson")
    if (far := max(w["distance"] for w in r["waypoints"])) > 250:
        raise SystemExit(f"a point is {far:.0f} m from the nearest road: {points}")
    found = r["routes"][0]
    return ([[x["distance"] / 1000, max(1, round(x["duration"] / 60))] for x in found["legs"]],
            thinned([[lat, lon] for lon, lat in found["geometry"]["coordinates"]]))


def checked(km: float, other: list[float], name: str) -> float:
    near = min(other, key=lambda x: abs(x - km))
    apart = abs(near - km) / min(near, km)
    if abs(near - km) <= 0.2:  # the next street: a few metres of difference are a large part of it
        apart = 0
    if apart > 2 * roads.AGREE:
        raise SystemExit(f"NOT AGREED {name}: {km:.1f} km and {[round(x, 1) for x in other]}")
    return round((km + near) / 2, 1) if apart <= roads.AGREE else round((km + near) / 2)


def main(town: str) -> int:
    file = FOLDER / f"{town}.json"
    data = json.loads(file.read_text(encoding="utf-8"))
    spots, start = data["points"], data["start"]["point"]
    trips = [[start, *(spots[s["place"]] for s in d["stops"]), start] for d in data["days"]]
    out_and = [[start, p] for p in spots.values()]
    pairs = [[a, b] for t in trips for a, b in zip(t, t[1:])] + out_and
    with ThreadPoolExecutor(2) as ex:
        one, two = ex.submit(lambda: [way(t) for t in trips + out_and]), ex.submit(lambda: [roads.valhalla(p) for p in pairs])
        one, two = one.result(), iter(two.result())
    legs = [[[checked(km, next(two), f"day {n}, leg {i}"), mins] for i, (km, mins) in enumerate(found, 1)] for n, (found, _) in enumerate(one[:len(trips)], 1)]
    data["road"] = [{"legs": x, "line": line} for x, (_, line) in zip(legs, one)]
    data["from"] = {k: [checked(found[0][0], next(two), k), found[0][1]] for k, (found, _) in zip(spots, one[len(trips):])}
    data["measured"] = date.today().isoformat()
    rows = [f" {json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(',', ':') if k == 'road' else None)}" for k, v in data.items()]
    file.write_text("{\n" + ",\n".join(rows) + "\n}\n", encoding="utf-8")
    print(legs, data["from"])
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
