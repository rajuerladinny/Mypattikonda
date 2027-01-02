"""What is in the villages around a town (data/places/villages/<town>.json), for their pages and the home page's row.

    python scripts/overture_fetch.py --anchor 15.45,77.55 --radius 55 --out cache/villages.csv     # needs pyarrow
    python3 scripts/village_places.py --town pattikonda --overture cache/villages.csv [--only maddikera tuggali]

The file is filled in place. Written by hand in it: each village's centre ("lat", "lon", from Overture's divisions), its
mandal's Telugu name, its "district" when that isn't the town's, better spellings ("names") and what is left out and why ("out"). Found by this script: the road
distance from the town's bus stand (only where two route planners agree, as in scripts/road_distances.py) and the places
within 3 km: every named one in OpenStreetMap, and Overture's at least 50% sure ones. The same place in both is written
once. To add a village to a town, add its centre and run this; to start a town, make a file with its villages.

Nothing is taken from Google Maps. Phone numbers, hours and websites are not copied.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import re
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import road_distances as roads

ROOT = Path(__file__).resolve().parents[1]
REACH = 3.0  # km
SURE = 0.5
# OpenStreetMap tag -> what the page calls it (backend/app/villages.py KINDS)
OSM = {("amenity", "hospital"): "hospital", ("healthcare", "centre"): "hospital", ("amenity", "clinic"): "clinic", ("amenity", "doctors"): "clinic",
       ("amenity", "pharmacy"): "pharmacy", ("amenity", "school"): "school", ("amenity", "college"): "school", ("amenity", "place_of_worship"): "temple",
       ("historic", "archaeological_site"): "heritage", ("amenity", "bus_station"): "bus", ("railway", "station"): "train", ("amenity", "bank"): "bank",
       ("amenity", "atm"): "atm", ("amenity", "fuel"): "fuel", ("office", "government"): "office", ("shop", "supermarket"): "grocery",
       ("shop", "convenience"): "grocery", ("amenity", "restaurant"): "food"}
OVERTURE = {"hospital": "hospital", "primary_care_or_general_clinic": "clinic", "pharmacy_and_drug_store": "pharmacy", "elementary_school": "school",
            "middle_school": "school", "high_school": "school", "place_of_learning": "school", "hindu_place_of_worship": "temple", "place_of_worship": "worship",
            "muslim_place_of_worship": "worship", "christian_place_of_worship": "worship", "bank_or_credit_union": "bank", "atm": "atm", "gas_station": "fuel",
            "natural_gas_utility_provider": "gas", "restaurant": "food", "vehicle_dealer": "vehicles", "event_or_party_service": "hall"}


def km(a: float, b: float, c: float, d: float) -> float:
    return 111.32 * math.hypot(a - c, (b - d) * math.cos(math.radians(a)))


def from_osm(lat: float, lon: float) -> list[dict]:
    """Named places from OpenStreetMap's own API: one village is a small request."""
    dy, dx = REACH / 111.32, REACH / (111.32 * math.cos(math.radians(lat)))
    url = f"https://api.openstreetmap.org/api/0.6/map?bbox={lon - dx:.5f},{lat - dy:.5f},{lon + dx:.5f},{lat + dy:.5f}"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "town-list-tool/1.0"}), timeout=60) as r:
        doc = ET.fromstring(r.read())
    spots = {n.get("id"): (float(n.get("lat")), float(n.get("lon"))) for n in doc.iter("node")}
    out = []
    for el in doc:
        tags = {t.get("k"): t.get("v") for t in el.findall("tag")}
        kind = next((v for (k, x), v in OSM.items() if tags.get(k) == x), None)
        name = tags.get("name:en") or tags.get("name")
        if not kind or not name:
            continue
        if kind == "temple" and tags.get("religion") != "hindu":
            kind = "worship"
        pts = [spots[el.get("id")]] if el.tag == "node" else [spots[n.get("ref")] for n in el.findall("nd") if n.get("ref") in spots]
        if pts:
            ys, xs = [p[0] for p in pts], [p[1] for p in pts]
            out.append({"id": f"osm-{el.tag}-{el.get('id')}", "name": name, "kind": kind,
                        "lat": round((min(ys) + max(ys)) / 2, 5), "lon": round((min(xs) + max(xs)) / 2, 5)})
    return out


def from_overture(rows: list[dict], kinds: dict[str, str]) -> list[dict]:
    """"kinds" in the file: places of another category, looked at one by one, and what they are."""
    return [{"id": f"ovt-{r['id']}", "name": r["name"], "kind": kinds.get(f"ovt-{r['id']}") or OVERTURE[r["category"]], "lat": round(float(r["lat"]), 5), "lon": round(float(r["lon"]), 5)}
            for r in rows if (r["category"] in OVERTURE or f"ovt-{r['id']}" in kinds) and float(r["confidence"] or 0) >= SURE]


def short(way: float) -> float:
    return round(way, 1) if way < 10 else roads.tidy(way)


def key(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", name.lower())


def once(places: list[dict]) -> list[dict]:
    """OpenStreetMap's come first and win: the same name within 500 m, or a second station, is the same place."""
    kept: list[dict] = []
    for p in places:
        if not any(k["kind"] == p["kind"] and km(k["lat"], k["lon"], p["lat"], p["lon"]) < 0.5
                   and (key(k["name"]) in key(p["name"]) or key(p["name"]) in key(k["name"])) for k in kept):
            kept.append(p)
    return kept


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--town", required=True)
    ap.add_argument("--overture", type=Path, required=True)
    ap.add_argument("--only", nargs="+", help="only these villages")
    a = ap.parse_args()
    file = ROOT / "data" / "places" / "villages" / f"{a.town}.json"
    data = json.loads(file.read_text(encoding="utf-8"))
    start = json.loads(roads.FILE.read_text(encoding="utf-8"))["places"][a.town]["point"]
    with a.overture.open(encoding="utf-8") as fh:
        found = list(csv.DictReader(fh))

    def fill(v: dict) -> None:
        at = (v["lat"], v["lon"])
        way = [start, list(at)]
        both = roads.agreed(roads.osrm(way), roads.valhalla(way))
        v["km"], v["checks"] = (short(sum(both[0]) / 2), [round(x, 1) for x in both[0]]) if both else (None, [])
        places = from_osm(*at) + from_overture([r for r in found if km(*at, float(r["lat"]), float(r["lon"])) <= REACH], data["kinds"])
        for p in places:
            p.update(data["names"].get(p["id"], {}))
        v["places"] = sorted(once([p for p in places if p["id"] not in data["out"]]), key=lambda p: km(*at, p["lat"], p["lon"]))

    picked = {s: v for s, v in data["villages"].items() if "site" not in v and (not a.only or s in a.only)}
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(fill, picked.values()))
    for slug, v in picked.items():
        print(f"\n{slug}: {v['km']} km {v['checks']}, {len(v['places'])} places")
        for p in v["places"]:
            print(f"  {p['kind']:9} {p['name']}  [{p['id']}] {km(v['lat'], v['lon'], p['lat'], p['lon']):.1f}")
    data["checked"] = date.today().isoformat()
    file.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
