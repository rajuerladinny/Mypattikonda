"""Residents keep listings fresh: "Is this still right? ✅".

A listing that hasn't been checked for CONFIRM_AFTER_DAYS asks visitors to confirm it. When NEEDED
different phones (from at least two different connections) confirm it after its last check, its
last-checked date becomes today, and the page says it was confirmed by residents rather than by an
editor. "Something's wrong" goes to the editors' inbox as a correction, as before. Nothing about the
visitor is stored except keyed hashes of the phone's random id and of the connection.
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
from ..models import Place, PlaceConfirm
from ..ratelimit import client_ip, limit
from ..security import lookup_hash

router = APIRouter(prefix="/api", tags=["places"])
NEEDED = 3
CONFIRM_AFTER_DAYS = 90
WINDOW_DAYS = 60  # confirmations older than this don't count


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
