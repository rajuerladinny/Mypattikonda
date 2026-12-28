"""Build a whole city's place list (data/places/city/<town>.json.gz) from OpenStreetMap and Overture Maps Places.

    python scripts/overture_fetch.py --anchor 12.9716,77.5946 --radius 20 --out cache/bengaluru-overture.csv
    python scripts/overture_fetch.py --anchor 12.9716,77.5946 --radius 20 --localities --out cache/bengaluru-localities.csv
    backend/.venv/bin/python scripts/osm_tiles.py --anchor 12.9716,77.5946 --radius 20 --out cache/bengaluru-osm.json  # optional
    backend/.venv/bin/python scripts/city_import.py --town bengaluru --name Bengaluru --anchor 12.9716,77.5946 \
        --radius 20 --overture cache/bengaluru-overture.csv --localities cache/bengaluru-localities.csv [--osm cache/bengaluru-osm.json]

The same mapping and merging rules as scripts/area_import.py (it reuses them), at city scale:

* Kept: every place in OpenStreetMap (a named, tagged feature someone mapped), and Overture places it is at least
  50% sure of (the bar the Kodigehalli list uses for shops, area_import.FILL_SHOWN). Overture places whose category
  was only guessed from the name, or apartments found only by their name, are left out (they need residents to
  check them, which the area lists do).
* The same place in both sources (same name within 100 m) is merged; OSM's position wins. Merging is done per
  ~200 m grid cell, so a city of 100,000 places takes seconds.
* Each place's "area" is its street from OSM when known, else the nearest locality within 3 km. Localities
  (neighbourhoods, suburbs, villages, with names in the city's language, --lang) come from Overture's divisions (--localities) and OSM's
  place nodes; they are written to the file too, for the site's "choose your area" list.
* OpenStreetMap (--osm) is optional: the public Overpass server doesn't always answer a city-sized job. The
  hand-checked area lists (data/places/<area>.json, e.g. Kodigehalli) keep their OSM places either way, and the
  server merges them in (app/area_places.nearby).
* "band" is the distance from the city centre (the field is required); the server measures distances from
  wherever the person is (app/area_places.nearby).

Nothing is taken from Google Maps. Phone numbers, hours and websites are not copied.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import math
import re
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import area_import as ai  # noqa: E402
import town_civic  # noqa: E402
import same_place  # noqa: E402
import town_tidy  # noqa: E402

MIN_OVERTURE = ai.FILL_SHOWN
CELL = 0.002  # degrees (~220 m): merge candidates are looked up in the 3×3 cells around a place
LOCALITY_KINDS = ("suburb", "neighbourhood", "quarter", "village", "hamlet", "locality", "town")
LOCALITY_MAX_M = 3000


def merge(rows: list[dict]) -> list[dict]:
    """area_import.merge with a grid index: OSM rows first, so OSM's position and id win."""
    grid: dict[tuple[int, int], list[dict]] = defaultdict(list)
    kept: list[dict] = []
    for r in sorted(rows, key=lambda r: ("osm" not in r["src"], -r["conf"])):
        gi, gj = int(r["lat"] / CELL), int(r["lon"] / CELL)
        key = ai.norm(r["name"])
        twin = None
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for k in grid.get((gi + di, gj + dj), ()):
                    if ai.same_name(k["_norm"], key) and ai.metres((k["lat"], k["lon"]), (r["lat"], r["lon"])) <= ai.SAME_PLACE_M:
                        twin = k
                        break
                if twin:
                    break
            if twin:
                break
        if twin is None:
            row = dict(r, _norm=key)
            kept.append(row)
            grid[(gi, gj)].append(row)
        else:
            twin["src"] = twin["src"] | r["src"]
            twin["conf"] = max(twin["conf"], r["conf"])
    return kept


def inside(town: str, rows: list[dict]) -> list[dict]:
    """Only what is inside the town's border, for a town that has one in data/places/city/borders.json: sector numbers
    are the same in Gurugram and in Dwarka, Delhi, so the next city's places can't be told apart by name."""
    path = ROOT / "data" / "places" / "city" / "borders.json"
    ring = json.loads(path.read_text(encoding="utf-8")).get(town, {}).get("ring") if path.exists() else None
    if not ring:
        return rows

    def within(lat: float, lon: float) -> bool:
        odd = False
        for (a, b), (c, d) in zip(ring, ring[1:]):
            if (a > lat) != (c > lat) and lon < (d - b) * (lat - a) / (c - a) + b:
                odd = not odd
        return odd

    return [r for r in rows if within(r["lat"], r["lon"])]


def keep(r: dict) -> bool:
    if "osm" in r["src"]:
        return True
    if r.get("misfiled") or r.get("guessed"):
        return False
    return r["conf"] >= (0.9 if r["category"] == "apartments" else MIN_OVERTURE)


RANK = {"macrohood": 0, "town": 0, "suburb": 0, "locality": 1, "village": 1, "quarter": 2, "neighborhood": 2,
        "neighbourhood": 2, "microhood": 3, "hamlet": 3}


def localities(elements: list[dict], csv_path: Path | None, lang: str = "kn") -> list[dict]:
    """Every named locality point (for naming places) — the picker list dedupes by name later. Each keeps its name in
    the city's own language as name_<lang> (name_kn in Bengaluru, name_te in Hyderabad)."""
    out = []
    if csv_path:
        with csv_path.open(newline="", encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                name = " ".join((r["name"] or "").split())
                if not name:
                    continue
                row = {"name": name, "kind": r["kind"], "lat": float(r["lat"]), "lon": float(r["lon"])}
                if r.get(f"name_{lang}", "").strip():
                    row[f"name_{lang}"] = " ".join(r[f"name_{lang}"].split())
                out.append(row)
    out += osm_localities(elements, lang)
    return out


# A "street" on the map that is really a whole address, sometimes with a phone number: use the nearest area instead.
WHOLE_ADDRESS = re.compile(r",.*,|\d{5}|\bph\b|\bphone\b|\bindia\b|[,;]\s*(vi[sz]|vijaya|ananta|andhra)|^(opp|behind|beside|near|before|above)\b", re.I)


def picker(locs: list[dict], anchor, radius_m: int) -> list[dict]:
    """One entry per name (the broadest kind wins: a macrohood over its neighbourhood points), inside the city."""
    best: dict[str, dict] = {}
    for r in locs:
        if ai.metres(anchor, (r["lat"], r["lon"])) > radius_m:
            continue
        key = r["name"].casefold()
        if key not in best:
            best[key] = r
            continue
        first, other = (r, best[key]) if RANK.get(r["kind"], 4) < RANK.get(best[key]["kind"], 4) else (best[key], r)
        best[key] = {**{k: v for k, v in other.items() if k.startswith("name_")}, **first}  # keep whichever has the local name
    return sorted(({k: v for k, v in r.items() if k != "kind"} | {"lat": round(r["lat"], 5), "lon": round(r["lon"], 5)}
                   for r in best.values()), key=lambda r: r["name"].casefold())


def named(locs: list[dict], town: str, lang: str = "te") -> list[dict]:
    """Local names from a named official source (data/places/city/names-te.json), only where the map data has none."""
    path = ROOT / "data" / "places" / "city" / f"names-{lang}.json"
    names = json.loads(path.read_text(encoding="utf-8")).get(town, {}).get("names", {}) if path.exists() else {}
    for r in locs:
        if te := r.get(f"name_{lang}"):
            te = re.sub("(?<=[\u0c00-\u0c65])\u0c66", "\u0c02", te)  # a zero typed for the round m sign
            r[f"name_{lang}"] = te.translate({0x0C66 + i: str(i) for i in range(10)})  # Sector 10, not in Telugu digits
        elif r["name"] in names:
            r[f"name_{lang}"] = names[r["name"]]
    return locs


def osm_localities(elements: list[dict], lang: str = "kn") -> list[dict]:
    out, seen = [], set()
    for el in elements:
        tags = el.get("tags") or {}
        if el.get("type") != "node" or tags.get("place") not in LOCALITY_KINDS:
            continue
        name = (tags.get("name:en") or tags.get("name") or "").strip()
        if not name or name.casefold() in seen:
            continue
        seen.add(name.casefold())
        row = {"name": name, "kind": tags["place"], "lat": round(el["lat"], 6), "lon": round(el["lon"], 6)}
        if tags.get(f"name:{lang}"):
            row[f"name_{lang}"] = re.split("[;,]", tags[f"name:{lang}"])[0].strip()  # "గుంతకల్లు;గుంతకల్": the first
        out.append(row)
    return out


# Names on the map's list of areas that are not areas: ward numbers, survey numbers, single housing projects and firms.
NOT_AREA = re.compile(r"^ward \d|;|\bsy\.? ?n[o0]|^colony name$|^phase[ -]\w+$|\bbus stop$|interior designer|corporation|old ?age|show and tell|"
                      r"\b(homes|villas|towers|nivas|nilayam|residency|residential|shelters|avenue|paradise|duplex|gated community|meadows)\b(?!.*\bcolony\b)|"
                      r"\bcomplex$|^(american|dayana|doyens|gmr|hal|jai suryapatnam|prime fortune|sai|shobna|singapore|spr|sri balaji|sri vidya|"
                      r"navya central|vivekananda|(ghmc|bharani) layout|jnnurm housing)$", re.I)
KPHB = (17.4922, 78.3974)  # Hyderabad's KPHB Colony: the map calls its parts just "Phase 3"


def real_areas(locs: list[dict]) -> list[dict]:
    out = []
    for r in locs:
        name = r["name"]
        if re.fullmatch(r"Phase \d+", name) and ai.metres(KPHB, (r["lat"], r["lon"])) < 2500:
            r = {"name": f"KPHB {name}", **{k: v for k, v in r.items() if k in ("kind", "lat", "lon")}}
        elif NOT_AREA.search(name):
            continue
        elif name[0].islower():
            r = {**r, "name": name.title()}
        out.append(r)
    return out


def known_areas(town: str, locs: list[dict]) -> list[dict]:
    """Only sectors and the hand-checked areas, each under one name, for a town in data/places/city/area-names.json."""
    path = ROOT / "data" / "places" / "city" / "area-names.json"
    names = json.loads(path.read_text(encoding="utf-8")).get(town) if path.exists() else None
    if not names:
        return locs
    other, out = names.get("not here", {}), []
    for r in locs:
        name, here = r["name"], (r["lat"], r["lon"])
        if re.fullmatch(r"Sector \d+[A-Z]?", name):
            own = [t["name"] for t in names.get("own sectors", ())
                   if int(re.search(r"\d+", name)[0]) <= t["up to"] and ai.metres(t["at"], here) < t["metres"]]
            out.append({**r, "name": f"{own[0]} {name}"} if own else r)
        elif name in names and not (name in other and ai.metres(other[name], here) < 1000):
            out.append({**r, "name": names[name]})
    return out


def nearest_locality(lat: float, lon: float, locs: list[dict], grid: dict) -> str:
    gi, gj = int(lat / 0.03), int(lon / 0.03)
    best, best_m = "", LOCALITY_MAX_M
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            for loc in grid.get((gi + di, gj + dj), ()):
                m = ai.metres((lat, lon), (loc["lat"], loc["lon"]))
                if m < best_m:
                    best, best_m = loc["name"], m
    return best


def placed(rows: list[dict], locs: list[dict], city: str, listed_only: bool = False) -> list[dict]:
    """The rows as the file's places, each with its area: its street, else the nearest locality, else the city.
    ``listed_only``: the street counts only when it is an area's name (in Hyderabad most are roads, halls or addresses)."""
    names = {loc["name"].casefold() for loc in locs}
    grid: dict = defaultdict(list)
    for loc in locs:
        grid[(int(loc["lat"] / 0.03), int(loc["lon"] / 0.03))].append(loc)
    out = []
    for r in rows:
        p = ai.place(r, "")
        p.pop("confidence", None)
        p.pop("sources", None)
        street = "" if WHOLE_ADDRESS.search(r["locality"] or "") else r["locality"]
        if listed_only and street.casefold() not in names:
            street = ""
        p["area"] = street or nearest_locality(r["lat"], r["lon"], locs, grid) or city
        out.append(p)
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--town", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--anchor", required=True, help="lat,lon of the city centre")
    ap.add_argument("--radius", type=float, default=20, help="km")
    ap.add_argument("--osm", type=Path, help="from scripts/osm_tiles.py (optional)")
    ap.add_argument("--overture", type=Path, required=True, help="from scripts/overture_fetch.py")
    ap.add_argument("--localities", type=Path, help="from scripts/overture_fetch.py --localities")
    ap.add_argument("--release", default="", help="the Overture release the CSVs came from (recorded in the file)")
    ap.add_argument("--lang", default="kn", help="the city's own language for area names (kn, te…)")
    ap.add_argument("--out", type=Path)
    a = ap.parse_args()
    anchor = tuple(float(x) for x in a.anchor.split(","))
    radius_m = int(a.radius * 1000 * math.sqrt(2))  # the fetched square's corners
    elements = json.loads(a.osm.read_text(encoding="utf-8")) if a.osm else []
    if isinstance(elements, dict):  # a raw Overpass answer rather than scripts/osm_tiles.py's list
        elements = elements.get("elements", [])
    locs = localities(elements, a.localities, a.lang)
    if a.town in town_tidy.TOWNS:
        locs = known_areas(a.town, real_areas(locs))
    locs = inside(a.town, locs)
    osm = inside(a.town, ai.from_osm(elements, anchor, radius_m))
    ov = inside(a.town, ai.from_overture(a.overture, anchor, radius_m))
    print(f"OpenStreetMap: {len(osm)} places, {len(locs)} localities; Overture: {len(ov)} places in our categories")
    merged = merge(osm + ov)
    good = [r for r in merged if keep(r)]
    print(f"merged: {len(merged)}; kept {len(good)} ({sum(len(r['src']) > 1 for r in good)} in both sources)")
    if a.town in town_tidy.TOWNS:
        good += inside(a.town, town_civic.rows(elements, a.overture, anchor, radius_m, a.town))
    places = placed(good, locs, a.name, a.town in town_tidy.CITIES)
    places.sort(key=lambda p: (p["band"], p["category"], p["name"]))
    listed = {r["name"].casefold(): r["name"] for r in picker(locs, anchor, radius_m)}
    for p in places:  # "Rtc Colony" on the map in one place, "RTC Colony" in another: one name
        p["area"] = listed.get(p["area"].casefold(), p["area"])
    print("by category:", dict(Counter(p["category"] for p in places).most_common()))
    out = a.out or ROOT / "data" / "places" / "city" / f"{a.town}.json.gz"
    out.parent.mkdir(parents=True, exist_ok=True)
    data = {"area": f"{a.town}-city", "town": a.town, "kind": "city", "lang": a.lang,
            "anchor": {"name": a.name, "lat": anchor[0], "lon": anchor[1]}, "radius_km": a.radius,
            **({"release": a.release} if a.release else {}),
            **({"osm_date": date.today().isoformat()} if elements else {}),
            "about": f"{a.name}: places within about {a.radius:g} km of the centre, imported on {date.today().isoformat()} from "
                     "OpenStreetMap and Overture Maps Places by scripts/city_import.py"
                     f"{' (Overture release ' + a.release + ')' if a.release else ''}. Positions only; not visited or "
                     "verified by Mana Ooru.",
            "notes": ["OpenStreetMap © OpenStreetMap contributors (ODbL).",
                      "Overture Maps Places (CDLA-Permissive-2.0; Apache-2.0 / CC0 for some records)."],
            "localities": named(picker(locs, anchor, radius_m), a.town, a.lang), "places": places}
    from app.area_places import fix_areas  # the owner's corrections of area names ("A Adugodi" is Adugodi)

    data = fix_areas(data)
    data["places"] = town_tidy.right_names(data["places"], a.town)  # before the banks that are no more are left out
    before = {p["id"] for p in data["places"]}
    data["places"], gone = (town_tidy.tidy if a.town in town_tidy.TOWNS else town_tidy.basics)(data["places"], a.town)
    data["hidden"] = sorted(before - {p["id"] for p in data["places"]})  # still on the map: kept if someone added to it
    print(f"tidied: {len(gone)} left out", *gone, sep="\n  ")
    data["places"], once, twice = same_place.merge(data["places"], a.town)
    if once:
        data["same"] = once
        print(f"one place under two names: {len(twice)}", *twice, sep="\n  ")
    with gzip.open(out, "wt", encoding="utf-8", compresslevel=9) as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {out}: {len(data['places'])} places, {len(data['localities'])} localities, {out.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
