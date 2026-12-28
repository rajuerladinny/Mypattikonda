"""Cities whose metro page is a map of what is around each station (data/metro/<town>.json).

The page itself is frontend/src/components/MetroMap.tsx and bundles the same file. Bengaluru has a journey planner
instead (routers/metro.py). A new city needs only its file: stations from open map data, each checked against a second source.
"""

import json
from functools import cache
from html import escape
from pathlib import Path

from . import locations

FOLDER = Path(__file__).resolve().parents[2] / "data" / "metro"


@cache
def of(town: str) -> dict | None:
    f = FOLDER / f"{town}.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else None


def lines_of(data: dict, station: str) -> list[str]:
    return [x["name"] for x in data["lines"] if station in x["stops"]]


def body() -> str:
    """The stations of the current town by line, for readers without scripts and for search engines."""
    data = of(locations.here().slug)
    if data is None:
        return ""
    names = {s["id"]: s["name"] + (f" ({s['name_local']})" if s["name_local"] else "") for s in data["stations"]}
    out = []
    for x in data["lines"]:
        stops = "".join(f"<li>{escape(names[s])}</li>" for s in x["stops"])
        out.append(f"<h2>{escape(x['name'])}</h2><ul>{stops}</ul>")
    return "".join(out)
