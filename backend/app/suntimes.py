"""Sunrise, sunset and the daily Rahu kalam, Yamagandam and Gulika kalam for a town.

Sunrise and sunset use NOAA's solar equations (the sun's upper edge at the horizon, with the usual
allowance for atmospheric refraction). They are accurate to a minute or two on flat ground; hills and
local panchangams that use other conventions can differ by a few minutes, which the page says.

Rahu kalam, Yamagandam and Gulika follow the common method: the time from sunrise to sunset is cut
into eight equal parts, and each weekday has a fixed part for each. Nothing here is a prediction or
advice; it is the arithmetic that printed calendars use.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from math import acos, cos, degrees, radians, sin, tan

IST = timezone(timedelta(hours=5, minutes=30))
# Which eighth of the daytime (1 = first) each period takes, Monday first (Python's weekday()).
RAHU = (2, 7, 5, 6, 4, 3, 8)
YAMA = (4, 3, 2, 1, 7, 6, 5)
GULIKA = (6, 5, 4, 3, 2, 1, 7)


def _sun_event(day: date, lat: float, lon: float, rising: bool) -> datetime | None:
    """NOAA general solar position: the UTC moment of sunrise or sunset, or None (polar day/night)."""
    n = day.timetuple().tm_yday
    # Fractional year at noon, in radians.
    g = 2 * 3.141592653589793 / 365 * (n - 1)
    eqtime = 229.18 * (0.000075 + 0.001868 * cos(g) - 0.032077 * sin(g) - 0.014615 * cos(2 * g) - 0.040849 * sin(2 * g))
    decl = (0.006918 - 0.399912 * cos(g) + 0.070257 * sin(g) - 0.006758 * cos(2 * g) + 0.000907 * sin(2 * g)
            - 0.002697 * cos(3 * g) + 0.00148 * sin(3 * g))
    lat_r = radians(lat)
    cos_ha = cos(radians(90.833)) / (cos(lat_r) * cos(decl)) - tan(lat_r) * tan(decl)
    if not -1 <= cos_ha <= 1:
        return None
    ha = degrees(acos(cos_ha))
    minutes = 720 - 4 * (lon + (ha if rising else -ha)) - eqtime  # minutes after UTC midnight
    return datetime.combine(day, time(0), tzinfo=timezone.utc) + timedelta(minutes=minutes)


def _part(rise: datetime, set_: datetime, n: int) -> tuple[datetime, datetime]:
    step = (set_ - rise) / 8
    return rise + step * (n - 1), rise + step * n


def _hm(t: datetime) -> str:
    return t.astimezone(IST).strftime("%H:%M")


def for_day(day: date, lat: float, lon: float) -> dict | None:
    rise, set_ = _sun_event(day, lat, lon, True), _sun_event(day, lat, lon, False)
    if rise is None or set_ is None:
        return None
    wd = day.weekday()
    periods = {}
    for name, table in (("rahu", RAHU), ("yamagandam", YAMA), ("gulika", GULIKA)):
        a, b = _part(rise, set_, table[wd])
        periods[name] = {"start": _hm(a), "end": _hm(b)}
    noon = rise + (set_ - rise) / 2
    day_len = int((set_ - rise).total_seconds() // 60)
    return {"date": day.isoformat(), "weekday": wd, "sunrise": _hm(rise), "sunset": _hm(set_), "noon": _hm(noon),
            "day_length": f"{day_len // 60}h {day_len % 60:02d}m", **periods}


def week(start: date, lat: float, lon: float, days: int = 7) -> list[dict]:
    return [d for i in range(days) if (d := for_day(start + timedelta(days=i), lat, lon))]


