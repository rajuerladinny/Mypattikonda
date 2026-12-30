"""Places a family can put in its own trip (/trips/my): the published places to visit of every published town.

One place can be on several towns' lists; it is sent once, with its Telugu and Kannada names put together. Hours are
sent only when they come from the place's own site or a government site. The family's trip itself never reaches the server."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, contains_eager

from .. import locations
from .. import services as svc
from ..db import get_db
from ..models import Category, Place
from ..visit_checked import KANNADA, from_government

router = APIRouter(prefix="/api", tags=["trips"])


def trip_places(db: Session) -> list[dict]:
    out: dict[str, dict] = {}
    for town in locations.published():
        with locations.using(town):
            rows = db.scalars(select(Place).join(Place.category).options(contains_eager(Place.category))
                              .where(svc.public_place_filter(), Category.group_key == "visit", Place.is_fictional.is_(False)).order_by(Place.name_en))
            for p in rows:
                travel = p.travel or {}
                official = travel.get("timings_official") or from_government((travel.get("timings_source") or {}).get("url"))
                one = out.setdefault(p.slug, {
                    "slug": p.slug, "name": p.name_en, "te": None, "kn": None, "kind": p.category.slug, "locality": p.locality, "state": town.state,
                    "latitude": None, "longitude": None, "hours": [], "page": locations.path(svc.place_path(p), town)})
                if town.second_lang in ("te", "kn") and p.name_te and not one[town.second_lang]:
                    one[town.second_lang] = p.name_te
                if one["latitude"] is None and p.latitude is not None and p.longitude is not None:
                    one["latitude"], one["longitude"] = p.latitude, p.longitude
                if not one["hours"] and official:
                    one["hours"] = p.opening_hours or []
    for one in out.values():
        one["kn"] = one["kn"] or KANNADA.get(one["slug"])
    return sorted(out.values(), key=lambda x: x["name"])


@router.get("/trip-places")
def list_trip_places(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "public, max-age=600"
    return trip_places(db)
