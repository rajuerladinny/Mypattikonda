"""Overture Maps Places around a point, as a CSV for scripts/area_import.py.

    python scripts/overture_fetch.py --anchor 13.0358,77.5970 --radius 5 --out cache/hebbal-overture.csv
    python scripts/overture_fetch.py --anchor 12.9716,77.5946 --radius 20 --localities --out cache/bengaluru-localities.csv

--localities reads Overture's divisions instead (neighbourhoods, suburbs, villages: name, local-language name (--lang,
Kannada by default; te for Hyderabad), centre), for
scripts/city_import.py's "choose your area" list and the area name of each place.

Reads the public Overture release on S3 anonymously (needs pyarrow: pip install pyarrow) and keeps only the
row groups whose bounding boxes overlap the area, so it downloads a few hundred MB, not the whole world.
Overture Maps Places: CDLA-Permissive-2.0 (Apache-2.0 / CC0 for some records).
"""

from __future__ import annotations

import argparse
import csv
import math

import pyarrow.fs as pfs
import pyarrow.parquet as pq

RELEASE = "2026-11-18.0"
LOCALITY_SUBTYPES = ("neighborhood", "microhood", "macrohood", "locality")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--anchor", required=True)
    ap.add_argument("--radius", type=float, default=5.0, help="km")
    ap.add_argument("--release", default=RELEASE)
    ap.add_argument("--out", required=True)
    ap.add_argument("--localities", action="store_true", help="divisions (neighbourhoods…) instead of places")
    ap.add_argument("--lang", default="kn", help="the city's own language for locality names (kn, te…)")
    a = ap.parse_args()
    lat, lon = (float(x) for x in a.anchor.split(","))
    dlat = a.radius / 111.32
    dlon = a.radius / (111.32 * math.cos(math.radians(lat)))
    S, N, W, E = lat - dlat, lat + dlat, lon - dlon, lon + dlon
    fs = pfs.S3FileSystem(anonymous=True, region="us-west-2")
    theme = "theme=divisions/type=division" if a.localities else "theme=places/type=place"
    files = fs.get_file_info(pfs.FileSelector(f"overturemaps-us-west-2/release/{a.release}/{theme}/"))
    rows = []
    for fi in files:
        pf = pq.ParquetFile(fi.path, filesystem=fs)
        md = pf.metadata
        names = [md.schema.column(i).path for i in range(md.num_columns)]
        ix = {k: names.index(k) for k in ("bbox.xmin", "bbox.xmax", "bbox.ymin", "bbox.ymax")}
        keep = []
        for g in range(md.num_row_groups):
            st = {k: md.row_group(g).column(i).statistics for k, i in ix.items()}
            if st["bbox.xmax"].max < W or st["bbox.xmin"].min > E or st["bbox.ymax"].max < S or st["bbox.ymin"].min > N:
                continue
            keep.append(g)
        if not keep:
            continue
        cols = ["id", "names", "subtype", "bbox"] if a.localities else ["id", "names", "basic_category", "bbox", "confidence"]
        for r in pf.read_row_groups(keep, columns=cols).to_pylist():
            b = r["bbox"]
            if a.localities:
                if r["subtype"] in LOCALITY_SUBTYPES and W <= b["xmin"] <= E and S <= b["ymin"] <= N:
                    names = r["names"] or {}
                    common = dict(names.get("common") or [])
                    rows.append([r["id"], names.get("primary"), common.get(a.lang) or "", r["subtype"],
                                 round((b["ymin"] + b["ymax"]) / 2, 6), round((b["xmin"] + b["xmax"]) / 2, 6)])
                continue
            if W <= b["xmin"] <= E and S <= b["ymin"] <= N:
                rows.append([r["id"], (r["names"] or {}).get("primary"), r["basic_category"],
                             round((b["ymin"] + b["ymax"]) / 2, 6), round((b["xmin"] + b["xmax"]) / 2, 6), r["confidence"]])
        print(fi.path.rsplit("/", 1)[-1], len(keep), "row groups,", len(rows), "places so far", flush=True)
    with open(a.out, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["id", "name", f"name_{a.lang}", "kind", "lat", "lon"] if a.localities else ["id", "name", "category", "lat", "lon", "confidence"])
        w.writerows(rows)
    print("places:", len(rows))


if __name__ == "__main__":
    main()
