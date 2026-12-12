"""On-demand Bengaluru transport data. Only predefined stop names reach the provider."""
import json
import re
import time
from datetime import datetime
from threading import Lock
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response

from .. import locations
from ..ratelimit import limit
from ..town_landmarks import AREAS

router = APIRouter(prefix="/api/city-transit", tags=["transport"],
                   dependencies=[Depends(limit("city-transit", 40, 60))])
_STOPS = {a[0]: a[1] for a in AREAS["bengaluru"]}
_STOPS.update({"majestic-station": "Majestic", "airport": "Kempegowda International Airport", "kr-puram": "KR Puram"})
_LOCKS = {k: Lock() for k in [*_STOPS, "traffic"]}
_CACHE: dict[str, tuple[int, dict | None]] = {}
_IST = ZoneInfo("Asia/Kolkata")


def _fetch(key: str) -> dict:
    if key == "traffic":
        path, params = "traffic/v1/bengaluru/alerts", {"limit": 30, "state": "active"}
    else:
        path = "transit/v1/departures"
        params = {"system": "bmtc", "stop": _STOPS[key], "window_min": 60}
    with httpx.stream("GET", "https://api.reclaim.city/" + path, params=params, timeout=10,
                      headers={"User-Agent": "ManaOoru/1.1 (+https://mana-ooru.com)"}) as response:
        response.raise_for_status()
        buf = bytearray()
        for chunk in response.iter_bytes():
            buf.extend(chunk)
            if len(buf) > 1_500_000:
                raise ValueError("oversize")
        return json.loads(buf)


def _rows(rows, minute):
    result = []
    for row in rows:
        at, route, towards = row.get("at"), row.get("route"), row.get("towards")
        if not all(isinstance(x, str) and x.strip() for x in (at, route, towards)):
            continue
        if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", at):
            continue
        wait = (int(at[:2]) * 60 + int(at[3:]) - minute) % 1440
        if wait > 60 or row.get("in_min", 0) < 0:
            continue
        result.append({"at": at, "route": route[:32], "towards": towards[:140], "wait": wait})
    return sorted(result, key=lambda r: r["wait"])[:8]


def _buses(data, now, checked):
    if data["system"] not in ("bmtc", "bengaluru") or not data["stop"]["name"]:
        raise ValueError("missing stop")
    current = datetime.fromtimestamp(now, _IST)
    minute = current.hour * 60 + current.minute
    live = data.get("live") or {}
    age = live.get("feed_age_s")
    fresh = isinstance(age, int) and 0 <= age and age + now - checked <= 120
    return {"stop": str(data["stop"]["name"])[:220], "checked": checked,
            "updated": checked - age if fresh else None,
            "predictions": _rows(live.get("buses") or [], minute) if fresh else [],
            "scheduled": _rows(data["timetable"]["departures"], minute)}


def _traffic(data, now, checked):
    freshness = data["freshness"]
    fetched = int(freshness["fetched"])
    if (data["city"] != "bengaluru" or freshness["ok"] is not True
            or not -60 <= now - fetched <= 900 or not isinstance(data["features"], list)):
        raise ValueError("stale traffic")
    alerts = []
    for feature in data["features"]:
        p = feature["properties"]
        if p.get("status") != "active" or p.get("city") != "bengaluru":
            continue
        if p.get("end") and int(p["end"]) <= now:
            continue
        url = p.get("source_url") or ""
        if not re.fullmatch(r"https://(?:x|twitter)\.com/\w+/status/\d+", url):
            continue
        alerts.append({"type": str(p["type"])[:40], "place": str(p.get("place") or "Bengaluru")[:100],
                       "url": url, "end": int(p.get("end") or 0)})
    return {"checked": checked, "updated": fetched, "alerts": alerts[:10]}


@router.get("/{key}")
def transit(key: str, response: Response):
    if locations.here().slug != "bengaluru" or key not in _LOCKS:
        raise HTTPException(404, "Unknown city or stop")
    response.headers["Cache-Control"] = "no-store"
    # One request per stop per minute across visitors in this worker. Cache failures too.
    with _LOCKS[key]:
        checked, data = _CACHE.get(key, (0, None))
        if time.time() - checked >= 60:
            checked = int(time.time())
            try:
                data = _fetch(key)
            except (httpx.HTTPError, ValueError, OSError):
                data = None
            _CACHE[key] = (checked, data)
    now = int(time.time())
    try:
        result = (_traffic if key == "traffic" else _buses)(data, now, checked)
        return {"available": True, **result}
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError):
        return {"available": False, "checked": checked}
