"""Clinic token display: the clinic's assistant updates today's token number from a phone, and patients
see it on the doctors page instead of waiting at the clinic.

An editor makes a private link for one doctor (only a hash is stored; a new link replaces the old one).
The key travels in the address after "#" and is sent in a header, so it never reaches server logs.
Nothing about patients is stored: just the number, its state and when it changed. Yesterday's number is
never shown as today's.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import Doctor
from ..ratelimit import limit
from ..security import key_hash, new_key
from .community import token_today

router = APIRouter(tags=["clinic"])
editor = Depends(require_editor)
MAX_TOKEN = 999


def _doctor(db: Session, did: int) -> Doctor:
    d = db.get(Doctor, did)
    if d is None:
        raise HTTPException(404, "Doctor not found.")
    return d


@router.post("/api/admin/doctors/{did}/token-link", dependencies=[editor])
def make_token_link(did: int, db: Session = Depends(get_db)):
    """A new private link for the clinic (an older one stops working). Shown just once."""
    d = _doctor(db, did)
    k = new_key()
    d.token_hash = key_hash(k)
    db.commit()
    return {"link": locations.link("/clinic-token", k)}


@router.delete("/api/admin/doctors/{did}/token-link", status_code=204, dependencies=[editor])
def remove_token_link(did: int, db: Session = Depends(get_db)):
    """Stops the clinic's link working and clears today's token from the site."""
    d = _doctor(db, did)
    d.token_hash = None
    d.token_day = d.token_now = d.token_state = d.token_at = None
    db.commit()


def _by_key(db: Session, key: str) -> Doctor:
    d = db.scalar(select(Doctor).where(Doctor.token_hash == key_hash(key)).execution_options(all_locations=True)) \
        if key else None
    if d is None:
        raise HTTPException(404, "This clinic link is not valid. Ask the site editors for a new one.")
    return d


def _out(d: Doctor) -> dict:
    t = locations.by_id(d.location_id)
    return {"doctor": d.name, "doctor_te": d.name_te, "published": d.status == "published",
            "clinic": d.place.name_en if d.place else d.clinic_text, "town": t.name_en if t else None,
            "town_slug": t.slug if t else None, "token": token_today(d)}


@router.get("/api/clinic-token", dependencies=[Depends(limit("clinic-token-read", 300, 3600))])
def clinic_token(x_clinic_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    return _out(_by_key(db, x_clinic_key))


class TokenAction(BaseModel):
    action: Literal["next", "back", "set", "pause", "resume", "close"]
    value: int | None = Field(default=None, ge=0, le=MAX_TOKEN)


@router.post("/api/clinic-token", dependencies=[Depends(limit("clinic-token-write", 600, 3600))])
def update_clinic_token(data: TokenAction, x_clinic_key: str = Header(default="", max_length=100),
                        db: Session = Depends(get_db)):
    """Next / back one, set a number, pause (doctor away), resume, or close for today. A new day starts at 0."""
    d = _by_key(db, x_clinic_key)
    today = svc.local_today()
    if d.token_day != today:
        d.token_day, d.token_now, d.token_state = today, 0, "running"
    now = d.token_now or 0
    if data.action == "next":
        d.token_now, d.token_state = min(now + 1, MAX_TOKEN), "running"
    elif data.action == "back":
        d.token_now = max(now - 1, 0)
    elif data.action == "set":
        if data.value is None:
            raise HTTPException(422, "Give the token number.")
        d.token_now, d.token_state = data.value, "running"
    elif data.action == "pause":
        d.token_state = "paused"
    elif data.action == "resume":
        d.token_state = "running"
    else:
        d.token_state = "closed"
    d.token_at = svc.local_now()
    db.commit()
    return _out(d)
