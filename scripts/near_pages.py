#!/usr/bin/env python3
"""Keep the list of area pages that are live, so new map data can never take one away (data/places/city/near-pages.json).

    python scripts/near_pages.py            # add the pages that went live since the last run
    python scripts/near_pages.py --check    # only say what is missing (exit 1 when something is)

Reads the live site's own sitemaps (what search engines are given): one small file per city, then one request for each
area that is new to the list. It only adds. The monthly refresh runs it before it fetches new map data."""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

SITE = "https://mana-ooru.com"
LIST = Path(__file__).resolve().parents[1] / "data" / "places" / "city" / "near-pages.json"
PAUSE_S = 1.0  # between requests: the live server is small


def get(url: str, town: str | None = None) -> str:
    headers = {"User-Agent": "town-list-tool/1.0"} | ({"X-Location": town} if town else {})
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
        body = r.read().decode("utf-8")
    time.sleep(PAUSE_S)
    return body


def live_pages(sitemap: str) -> dict[str, set[str]]:
    """{area's slug: its categories with a page} from a city's sitemap of area pages."""
    out: dict[str, set[str]] = {}
    for slug, cat in re.findall(r"<loc>[^<?]*/near/([a-z0-9-]+)(?:/([a-z-]+))?</loc>", sitemap):
        out.setdefault(slug, set()).update({cat} if cat else ())
    return out


def merge(saved: dict, town: str, live: dict[str, set[str]], detail) -> list[str]:
    """Add what is live and not in ``saved`` yet; returns the added addresses. Never removes or moves anything."""
    pages = saved.setdefault(town, {}).setdefault("pages", {})
    added = []
    for slug, cats in sorted(live.items()):
        if slug not in pages:
            d = detail(slug)
            pages[slug] = [d["map_name"], d["name_local"], d["lat"], d["lon"], ""]
            added.append(slug)
        have = set(pages[slug][4].split())
        added += [f"{slug}/{c}" for c in sorted(cats - have)]
        pages[slug][4] = " ".join(sorted(have | cats))
    return added


def dump(saved: dict) -> str:
    """One line per page, so a change is easy to read."""
    towns = []
    for town, t in sorted(saved.items()):
        rows = ",\n".join(f"   {json.dumps(s)}: {json.dumps(p, ensure_ascii=False)}" for s, p in sorted(t["pages"].items()))
        towns.append(f' {json.dumps(town)}: {{\n  "also": {json.dumps(t.get("also", {}), sort_keys=True)},\n  "pages": {{\n{rows}\n  }}\n }}')
    return "{\n" + ",\n".join(towns) + "\n}\n"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="change nothing")
    args = ap.parse_args()
    saved = json.loads(LIST.read_text(encoding="utf-8")) if LIST.exists() else {}
    towns = re.findall(r"/sitemap-([a-z0-9-]+)-areas\.xml", get(SITE + "/sitemap.xml"))
    if not towns:
        print("The live sitemap lists no area pages: nothing read.", file=sys.stderr)
        return 2
    added = []
    for town in towns:
        live = live_pages(get(f"{SITE}/sitemap-{town}-areas.xml"))
        new = merge(saved, town, live, lambda slug, town=town: json.loads(get(f"{SITE}/api/near/{slug}", town)))
        print(f"{town}: {len(live)} areas live, {len(new)} addresses new to the list")
        added += [f"/{town}/near/{a}" for a in new]
    print("\n".join(added))
    if not args.check:
        LIST.write_text(dump(saved), encoding="utf-8")
    return 1 if args.check and added else 0


if __name__ == "__main__":
    sys.exit(main())
