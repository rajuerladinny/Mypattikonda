"""Opening hours, phone numbers and food details for an area list, from OpenStreetMap and Overture Maps only.

    python scripts/place_details.py --area data/places/kodigehalli.json --out data/places/details/kodigehalli.json

* OpenStreetMap (ODbL): `opening_hours`, `phone`, `contact:phone`, `contact:mobile` tags, fetched live from Overpass
  for the OSM rows in the list (ids like osm-node-123 / osm-way-123).
* Overture Maps Places (CDLA-Permissive-2.0): `phones`, for the Overture rows (ids like ovt-<first 24 of the uuid>),
  read anonymously from the public release on S3 (needs pyarrow).

Nothing here comes from Google Maps. Phones are kept only for shops and services, never for apartments or houses
(a number there can be a person's). Numbers that don't look like Indian phone numbers are dropped.
Food places (restaurants, cafes, bakeries) also get
* "diet": "veg" (pure veg), "both" (veg and non-veg), "veg-options" or "non-veg", and
* "food": up to two kinds of food ("south_indian", "biryani", "chinese", ...),
with "fsrc" saying where they came from. Order of trust: OSM `diet:*` / `cuisine` tags, then the Overture category,
then only what the place's own name says outright ("Pure Veg", "Chicken", "Biryani"). Nothing is guessed from
words like "Udupi" or "Biryani" for veg / non-veg.
Writes one line per place: {"<id>": {"hours": "...", "phone": "+91...", "src": "osm|overture", "diet": ..., "food": [...]}}.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

OVERPASS = "https://overpass-api.de/api/interpreter"
UA = {"User-Agent": "ManaOoru/1.0 (https://mana-ooru.com; open-source town guide)"}
NO_PHONE = {"apartments", "parks", "places-of-worship", "transport-stops"}
FOOD = {"restaurants", "cafes-juice", "bakeries"}

# OSM cuisine values -> our kinds of food (unknown values are dropped)
OSM_FOOD = {
    "south_indian": "south_indian", "karnataka": "south_indian", "udupi": "south_indian", "north_indian": "north_indian",
    "punjabi": "north_indian", "rajasthani": "north_indian", "mughlai": "north_indian", "andhra": "andhra",
    "kerala": "kerala", "indian": "indian", "biryani": "biryani", "chinese": "chinese", "asian": "asian",
    "pizza": "pizza", "burger": "burger", "chaat": "chaat", "chats": "chaat", "shawarma": "shawarma", "kebab": "kebab",
    "arab": "arabian", "momos": "momos", "chicken": "chicken", "fish": "seafood", "seafood": "seafood",
    "barbecue": "barbecue", "italian": "italian", "pasta": "italian", "mexican": "mexican", "tex-mex": "mexican",
    "japanese": "japanese", "korean": "korean", "thai": "thai", "international": "continental", "global": "continental",
    "continental": "continental", "american": "continental", "french": "continental", "coffee_shop": "coffee",
    "tea": "tea", "bubble_tea": "tea", "juice": "juice", "ice_cream": "ice_cream", "dessert": "desserts",
    "donut": "desserts", "sweets": "sweets", "cake": "cakes", "sandwich": "sandwich", "roll": "rolls",
}
# Overture taxonomy -> kinds of food
OVT_FOOD = {
    "indian_restaurant": "indian", "south_indian_restaurant": "south_indian", "asian_restaurant": "asian",
    "pan_asian_restaurant": "asian", "chinese_restaurant": "chinese", "indo_chinese_restaurant": "chinese",
    "dim_sum_restaurant": "chinese", "fast_food_restaurant": "fast_food", "ice_cream_shop": "ice_cream",
    "coffee_shop": "coffee", "smoothie_juice_bar": "juice", "dessert_shop": "desserts", "donut_shop": "desserts",
    "cupcake_shop": "cakes", "patisserie_cake_shop": "cakes", "pizza_restaurant": "pizza",
    "barbecue_restaurant": "barbecue", "bar_and_grill_restaurant": "bar_grill", "gastropub": "bar_grill",
    "chicken_restaurant": "chicken", "seafood_restaurant": "seafood", "breakfast_and_brunch_restaurant": "breakfast",
    "arabian_restaurant": "arabian", "burger_restaurant": "burger", "italian_restaurant": "italian",
    "thai_restaurant": "thai", "sushi_restaurant": "japanese", "sandwich_shop": "sandwich", "buffet_restaurant": "buffet",
}
NAME_FOOD = [
    (r"biri?yani", "biryani"), (r"pizz", "pizza"), (r"shawarma", "shawarma"), (r"momos?", "momos"),
    (r"burger", "burger"), (r"chinese|noodles?|chow ?mein", "chinese"), (r"andhra", "andhra"),
    (r"chaats?|chats|pani ?puri", "chaat"), (r"juices?", "juice"), (r"ice ?creams?|creamery|gelato", "ice_cream"),
    (r"dosa|darshini|udupi|idli|tiffins?", "south_indian"), (r"punjab\w*|dhaba", "north_indian"),
    (r"kerala|malabar", "kerala"), (r"cakes?", "cakes"), (r"sweets|mithai", "sweets"), (r"chai|tea", "tea"),
    (r"coffee|kaapi", "coffee"), (r"keb[ae]b|kabab", "kebab"), (r"chicken", "chicken"), (r"sea ?food|fish", "seafood"),
]
NON_VEG_FOOD = {"chicken", "seafood", "kebab", "shawarma"}
NAME_VEG = re.compile(r"\b(pure\s*veg\w*|veg\.?|vegetarian|vegan|jain)(\b|$)", re.I)
NAME_NON_VEG = re.compile(r"\b(non[\s-]*veg\w*|chicken|mutton|meat|fish|sea ?food|keb[ae]b|kabab|shawarma|military)\b", re.I)


def osm_diet(t: dict) -> str | None:
    veg, non = t.get("diet:vegetarian"), t.get("diet:non-vegetarian")
    if veg == "only" or t.get("diet:vegan") == "only" or non == "no":
        return "veg"
    if veg == "yes" and non == "yes":
        return "both"
    if non in ("yes", "only") or veg == "no":
        return "non-veg"
    if veg == "yes" or t.get("diet:vegan") == "yes":
        return "veg-options"
    return None


def name_food(name: str) -> tuple[str | None, list[str]]:
    """What a place's own name says outright."""
    veg = bool(NAME_VEG.search(name)) and not re.search(r"non[\s-]*veg", name, re.I)
    non = bool(NAME_NON_VEG.search(name))
    diet = "veg" if veg and not non else "non-veg" if non and not veg else None
    kinds = [k for rx, k in NAME_FOOD if re.search(rf"\b({rx})\b", name, re.I)]
    return diet, list(dict.fromkeys(kinds))[:2]


def food_record(diet: str | None, kinds: list[str], src: str, name: str) -> dict:
    """Fill gaps from the name; non-veg only from explicit meat dishes."""
    rec, fsrc = {}, set()
    if diet:
        rec["diet"] = diet
        fsrc.add(src)
    if kinds:
        rec["food"] = list(dict.fromkeys(kinds))[:2]
        fsrc.add(src)
    n_diet, n_kinds = name_food(name)
    if "diet" not in rec and (d := n_diet or ("non-veg" if set(rec.get("food", [])) & NON_VEG_FOOD else None)):
        rec["diet"] = d
        fsrc.add("name" if n_diet else src)
    if "food" not in rec and n_kinds:
        rec["food"] = n_kinds
        fsrc.add("name")
    if rec:
        rec["fsrc"] = "+".join(sorted(fsrc))
    return rec


def indian_phone(raw: str | None) -> str | None:
    """+91 and ten digits for a mobile or a landline with its STD code; None for anything else."""
    if not raw:
        return None
    for part in re.split(r"[;,/]", raw):
        d = re.sub(r"\D", "", part)
        if d.startswith("0091"):
            d = d[4:]
        elif d.startswith("91") and len(d) == 12:
            d = d[2:]
        elif d.startswith("0") and len(d) == 11:
            d = d[1:]
        if len(d) == 10 and d[0] in "6789":
            return "+91" + d
        if len(d) == 10 and d[0] in "2345":  # landline: STD code + number (e.g. 80 for Bengaluru)
            return "+91" + d
    return None


def osm_details(ids: dict[str, list[str]], anchor: tuple[float, float], radius_m: int) -> dict[str, dict]:
    lat, lon = anchor
    q = (f"[out:json][timeout:120];(nwr(around:{radius_m},{lat},{lon})[opening_hours];"
         f"nwr(around:{radius_m},{lat},{lon})[phone];nwr(around:{radius_m},{lat},{lon})[\"contact:phone\"];"
         f"nwr(around:{radius_m},{lat},{lon})[\"contact:mobile\"];nwr(around:{radius_m},{lat},{lon})[cuisine];"
         f"nwr(around:{radius_m},{lat},{lon})[~\"^diet:\"~\".\"];);out tags;")
    for attempt in range(5):
        try:
            body = urllib.parse.urlencode({"data": q}).encode()
            got = json.loads(urllib.request.urlopen(urllib.request.Request(OVERPASS, body, UA), timeout=180).read())
            break
        except Exception as e:  # Overpass is busy now and then
            print("overpass retry", attempt + 1, e)
            time.sleep(20 * (attempt + 1))
    else:
        raise SystemExit("Overpass did not answer")
    out = {}
    for el in got["elements"]:
        key = f"osm-{el['type']}-{el['id']}"
        if key not in ids:
            continue
        t = el.get("tags", {})
        rec = {}
        if (h := (t.get("opening_hours") or "").strip()) and len(h) <= 120:
            rec["hours"] = h
        if ids[key][0] not in NO_PHONE and (p := indian_phone(t.get("phone") or t.get("contact:phone") or t.get("contact:mobile"))):
            rec["phone"] = p
        if rec:
            rec["src"] = "osm"
        if ids[key][0] in FOOD:
            kinds = [OSM_FOOD[c] for c in re.split(r"[;,]", (t.get("cuisine") or "").lower()) if c.strip() in OSM_FOOD]
            rec |= food_record(osm_diet(t), kinds, "osm", ids[key][1])
        if rec:
            out[key] = rec
    return out


def overture_phones(prefixes: dict[str, tuple[str, str]], anchor: tuple[float, float], radius_km: float, release: str) -> dict[str, dict]:
    import pyarrow.fs as pfs
    import pyarrow.parquet as pq
    lat, lon = anchor
    dlat = radius_km / 111.32
    dlon = radius_km / (111.32 * math.cos(math.radians(lat)))
    S, N, W, E = lat - dlat, lat + dlat, lon - dlon, lon + dlon
    fs = pfs.S3FileSystem(anonymous=True, region="us-west-2")
    files = fs.get_file_info(pfs.FileSelector(f"overturemaps-us-west-2/release/{release}/theme=places/type=place/"))
    out = {}
    for fi in files:
        pf = pq.ParquetFile(fi.path, filesystem=fs)
        md = pf.metadata
        names = [md.schema.column(i).path for i in range(md.num_columns)]
        ix = {k: names.index(k) for k in ("bbox.xmin", "bbox.xmax", "bbox.ymin", "bbox.ymax")}
        keep = [g for g in range(md.num_row_groups)
                if not ((st := {k: md.row_group(g).column(i).statistics for k, i in ix.items()})["bbox.xmax"].max < W
                        or st["bbox.xmin"].min > E or st["bbox.ymax"].max < S or st["bbox.ymin"].min > N)]
        if not keep:
            continue
        for r in pf.read_row_groups(keep, columns=["id", "phones", "bbox", "taxonomy"]).to_pylist():
            b = r["bbox"]
            if not (W <= b["xmin"] <= E and S <= b["ymin"] <= N):
                continue
            key = "ovt-" + r["id"][:24]
            if key not in prefixes:
                continue
            cat, name = prefixes[key]
            rec = {}
            if cat not in NO_PHONE:
                for raw in r["phones"] or []:
                    if p := indian_phone(raw):
                        rec = {"phone": p, "src": "overture"}
                        break
            if cat in FOOD:
                tax = [(r["taxonomy"] or {}).get("primary")] + list((r["taxonomy"] or {}).get("alternates") or [])
                diet = "veg" if {"vegetarian_restaurant", "vegan_restaurant"} & set(tax) else None
                rec |= food_record(diet, [OVT_FOOD[c] for c in tax if c in OVT_FOOD], "overture", name)
            if rec:
                out[key] = rec
        print(fi.path.rsplit("/", 1)[-1], len(keep), "row groups,", len(out), "phones so far", flush=True)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--area", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--radius", type=float, default=6.0, help="km around the anchor")
    ap.add_argument("--release", default="2026-11-18.0")
    a = ap.parse_args()
    data = json.loads(a.area.read_text())
    anchor = (data["anchor"]["lat"], data["anchor"]["lon"])
    osm_ids = {p["id"]: [p["category"], p["name"]] for p in data["places"] if p["id"].startswith("osm-")}
    ovt = {p["id"]: (p["category"], p["name"]) for p in data["places"] if p["id"].startswith("ovt-")}
    details = osm_details(osm_ids, anchor, int(a.radius * 1000))
    print("OSM:", len(details), "places with hours or a phone")
    for k, v in overture_phones(ovt, anchor, a.radius, a.release).items():
        details.setdefault(k, v)
    # Food places neither source tagged: the name alone (e.g. "Kaveri Vaibhav Pure Veg", "Ambur Dum Biryani")
    for p in data["places"]:
        if p["category"] in FOOD and "fsrc" not in details.get(p["id"], {}) and (rec := food_record(None, [], "", p["name"])):
            details.setdefault(p["id"], {}).update(rec)
    lines = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in sorted(details.items()))
    a.out.write_text("{\n" + lines + "\n}\n")
    print("written", len(details), "places to", a.out,
          "| hours:", sum("hours" in v for v in details.values()), "| phones:", sum("phone" in v for v in details.values()),
          "| diet:", sum("diet" in v for v in details.values()), "| food:", sum("food" in v for v in details.values()))


if __name__ == "__main__":
    main()
