"""Bengaluru's metro stations for the station pages: data/metro-stations.json, and the positions in wasm/metro/src/data.rs.

    python scripts/metro_stations.py          (needs pyarrow; reads Overture's public copy of OpenStreetMap)

The lines and their order are the planner's own (data.rs), and the script stops when the metro fares file
(frontend/src/components/metroFares.json, made from another source) has them in another order. Positions are the stations
of the Namma Metro network in OpenStreetMap. After a run: scripts/build-wasm.sh when data.rs has changed, then the tests.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

RELEASE = "2026-11-18.0"
BOX = (12.75, 13.15, 77.35, 77.85)
ROOT = Path(__file__).resolve().parents[1]
RUST, OUT = ROOT / "wasm/metro/src/data.rs", ROOT / "data/metro-stations.json"
# Our name -> OpenStreetMap's, where they differ by more than spelling.
MAP_NAMES = {
    "MG Road": "Mahatma Gandhi Road", "Vidhana Soudha": "Dr. B. R. Ambedkar Station, Vidhana Soudha",
    "Central College": "Sir M. Visvesvaraya Stn., Central College", "Majestic (Kempegowda)": "Nadaprabhu Kempegowda Station, Majestic",
    "City Railway Station": "Krantivira Sangolli Rayanna Railway Station", "Hosahalli": "Sri Balagangadharanatha Swamiji Station, Hosahalli",
    "Mysuru Road": "Mysore Road", "Bilekahalli IIMB": "IIMB", "NS Palya - JP Nagar 4th Phase": "JP Nagar 4th Phase",
    "SG Palya (Suddagunte Palya)": "Tavarekere", "Hebbagodi": "Biocon Hebbagodi", "Bommasandra": "Delta Electronics Bommasandra",
    "Krishnarajapura (KR Puram)": "Krishnarajapura", "Nallurhalli": "Nallurahalli", "Manjunathanagar": "Manjunathanagara",
    "Jayaprakash Nagar": "Jaya Prakash Nagar", "Yeshwanthpur": "Yeshwantpur",
}
KANNADA = {"purple": "ನೇರಳೆ ಮಾರ್ಗ", "green": "ಹಸಿರು ಮಾರ್ಗ", "yellow": "ಹಳದಿ ಮಾರ್ಗ", "pink": "ಗುಲಾಬಿ ಮಾರ್ಗ"}


def on_the_map() -> dict[str, tuple[float, float]]:
    import pyarrow.fs as pfs
    import pyarrow.parquet as pq

    s, n, w, e = BOX
    fs = pfs.S3FileSystem(anonymous=True, region="us-west-2")
    out: dict[str, tuple[float, float]] = {}
    for f in fs.get_file_info(pfs.FileSelector(f"overturemaps-us-west-2/release/{RELEASE}/theme=base/type=infrastructure/")):
        pf = pq.ParquetFile(f.path, filesystem=fs)
        names = [pf.metadata.schema.column(i).path for i in range(pf.metadata.num_columns)]
        x, y = names.index("bbox.xmin"), names.index("bbox.ymin")
        keep = [g for g in range(pf.metadata.num_row_groups) for a, b in [(pf.metadata.row_group(g).column(x).statistics,
                pf.metadata.row_group(g).column(y).statistics)] if a.min <= e and a.max >= w and b.min <= n and b.max >= s]
        for r in pf.read_row_groups(keep, columns=["names", "class", "bbox", "source_tags"]).to_pylist() if keep else ():
            b = r["bbox"]
            if (r["class"] == "subway_station" and w <= b["xmin"] <= e and s <= b["ymin"] <= n
                    and dict(r["source_tags"] or ()).get("network") == "Namma Metro"):
                out[r["names"]["primary"]] = (round((b["ymin"] + b["ymax"]) / 2, 5), round((b["xmin"] + b["xmax"]) / 2, 5))
    return out


def key(name: str) -> str:
    return re.sub(r"[^a-z]", "", name.lower())


def main() -> None:
    rust = RUST.read_text(encoding="utf-8")
    fares = json.loads((ROOT / "frontend/src/components/metroFares.json").read_text(encoding="utf-8"))
    kannada = {s["id"]: s["kn"].removesuffix(" ಮೆಟ್ರೋ") for s in fares["stations"]}
    before = json.loads(OUT.read_text(encoding="utf-8"))["stations"]
    named = {s[0]: s[1] for s in before} if isinstance(before[0], list) else {s["name"]: s["name_local"] for s in before}
    few = set() if isinstance(before[0], list) else {s["name"] for s in before if s.get("few")}
    lines, fare = [], {}
    for lid, name, colour, stops in re.findall(r'id: "(\w+)",\s+name: "([^"]+)",\s+colour: "([^"]+)",\s+stations: &\[(.*?)\]', rust, re.S):
        stops = re.findall(r'"([^"]+)"', stops)
        ids = fares["lines"][lid]
        assert len(ids) == len(stops), f"{name}: {len(stops)} stations here, {len(ids)} in the fares file"
        if key(ids[0])[:4] != key(stops[0])[:4]:
            ids = ids[::-1]
        for stop, fid in zip(stops, ids):
            assert fare.setdefault(stop, fid) == fid, f"{stop}: another station in the fares file"
        lines.append({"id": lid, "name": name, "name_local": KANNADA[lid], "colour": colour, "stops": stops})
    found = {key(n): p for n, p in on_the_map().items()}
    stations = []
    for name in dict.fromkeys(s for x in lines for s in x["stops"]):
        lat, lon = found[key(MAP_NAMES.get(name, name))]
        stations.append({"slug": re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-"), "name": name, "name_local": named.get(name) or kannada[fare[name]],
                         "lat": lat, "lon": lon, "fare": fare[name], **({"few": True} if name in few else {})})
    OUT.write_text(json.dumps({
        "source": "Lines: wasm/metro/src/data.rs, the same order in metroFares.json (scripts/metro_stations.py). Positions: © OpenStreetMap "
                  "contributors (ODbL), read from Overture Maps " + RELEASE + ". few: too little around it for search engines.",
        "lines": lines, "stations": stations}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    rows = "".join(f'    ("{s["name"]}", {s["lat"]:.5f}, {s["lon"]:.5f}),\n' for s in stations)
    head = "pub const POSITIONS: &[(&str, f64, f64)] = &[\n"
    a = rust.index(head) + len(head)
    RUST.write_text(rust[:a] + rows + rust[rust.index("];", a):], encoding="utf-8")
    print(len(stations), "stations,", len(lines), "lines")


if __name__ == "__main__":
    main()
