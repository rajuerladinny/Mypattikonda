"""7-day weather and rain forecast for each town from MET Norway (api.met.no).

MET Norway's data is free, including commercial use, under CC BY 4.0 with attribution. Their
terms require a User-Agent that identifies the site, and that someone running the site has read
and accepted the terms: https://api.met.no/doc/TermsOfService

The forecast is fetched at most every 30 minutes and the last good copy is kept in the database,
so the page still works (marked as older) if the service is unreachable.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy.orm import Session

from .config import get_settings
from . import locations
from .models import SiteSetting

log = logging.getLogger("pattikonda.weather")
URL = "https://api.met.no/weatherapi/locationforecast/2.0/complete"
CACHE_KEY = "weather_cache"
FRESH_FOR = timedelta(minutes=30)
RAIN_ALERT_MM = 10.0
RAIN_ALERT_PROB = 70.0
ATTRIBUTION = "Weather data from MET Norway (api.met.no), CC BY 4.0"


def cache_key() -> str:
    """Each town keeps its own forecast."""
    return locations.key(CACHE_KEY)


def _user_agent() -> str:
    return f"ManaOoru/1.0 (+{get_settings().site_url})"


def fetch_raw(client: httpx.Client | None = None) -> dict:
    h = locations.here()
    params = {"lat": round(h.latitude, 4), "lon": round(h.longitude, 4)}
    own = client is None
    client = client or httpx.Client(timeout=8, headers={"User-Agent": _user_agent()})
    try:
        r = client.get(URL, params=params)
        r.raise_for_status()
        return r.json()
    finally:
        if own:
            client.close()


def summarise(raw: dict, tz: str = "Asia/Kolkata") -> dict:
    """MET's hourly/6-hourly series -> current conditions + one row per local day."""
    zone = ZoneInfo(tz)
    series = raw.get("properties", {}).get("timeseries", [])
    if not series:
        raise ValueError("Forecast has no data.")
    first = series[0]["data"]
    current = {
        "temp_c": first["instant"]["details"].get("air_temperature"),
        "humidity": first["instant"]["details"].get("relative_humidity"),
        "wind_kmh": round(first["instant"]["details"].get("wind_speed", 0) * 3.6),
        "symbol": (first.get("next_1_hours") or first.get("next_6_hours") or {}).get("summary", {}).get("symbol_code"),
    }
    days: dict[str, dict] = defaultdict(lambda: {"temps": [], "rain_mm": 0.0, "rain_prob": None, "symbols": [], "rain_hours": set()})
    for point in series:
        t = datetime.fromisoformat(point["time"].replace("Z", "+00:00")).astimezone(zone)
        d = days[t.date().isoformat()]
        data = point["data"]
        temp = data["instant"]["details"].get("air_temperature")
        if temp is not None:
            d["temps"].append(temp)
        one = data.get("next_1_hours")
        six = data.get("next_6_hours")
        if one:
            # Hourly steps: add each hour once.
            d["rain_mm"] += one.get("details", {}).get("precipitation_amount", 0) or 0
            d["rain_hours"].add(t.hour)
        elif six and not any(h in d["rain_hours"] for h in range(t.hour, t.hour + 6)):
            d["rain_mm"] += six.get("details", {}).get("precipitation_amount", 0) or 0
            d["rain_hours"].update(range(t.hour, t.hour + 6))
        for block in (one, six):
            if block:
                prob = block.get("details", {}).get("probability_of_precipitation")
                if prob is not None:
                    d["rain_prob"] = max(d["rain_prob"] or 0, prob)
        if six and 6 <= t.hour <= 15:  # daytime symbol for the day
            d["symbols"].append(six.get("summary", {}).get("symbol_code"))
        elif one and not d["symbols"]:
            d["symbols"].append(one.get("summary", {}).get("symbol_code"))
    out_days = []
    for date in sorted(days)[:7]:
        d = days[date]
        if not d["temps"]:
            continue
        out_days.append({
            "date": date, "min_c": round(min(d["temps"])), "max_c": round(max(d["temps"])),
            "rain_mm": round(d["rain_mm"], 1),
            "rain_prob": round(d["rain_prob"]) if d["rain_prob"] is not None else None,
            "symbol": next((x for x in d["symbols"] if x), None),
        })
    alert = next((d for d in out_days if d["rain_mm"] >= RAIN_ALERT_MM or (d["rain_prob"] or 0) >= RAIN_ALERT_PROB), None)
    return {"current": current, "days": out_days, "rain_alert": alert["date"] if alert else None}


def get_forecast(db: Session, now: datetime | None = None, fetch=fetch_raw) -> dict | None:
    """Cached forecast; refreshes when older than 30 minutes, falls back to the last good copy."""
    now = now or datetime.now(timezone.utc)
    row = db.get(SiteSetting, cache_key())
    cached = row.value if row else None
    if cached:
        fetched = datetime.fromisoformat(cached["fetched_at"])
        if now - fetched < FRESH_FOR:
            return {**cached, "stale": False}
    try:
        summary = summarise(fetch(), get_settings().timezone)
    except Exception as exc:  # noqa: BLE001 - network, HTTP or format errors
        log.warning("weather fetch failed: %s", exc)
        return {**cached, "stale": True} if cached else None
    value = {**summary, "fetched_at": now.isoformat(), "attribution": ATTRIBUTION}
    if row is None:
        row = SiteSetting(key=cache_key(), value=value)
        db.add(row)
    else:
        row.value = value
    db.commit()
    return {**value, "stale": False}
