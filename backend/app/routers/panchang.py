"""The calendar day (panchangam) for the town, from app/panchang.py.

It stays hidden until an admin has compared a week of it with a printed Telugu or Kannada panchangam
and switched it on (naming the panchangam they compared with). Editors always see it, to compare.
"""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import locations, panchang
from .. import services as svc
from ..auth import require_admin, require_editor
from ..db import get_db
from ..models import SiteSetting

router = APIRouter(prefix="/api", tags=["panchang"])
KEY = "panchang_on"  # one switch for every town: the arithmetic is the same everywhere


def state(db: Session) -> dict:
    row = db.get(SiteSetting, KEY)
    v = (row.value if row else None) or {}
    return {"on": bool(v.get("on")), "compared_with": v.get("compared_with"), "on_since": v.get("on_since")}


def _days(start: date, days: int) -> list[dict]:
    h = locations.here()
    return panchang.week(start, h.latitude, h.longitude, days)


@router.get("/panchang")
def public_panchang(days: int = Query(default=1, ge=1, le=7), db: Session = Depends(get_db)):
    st = state(db)
    if not st["on"]:
        return {"enabled": False, "days": []}
    return {"enabled": True, "days": _days(svc.local_today(), days)}


@router.get("/panchang/special")
def special(days: int = Query(default=45, ge=1, le=120), db: Session = Depends(get_db)):
    """The next Ekadashis, Purnimas and Amavasyas, once the panchangam is switched on."""
    if not state(db)["on"]:
        return {"enabled": False, "days": []}
    h, today = locations.here(), svc.local_today()
    rows = panchang.special_days(today, days, h.latitude, h.longitude)
    return {"enabled": True, "days": [{**r, "in_days": (date.fromisoformat(r["date"]) - today).days} for r in rows]}


@router.get("/admin/panchang", dependencies=[Depends(require_editor)])
def admin_panchang(start: date | None = None, db: Session = Depends(get_db)):
    """A week to compare with a printed panchangam."""
    return {**state(db), "days": _days(start or svc.local_today(), 7)}


class SwitchIn(BaseModel):
    on: bool
    compared_with: str | None = Field(default=None, max_length=200)  # "Mulugu panchangam 2026-27, 1-7 Dec"


@router.put("/admin/panchang", dependencies=[Depends(require_admin)])
def switch(data: SwitchIn, db: Session = Depends(get_db)):
    if data.on and not (data.compared_with or "").strip():
        raise HTTPException(422, "Name the printed panchangam and the days you compared before switching it on.")
    value = {"on": data.on, "compared_with": (data.compared_with or "").strip() or None,
             "on_since": svc.local_today().isoformat() if data.on else None}
    db.execute(insert(SiteSetting).values(key=KEY, value=value).on_conflict_do_update(index_elements=["key"], set_={"value": value}))
    db.commit()
    return state(db)
