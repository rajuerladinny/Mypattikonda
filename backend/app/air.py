"""Air quality near each town, from CPCB's monitoring stations (via data.gov.in).

Source: "Real time Air Quality Index from various locations", Central Pollution Control Board, published
hourly on data.gov.in under the Government Open Data License - India (commercial use allowed with
credit). It uses the same DATA_GOV_API_KEY as market prices.

Off by default. The feed's field names come from developer write-ups, not an official schema, so an
admin turns it on (Mana Ooru towns tab) after comparing one reading with CPCB's own site. Until then,
and whenever no station is within NEAR_KM of a town, nothing is shown: a reading from a city 80 km
away would mislead.

Each record is one pollutant at one station; per CPCB's index rules the values are sub-indices
(0-500), and a station's index is the highest sub-index, valid only with at least three pollutants,
one of them PM2.5 or PM10. One download serves every town; it is kept for an hour.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy.orm import Session

from . import locations
from .config import get_settings
from .models import SiteSetting

log = logging.getLogger("pattikonda.air")
RESOURCE = "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69"
CACHE_KEY = "air_stations"
SETTING_KEY = "air_quality"
FRESH_FOR = timedelta(hours=1)
NEAR_KM = 25.0
ATTRIBUTION = "Central Pollution Control Board (CPCB), via data.gov.in, Government Open Data License - India"
# CPCB National Air Quality Index bands: (upper limit, English, Telugu, Kannada)
BANDS = [
    (50, "Good", "మంచిది", "ಉತ್ತಮ"),
    (100, "Satisfactory", "సంతృప్తికరం", "ತೃಪ್ತಿಕರ"),
    (200, "Moderate", "మధ్యస్థం", "ಮಧ್ಯಮ"),
    (300, "Poor", "బాగాలేదు", "ಕಳಪೆ"),
    (400, "Very poor", "చాలా బాగాలేదు", "ತುಂಬಾ ಕಳಪೆ"),
    (500, "Severe", "తీవ్రం", "ತೀವ್ರ"),
]


def enabled(db: Session) -> bool:
    row = db.get(SiteSetting, SETTING_KEY)
    return bool(row and row.value.get("enabled")) and bool(get_settings().data_gov_api_key)


def band(aqi: int) -> dict:
    for i, (top, en, te, kn) in enumerate(BANDS):
        if aqi <= top:
            return {"level": i, "en": en, "te": te, "kn": kn}
    return {"level": len(BANDS) - 1, "en": BANDS[-1][1], "te": BANDS[-1][2], "kn": BANDS[-1][3]}


def _num(v) -> float | None:
    try:
        return float(v)
    except (TypeError, ValueError):  # "NA" and blanks are common
        return None


def fetch_raw(client: httpx.Client | None = None) -> list[dict]:
    s = get_settings()
    if not s.data_gov_api_key:
        raise RuntimeError("DATA_GOV_API_KEY is not set.")
    own = client is None
    client = client or httpx.Client(timeout=20, headers={"User-Agent": "ManaOoru/1.0"})
    try:
        r = client.get(f"https://api.data.gov.in/resource/{RESOURCE}",
                       params={"api-key": s.data_gov_api_key, "format": "json", "limit": "5000"})
        r.raise_for_status()
        return r.json().get("records", [])
    finally:
        if own:
            client.close()


def stations(records: list[dict]) -> list[dict]:
    """One row per station with a valid index."""
    by: dict[str, dict] = {}
    for rec in records:
        name = (rec.get("station") or "").strip()
        lat, lon = _num(rec.get("latitude")), _num(rec.get("longitude"))
        value = _num(rec.get("pollutant_avg", rec.get("avg_value")))
        pollutant = (rec.get("pollutant_id") or "").strip()
        if not name or lat is None or lon is None or value is None or not pollutant:
            continue
        st = by.setdefault(name, {"station": name, "city": (rec.get("city") or "").replace("_", " "),
                                  "latitude": lat, "longitude": lon, "updated": rec.get("last_update"), "values": {}})
        st["values"][pollutant] = value
    out = []
    for st in by.values():
        vals = st.pop("values")
        if len(vals) < 3 or not ({"PM2.5", "PM10"} & vals.keys()):
            continue
        main = max(vals, key=vals.get)
        out.append({**st, "aqi": int(round(vals[main])), "main": main})
    return out


def _km(a_lat: float, a_lon: float, b_lat: float, b_lon: float) -> float:
    from math import asin, cos, radians, sin, sqrt

    dlat, dlon = radians(b_lat - a_lat), radians(b_lon - a_lon)
    h = sin(dlat / 2) ** 2 + cos(radians(a_lat)) * cos(radians(b_lat)) * sin(dlon / 2) ** 2
    return 6371 * 2 * asin(sqrt(h))


def _cached(db: Session, now: datetime, fetch) -> dict | None:
    row = db.get(SiteSetting, CACHE_KEY)
    cached = row.value if row else None
    if cached and now - datetime.fromisoformat(cached["fetched_at"]) < FRESH_FOR:
        return {**cached, "stale": False}
    try:
        value = {"stations": stations(fetch()), "fetched_at": now.isoformat()}
    except Exception as exc:  # noqa: BLE001 - network, HTTP or format errors
        log.warning("air quality fetch failed: %s", exc)
        return {**cached, "stale": True} if cached else None
    if row is None:
        db.add(SiteSetting(key=CACHE_KEY, value=value))
    else:
        row.value = value
    db.commit()
    return {**value, "stale": False}


def for_town(db: Session, now: datetime | None = None, fetch=fetch_raw) -> dict | None:
    """The stations near the current town, nearest first, or None (off, no data, or none nearby)."""
    if not enabled(db):
        return None
    data = _cached(db, now or datetime.now(timezone.utc), fetch)
    if not data:
        return None
    h = locations.here()
    near = sorted(({**s, "km": round(_km(h.latitude, h.longitude, s["latitude"], s["longitude"]), 1)} for s in data["stations"]),
                  key=lambda s: s["km"])
    near = [{**s, "band": band(s["aqi"])} for s in near if s["km"] <= NEAR_KM][:8]
    if not near:
        return None
    return {"stations": near, "fetched_at": data["fetched_at"], "stale": data["stale"], "attribution": ATTRIBUTION}
