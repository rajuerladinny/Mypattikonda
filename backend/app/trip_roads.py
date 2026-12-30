"""The suggested trips by road: how long each leg is, and a title and first line that name the town they start from.
The same trip is offered in several towns; "Anantapur to Kasapuram trip: about 85 km by road" is that town's own page,
where "Trip to Kasapuram" was the same page six times. Distances come from data/distances.json (its own pages) and
data/trip-roads.json (scripts/trip_roads.py); a leg that isn't in either keeps the straight line."""

from __future__ import annotations

import json
import re
from functools import cache
from pathlib import Path

from . import distances, locations
from .titles import ROOM, width

NEAR = 3  # km: a trip inside the town keeps its own title


@cache
def _legs() -> dict[frozenset[str], float]:
    folder = Path(__file__).resolve().parents[2] / "data"
    legs = {frozenset(k.split(" > ")): v["km"] for k, v in json.loads((folder / "trip-roads.json").read_text(encoding="utf-8"))["legs"].items()}
    for p in distances.pairs():
        if not distances.is_station(p):
            legs[frozenset(distances.place(p[x]).get("visit") or p[x] for x in "ab")] = p["km"]
    return legs


def leg(a: str, b: str) -> float | None:
    """Road distance between two places to visit, or a town (its bus stand) and a place."""
    return _legs().get(frozenset((a, b)))


def home_leg(last: str) -> float | None:
    return leg(last, locations.here().slug)


def _km(n: float) -> str:
    return f"{n:g}"


def _names(title: str, lang: str) -> str:
    """What the trip goes to: "Day trip to Mantralayam" -> "Mantralayam"."""
    if lang == "te":
        return re.sub(r" (?:(?:అర్ధ|ఒక్క) రోజు )?యాత్ర$", "", title)
    return re.sub(r"^(?:(?:Half-day|Day) trip|Trip) to ", "", title)


def name(title: str, days: int, lang: str) -> str:
    """The trip's own title; from a town so far away that it takes two days, "Day trip to Lepakshi" is "Trip to Lepakshi"."""
    to = _names(title, lang)
    return title if days < 2 or to == title else f"{to} యాత్ర" if lang == "te" else f"Trip to {to}"


def total(stops: list[str]) -> int | None:
    """There and back by road, when every leg has been measured."""
    here = locations.here().slug
    legs = [leg(a, b) for a, b in zip([here, *stops], [*stops, here])]
    return None if None in legs else round(sum(legs))


def _bare(name: str) -> str:
    return re.sub(r" \([^)]*\)", "", name)


def _fits(*titles: str) -> str:
    """The fullest title that Google shows whole."""
    return next((t for t in titles if width(t) <= ROOM), titles[-1])


def add(out) -> None:
    """Fills in the road words of a trip (schemas.TripOut) for the current town."""
    if not out.stops:
        return
    here = locations.here()
    known = [x.road_km for x in out.stops]
    far = [x.road_km or x.km_from_previous for x in out.stops]
    if None not in far and max(far) < NEAR:
        return
    back = home_leg(out.stops[-1].place.slug)
    total = round(sum(known) + back) if back is not None and None not in known else None
    out.road_total_km = total
    for lang, title, town in (("en", out.title_en, here.name_en), ("te", out.title_te, here.name_te)):
        if not title or (lang == "te" and here.second_lang != "te"):
            continue
        setattr(out, f"road_{lang}", _sentence(out, known, back, total, lang, town))
        to = _names(title, lang)
        if town in to:  # "Adoni Avva, Urukunda and Mantralayam" in Adoni: its own title says it
            continue
        one = known[0] if len(out.stops) == 1 else None
        if lang == "en":
            heading = f"{town} to {to}" + (" trip" if len(out.stops) == 1 else "")
            end, short = (f": about {_km(one)} km by road",) * 2 if one else (f": {total} km trip", f": {total} km") if total else ("", "")
        else:
            heading = f"{town} నుండి {to} యాత్ర"
            end = short = f": సుమారు {_km(one)} కి.మీ." if one else f": మొత్తం {total} కి.మీ." if total else ""
        dash = heading.replace(" నుండి ", " – ", 1)
        setattr(out, f"heading_{lang}", heading)
        setattr(out, f"page_title_{lang}", _fits(heading + end, heading + short, dash + end, _bare(heading) + end, _bare(dash) + end,
                                                 _bare(dash).removesuffix(" యాత్ర") + end))


def route_first(slug: str) -> bool:
    return (locations.here().slug, slug) in {
        ("pattikonda", "kasapuram-gooty-fort"), ("anantapur", "kasapuram-day-trip")
    }


def _sentence(out, known: list[float | None], back: float | None, total: int | None, lang: str, town: str) -> str | None:
    """"About 332 km by road in all: Gooty to Yaganti 73 km, Yaganti to Mahanandi 67 km, and 135 km back to Gooty." """
    names = [town, *(_bare((x.place.name_te if lang == "te" else None) or x.place.name_en) for x in out.stops)]
    parts = [(a, b, _km(k)) for a, b, k in zip(names, names[1:], known) if k is not None]
    if not parts or (not total and max(k or 0 for k in known) < NEAR):
        return None
    # Test the route-first summary on two journeys. Keep other routes as the baseline.
    if total and route_first(out.slug):
        if lang == "te":
            legs = ", ".join(f"{a} నుండి {b} {k} కి.మీ." for a, b, k in parts)
            return f"{legs}. తిరిగి {town} {_km(back)} కి.మీ. మొత్తం రోడ్డు మార్గంలో సుమారు {total} కి.మీ."
        legs = ". ".join(f"{a} to {b} is about {k} km by road" for a, b, k in parts)
        return f"{legs}. Return to {town} in {_km(back)} km. Round trip about {total} km."
    if lang == "te":
        legs = ", ".join(f"{a} నుండి {b} {k} కి.మీ." for a, b, k in parts)
        return f"రోడ్డు మార్గంలో మొత్తం సుమారు {total} కి.మీ.: {legs}, తిరిగి {town} {_km(back)} కి.మీ." if total else f"రోడ్డు మార్గంలో: {legs}"
    legs = ", ".join(f"{a} to {b} {k} km" for a, b, k in parts)
    return f"About {total} km by road in all: {legs}, and {_km(back)} km back to {town}." if total else f"By road: {legs}."


def elsewhere(db, slug: str) -> list[dict]:
    """The same trip from the other published towns, nearest first: the choice "Starting from another town?"."""
    from sqlalchemy import select

    from .models import TripPlan

    here, out = locations.here().slug, []
    with locations.all_towns():
        stops = dict(db.execute(select(TripPlan.location_id, TripPlan.stops).where(TripPlan.slug == slug, TripPlan.status == "published")).all())
    for t in locations.published():
        if t.slug != here and stops.get(t.id):
            out.append({"slug": t.slug, "name_en": t.name_en, "name_te": t.name_te if t.second_lang == "te" else None,
                        "path": locations.path(f"/visit/trips/{slug}", t), "km": leg(t.slug, stops[t.id][0])})
    return sorted(out, key=lambda x: (x["km"] is None, x["km"] or 0))
