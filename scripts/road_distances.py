"""Road distances people search for ("Gooty to Kasapuram distance"), written into data/distances.json.

Two OpenStreetMap route planners measure every pair. A distance is written only when both find a road of the same length
(within 5%); otherwise the pair is reported and left out. "through" names the main road's junction where a planner would
use a forest track that is closed to visitors. Run by hand after changing a point or a pair (about a minute):

    python3 scripts/road_distances.py            # measure and write
    python3 scripts/road_distances.py --check    # measure and only compare
"""

from __future__ import annotations

import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

FILE = Path(__file__).resolve().parents[1] / "data" / "distances.json"
AGREE = 0.05
HEAD = {"User-Agent": "town-list-tool/1.0", "Content-Type": "application/json"}


def _ask(url: str, data: dict | None = None) -> dict:
    body = json.dumps(data).encode() if data else None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=body, headers=HEAD), timeout=30) as r:
                time.sleep(1)  # both are free public servers: one slow request at a time
                return json.load(r)
        except OSError:
            if attempt == 2:
                raise
            time.sleep(4)
    raise AssertionError


def osrm(points: list[list[float]]) -> list[float]:
    way = ";".join(f"{lon},{lat}" for lat, lon in points)
    r = _ask(f"https://routing.openstreetmap.de/routed-car/route/v1/driving/{way}?overview=false&alternatives=true")
    if (far := max(w["distance"] for w in r["waypoints"])) > 250:
        raise SystemExit(f"a point is {far:.0f} m from the nearest road: {points}")
    return [x["distance"] / 1000 for x in r["routes"]]


def valhalla(points: list[list[float]]) -> list[float]:
    stops = [{"lat": lat, "lon": lon, "type": "break" if i in (0, len(points) - 1) else "through"} for i, (lat, lon) in enumerate(points)]
    return [_ask("https://valhalla1.openstreetmap.de/route", {"locations": stops, "costing": "auto", "directions_type": "none",
                                                               "costing_options": {"auto": {"shortest": short}}})["trip"]["summary"]["length"]
            for short in (True, False)]


def tidy(km: float) -> int:
    return round(km) if km < 100 else round(km / 5) * 5


def agreed(a: list[float], b: list[float]) -> list[tuple[float, float]]:
    """The roads both planners found, shortest first, each length once."""
    out: list[tuple[float, float]] = []
    for x, y in sorted(((x, y) for x in a for y in b if abs(x - y) <= AGREE * min(x, y)), key=lambda p: (min(p), abs(p[0] - p[1]))):
        if all(abs(x - o[0]) > AGREE * 2 * x and abs(y - o[1]) > AGREE * 2 * y for o in out):
            out.append((x, y))
    return out


def main() -> int:
    data = json.loads(FILE.read_text(encoding="utf-8"))
    spots = {k: p["point"] for k, p in data["places"].items()} | data["junctions"]
    ways = [[spots[k] for k in (p["a"], *p.get("through", ()), p["b"])] for p in data["pairs"]]
    with ThreadPoolExecutor(2) as ex:
        one, two = ex.submit(lambda: [osrm(w) for w in ways]), ex.submit(lambda: [valhalla(w) for w in ways])
        one, two = one.result(), two.result()
    bad = 0
    for p, a, b in zip(data["pairs"], one, two):
        roads = agreed(a, b)
        name, found = f"{p['a']} to {p['b']}", [round(x, 1) for x in a + b]
        if not roads:
            print(f"NOT AGREED {name}: {found}")
            bad += 1
            continue
        km, checks = tidy(sum(roads[0]) / 2), [round(x, 1) for x in roads[0]]
        if "--check" in sys.argv:
            if abs(km - p.get("km", 0)) > AGREE * km:
                print(f"CHANGED {name}: {p.get('km')} -> {km}")
                bad += 1
            continue
        p.update(km=km, checks=checks)
        p.pop("other_km", None)
        if len(roads) > 1:  # a clearly longer road that both also found
            p["other_km"] = tidy(sum(roads[1]) / 2)
        print(f"{name}: {km} km {checks}" + (f"; another road {p['other_km']} km" if len(roads) > 1 else ""))
    if "--check" not in sys.argv:
        data["measured"] = date.today().isoformat()
        FILE.write_text(_text(data), encoding="utf-8")
    return 1 if bad else 0


def _text(data: dict) -> str:
    """One line per place and per pair, so a change is easy to read."""
    line = lambda x: json.dumps(x, ensure_ascii=False)  # noqa: E731
    return ("{\n" + f' "measured": {line(data["measured"])},\n "places": {{\n'
            + ",\n".join(f"  {line(k)}: {line(v)}" for k, v in data["places"].items()) + f'\n }},\n "junctions": {line(data["junctions"])},\n "pairs": [\n'
            + ",\n".join(f"  {line(p)}" for p in data["pairs"]) + "\n ]\n}\n")


if __name__ == "__main__":
    sys.exit(main())
