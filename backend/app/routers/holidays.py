"""Holidays and festivals for the year: state public holidays, optional holidays, bank holidays and
festival days. Every list comes from a source the editor names (the state government's holiday order,
RBI's bank holiday list); nothing is guessed. Rows belong to the town's state, so Karnataka's list (and
its Kannada names) never shows in Andhra Pradesh. State orders already include the national holidays.

Editors paste a year's list (one line per day) and it is added as drafts; they compare it with the
order and publish.
"""

from __future__ import annotations

import re
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import services as svc
from ..auth import check_shared, require_editor, shared_admin
from ..db import get_db
from ..models import AdminUser, HOLIDAY_KINDS, Holiday

router = APIRouter(prefix="/api", tags=["holidays"])
editor = Depends(require_editor)
shared = Depends(shared_admin)
Kind = Literal["public", "optional", "bank", "festival"]


class HolidayOut(BaseModel):
    id: int
    day: date
    name_en: str
    name_te: str | None
    kind: str
    source: str


class HolidayAdminOut(HolidayOut):
    status: str


def out(h: Holiday, admin: bool = False):
    data = dict(id=h.id, day=h.day, name_en=h.name_en, name_te=h.name_te, kind=h.kind, source=h.source)
    return HolidayAdminOut(**data, status=h.status) if admin else HolidayOut(**data)


@router.get("/holidays")
def holidays(year: int | None = Query(default=None, ge=2020, le=2100), db: Session = Depends(get_db)):
    """The year's published list (this year by default), and the next one from today."""
    today = svc.local_today()
    y = year or today.year
    rows = db.scalars(select(Holiday).where(Holiday.status == "published", Holiday.day >= date(y, 1, 1),
                                            Holiday.day <= date(y, 12, 31)).order_by(Holiday.day, Holiday.name_en)).all()
    nxt = db.scalar(select(Holiday).where(Holiday.status == "published", Holiday.day >= today,
                                          Holiday.kind != "festival").order_by(Holiday.day).limit(1))
    return {"year": y, "items": [out(h) for h in rows], "next": out(nxt) if nxt else None,
            "next_in_days": (nxt.day - today).days if nxt else None}


def next_holiday(db: Session) -> dict | None:
    """Today's or the next holiday or festival within a week, for the home page and morning card."""
    today = svc.local_today()
    h = db.scalar(select(Holiday).where(Holiday.status == "published", Holiday.day >= today)
                  .order_by(Holiday.day, Holiday.kind).limit(1))
    if not h or (h.day - today).days > 7:
        return None
    return {**out(h).model_dump(mode="json"), "in_days": (h.day - today).days}


# ---------- editors ----------

@router.get("/admin/holidays", dependencies=[editor])
def admin_holidays(year: int | None = None, db: Session = Depends(get_db)):
    y = year or svc.local_today().year
    rows = db.scalars(select(Holiday).where(Holiday.day >= date(y, 1, 1), Holiday.day <= date(y, 12, 31))
                      .order_by(Holiday.day, Holiday.name_en)).all()
    return [out(h, admin=True) for h in rows]


class ImportIn(BaseModel):
    lines: str = Field(min_length=5, max_length=20_000)
    source: str = Field(min_length=5, max_length=300)  # e.g. "G.O.Rt.No. 2345, GAD, 2026" or the RBI page


LINE = re.compile(r"^\s*(\d{4}-\d{2}-\d{2})\s*\|\s*([^|]{2,160}?)\s*(?:\|\s*([^|]{0,160}?)\s*)?(?:\|\s*(\w+)\s*)?$")


@router.post("/admin/holidays/import", dependencies=[editor])
def import_holidays(data: ImportIn, db: Session = Depends(get_db)):
    """One line per day: ``2027-01-14 | Sankranti | సంక్రాంతి | public``. The local name and kind are
    optional (kind: public, optional, bank or festival; public by default). Added as drafts; a day that
    already has the same name is skipped."""
    added, problems = [], []
    for n, raw in enumerate(data.lines.splitlines(), start=1):
        if not raw.strip():
            continue
        m = LINE.match(raw)
        if not m:
            problems.append({"line": n, "text": raw[:80], "problem": "Use: date | English name | local name | kind"})
            continue
        day_s, name_en, name_te, kind = m.groups()
        kind = (kind or "public").lower()
        try:
            day = date.fromisoformat(day_s)
        except ValueError:
            problems.append({"line": n, "text": raw[:80], "problem": "Not a real date."})
            continue
        if kind not in HOLIDAY_KINDS:
            problems.append({"line": n, "text": raw[:80], "problem": f"Kind must be one of: {', '.join(HOLIDAY_KINDS)}."})
            continue
        q = select(Holiday.id).where(Holiday.day == day, Holiday.name_en == name_en, Holiday.kind == kind)
        if db.scalar(q):
            problems.append({"line": n, "text": raw[:80], "problem": "Already in the list."})
            continue
        db.add(Holiday(day=day, name_en=name_en, name_te=name_te or None, kind=kind, source=data.source, status="draft"))
        added.append(n)
    db.commit()
    return {"added": len(added), "problems": problems}


@router.post("/admin/holidays/{hid}/status/{value}", dependencies=[shared])
def holiday_status(hid: int, value: Literal["draft", "published", "archived"], db: Session = Depends(get_db)):
    h = db.get(Holiday, hid)
    if not h:
        raise HTTPException(404, "Not found.")
    h.status = value
    db.commit()
    return out(h, admin=True)


@router.post("/admin/holidays/publish-year/{year}", dependencies=[shared])
def publish_year(year: int, db: Session = Depends(get_db)):
    """After checking the whole list against the order: publish every draft of that year."""
    rows = db.scalars(select(Holiday).where(Holiday.status == "draft", Holiday.day >= date(year, 1, 1),
                                            Holiday.day <= date(year, 12, 31))).all()
    for h in rows:
        h.status = "published"
    db.commit()
    return {"published": len(rows)}


@router.delete("/admin/holidays/{hid}", status_code=204)
def delete_holiday(hid: int, user: AdminUser = editor, db: Session = Depends(get_db)):
    h = db.get(Holiday, hid)
    if h:
        check_shared(user, h)
        db.delete(h)
        db.commit()
