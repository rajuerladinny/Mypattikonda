"""A city's day plans (data/city-days/<town>.json): which places on which day, when, and how far by road.

The page is frontend/src/components/CityDays.tsx and bundles the same file; scripts/city_days.py measures the roads.
A new city needs its file and a trip (TripPlan) with the same stops. When an editor changes the trip's stops, the file no
longer describes it, and the trip goes back to the ordinary trip page."""

from __future__ import annotations

import json
from functools import cache
from html import escape as e
from pathlib import Path

from . import locations

FOLDER = Path(__file__).resolve().parents[2] / "data" / "city-days"


@cache
def of(town: str) -> dict | None:
    f = FOLDER / f"{town}.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else None


def stops(plan: dict) -> list[str]:
    return [s["place"] for d in plan["days"] for s in d["stops"]]


def of_trip(slug: str, places: list[str]) -> dict | None:
    """The plan of this trip in the current town, while the trip still has the plan's stops."""
    plan = of(locations.here().slug)
    return plan if plan and plan["trip"] == slug and stops(plan) == places else None


def road_km(place: str) -> float | None:
    """By road from the city's centre."""
    return ((of(locations.here().slug) or {}).get("from", {}).get(place) or [None])[0]


def day_km(road: dict) -> int:
    return round(sum(km for km, _ in road["legs"]))


def add(out) -> None:
    """The road words of a trip (schemas.TripOut): each day starts and ends in the city, so its legs are the plan's own."""
    plan = of_trip(out.slug, [x.place.slug for x in out.stops])
    if plan is None:
        return
    first = [km for road in plan["road"] for km, _ in road["legs"][:-1]]
    for leg, km in zip(out.stops, first):
        leg.road_km, leg.km_from_previous = km, None
    days = [day_km(r) for r in plan["road"]]
    out.total_km, out.road_total_km, out.day_plan = None, sum(days), True
    out.road_en = f"About {sum(days)} km by road in all: " + ", ".join(
        f"{km} km on day {n} ({d['name']})" for n, (km, d) in enumerate(zip(days, plan["days"]), 1)) + "."


def body(out) -> str:
    """Each day as text, for readers without scripts and for search engines. English: the plans are written in English."""
    from .seo import _link

    plan = of_trip(out.slug, [x.place.slug for x in out.stops])
    if plan is None:
        return ""
    names, parts = {x.place.slug: x.place for x in out.stops}, []
    for n, (day, road) in enumerate(zip(plan["days"], plan["road"]), 1):
        rows = "".join(f"<li>{e(s['at'])}: {_link('/visit/' + s['place'], names[s['place']].name_en, 'en')}. {e(names[s['place']].summary or '')} "
                       f"{e(s['say'])} {km:g} km by road, about {mins} min.</li>" for s, (km, mins) in zip(day["stops"], road["legs"]))
        parts.append(f"<h2>Day {n}: {e(day['name'])}</h2><ol>{rows}</ol><p>{day_km(road)} km of driving in all. {e(day['avoid'])}</p>")
    return "".join(parts)
