"""Monthly refresh of a city's place list (data/places/city/<town>.json.gz) from the newest Overture Maps release.

    python scripts/city_refresh.py --town bengaluru                 # newest release; writes the file if it changed
    python scripts/city_refresh.py --town bengaluru --dry-run       # report only
    python scripts/city_refresh.py --town bengaluru --release 2026-12-16.0 --summary refresh.md

Steps: find the newest release on Overture's public S3 bucket; stop if the file already has it; fetch the places and
localities around the city's anchor (scripts/overture_fetch.py); rebuild the list with the same rules
(scripts/city_import.py); compare it with the current file; write it.

The comparison (printed, and written to --summary as Markdown for the pull request) counts places that are new,
gone, moved more than 100 m or renamed, overall and per category. It refuses to write a list that lost more than
15% of the places or of a big category: a broken release should not empty the site. --force overrides.

The site picks the new file up at its next deploy: app.bootstrap adds new places and retires the ones that are gone
(their saved positions and checks stay in the database).

Overture Maps Places: CDLA-Permissive-2.0 (Apache-2.0 / CC0 for some records). Nothing from Google Maps.
"""

from __future__ import annotations

import argparse
import gzip
import json
import math
import re
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"
sys.path.insert(0, str(SCRIPTS))
import odd_places  # noqa: E402

BUCKET = "overturemaps-us-west-2/release/"
MAX_LOSS = 0.15  # refuse a list that lost more than this share of places (overall, or of a category with 200+)
BIG_CATEGORY = 200
MOVED_M = 100
SAME_M = 150


def latest_release() -> str:
    import pyarrow.fs as pfs

    fs = pfs.S3FileSystem(anonymous=True, region="us-west-2")
    names = [f.base_name for f in fs.get_file_info(pfs.FileSelector(BUCKET))]
    releases = sorted(n for n in names if re.fullmatch(r"\d{4}-\d{2}-\d{2}\.\d+", n))
    if not releases:
        raise SystemExit("no Overture release found")
    return releases[-1]


def load(path: Path) -> dict:
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        return json.load(fh)


def metres(a: dict, b: dict) -> float:
    dlat = math.radians(b["lat"] - a["lat"])
    dlon = math.radians(b["lon"] - a["lon"]) * math.cos(math.radians((a["lat"] + b["lat"]) / 2))
    return 6371000 * math.hypot(dlat, dlon)


def _norm(name: str) -> str:
    """area_import.norm: the name without case, spaces, punctuation and filler words ("Sri", "Pvt Ltd")."""
    import unicodedata

    t = unicodedata.normalize("NFKC", name).casefold()
    t = re.sub(r"\b(the|sri|shri|shree|apartments?|apts?|pvt|ltd|private|limited)\b", " ", t)
    return "".join(c for c in t if c.isalnum())


def _same_name(a: str, b: str) -> bool:
    return a == b or (min(len(a), len(b)) >= 6 and (a in b or b in a))


def keep_ids(old: dict, new: dict) -> int:
    """A place can come back under a new id: Overture renumbers some places between releases, and a place found in
    OpenStreetMap too takes OSM's id. A new place with the same name (area_import's loose match) as a gone one within
    SAME_M keeps the old id, so the site sees one place (saved positions and checks stay with it). The same category
    and the nearest win when there are several."""
    old_ids, now_ids = {p["id"] for p in old["places"]}, {p["id"] for p in new["places"]}
    grid: dict = {}
    for p in old["places"]:
        if p["id"] not in now_ids:
            grid.setdefault((int(p["lat"] / 0.002), int(p["lon"] / 0.002)), []).append((_norm(p["name"]), p))
    taken: set = set()
    kept = 0
    for p in new["places"]:
        if p["id"] in old_ids:
            continue
        key, gi, gj = _norm(p["name"]), int(p["lat"] / 0.002), int(p["lon"] / 0.002)
        cands = [o for di in (-1, 0, 1) for dj in (-1, 0, 1) for k, o in grid.get((gi + di, gj + dj), ())
                 if o["id"] not in taken and _same_name(k, key) and metres(o, p) <= SAME_M]
        if not cands:
            continue
        best = min(cands, key=lambda o: (o["category"] != p["category"], metres(o, p)))
        taken.add(best["id"])
        p["id"] = best["id"]
        kept += 1
    return kept


def compare(old: dict, new: dict) -> dict:
    """What changed between two city files, overall and per category."""
    was = {p["id"]: p for p in old["places"]}
    now = {p["id"]: p for p in new["places"]}
    added = [now[i] for i in now.keys() - was.keys()]
    gone = [was[i] for i in was.keys() - now.keys()]
    both = [(was[i], now[i]) for i in was.keys() & now.keys()]
    moved = [n for o, n in both if metres(o, n) > MOVED_M]
    renamed = [n for o, n in both if o["name"] != n["name"]]
    recat = [n for o, n in both if o["category"] != n["category"]]
    before, after = Counter(p["category"] for p in old["places"]), Counter(p["category"] for p in new["places"])
    cats = sorted(before.keys() | after.keys(), key=lambda c: -max(before[c], after[c]))
    per = {c: {"before": before[c], "after": after[c],
               "new": sum(p["category"] == c for p in added), "gone": sum(p["category"] == c for p in gone)}
           for c in cats}
    lost = [c for c, v in per.items() if v["before"] >= BIG_CATEGORY and v["after"] < v["before"] * (1 - MAX_LOSS)]
    if len(new["places"]) < len(old["places"]) * (1 - MAX_LOSS):
        lost.insert(0, "all places")
    loc_was = {x["name"] for x in old.get("localities", [])}
    loc_now = {x["name"] for x in new.get("localities", [])}
    return {"before": len(old["places"]), "after": len(new["places"]), "new": len(added), "gone": len(gone),
            "moved": len(moved), "renamed": len(renamed), "recategorised": len(recat), "per_category": per,
            "localities": {"before": len(loc_was), "after": len(loc_now), "new": sorted(loc_now - loc_was),
                           "gone": sorted(loc_was - loc_now)},
            "examples": {"new": sorted((p["name"], p["area"]) for p in added)[:10],
                         "gone": sorted((p["name"], p["area"]) for p in gone)[:10]},
            "too_big_a_loss": lost}


def new_odd(old: dict, new: dict) -> list[str]:
    """New places that look wrong (odd_places.py), for the pull request. The ones from before were looked at already."""
    before = {p["id"] for p in old["places"]}
    return [f"{p['name']} ({p['category']}, {p.get('area') or 'no area'}): {what}. `{p['id']}`"
            for p, _, what in odd_places.odd(new["places"], new.get("localities", [])) if p["id"] not in before]


def summary_md(town: str, old_release: str, release: str, d: dict) -> str:
    lines = [f"Monthly refresh of the {town.title()} city list: Overture Maps release **{release}** "
             f"(was {old_release or 'not recorded'}).", "",
             f"- Places: {d['before']:,} → **{d['after']:,}** ({d['after'] - d['before']:+,})",
             f"- New: {d['new']:,} · Gone (closed or no longer listed): {d['gone']:,}",
             f"- Moved more than {MOVED_M} m: {d['moved']:,} · Renamed: {d['renamed']:,} · "
             f"Changed category: {d['recategorised']:,}",
             f"- Same place under a new id (kept the old one): {d.get('kept_ids', 0):,}",
             f"- Positions from OpenStreetMap: {d.get('osm_before', 0):,} → {d.get('osm_after', 0):,}"
             + (f" ({d['osm_note']})" if d.get("osm_note") else ""),
             f"- Areas in the picker: {d['localities']['before']:,} → {d['localities']['after']:,}"
             f" (+{len(d['localities']['new'])}, −{len(d['localities']['gone'])})", ""]
    if d["too_big_a_loss"]:
        lines += [f"⚠️ **Big drop in: {', '.join(d['too_big_a_loss'])}.** Check before merging.", ""]
    lines += ["| Category | Before | After | New | Gone |", "| --- | ---: | ---: | ---: | ---: |"]
    for c, v in d["per_category"].items():
        lines.append(f"| {c} | {v['before']:,} | {v['after']:,} | {v['new']:,} | {v['gone']:,} |")
    for key, label in (("new", "Some new places"), ("gone", "Some places gone")):
        if d["examples"][key]:
            lines += ["", f"{label}: " + "; ".join(f"{n} ({a})" for n, a in d["examples"][key])]
    for key, label in (("new", "New areas"), ("gone", "Areas gone")):
        if d["localities"][key]:
            lines += ["", f"{label}: " + ", ".join(d["localities"][key][:30])
                      + (" …" if len(d["localities"][key]) > 30 else "")]
    if d.get("odd"):
        lines += ["", f"**New places to check: {len(d['odd'])}.** Wrong ones go into data/places/city/left-out.json with the reason."]
        lines += [f"- {x}" for x in d["odd"][:40]] + (["- …"] if len(d["odd"]) > 40 else [])
    lines += ["", "The site adds the new places and retires the gone ones at its next deploy (app.bootstrap). "
              "Positions only, from Overture Maps Places and OpenStreetMap; not visited by Mana Ooru. Made by scripts/city_refresh.py."]
    return "\n".join(lines) + "\n"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--town", default="bengaluru")
    ap.add_argument("--release", help="an Overture release such as 2026-12-16.0 (default: the newest)")
    ap.add_argument("--cache", type=Path, help="keep the fetched CSVs here (default: a temporary folder)")
    ap.add_argument("--summary", type=Path, help="write the Markdown summary here")
    ap.add_argument("--dry-run", action="store_true", help="compare only; don't write the city file")
    ap.add_argument("--force", action="store_true", help="refresh even if the release is the same or the drop is big")
    ap.add_argument("--osm", type=Path, help="OpenStreetMap elements already fetched (scripts/osm_tiles.py output)")
    ap.add_argument("--fetch-osm", action="store_true",
                    help="fetch OpenStreetMap for the city with scripts/osm_tiles.py (public Overpass server; ~30 min)")
    a = ap.parse_args()
    path = ROOT / "data" / "places" / "city" / f"{a.town}.json.gz"
    old = load(path)
    release = a.release or latest_release()
    old_release = old.get("release", "")
    with_osm = bool(a.osm or a.fetch_osm)
    if release == old_release and not a.force and not with_osm:
        print(f"{a.town}: already on Overture release {release}; nothing to do")
        return
    anchor = old["anchor"]
    radius = str(old.get("radius_km", 20))
    centre = f"{anchor['lat']},{anchor['lon']}"
    lang = old.get("lang", "kn")  # the language of area names: Kannada (Bengaluru), Telugu (Hyderabad)
    with tempfile.TemporaryDirectory() as tmp:
        cache = a.cache or Path(tmp)
        cache.mkdir(parents=True, exist_ok=True)
        places, locs, out = cache / f"{a.town}-{release}-places.csv", cache / f"{a.town}-{release}-localities.csv", \
            Path(tmp) / f"{a.town}.json.gz"
        run = [sys.executable, str(SCRIPTS / "overture_fetch.py"), "--anchor", centre, "--radius", radius,
               "--release", release]
        if not places.exists():
            subprocess.run(run + ["--out", str(places)], check=True)
        if not locs.exists():
            subprocess.run(run + ["--localities", "--lang", lang, "--out", str(locs)], check=True)
        osm, osm_note = a.osm, ""
        if a.fetch_osm and not osm:
            osm = cache / f"{a.town}-osm.json"
            if not osm.exists():
                try:
                    subprocess.run([sys.executable, str(SCRIPTS / "osm_tiles.py"), "--anchor", centre, "--radius", radius,
                                    "--out", str(osm)], check=True)
                except subprocess.CalledProcessError:
                    osm, osm_note = None, "OpenStreetMap could not be fetched this time (Overpass refused or timed out)."
        had_osm = sum(p.get("pos") == "osm" for p in old["places"])
        if osm is None and release == old_release and not a.force:
            print(f"{a.town}: {osm_note} Overture is still on {release}; nothing to do")
            return
        if osm is None and had_osm and not a.force:
            # Without OSM the rebuilt list would drop every OSM place: keep the current list until OSM answers again.
            raise SystemExit(f"refusing to write: {osm_note} The current list has {had_osm:,} OpenStreetMap places.")
        subprocess.run([sys.executable, str(SCRIPTS / "city_import.py"), "--town", a.town, "--name", anchor["name"],
                        "--anchor", centre, "--radius", radius, "--overture", str(places), "--localities", str(locs),
                        "--release", release, "--lang", lang, "--out", str(out), *(["--osm", str(osm)] if osm else [])], check=True)
        new = load(out)
        kept = keep_ids(old, new)
        d = compare(old, new) | {"kept_ids": kept, "osm_before": had_osm,
                                 "osm_after": sum(p.get("pos") == "osm" for p in new["places"]), "osm_note": osm_note, "odd": new_odd(old, new)}
        text = summary_md(a.town, old_release, release, d)
        print(text)
        if a.summary:
            a.summary.write_text(text, encoding="utf-8")
        if d["too_big_a_loss"] and not a.force:
            raise SystemExit(f"refusing to write: big drop in {', '.join(d['too_big_a_loss'])} (use --force)")
        if not a.dry_run:
            with gzip.open(path, "wt", encoding="utf-8", compresslevel=9) as fh:
                json.dump(new, fh, ensure_ascii=False, separators=(",", ":"))
            print(f"wrote {path}")


if __name__ == "__main__":
    main()
