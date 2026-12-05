"""Residents keep listings, bus timings and local numbers fresh: "Is this still right? ✅".

A listing that hasn't been checked for CONFIRM_AFTER_DAYS asks visitors to confirm it. When NEEDED
different phones (from at least two different connections) confirm it after its last check, its
last-checked date becomes today, and the page says it was confirmed by residents rather than by an
editor. "Something's wrong" goes to the editors' inbox as a correction, as before. Nothing about the
visitor is stored except keyed hashes of the phone's random id and of the connection.

Bus routes and local phone numbers use the same rule (table record_confirms). Bus times change more
often, so a route asks after BUS_AFTER_DAYS. National numbers (100, 108…) are never asked about.
"""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import services as svc
from ..db import get_db
from ..models import BusRoute, EssentialNumber, Place, PlaceConfirm, RecordConfirm
from ..ratelimit import client_ip, limit
from ..security import lookup_hash

router = APIRouter(prefix="/api", tags=["places"])
NEEDED = 3
CONFIRM_AFTER_DAYS = 90
WINDOW_DAYS = 60  # confirmations older than this don't count
BUS_AFTER_DAYS = 30
NUMBER_AFTER_DAYS = 90


def _since(place: Place, today: date) -> date:
    start = today - timedelta(days=WINDOW_DAYS)
    return max(start, place.verified_at + timedelta(days=1)) if place.verified_at else start


def counts(db: Session, place: Place, today: date) -> tuple[int, int]:
    """Different phones and different connections that confirmed since the last check."""
    q = select(func.count(func.distinct(PlaceConfirm.voter_hash)), func.count(func.distinct(PlaceConfirm.ip_hash))).where(
        PlaceConfirm.place_id == place.id, PlaceConfirm.day >= _since(place, today))
    phones, nets = db.execute(q).one()
    return phones or 0, nets or 0


def confirmed_by_residents(db: Session, place: Place) -> bool:
    """True while the current last-checked date came from residents (an editor's later check resets it)."""
    if not place.verified_at:
        return False
    n = db.scalar(select(func.count(func.distinct(PlaceConfirm.voter_hash))).where(
        PlaceConfirm.place_id == place.id, PlaceConfirm.day == place.verified_at)) or 0
    return n > 0 and db.scalar(select(func.count()).select_from(PlaceConfirm).where(
        PlaceConfirm.place_id == place.id, PlaceConfirm.day <= place.verified_at,
        PlaceConfirm.day >= place.verified_at - timedelta(days=WINDOW_DAYS))) >= NEEDED


class ConfirmIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


@router.post("/places/{slug}/confirm", dependencies=[Depends(limit("place-confirm", 30, 3600))])
def confirm(slug: str, data: ConfirmIn, request: Request, db: Session = Depends(get_db)):
    place = db.scalar(svc.public_places_query().where(Place.slug == slug))
    if not place:
        raise HTTPException(404, "Listing not found.")
    today = svc.local_today()
    if place.verified_at and (today - place.verified_at).days < CONFIRM_AFTER_DAYS:
        return {"renewed": False, "last_checked": place.verified_at, "needed": 0}
    voter = lookup_hash(f"confirm:{data.device}")
    db.execute(insert(PlaceConfirm).values(place_id=place.id, voter_hash=voter, ip_hash=lookup_hash(f"confirm:{client_ip(request)}"),
                                           day=today).on_conflict_do_update(constraint="uq_place_confirms_voter", set_={"day": today}))
    db.commit()
    phones, nets = counts(db, place, today)
    renewed = phones >= NEEDED and nets >= 2
    if renewed:
        place.verified_at = today
        db.commit()
    return {"renewed": renewed, "last_checked": place.verified_at, "needed": max(0, NEEDED - phones)}


# ---------- bus routes and local numbers ----------

AFTER = {"bus": BUS_AFTER_DAYS, "number": NUMBER_AFTER_DAYS}


def _record(db: Session, kind: str, key: str):
    if kind == "bus":
        return db.scalar(select(BusRoute).where(BusRoute.slug == key, BusRoute.status == "published"))
    if not key.isdigit():
        return None
    return db.scalar(select(EssentialNumber).where(EssentialNumber.id == int(key), EssentialNumber.status == "published",
                                                   EssentialNumber.scope != "national"))


def _checked(rec) -> date | None:
    return rec.last_checked if isinstance(rec, BusRoute) else rec.checked_on


def _set_checked(rec, day: date) -> None:
    if isinstance(rec, BusRoute):
        rec.last_checked = day
    else:
        rec.checked_on = day


def due(kind: str, checked: date | None, today: date) -> bool:
    return checked is None or (today - checked).days >= AFTER[kind]


def confirmed_flags(db: Session, kind: str, records: list) -> dict[int, bool]:
    """record id -> True while its last-checked date came from residents (an editor's later check resets it).
    Only records that have any confirmations at all cost a further query."""
    ids = [r.id for r in records]
    has = set(db.scalars(select(RecordConfirm.record_id).where(RecordConfirm.kind == kind, RecordConfirm.record_id.in_(ids)).distinct()).all()) if ids else set()
    return {r.id: r.id in has and _checked(r) is not None and _renewed_on(db, kind, r.id, _checked(r)) for r in records}


def _renewed_on(db: Session, kind: str, rid: int, checked: date) -> bool:
    q = select(func.count(func.distinct(RecordConfirm.voter_hash))).where(
        RecordConfirm.kind == kind, RecordConfirm.record_id == rid)
    on_day = db.scalar(q.where(RecordConfirm.day == checked)) or 0
    window = db.scalar(q.where(RecordConfirm.day <= checked, RecordConfirm.day >= checked - timedelta(days=WINDOW_DAYS))) or 0
    return on_day > 0 and window >= NEEDED


def _confirm_record(kind: str, key: str, data: ConfirmIn, request: Request, db: Session):
    rec = _record(db, kind, key)
    if not rec:
        raise HTTPException(404, "Not found.")
    today = svc.local_today()
    checked = _checked(rec)
    if not due(kind, checked, today):
        return {"renewed": False, "last_checked": checked, "needed": 0}
    voter = lookup_hash(f"confirm:{data.device}")
    db.execute(insert(RecordConfirm).values(kind=kind, record_id=rec.id, voter_hash=voter,
                                            ip_hash=lookup_hash(f"confirm:{client_ip(request)}"), day=today)
               .on_conflict_do_update(constraint="uq_record_confirms_voter", set_={"day": today}))
    db.commit()
    start = today - timedelta(days=WINDOW_DAYS)
    since = max(start, checked + timedelta(days=1)) if checked else start
    phones, nets = db.execute(select(func.count(func.distinct(RecordConfirm.voter_hash)), func.count(func.distinct(RecordConfirm.ip_hash)))
                              .where(RecordConfirm.kind == kind, RecordConfirm.record_id == rec.id, RecordConfirm.day >= since)).one()
    phones, nets = phones or 0, nets or 0
    renewed = phones >= NEEDED and nets >= 2
    if renewed:
        _set_checked(rec, today)
        db.commit()
    return {"renewed": renewed, "last_checked": _checked(rec), "needed": max(0, NEEDED - phones)}


@router.post("/buses/{slug}/confirm", dependencies=[Depends(limit("bus-confirm", 30, 3600))])
def confirm_bus(slug: str, data: ConfirmIn, request: Request, db: Session = Depends(get_db)):
    """A resident says this route's timings are still right."""
    return _confirm_record("bus", slug, data, request, db)


@router.post("/essential-numbers/{nid}/confirm", dependencies=[Depends(limit("number-confirm", 30, 3600))])
def confirm_number(nid: str, data: ConfirmIn, request: Request, db: Session = Depends(get_db)):
    """A resident called this local number and it answered."""
    return _confirm_record("number", nid, data, request, db)
