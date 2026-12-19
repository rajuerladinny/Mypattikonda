"""Wrong-place sweep: find places in an area list whose own address says they are somewhere else.

    python scripts/area_sweep.py --area data/places/kodigehalli.json            # report only
    python scripts/area_sweep.py --area data/places/kodigehalli.json --apply    # make the changes

Overture Maps sometimes pins a place near the area while its address is in another town (a Coorg OYO, an Apollo
Pharmacy in Dandeli) or a distant part of Bengaluru. Reads the addresses of the list's Overture rows from the public
Overture release (needs pyarrow) and applies `address_verdict`:
* another town in the address: the place is removed (with its line in data/places/details/<area>.json);
* a distant part of Bengaluru, a branch name ("... Jayanagar"): marked "check", hidden until residents
  or an editor confirm it is really here.
REVIEWED holds the few addresses no rule can read safely, each looked at by hand. Ids from residents (added-…) and
places already confirmed by residents are never touched. Nothing comes from Google Maps.
"""

from __future__ import annotations

import argparse
import json
import math
import re
from pathlib import Path

# Wrong-place sweep : Overture sometimes pins a place near the area while its own address is
# elsewhere (a Coorg OYO, an Apollo Pharmacy in Dandeli). Another town in the address: the place is dropped.
# A distant part of Bengaluru in the address (or a branch name like "Nandhini Restaurant Jayanagar"): residents check it.
OTHER_TOWN = re.compile(r"\b(udupi|hassan|shimoga|shivamogga|davanagere|davangere|dandeli|uttara kannada|devanahalli town|"
                        r"mangalore|mangaluru|mysore|mysuru|hubli|dharwad|belgaum|belagavi|tumkur|tumakuru|coorg|madikeri|"
                        r"chennai|hyderabad|mumbai|navi mumbai|pune|coimbatore|kochi|chittoor)\b", re.I)
FAR_AREA = re.compile(r"\b(ulsoor|halasuru|cambridge (main )?road|rajajinagar|dr\.? rajkumar road|j\.? ?p\.? nagar|"
                      r"bannerghatta|jayanagar|yelahanka|vajram tiara|sathnur|girinagar|chikka adugodi|r\.? ?t\.? ?nagar|"
                      r"nagavara|manyata|kempapura|hennur|goddalahalli|koramangala|indiranagar|malleswaram|malleshwaram|"
                      r"basavanagudi|btm layout|hsr layout|electronic city|peenya|orion mall|bommasandra|kiadb industrial area, hosakote|"
                      r"dommasandra circle|at hoskote)\b", re.I)


def address_verdict(name: str, address: str, postcode: str = "") -> str | None:
    """"other-town" (drop it), "far" (residents check it) or None, from a place's own name and address."""
    # Postcodes are unreliable. A road named after a town alone is ambiguous.
    if re.search(r"\bmysore main road\b", address, re.I) and postcode.strip() == "562117":
        return "other-town"
    towns = re.sub(r"\b(?:mysore|mysuru|tumkur|tumakuru|chennai|hyderabad|mumbai) (?:main )?(?:road|rd)\b", "", address, flags=re.I)
    if OTHER_TOWN.search(towns):
        return "other-town"
    if FAR_AREA.search(address) or FAR_AREA.search(name):
        return "far"
    return None

# Looked at by hand: the address is plainly elsewhere, but no rule word says so.
# Key manual decisions by source ID. A new branch can share the same name.
REVIEWED = {
    # Fresh Mart
    "ovt-96a50ee3-10a4-4d46-8f98-": ("other-town", "New Satara CHS, Sector 14, PIN 400709: Navi Mumbai"),
    # Fresh and Honest Cafe
    "ovt-09372ca0-18c0-4fb6-8942-": ("other-town", "Saibaba Colony, PIN 641011: Coimbatore"),
    # Kesari punjab
    "ovt-495683c6-dcb1-4fb0-a635-": ("other-town", "Maharaj Street, PIN 341125: Rajasthan"),
    # Narayana Hrudayalaya
    "ovt-22ee218b-65c9-4eb4-afb1-": ("far", "258/A is the Bommasandra campus, about 25 km away"),
    # Rule words that are only landmarks or other branches here: kept.
    # S R Child and Family Health Care
    "ovt-d998798c-f161-4044-afef-": ("keep", "'Near Udupi Parkk Hotel' is a hotel's name"),
    # Amuktamalyada - Telugu Meals & Biryani
    "ovt-5aa62874-be75-4ae1-b5b1-": ("keep", "Kundalahalli Gate, 'opposite Mysore Cafe'"),
    # Mooch Marod
    "ovt-b39ac634-2c77-43db-bd73-": ("keep", "address lists all its branches, Whitefield among them"),
}


def overture_addresses(ids: set[str], anchor: tuple[float, float], radius_km: float, release: str) -> dict[str, dict]:
    import pyarrow.fs as pfs
    import pyarrow.parquet as pq
    lat, lon = anchor
    dlat, dlon = radius_km / 111.32, radius_km / (111.32 * math.cos(math.radians(lat)))
    S, N, W, E = lat - dlat, lat + dlat, lon - dlon, lon + dlon
    fs = pfs.S3FileSystem(anonymous=True, region="us-west-2")
    out = {}
    for fi in fs.get_file_info(pfs.FileSelector(f"overturemaps-us-west-2/release/{release}/theme=places/type=place/")):
        pf = pq.ParquetFile(fi.path, filesystem=fs)
        md = pf.metadata
        names = [md.schema.column(i).path for i in range(md.num_columns)]
        ix = {k: names.index(k) for k in ("bbox.xmin", "bbox.xmax", "bbox.ymin", "bbox.ymax")}
        keep = [g for g in range(md.num_row_groups)
                if not ((st := {k: md.row_group(g).column(i).statistics for k, i in ix.items()})["bbox.xmax"].max < W
                        or st["bbox.xmin"].min > E or st["bbox.ymax"].max < S or st["bbox.ymin"].min > N)]
        if keep:
            for r in pf.read_row_groups(keep, columns=["id", "addresses"]).to_pylist():
                if (key := "ovt-" + r["id"][:24]) in ids and r["addresses"]:
                    a = r["addresses"][0]
                    out[key] = {"text": " ".join(filter(None, [a.get("freeform"), a.get("locality"), a.get("region")])),
                                "postcode": (a.get("postcode") or "").strip()}
    return out


def sweep_verdicts(rows, addr):
    verdicts = {}
    for p in rows:
        if not p["id"].startswith("ovt-") or p.get("confirmed") or p.get("verified"):
            continue
        got = addr.get(p["id"], {"text": "", "postcode": ""})
        if p["id"] in REVIEWED:
            if REVIEWED[p["id"]][0] != "keep":
                verdicts[p["id"]] = REVIEWED[p["id"]]
        elif v := address_verdict(p["name"], got["text"], got["postcode"]):
            verdicts[p["id"]] = (v, (got["text"] or p["name"])[:90])
    return verdicts


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--area", type=Path, required=True)
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--radius", type=float, default=6.0)
    ap.add_argument("--release", default="2026-11-18.0")
    a = ap.parse_args()
    data = json.loads(a.area.read_text(encoding="utf-8"))
    rows = [p for p in data["places"] if p["id"].startswith("ovt-")]
    addr = overture_addresses({p["id"] for p in rows}, (data["anchor"]["lat"], data["anchor"]["lon"]), a.radius, a.release)
    verdicts = sweep_verdicts(rows, addr)
    by_id = {p["id"]: p for p in data["places"]}
    for kind in ("other-town", "far"):
        print(f"\n{kind}: {sum(v[0] == kind for v in verdicts.values())}")
        for i, (v, why) in sorted(verdicts.items(), key=lambda kv: by_id[kv[0]]["band"]):
            if v == kind:
                p = by_id[i]
                print(f"  {p['band']:>5} m  {'check ' if p.get('check') else 'listed'}  {p['category']:<18} {p['name']}  <- {why}")
    if not a.apply:
        return
    gone = {i for i, (v, _) in verdicts.items() if v == "other-town"}
    far = {i for i, (v, _) in verdicts.items() if v == "far"}
    # Edit only the lines of the places concerned (one place per line), so the file keeps its layout.
    for path, ids_gone in ((a.area, gone), (a.area.parent / "details" / a.area.name, gone)):
        if not path.exists():
            continue
        lines, out = path.read_text(encoding="utf-8").splitlines(), []
        for ln in lines:
            key = ln.strip().split('"')[3] if ln.strip().startswith('{"id":') else ln.strip().split('"')[1] if ln.strip().startswith('"') else ""
            if key in ids_gone:
                continue
            if path == a.area and key in far and '"check":true' not in ln:
                ln = ln.rstrip(",").removesuffix("}") + ',"check":true}' + ("," if ln.endswith(",") else "")
            out.append(ln)
        for j in range(1, len(out)):  # a removed last entry leaves a trailing comma before ] or }
            if out[j].strip() in ("]", "}") and out[j - 1].endswith(","):
                out[j - 1] = out[j - 1][:-1]
        path.write_text("\n".join(out) + "\n", encoding="utf-8")
        json.loads(path.read_text(encoding="utf-8"))  # still valid JSON
    print(f"\nremoved {len(gone)}, marked check {sum(v == 'far' for v, _ in verdicts.values())}")


if __name__ == "__main__":
    main()
