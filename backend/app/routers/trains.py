"""Train timings at the town's railway station.

Editors enter the trains that stop at the station from the Indian Railways timetable (they name the
source, and every train starts as a draft until checked). The public page shows the next trains from
now and the full list. Pattikonda has no station; its editors can name the nearest one, or leave it empty.
"""

from __future__ import annotations

import re
from datetime import date, datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import SiteSetting, Train

router = APIRouter(prefix="/api", tags=["trains"])
editor = Depends(require_editor)
DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
NEXT_COUNT = 8


# ---------- the station ----------

class StationIn(BaseModel):
    name: str = Field(min_length=3, max_length=80)  # "Guntakal Junction"
    name_te: str | None = Field(default=None, max_length=80)
    code: str | None = Field(default=None, max_length=8, pattern=r"^[A-Za-z]{2,6}$")  # "GTL"
    km_from_town: float | None = Field(default=None, ge=0, le=200)  # for a nearest station outside the town
    note: str | None = Field(default=None, max_length=300)


def station(db: Session) -> dict | None:
    row = db.get(SiteSetting, locations.key("station"))
    return row.value if row and row.value else None


# ---------- trains ----------

def _runs_on(t: Train, d: date) -> bool:
    return not t.days or d.weekday() in t.days


def _at(t: Train) -> time:
    """The time a traveller cares about here: departure, or arrival where the train ends here."""
    return t.departs or t.arrives  # type: ignore[return-value]


def out(t: Train, today: date, admin: bool = False) -> dict:
    d = {"id": t.id, "number": t.number, "name": t.name, "name_te": t.name_te, "origin": t.origin,
         "destination": t.destination, "arrives": t.arrives.strftime("%H:%M") if t.arrives else None,
         "departs": t.departs.strftime("%H:%M") if t.departs else None, "days": t.days or [],
         "platform": t.platform, "note": t.note, "verified_at": t.verified_at, "runs_today": _runs_on(t, today)}
    if admin:
        d |= {"source": t.source, "status": t.status}
    return d


def next_trains(rows: list[Train], now: datetime, count: int = NEXT_COUNT) -> list[dict]:
    """The next trains from now (today and tomorrow), each with the day it runs."""
    found = []
    for offset in (0, 1):
        d = now.date() + timedelta(days=offset)
        for t in rows:
            when = datetime.combine(d, _at(t), now.tzinfo)
            if _runs_on(t, d) and when >= now - timedelta(minutes=2):
                found.append((when, t))
    found.sort(key=lambda x: x[0])
    return [{**out(t, now.date()), "when": when.isoformat(), "tomorrow": when.date() != now.date()} for when, t in found[:count]]


@router.get("/trains")
def trains(db: Session = Depends(get_db)):
    now = svc.local_now()
    rows = db.scalars(select(Train).where(Train.status == "published")).all()
    rows = sorted(rows, key=lambda t: (_at(t), t.number))
    return {"station": station(db), "trains": [out(t, now.date()) for t in rows], "next": next_trains(list(rows), now)}


# ---------- editors ----------

def _time(v: str | None) -> time | None:
    v = (v or "").strip()
    if v in ("", "-", "--", "—"):
        return None
    m = re.fullmatch(r"(\d{1,2})[:.](\d{2})", v)
    if not m or int(m[1]) > 23 or int(m[2]) > 59:
        raise ValueError(f"'{v}' is not a time like 06:45.")
    return time(int(m[1]), int(m[2]))


def parse_days(v: str | None) -> list[int]:
    """"daily", "Mon,Wed,Fri", "Mon-Sat", "except Sun" -> weekday numbers (Monday = 0); [] means daily."""
    v = (v or "").strip().lower()
    if v in ("", "daily", "all", "every day"):
        return []
    if v.startswith("except "):
        skip = set(parse_days(v[7:]))
        return [d for d in range(7) if d not in skip]
    out_days: set[int] = set()
    for part in re.split(r"[,\s]+", v):
        if not part:
            continue
        if "-" in part:
            a, b = part.split("-", 1)
            if a[:3] not in DAYS or b[:3] not in DAYS:
                raise ValueError(f"'{part}' is not a range of days like Mon-Sat.")
            i, j = DAYS.index(a[:3]), DAYS.index(b[:3])
            out_days.update(range(i, j + 1) if i <= j else [*range(i, 7), *range(0, j + 1)])
        elif part[:3] in DAYS:
            out_days.add(DAYS.index(part[:3]))
        else:
            raise ValueError(f"'{part}' is not a day (Mon, Tue, …).")
    return [] if len(out_days) == 7 else sorted(out_days)


class TrainIn(BaseModel):
    number: str = Field(pattern=r"^[0-9A-Za-z]{3,10}$")
    name: str = Field(min_length=3, max_length=120)
    name_te: str | None = Field(default=None, max_length=160)
    origin: str = Field(min_length=2, max_length=80)
    destination: str = Field(min_length=2, max_length=80)
    arrives: str | None = None
    departs: str | None = None
    days: str | None = None
    platform: str | None = Field(default=None, max_length=10)
    note: str | None = Field(default=None, max_length=200)
    source: str = Field(min_length=5, max_length=300)

    @field_validator("arrives", "departs")
    @classmethod
    def _t(cls, v: str | None) -> str | None:
        _time(v)
        return v

    @field_validator("days")
    @classmethod
    def _d(cls, v: str | None) -> str | None:
        parse_days(v)
        return v


def _apply(t: Train, data: TrainIn) -> None:
    arrives, departs = _time(data.arrives), _time(data.departs)
    if arrives is None and departs is None:
        raise HTTPException(422, "Give the arrival or departure time.")
    t.number, t.name, t.name_te = data.number.upper(), data.name.strip(), (data.name_te or "").strip() or None
    t.origin, t.destination = data.origin.strip(), data.destination.strip()
    t.arrives, t.departs, t.days = arrives, departs, parse_days(data.days)
    t.platform, t.note, t.source = (data.platform or "").strip() or None, (data.note or "").strip() or None, data.source.strip()


def _get(db: Session, tid: int) -> Train:
    t = db.get(Train, tid)
    if t is None:
        raise HTTPException(404, "Train not found.")
    return t


@router.get("/admin/station", dependencies=[editor])
def admin_station(db: Session = Depends(get_db)):
    return station(db)


@router.put("/admin/station", dependencies=[editor])
def save_station(data: StationIn | None = None, db: Session = Depends(get_db)):
    """Name the station (or send nothing to clear it)."""
    key = locations.key("station")
    value = data.model_dump() | {"code": data.code.upper() if data.code else None} if data else {}
    db.execute(insert(SiteSetting).values(key=key, value=value).on_conflict_do_update(index_elements=["key"], set_={"value": value}))
    db.commit()
    return station(db)


@router.get("/admin/trains", dependencies=[editor])
def admin_trains(db: Session = Depends(get_db)):
    today = svc.local_today()
    rows = sorted(db.scalars(select(Train)).all(), key=lambda t: (_at(t), t.number))
    return [out(t, today, admin=True) for t in rows]


@router.post("/admin/trains", status_code=201, dependencies=[editor])
def add_train(data: TrainIn, db: Session = Depends(get_db)):
    t = Train(status="draft")
    _apply(t, data)
    db.add(t)
    db.commit()
    return out(t, svc.local_today(), admin=True)


@router.put("/admin/trains/{tid}", dependencies=[editor])
def edit_train(tid: int, data: TrainIn, db: Session = Depends(get_db)):
    t = _get(db, tid)
    _apply(t, data)
    db.commit()
    return out(t, svc.local_today(), admin=True)


@router.post("/admin/trains/{tid}/status/{value}", dependencies=[editor])
def train_status(tid: int, value: Literal["draft", "published", "archived"], db: Session = Depends(get_db)):
    t = _get(db, tid)
    t.status = value
    if value == "published" and t.verified_at is None:
        t.verified_at = svc.local_today()
    db.commit()
    return out(t, svc.local_today(), admin=True)


@router.post("/admin/trains/{tid}/checked", dependencies=[editor])
def train_checked(tid: int, db: Session = Depends(get_db)):
    t = _get(db, tid)
    t.verified_at = svc.local_today()
    db.commit()
    return out(t, svc.local_today(), admin=True)


@router.delete("/admin/trains/{tid}", status_code=204, dependencies=[editor])
def delete_train(tid: int, db: Session = Depends(get_db)):
    db.delete(_get(db, tid))
    db.commit()


class ImportIn(BaseModel):
    lines: str = Field(min_length=5, max_length=20000)
    source: str = Field(min_length=5, max_length=300)


@router.post("/admin/trains/import", dependencies=[editor])
def import_trains(data: ImportIn, db: Session = Depends(get_db)):
    """One train per line: ``number | name | from | to | arrives | departs | days | platform``.
    Use - for no time (where it starts or ends here); days like daily, Mon-Sat or Tue,Fri; platform is
    optional. Added as drafts; a train number already listed is skipped."""
    have = set(db.scalars(select(Train.number)).all())
    added, problems = 0, []
    for n, raw in enumerate(data.lines.splitlines(), start=1):
        if not raw.strip():
            continue
        parts = [p.strip() for p in raw.split("|")]
        if len(parts) < 6:
            problems.append({"line": n, "text": raw[:80], "problem": "Use: number | name | from | to | arrives | departs | days | platform"})
            continue
        parts += [""] * (8 - len(parts))
        try:
            item = TrainIn(number=parts[0], name=parts[1], origin=parts[2], destination=parts[3], arrives=parts[4] or None,
                           departs=parts[5] or None, days=parts[6] or None, platform=parts[7] or None, source=data.source)
            if _time(item.arrives) is None and _time(item.departs) is None:
                raise ValueError("Give the arrival or departure time.")
        except ValueError as e:  # pydantic's ValidationError is a ValueError
            msg = e.errors()[0]["msg"] if hasattr(e, "errors") else str(e)
            problems.append({"line": n, "text": raw[:80], "problem": msg.removeprefix("Value error, ")})
            continue
        if item.number.upper() in have:
            problems.append({"line": n, "text": raw[:80], "problem": "This train number is already listed."})
            continue
        t = Train(status="draft")
        _apply(t, item)
        db.add(t)
        have.add(t.number)
        added += 1
    db.commit()
    return {"added": added, "problems": problems}


@router.post("/admin/trains/publish-drafts", dependencies=[editor])
def publish_drafts(db: Session = Depends(get_db)):
    """After checking every draft against the timetable."""
    today = svc.local_today()
    rows = db.scalars(select(Train).where(Train.status == "draft")).all()
    for t in rows:
        t.status, t.verified_at = "published", t.verified_at or today
    db.commit()
    return {"published": len(rows)}
