"""Gold and silver rates, given each morning by the town's jewellers (no editor work).

A jeweller with a listing in the "Jewellers" category opens its private owner link and enters today's
22K and 24K gold rate per gram and silver per kilogram. The public page shows each shop's rate with its
name and the time, the range across shops, and a 30-day trend (the middle value across shops each day).
Nothing is estimated: a day with no rates shows nothing, and rates older than 3 days are not shown as current.

Typing mistakes are caught: values outside believable limits are refused, 24K must be a little above
22K, and a rate that moved more than 10% from the shop's last entry needs a second "Save" to confirm.
"""

from __future__ import annotations

import statistics
from datetime import timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .. import services as svc
from ..db import get_db
from ..models import Category, MetalRate, Place
from ..ratelimit import limit
from .owner import _place_for_key

router = APIRouter(prefix="/api", tags=["gold"])

CATEGORY = "jewellers"
FRESH_DAYS = 3
TREND_DAYS = 30
JUMP = 0.10
LIMITS = {"gold22": (2_000, 50_000), "gold24": (2_000, 55_000), "silver": (20_000, 1_000_000)}
METALS = tuple(LIMITS)


class RatesIn(BaseModel):
    gold22: int | None = Field(default=None, ge=0)
    gold24: int | None = Field(default=None, ge=0)
    silver: int | None = Field(default=None, ge=0)
    confirm: bool = False  # "yes, it really moved that much"

    @model_validator(mode="after")
    def _check(self):
        if all(getattr(self, m) is None for m in METALS):
            raise ValueError("Enter at least one rate.")
        names = {"gold22": "22 carat gold (per gram)", "gold24": "24 carat gold (per gram)", "silver": "Silver (per kg)"}
        for m, (lo, hi) in LIMITS.items():
            v = getattr(self, m)
            if v is not None and not lo <= v <= hi:
                raise ValueError(f"{names[m]} should be between ₹{lo:,} and ₹{hi:,}. Please check the number.")
        if self.gold22 and self.gold24 and not (self.gold22 < self.gold24 <= self.gold22 * 1.15):
            raise ValueError("24 carat should be a little more than 22 carat (up to 15% more). Please check both.")
        return self


def _jeweller(db: Session, key: str | None) -> Place:
    p = _place_for_key(db, key)
    if not p.category or p.category.slug != CATEGORY:
        raise HTTPException(403, "Gold and silver rates are for shops listed as jewellers. Ask the editors to change your shop's category.")
    return p


def _out(r: MetalRate | None) -> dict | None:
    return None if r is None else {"day": r.day.isoformat(), "gold22": r.gold22, "gold24": r.gold24, "silver": r.silver,
                                   "at": (r.updated_at or r.created_at).isoformat() if (r.updated_at or r.created_at) else None}


@router.get("/owner/metal-rates", dependencies=[Depends(limit("owner", 60, 3600))])
def owner_rates(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _place_for_key(db, x_owner_key)
    if not p.category or p.category.slug != CATEGORY:
        return {"jeweller": False}
    today = svc.local_today()
    rows = db.scalars(select(MetalRate).where(MetalRate.place_id == p.id).order_by(MetalRate.day.desc()).limit(2)).all()
    mine = next((r for r in rows if r.day == today), None)
    last = next((r for r in rows if r.day != today), None)
    return {"jeweller": True, "today": _out(mine), "last": _out(last)}


@router.post("/owner/metal-rates", dependencies=[Depends(limit("metal-rates", 20, 3600))])
def owner_save_rates(data: RatesIn, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _jeweller(db, x_owner_key)
    today = svc.local_today()
    last = db.scalar(select(MetalRate).where(MetalRate.place_id == p.id, MetalRate.day < today, MetalRate.day >= today - timedelta(days=7))
                     .order_by(MetalRate.day.desc()))
    if last and not data.confirm:
        for m in METALS:
            new, old = getattr(data, m), getattr(last, m)
            if new and old and abs(new - old) / old > JUMP:
                raise HTTPException(409, f"This is {round(abs(new - old) / old * 100)}% different from your last rate (₹{old:,}). "
                                         "If it's right, tap Save again.")
    row = db.scalar(select(MetalRate).where(MetalRate.place_id == p.id, MetalRate.day == today))
    if row is None:
        row = MetalRate(place_id=p.id, day=today)
        db.add(row)
    for m in METALS:
        setattr(row, m, getattr(data, m))
    db.commit()
    db.refresh(row)
    return {"today": _out(row)}


@router.get("/gold-rates")
def gold_rates(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "public, max-age=600"
    today = svc.local_today()
    public = select(Place.id).join(Place.category).where(svc.public_place_filter(), Category.slug == CATEGORY)
    latest = db.scalar(select(func.max(MetalRate.day)).where(MetalRate.place_id.in_(public), MetalRate.day >= today - timedelta(days=FRESH_DAYS - 1)))
    shops, ranges = [], {}
    if latest:
        rows = db.scalars(select(MetalRate).options(selectinload(MetalRate.place)).where(MetalRate.place_id.in_(public), MetalRate.day == latest)
                          .order_by(MetalRate.updated_at.desc())).all()
        shops = [{"name_en": r.place.name_en, "name_te": r.place.name_te, "path": f"/places/{r.place.slug}", **_out(r)} for r in rows]
        for m in METALS:
            vals = [getattr(r, m) for r in rows if getattr(r, m)]
            if vals:
                ranges[m] = {"min": min(vals), "max": max(vals)}
    hist = db.scalars(select(MetalRate).where(MetalRate.place_id.in_(public), MetalRate.day > today - timedelta(days=TREND_DAYS))
                      .order_by(MetalRate.day)).all()
    by_day: dict = {}
    for r in hist:
        for m in METALS:
            if getattr(r, m):
                by_day.setdefault(r.day, {}).setdefault(m, []).append(getattr(r, m))
    trend = [{"day": d.isoformat(), **{m: round(statistics.median(v)) for m, v in ms.items()}} for d, ms in sorted(by_day.items())]
    return {"day": latest.isoformat() if latest else None, "is_today": latest == today, "shops": shops, "range": ranges, "trend": trend}
