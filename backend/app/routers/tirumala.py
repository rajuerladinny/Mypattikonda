"""Tirumala: when TTD opens ticket booking, and a phone alert the evening before.

Editors copy each opening (₹300 darshan for a month, sevas, rooms…) from TTD's own announcement on
news.tirumala.org, naming it as the source. It stays a draft until an editor has checked it. The same
list shows in every town. People who chose the "tirumala" alert get one message per opening, about
16 hours before (6 pm the evening before a 10 am opening). TTD news headlines come from the news feeds
(section "tirumala"); the how-to text is on the page itself and says when editors last checked it.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import require_editor
from ..db import SessionLocal, get_db
from ..models import TTD_KINDS, SiteSetting, TtdRelease

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["tirumala"])
editor = Depends(require_editor)
OFFICIAL = "https://ttdevasthanams.ap.gov.in"
CHECKED_KEY = "ttd_guide_checked"  # one for every town: TTD's rules are the same everywhere
REMIND_BEFORE = timedelta(hours=16)
SHOW_AFTER_OPEN = timedelta(hours=12)  # keep "open now" on the page for a while after it opens


def out(r: TtdRelease, admin: bool = False) -> dict:
    d = {"id": r.id, "kind": r.kind, "title_en": r.title_en, "title_te": r.title_te,
         "for_month": r.for_month, "opens_at": r.opens_at, "note": r.note, "source": r.source}
    if admin:
        d["status"] = r.status
    return d


def guide_checked(db: Session) -> str | None:
    row = db.get(SiteSetting, CHECKED_KEY)
    return (row.value or {}).get("on") if row else None


@router.get("/tirumala")
def tirumala(db: Session = Depends(get_db)):
    now = svc.local_now()
    rows = db.scalars(select(TtdRelease).where(TtdRelease.status == "published", TtdRelease.opens_at > now - SHOW_AFTER_OPEN)
                      .order_by(TtdRelease.opens_at).limit(20)).all()
    return {"releases": [out(r) for r in rows], "guide_checked": guide_checked(db), "official": OFFICIAL}


# ---------- editors ----------

class ReleaseIn(BaseModel):
    kind: Literal[TTD_KINDS]  # type: ignore[valid-type]
    title_en: str = Field(min_length=5, max_length=160)
    title_te: str | None = Field(default=None, max_length=200)
    for_month: date | None = None
    opens_at: datetime
    note: str | None = Field(default=None, max_length=300)
    source: str = Field(min_length=5, max_length=300)

    @field_validator("opens_at")
    @classmethod
    def _tz(cls, v: datetime) -> datetime:
        return v if v.tzinfo else v.replace(tzinfo=svc.local_now().tzinfo)

    @field_validator("for_month")
    @classmethod
    def _month(cls, v: date | None) -> date | None:
        return v.replace(day=1) if v else None


def _apply(r: TtdRelease, data: ReleaseIn) -> None:
    r.kind, r.title_en, r.title_te = data.kind, data.title_en.strip(), (data.title_te or "").strip() or None
    r.for_month, r.opens_at, r.note, r.source = data.for_month, data.opens_at, (data.note or "").strip() or None, data.source.strip()


def _get(db: Session, rid: int) -> TtdRelease:
    r = db.get(TtdRelease, rid)
    if r is None:
        raise HTTPException(404, "Not found.")
    return r


@router.get("/admin/ttd-releases", dependencies=[editor])
def admin_releases(db: Session = Depends(get_db)):
    rows = db.scalars(select(TtdRelease).order_by(TtdRelease.opens_at.desc()).limit(100)).all()
    return {"releases": [out(r, admin=True) for r in rows], "guide_checked": guide_checked(db)}


@router.post("/admin/ttd-releases", status_code=201, dependencies=[editor])
def add_release(data: ReleaseIn, db: Session = Depends(get_db)):
    r = TtdRelease(status="draft")
    _apply(r, data)
    db.add(r)
    db.commit()
    return out(r, admin=True)


@router.put("/admin/ttd-releases/{rid}", dependencies=[editor])
def edit_release(rid: int, data: ReleaseIn, db: Session = Depends(get_db)):
    r = _get(db, rid)
    _apply(r, data)
    db.commit()
    return out(r, admin=True)


@router.post("/admin/ttd-releases/{rid}/status/{value}", dependencies=[editor])
def release_status(rid: int, value: Literal["draft", "published", "archived"], db: Session = Depends(get_db)):
    r = _get(db, rid)
    r.status = value
    db.commit()
    return out(r, admin=True)


@router.delete("/admin/ttd-releases/{rid}", status_code=204, dependencies=[editor])
def delete_release(rid: int, db: Session = Depends(get_db)):
    db.delete(_get(db, rid))
    db.commit()


@router.post("/admin/tirumala/checked", dependencies=[editor])
def mark_checked(db: Session = Depends(get_db)):
    """An editor read the how-to text against TTD's site today."""
    value = {"on": svc.local_today().isoformat()}
    db.execute(insert(SiteSetting).values(key=CHECKED_KEY, value=value).on_conflict_do_update(index_elements=["key"], set_={"value": value}))
    db.commit()
    return {"guide_checked": value["on"]}


# ---------- the evening-before alert ----------

def due(db: Session, now: datetime) -> list[TtdRelease]:
    return list(db.scalars(select(TtdRelease).where(
        TtdRelease.status == "published", TtdRelease.opens_at > now, TtdRelease.opens_at <= now + REMIND_BEFORE)).all())


def claim(db: Session, rid: int) -> bool:
    """Mark this opening as announced in the current town. True only for the one process that did it."""
    key = locations.key("ttd_reminded")
    db.execute(insert(SiteSetting).values(key=key, value={"ids": []}).on_conflict_do_nothing(index_elements=["key"]))
    done = db.execute(text(
        "UPDATE site_settings SET value = jsonb_build_object('ids', coalesce(value->'ids', '[]'::jsonb) || jsonb_build_array(CAST(:id AS int))) "
        "WHERE key = :key AND NOT coalesce(value->'ids', '[]'::jsonb) @> jsonb_build_array(CAST(:id AS int))"), {"key": key, "id": rid}).rowcount
    db.commit()
    return bool(done)


def message(r: TtdRelease, now: datetime) -> tuple[dict, dict]:
    at = r.opens_at.astimezone(now.tzinfo)
    clock = at.strftime("%I:%M %p").lstrip("0").lower()
    same_day = at.date() == now.date()
    title = {"en": f"🛕 TTD booking opens {'today' if same_day else 'tomorrow'} at {clock}",
             "te": f"🛕 టీటీడీ బుకింగ్ {'ఈరోజు' if same_day else 'రేపు'} {at.strftime('%H:%M')}కు ప్రారంభం"}
    body = {"en": f"{r.title_en}. Book only on the official TTD site.",
            "te": f"{r.title_te or r.title_en}. అధికారిక టీటీడీ సైట్‌లో మాత్రమే బుక్ చేయండి."}
    return title, body


def remind_due(db: Session) -> int:
    from ..push import send_topic

    now, sent = svc.local_now(), 0
    for r in due(db, now):
        if claim(db, r.id):
            title, body = message(r, now)
            send_topic(db, "tirumala", title, body, url="/tirumala", tag=f"ttd-{r.id}")
            sent += 1
    return sent


def run_all_towns() -> None:
    for town in locations.published():
        try:
            with locations.using(town), SessionLocal() as db:
                n = remind_due(db)
                if n:
                    log.info("tirumala alerts sent for %s: %s", town.slug, n)
        except Exception:  # noqa: BLE001
            log.exception("tirumala alert failed for %s", town.slug)


async def loop(every_seconds: int = 300) -> None:
    while True:
        await asyncio.to_thread(run_all_towns)
        await asyncio.sleep(every_seconds)
