"""OpenStreetMap places over a whole city, fetched tile by tile from the public Overpass API.

    backend/.venv/bin/python scripts/osm_tiles.py --anchor 12.9716,77.5946 --radius 20 --out cache/bengaluru-osm.json

One query for a whole city is too big for Overpass (and for backend/app/osm_import.py's MAX_PLACES cap), so the
square around --anchor is cut into --tile km tiles, asked one after another with a pause between them (Overpass
usage policy), and merged by OSM id. A tile that fails is retried; finished tiles are kept in --out.part so an
interrupted run picks up where it stopped. Same tags as osm_import.query. © OpenStreetMap contributors, ODbL.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.osm_import import KEYS, RULES  # noqa: E402

# The main public Overpass server, then other public instances (all listed on the OSM wiki) for retries.
URLS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
        "https://overpass.private.coffee/api/interpreter"]
TRIES = 9  # three rounds over the servers; a busy public server often answers 502 for a few minutes


def tile_query(s: float, w: float, n: float, e: float) -> str:
    bbox = f"{s:.5f},{w:.5f},{n:.5f},{e:.5f}"
    parts = ""
    for k in KEYS:
        values = sorted({v for key, v, _ in RULES if key == k})
        if "*" in values:
            parts += f'nwr({bbox})["{k}"]["name"];'
        else:
            parts += f'nwr({bbox})["{k}"~"^({"|".join(values)})$"]["name"];'
    # Localities too (suburb, neighbourhood…): the city import names each place's area after the nearest one.
    parts += f'node({bbox})["place"~"^(suburb|neighbourhood|quarter|village|hamlet|locality|town)$"]["name"];'
    return f"[out:json][timeout:180];({parts});out center tags;"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--anchor", required=True, help="lat,lon of the city centre")
    ap.add_argument("--radius", type=float, default=20, help="half the side of the square, km")
    ap.add_argument("--tile", type=float, default=5, help="tile side, km")
    ap.add_argument("--pause", type=float, default=4, help="seconds between queries")
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args()
    lat, lon = (float(x) for x in a.anchor.split(","))
    dlat, dlon = 1 / 111.32, 1 / (111.32 * math.cos(math.radians(lat)))
    steps = max(1, math.ceil(2 * a.radius / a.tile))
    s0, w0 = lat - a.radius * dlat, lon - a.radius * dlon
    part = a.out.with_suffix(a.out.suffix + ".part")
    # Tiles already fetched by an earlier, interrupted run (kept for 3 days, so a month-old copy is never reused).
    fresh = part.exists() and time.time() - part.stat().st_mtime < 3 * 86400
    done: dict[str, list[dict]] = json.loads(part.read_text()) if fresh else {}
    if done:
        print(f"resuming: {len(done)} tiles from an earlier run", flush=True)
    # IPv4 only: GitHub's runners have no IPv6 route, and the first address tried was IPv6 ("Network is unreachable").
    client = httpx.Client(
        timeout=240,
        transport=httpx.HTTPTransport(local_address="0.0.0.0", retries=2),
        headers={"User-Agent": "mana-ooru-city-import/1.0 (+https://mana-ooru.com)"},
    )
    for i in range(steps):
        for j in range(steps):
            key = f"{i},{j}"
            if key in done:
                continue
            s, w = s0 + i * a.tile * dlat, w0 + j * a.tile * dlon
            q = tile_query(s, w, s + a.tile * dlat, w + a.tile * dlon)
            for attempt in range(TRIES):
                url = URLS[attempt % len(URLS)]
                try:
                    r = client.post(url, data={"data": q})
                    r.raise_for_status()
                    try:
                        data = r.json()
                    except ValueError:
                        raise ValueError(f"not JSON from {url}: {r.text[:100]!r}") from None
                    if "elements" not in data:
                        raise ValueError(str(data.get("remark") or data)[:200])
                    done[key] = data["elements"]
                    break
                except (httpx.HTTPError, ValueError) as exc:
                    print(f"tile {key}: {exc!s:.120} (retry {attempt + 1})", flush=True)
                    time.sleep(min(30 * (attempt // len(URLS) + 1), 120))
            else:
                raise SystemExit(f"tile {key} kept failing; run again to resume")
            part.write_text(json.dumps(done))
            print(f"tile {key}: {len(done[key])} elements ({len(done)}/{steps * steps})", flush=True)
            time.sleep(a.pause)
    seen: dict[str, dict] = {}
    for rows in done.values():
        for el in rows:
            seen[f"{el['type']}/{el['id']}"] = el
    a.out.write_text(json.dumps(list(seen.values())), encoding="utf-8")
    part.unlink()
    print(f"wrote {a.out}: {len(seen)} elements")


if __name__ == "__main__":
    main()
