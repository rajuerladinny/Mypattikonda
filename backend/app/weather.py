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
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .config import get_settings
from . import locations
from .models import SiteSetting

log = logging.getLogger("pattikonda.weather")
URL = "https://api.met.no/weatherapi/locationforecast/2.0/complete"
CACHE_KEY = "weather_cache"
FRESH_FOR = timedelta(minutes=30)
LATE_HOUR = 15  # from three in the afternoon the hottest hours are behind us
RAIN_ALERT_MM = 10.0
RAIN_ALERT_PROB = 70.0
ATTRIBUTION = "Weather data from MET Norway (api.met.no), CC BY 4.0"


def cache_key() -> str:
    """Each town keeps its own forecast."""
    return locations.key(CACHE_KEY)


def _user_agent() -> str:
    return f"ManaOoru/1.0 (+{get_settings().site_url})"


def fetch_raw(client: httpx.Client | None = None, lat: float | None = None, lng: float | None = None) -> dict:
    h = locations.here()
    params = {"lat": round(h.latitude if lat is None else lat, 4), "lon": round(h.longitude if lng is None else lng, 4)}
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
    started = datetime.fromisoformat(series[0]["time"].replace("Z", "+00:00")).astimezone(zone)
    out_days = []
    for day in sorted(days)[:7]:
        d = days[day]
        if not d["temps"]:
            continue
        out_days.append({
            "date": day, "min_c": round(min(d["temps"])), "max_c": round(max(d["temps"])),
            "rain_mm": round(d["rain_mm"], 1),
            "rain_prob": round(d["rain_prob"]) if d["rain_prob"] is not None else None,
            "symbol": next((x for x in d["symbols"] if x), None),
        })
    if out_days and out_days[0]["date"] == started.date().isoformat() and started.hour >= LATE_HOUR:
        out_days[0]["rest"] = True  # only the hours that are left: today's high is no longer in the forecast
    alert = next((d for d in out_days if d["rain_mm"] >= RAIN_ALERT_MM or (d["rain_prob"] or 0) >= RAIN_ALERT_PROB), None)
    return {"current": current, "days": out_days, "rain_alert": alert["date"] if alert else None}


def _whole_day(new: dict, old: dict | None) -> dict:
    """A forecast only holds the hours still to come. The day's low and high keep what an earlier one said about today."""
    today = new["days"][0] if new["days"] else None
    before = next((d for d in (old or {}).get("days", []) if today and d["date"] == today["date"]), None)
    if before and not before.get("rest"):
        today.update(min_c=min(today["min_c"], before["min_c"]), max_c=max(today["max_c"], before["max_c"]))
        today.pop("rest", None)
    return new


def point_key(lat: float, lng: float) -> str:
    """A temple or other place away from town: one cached forecast per spot (about 1 km), shared by all towns."""
    return f"weather_pt:{lat:.2f},{lng:.2f}"


def point_forecast(db: Session, lat: float, lng: float, now: datetime | None = None, fetch=None) -> dict | None:
    """The forecast at a point (e.g. a temple on a trip), cached like the town's own."""
    lat, lng = round(lat, 2), round(lng, 2)
    getter = fetch or (lambda: fetch_raw(lat=lat, lng=lng))
    return _cached(db, point_key(lat, lng), now, getter)


def get_forecast(db: Session, now: datetime | None = None, fetch=fetch_raw) -> dict | None:
    """Cached forecast; refreshes when older than 30 minutes, falls back to the last good copy."""
    return _cached(db, cache_key(), now, fetch)


def _cached(db: Session, key: str, now: datetime | None, fetch) -> dict | None:
    now = now or datetime.now(timezone.utc)
    row = db.get(SiteSetting, key)
    cached = row.value if row else None
    if cached:
        fetched = datetime.fromisoformat(cached["fetched_at"])
        if now - fetched < FRESH_FOR:
            return {**cached, "stale": False}
    try:
        summary = _whole_day(summarise(fetch(), get_settings().timezone), cached)
    except Exception as exc:  # noqa: BLE001 - network, HTTP or format errors
        log.warning("weather fetch failed: %s", exc)
        return {**cached, "stale": True} if cached else None
    value = {**summary, "fetched_at": now.isoformat(), "attribution": ATTRIBUTION}
    if row is None:
        # Two visitors can both be the first to ask: the second one's answer replaces the first's instead of failing.
        db.execute(insert(SiteSetting).values(key=key, value=value).on_conflict_do_update(index_elements=["key"], set_={"value": value}))
    else:
        row.value = value
    db.commit()
    return {**value, "stale": False}


# ---------- the days ahead in one plain sentence ----------

RAIN_LIKELY_MM = 1.0  # less than this in a whole day hardly wets the road
DAY_SHORT = (("Mon", "సోమ", "ಸೋಮ"), ("Tue", "మంగళ", "ಮಂಗಳ"), ("Wed", "బుధ", "ಬುಧ"), ("Thu", "గురు", "ಗುರು"),
             ("Fri", "శుక్ర", "ಶುಕ್ರ"), ("Sat", "శని", "ಶನಿ"), ("Sun", "ఆది", "ಭಾನು"))


def week_line(forecast: dict | None, today: str) -> dict[str, str] | None:
    """"No rain expected in Pattikonda for the next 6 days. Days 29–31°C, nights 19–21°C." in the three languages.
    From tomorrow on: in the evening today's figures only cover the hours that are left."""
    rows = [d for d in (forecast or {}).get("days", []) if d["date"] > today]
    if len(rows) < 3:
        return None

    def span(key: str) -> str:
        low, high = min(d[key] for d in rows), max(d[key] for d in rows)
        return str(low) if low == high else f"{low}–{high}"

    h, n = locations.here(), len(rows)
    wet = [date.fromisoformat(d["date"]) for d in rows if d["rain_mm"] >= RAIN_LIKELY_MM]
    names = [", ".join(f"{DAY_SHORT[d.weekday()][i]} {d.day}" for d in wet) for i in range(3)]
    if wet:
        rain = (f"Some rain likely in {h.name_en} on {names[0]}.", f"{h.name_te}లో వర్షం పడే అవకాశం: {names[1]}.", f"{h.name_te}: ಮಳೆ ಸಾಧ್ಯತೆ {names[2]}.")
    elif any(d["rain_mm"] > 0 for d in rows):
        rain = (f"Little or no rain in {h.name_en} for the next {n} days.", f"{h.name_te}లో వచ్చే {n} రోజులు వర్షం దాదాపు లేదు.",
                f"{h.name_te}: ಮುಂದಿನ {n} ದಿನ ಮಳೆ ಬಹುತೇಕ ಇಲ್ಲ.")
    else:
        rain = (f"No rain expected in {h.name_en} for the next {n} days.", f"{h.name_te}లో వచ్చే {n} రోజులు వర్షం సూచన లేదు.",
                f"{h.name_te}: ಮುಂದಿನ {n} ದಿನ ಮಳೆ ಸೂಚನೆ ಇಲ್ಲ.")
    hot, cool = span("max_c"), span("min_c")
    return {"en": f"{rain[0]} Days {hot}°C, nights {cool}°C.", "te": f"{rain[1]} పగలు {hot}°C, రాత్రి {cool}°C.",
            "kn": f"{rain[2]} ಹಗಲು {hot}°C, ರಾತ್ರಿ {cool}°C."}


# ---------- warnings worked out from the forecast (no editor needed) ----------

HEAT_C = 42  # very hot: in Rayalaseema IMD's heatwave days usually reach this
SEVERE_HEAT_C = 45  # IMD calls 45 °C and above a heatwave whatever the normal is
HEAVY_RAIN_MM = 30.0

WARNING_TEXT = {
    "severe_heat": (("Extreme heat", "తీవ్రమైన ఎండ", "ತೀವ್ರ ಬಿಸಿಲು"),
                    ("Stay indoors from 11 am to 4 pm. Drink water often, even if not thirsty. Check on elderly people and children; never leave anyone in a parked vehicle.",
                     "ఉదయం 11 నుండి సాయంత్రం 4 వరకు బయటకు వెళ్లకండి. దాహం లేకపోయినా తరచుగా నీళ్లు తాగండి. వృద్ధులు, పిల్లలను గమనించండి; ఆగి ఉన్న వాహనంలో ఎవరినీ వదలకండి.",
                     "ಬೆಳಿಗ್ಗೆ 11ರಿಂದ ಸಂಜೆ 4ರವರೆಗೆ ಹೊರಗೆ ಹೋಗಬೇಡಿ. ಬಾಯಾರಿಕೆ ಇಲ್ಲದಿದ್ದರೂ ಆಗಾಗ ನೀರು ಕುಡಿಯಿರಿ. ವೃದ್ಧರು, ಮಕ್ಕಳನ್ನು ಗಮನಿಸಿ; ನಿಲ್ಲಿಸಿದ ವಾಹನದಲ್ಲಿ ಯಾರನ್ನೂ ಬಿಡಬೇಡಿ.")),
    "heat": (("Very hot day", "చాలా వేడి రోజు", "ತುಂಬಾ ಬಿಸಿಯ ದಿನ"),
             ("Avoid the sun from noon to 3 pm, drink plenty of water or buttermilk, and wear a cap or towel on your head. Field work is best done early morning.",
              "మధ్యాహ్నం 12 నుండి 3 వరకు ఎండలో ఉండకండి, నీళ్లు లేదా మజ్జిగ ఎక్కువగా తాగండి, తలపై టోపీ లేదా తువ్వాలు పెట్టుకోండి. పొలం పనులు తెల్లవారుజామునే చేయడం మంచిది.",
              "ಮಧ್ಯಾಹ್ನ 12ರಿಂದ 3ರವರೆಗೆ ಬಿಸಿಲಿನಲ್ಲಿ ಇರಬೇಡಿ, ನೀರು ಅಥವಾ ಮಜ್ಜಿಗೆ ಹೆಚ್ಚು ಕುಡಿಯಿರಿ, ತಲೆಗೆ ಟೋಪಿ ಅಥವಾ ಟವೆಲ್ ಹಾಕಿ. ಹೊಲದ ಕೆಲಸ ಬೆಳಿಗ್ಗೆ ಬೇಗ ಮಾಡುವುದು ಉತ್ತಮ.")),
    "heavy_rain": (("Heavy rain likely", "భారీ వర్షం అవకాశం", "ಭಾರೀ ಮಳೆ ಸಾಧ್ಯತೆ"),
                   ("Do not cross flooded roads, streams or low bridges. Keep harvested crop covered. Stay away from electric poles and wires, and from trees during lightning.",
                    "నీళ్లు ప్రవహిస్తున్న రోడ్లు, వాగులు, కాజ్‌వేలు దాటకండి. కోసిన పంటను కప్పి ఉంచండి. కరెంట్ స్తంభాలు, తీగలకు దూరంగా ఉండండి; పిడుగుల సమయంలో చెట్ల కింద నిలబడకండి.",
                    "ನೀರು ಹರಿಯುತ್ತಿರುವ ರಸ್ತೆ, ಹಳ್ಳ, ಕೆಳ ಸೇತುವೆಗಳನ್ನು ದಾಟಬೇಡಿ. ಕಟಾವು ಮಾಡಿದ ಬೆಳೆಯನ್ನು ಮುಚ್ಚಿಡಿ. ವಿದ್ಯುತ್ ಕಂಬ, ತಂತಿಗಳಿಂದ ದೂರವಿರಿ; ಸಿಡಿಲಿನ ವೇಳೆ ಮರಗಳ ಕೆಳಗೆ ನಿಲ್ಲಬೇಡಿ.")),
}


def warnings(forecast: dict | None, today: str | None = None, days: int = 3) -> list[dict]:
    """Heat and heavy-rain warnings for today and the next two days, from MET Norway's forecast.
    Forecasts can be wrong, so the page says it is a forecast and where it comes from."""
    if not forecast:
        return []
    out = []
    rows = [d for d in forecast.get("days", []) if not today or d["date"] >= today][:days]
    for d in rows:
        kinds = []
        if d.get("max_c") is not None and d["max_c"] >= SEVERE_HEAT_C:
            kinds.append(("severe_heat", d["max_c"]))
        elif d.get("max_c") is not None and d["max_c"] >= HEAT_C:
            kinds.append(("heat", d["max_c"]))
        if (d.get("rain_mm") or 0) >= HEAVY_RAIN_MM:
            kinds.append(("heavy_rain", d["rain_mm"]))
        for kind, value in kinds:
            title, tips = WARNING_TEXT[kind]
            out.append({"date": d["date"], "kind": kind, "value": value,
                        "title": dict(zip(("en", "te", "kn"), title)), "tips": dict(zip(("en", "te", "kn"), tips))})
    return out
