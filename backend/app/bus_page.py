"""What a town's Buses page says before any timetable: its bus stand, the places people go to by road, and the railway
station to use. The page itself, its text for search engines and the home page all take it from here.

Nothing is written for one town: the stands, roads and stations are those measured in data/distances.json. A town that
has none there yet gets the bus station on its map, if there is just one; with several, no guess at the main one."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import area_answers, distances, locations, town_facts
from .models import BusRoute

ROADS = 8
BY_TRAIN = 60  # km: a station farther away is no help to somebody going by train


def _metres_from_centre(lat: float, lon: float) -> int | None:
    from .area_places import _metres, city_of

    city = city_of(locations.here().slug)
    return int(_metres(city["anchor"]["lat"], city["anchor"]["lon"], lat, lon)) if city else None


def stand(db: Session) -> dict | None:
    from .area_places import TOWN_MAX_M, bus_stations, reach

    if p := distances.town_place(locations.here().slug):
        (en, te, *_), (lat, lon) = p["from"], p["point"]
    else:
        found = bus_stations(db, reach(TOWN_MAX_M))
        if len(found) != 1:
            return None
        name, lat, lon = found[0]
        en = te = " ".join(name.replace(" ,", ",").split())
    return {"name_en": en, "name_te": te, "lat": lat, "lon": lon, "dist": _metres_from_centre(lat, lon)}


def trains() -> list[dict]:
    """The town's railway stations and how far they are from the bus stand; without one, the nearest town whose station
    is measured. Smaller halts may be closer, so nothing calls it "the nearest station"."""
    here = locations.here().slug
    out = []
    for p in distances.stations(here):
        en, te, *_ = distances.place(p["a"])["from"]
        out.append({"slug": distances.slug(p), "name_en": en, "name_te": te, "km": p.get("km"), "walk_km": p.get("walk_km"), "town_en": None, "town_te": None})
    if out:
        return out
    for r in town_facts.roads(limit=99):
        if r["km"] > BY_TRAIN:
            break
        there = distances.other(distances.get(r["slug"]), here)
        if near := distances.stations(there):
            en, te, *_ = distances.place(near[0]["a"])["from"]
            return [{"slug": r["slug"], "name_en": en, "name_te": te, "km": r["km"], "walk_km": None, "town_en": r["name_en"], "town_te": r["name_te"]}]
    return []


def data(db: Session) -> dict:
    """``bus`` is the timetable page of a place, ``more`` the ones to places without a measured road."""
    routes = {r.destination.lower(): r for r in db.scalars(select(BusRoute).where(BusRoute.status == "published").order_by(BusRoute.destination))}
    roads = [r | {"bus": b.slug if (b := routes.pop(r["name_en"].lower(), None)) else None} for r in town_facts.roads(ROADS)]
    return {"stand": stand(db), "roads": roads, "trains": trains(),
            "more": [{"bus": r.slug, "name_en": r.destination, "name_te": r.destination_te or r.destination} for r in routes.values()]}


def words(d: dict, lang: str) -> tuple[str, str] | None:
    """The page's title and description while it has no bus times: what it does have, and that the times are missing.
    None when there is neither a stand nor a road to tell about."""
    if not d["stand"]:
        return None
    te = lang == "te"
    name = locations.here().name_te if te else locations.here().name_en
    key = "name_te" if te else "name_en"
    own = d["trains"] and not d["trains"][0]["town_en"]
    close = [r for r in d["roads"] if distances.is_town(r["slug"])][:3]
    towns = close or [r for r in town_facts.roads(99) if distances.is_town(r["slug"])][:3]
    if own:
        title = f"{name} బస్టాండ్, రైల్వే స్టేషన్: దారి, దూరాలు" if te else f"{name} bus stand and railway station: map and distances"
    elif towns:
        title = (f"{name} బస్టాండ్: {', '.join(r[key] for r in towns)} దూరాలు" if te
                 else f"{name} bus stand: distances to {', '.join(r[key] for r in towns)}")
    else:
        title = f"{name} బస్టాండ్: దారి, మ్యాప్" if te else f"{name} bus stand: map and route"
    s, parts = d["stand"], []
    if s["dist"] is None:
        parts.append(f"{s[key]}.")
    else:
        parts.append(f"{s[key]}: ఊరి మధ్య నుంచి సుమారు {area_answers.dist(s['dist'], 'te')}" if te
                     else f"{s[key]}, about {area_answers.dist(s['dist'])} from the town centre.")
    if near := close if len(close) > 1 else d["roads"][:3]:
        parts.append(("రోడ్డు దూరం: " if te else "By road: ") + ", ".join(f"{r[key]} {r['km']} {'కి.మీ.' if te else 'km'}" for r in near) + ("" if te else "."))
    for t in d["trains"][:1]:
        km = t["km"] or t["walk_km"]
        if t["town_en"]:
            parts.append(f"రైలుకు: {t[key]}." if te else f"By train: {t[key]}.")
        else:
            parts.append(f"బస్టాండ్ నుంచి {t[key]} {'' if t['km'] else 'నడకలో '}{km} కి.మీ." if te else f"{t[key]} is {km} km from the bus stand{'' if t['km'] else ' on foot'}.")
    parts.append("బస్సు సమయాలు ఇంకా చేర్చలేదు." if te else "Bus times are not added yet.")
    return title, " ".join(p if p.endswith(".") else p + "." for p in parts)


def body(d: dict, lang: str) -> str:
    """The same roads and stations as text with links, for search engines."""
    here = locations.here().slug
    roads = [distances.get(r["slug"]) for r in d["roads"]]
    return distances.links([p for p in roads if p] + distances.stations(here), lang)

