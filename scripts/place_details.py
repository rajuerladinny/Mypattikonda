"""Opening hours and phone numbers for an area list, from OpenStreetMap and Overture Maps only.

    python scripts/place_details.py --area data/places/kodigehalli.json --out data/places/details/kodigehalli.json

* OpenStreetMap (ODbL): `opening_hours`, `phone`, `contact:phone`, `contact:mobile` tags, fetched live from Overpass
  for the OSM rows in the list (ids like osm-node-123 / osm-way-123).
* Overture Maps Places (CDLA-Permissive-2.0): `phones`, for the Overture rows (ids like ovt-<first 24 of the uuid>),
  read anonymously from the public release on S3 (needs pyarrow).

Nothing here comes from Google Maps. Phones are kept only for shops and services, never for apartments or houses
(a number there can be a person's). Numbers that don't look like Indian phone numbers are dropped.
Writes one line per place: {"<id>": {"hours": "...", "phone": "+91...", "src": "osm|overture"}}.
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
         f"nwr(around:{radius_m},{lat},{lon})[\"contact:mobile\"];);out tags;")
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
            out[key] = rec | {"src": "osm"}
    return out


def overture_phones(prefixes: dict[str, str], anchor: tuple[float, float], radius_km: float, release: str) -> dict[str, dict]:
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
        for r in pf.read_row_groups(keep, columns=["id", "phones", "bbox"]).to_pylist():
            b = r["bbox"]
            if not (W <= b["xmin"] <= E and S <= b["ymin"] <= N) or not r["phones"]:
                continue
            key = "ovt-" + r["id"][:24]
            if key in prefixes and prefixes[key] not in NO_PHONE:
                for raw in r["phones"]:
                    if p := indian_phone(raw):
                        out[key] = {"phone": p, "src": "overture"}
                        break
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
    osm_ids = {p["id"]: [p["category"]] for p in data["places"] if p["id"].startswith("osm-")}
    ovt = {p["id"]: p["category"] for p in data["places"] if p["id"].startswith("ovt-")}
    details = osm_details(osm_ids, anchor, int(a.radius * 1000))
    print("OSM:", len(details), "places with hours or a phone")
    for k, v in overture_phones(ovt, anchor, a.radius, a.release).items():
        details.setdefault(k, v)
    lines = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in sorted(details.items()))
    a.out.write_text("{\n" + lines + "\n}\n")
    print("written", len(details), "places to", a.out,
          "| hours:", sum("hours" in v for v in details.values()), "| phones:", sum("phone" in v for v in details.values()))


if __name__ == "__main__":
    main()
