"""The bus and train network for the journey planner that runs on the phone (wasm/journey).

Every published town's published bus routes and trains, plus the town being viewed (an editor may be
looking at a draft town). Places are the towns and where their buses go. Each leg is one departure:
- a bus: from the town to the route's destination. How long it takes is the route's travel time when an
  editor entered it, otherwise an estimate from the straight-line distance (marked "estimated").
- a train: when the same train number is in two towns' station timetables, it leaves one and reaches the
  other; the time between is the leg (only when it is under 16 hours, so the direction is clear).
"""

from __future__ import annotations

import math
import re

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .. import buses as bus_text
from .. import locations
from ..db import get_db
from ..models import BusRoute, Location, Town, Train

router = APIRouter(prefix="/api", tags=["journeys"])
ROAD_FACTOR = 1.3
BUS_KMH = 35  # a district bus with its stops
MAX_TRAIN_MINUTES = 16 * 60


def _id(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")


def _km(a: tuple[float, float], b: tuple[float, float]) -> float:
    r = math.radians
    h = math.sin(r(b[0] - a[0]) / 2) ** 2 + math.cos(r(a[0])) * math.cos(r(b[0])) * math.sin(r(b[1] - a[1]) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def _mask(days: list[int] | None) -> int:
    return sum(1 << d for d in set(days or []) if 0 <= d <= 6)


def _minutes(t) -> int:
    return t.hour * 60 + t.minute


def network(db: Session) -> dict:
    here = locations.here()
    towns = [t for t in locations.everywhere() if t.status == "published" or t.slug == here.slug]
    places: dict[str, dict] = {}
    where: dict[str, tuple[float, float]] = {}
    for name, te, lat, lng in db.execute(select(Location.name_en, Location.name_te, Location.latitude, Location.longitude)).all():
        if lat is not None and lng is not None:
            where[_id(name)] = (lat, lng)
    for t in towns:
        places[_id(t.name_en)] = {"id": _id(t.name_en), "name": t.name_en, "local": t.name_te or ""}
    legs: list[dict] = []
    trains: dict[str, list[tuple]] = {}
    for t in towns:
        with locations.using(t):
            for name, lat, lng in db.execute(select(Town.name_en, Town.latitude, Town.longitude).where(Town.latitude.is_not(None))).all():
                where.setdefault(_id(name), (lat, lng))
            routes = db.scalars(select(BusRoute).where(BusRoute.status == "published").options(selectinload(BusRoute.departures))).all()
            for r in routes:
                dest = _id(r.destination)
                if not dest or dest == _id(t.name_en):
                    continue
                places.setdefault(dest, {"id": dest, "name": r.destination, "local": r.destination_te or ""})
                minutes, estimated = r.travel_minutes, False
                if not minutes:
                    a, b = where.get(_id(t.name_en)), where.get(dest)
                    if not a or not b:
                        continue  # no travel time and no way to estimate it
                    minutes, estimated = max(15, 5 * round(_km(a, b) * ROAD_FACTOR / BUS_KMH * 60 / 5)), True
                link = locations.path(f"/buses/{r.slug}", t)
                for d in r.departures:
                    label = bus_text.regional_types().get(d.bus_type, bus_text.regional_types()["other"])[0]
                    if d.via:
                        label += f" via {d.via}"
                    legs.append({"from": _id(t.name_en), "to": dest, "depart": _minutes(d.departs), "minutes": minutes,
                                 "estimated": estimated, "mode": "b", "days": _mask(d.days), "label": label, "ref": link})
            for tr in db.scalars(select(Train).where(Train.status == "published")).all():
                trains.setdefault(tr.number.strip(), []).append((t, tr))
    for number, stops in trains.items():
        for a_town, a in stops:
            if a.departs is None:
                continue
            for b_town, b in stops:
                at_b = b.arrives or b.departs
                if b_town.slug == a_town.slug or at_b is None:
                    continue
                minutes = (_minutes(at_b) - _minutes(a.departs)) % 1440
                if 0 < minutes <= MAX_TRAIN_MINUTES:
                    legs.append({"from": _id(a_town.name_en), "to": _id(b_town.name_en), "depart": _minutes(a.departs),
                                 "minutes": minutes, "estimated": False, "mode": "t", "days": _mask(a.days),
                                 "label": f"{number} {a.name}", "ref": locations.path("/trains", a_town)})
    used = {leg["from"] for leg in legs} | {leg["to"] for leg in legs} | {_id(here.name_en)}
    return {"places": [p for k, p in sorted(places.items()) if k in used], "legs": legs, "home": _id(here.name_en)}


@router.get("/journeys/network")
def journeys_network(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "public, max-age=600"
    return network(db)
