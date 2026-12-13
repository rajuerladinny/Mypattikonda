"""Apartment and residents' associations post notices for their own building or area.

1. The association asks to join (name, area, contact). Editors get it in the Inbox and the Societies tab.
2. An editor calls the contact, approves it, and sends the private link the site shows once.
3. From that link the association posts short notices (water, power, meetings). They go live at once
   on the notices page, marked with the association's name, for at most two weeks each.
4. Editors can remove any notice, or suspend the association (its live notices come down too).

The contact's phone is sealed; only editors see it. The key is in the link after "#" and only its
hash is stored, as with shop owners' links.
"""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import locations
from .. import schemas as s
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import Notice, Society, Town
from ..ratelimit import limit
from ..security import key_hash, new_key, seal, unseal

router = APIRouter(prefix="/api", tags=["societies"])
editor = Depends(require_editor)
KINDS = ("water", "power", "road", "health", "general")
MAX_LIVE = 5  # live notices per association at a time
MAX_PER_DAY = 6
MAX_DAYS = 14  # a notice runs at most two weeks


# ---------- asking to join ----------

class JoinIn(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    area_slug: str | None = Field(default=None, max_length=80)
    address: str | None = Field(default=None, max_length=200)
    homes: int | None = Field(default=None, ge=2, le=20000)
    contact_name: str = Field(min_length=2, max_length=80)
    phone: str = Field(pattern=r"^[0-9+\- ]{10,16}$")
    message: str | None = Field(default=None, max_length=1000)
    website: str | None = None  # honeypot


def _area(db: Session, slug: str | None) -> Town | None:
    if not slug:
        return None
    t = db.scalar(select(Town).where(Town.slug == slug, Town.status == "published"))
    if t is None:
        raise HTTPException(422, "Choose an area from the list.")
    return t


@router.post("/societies/join", status_code=201, dependencies=[Depends(limit("society-join", 3, 3600))])
def join(data: JoinIn, db: Session = Depends(get_db)):
    if data.website:  # a bot filled the hidden field: look successful, save nothing
        return {"reference": "PTK-" + secrets.token_hex(3).upper()}
    area = _area(db, data.area_slug)
    soc = Society(name=data.name.strip(), area_id=area.id if area else None, address=data.address, homes=data.homes,
                  contact_name=data.contact_name.strip(), phone_sealed=seal(data.phone.strip()), message=data.message,
                  status="pending")
    db.add(soc)
    db.flush()
    sub = svc.create_submission(db, s.SubmissionIn(
        kind="other", message=f"Residents' association asks to post notices (society #{soc.id}): {soc.name}"
                              + (f", {area.name_en}" if area else "") + (f", {data.homes} homes" if data.homes else "")
                              + ". Call the contact (see Editor → Societies), then approve."), None)
    return {"reference": sub.reference}


# ---------- the association's private page ----------

def _society(db: Session, key: str) -> Society:
    soc = db.scalar(select(Society).where(Society.key_hash == key_hash(key))) if key else None
    if soc is None:
        raise HTTPException(404, "This link is not valid. Ask the site editors for a new one.")
    if soc.status != "approved":
        raise HTTPException(403, "This association's posting is paused. Please contact the site editors.")
    return soc


def _notice(n: Notice) -> dict:
    return {"id": n.id, "kind": n.kind, "title_en": n.title_en, "title_te": n.title_te, "body_en": n.body_en,
            "starts_at": n.starts_at, "ends_at": n.ends_at, "status": n.status,
            "live": n.status == "published" and (n.ends_at is None or n.ends_at > svc.local_now())}


def _area_ref(t: Town | None) -> dict | None:
    return {"slug": t.slug, "name_en": t.name_en, "name_te": t.name_te} if t else None


@router.get("/society", dependencies=[Depends(limit("society", 120, 3600))])
def my_society(x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    soc = _society(db, x_society_key)
    rows = db.scalars(select(Notice).where(Notice.society_id == soc.id).order_by(Notice.starts_at.desc()).limit(20)).all()
    return {"name": soc.name, "area": _area_ref(soc.area), "notices": [_notice(n) for n in rows],
            "members_enabled": soc.members_enabled,
            "max_live": MAX_LIVE, "max_days": MAX_DAYS}


class PostIn(BaseModel):
    kind: Literal[KINDS]  # type: ignore[valid-type]
    title: str = Field(min_length=5, max_length=160)
    title_te: str | None = Field(default=None, max_length=200)
    details: str | None = Field(default=None, max_length=1000)
    starts_at: datetime
    ends_at: datetime

    @field_validator("starts_at", "ends_at")
    @classmethod
    def _tz(cls, v: datetime) -> datetime:
        return v if v.tzinfo else v.replace(tzinfo=svc.local_now().tzinfo)


@router.post("/society/notices", status_code=201, dependencies=[Depends(limit("society-post", 20, 3600))])
def post_notice(data: PostIn, x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    soc = _society(db, x_society_key)
    now = svc.local_now()
    if data.ends_at <= data.starts_at:
        raise HTTPException(422, "The end must be after the start.")
    if data.ends_at < now:
        raise HTTPException(422, "This notice has already ended.")
    if data.starts_at > now + timedelta(days=30):
        raise HTTPException(422, "Post it at most 30 days before it starts.")
    if data.ends_at - data.starts_at > timedelta(days=MAX_DAYS):
        raise HTTPException(422, f"A notice can run for at most {MAX_DAYS} days.")
    mine = select(func.count()).select_from(Notice).where(Notice.society_id == soc.id)
    if (db.scalar(mine.where(Notice.status == "published", Notice.ends_at > now)) or 0) >= MAX_LIVE:
        raise HTTPException(429, f"At most {MAX_LIVE} notices can be live at once. Remove one that is no longer needed.")
    if (db.scalar(mine.where(Notice.created_at > now - timedelta(days=1))) or 0) >= MAX_PER_DAY:
        raise HTTPException(429, "That's enough notices for today. Please try again tomorrow.")
    n = Notice(kind=data.kind, title_en=data.title.strip(), title_te=(data.title_te or "").strip() or None,
               body_en=(data.details or "").strip() or None, starts_at=data.starts_at, ends_at=data.ends_at,
               area=soc.address or None, town_id=soc.area_id, society_id=soc.id, status="published",
               source=f"Posted by {soc.name}, an approved residents' association")
    db.add(n)
    db.commit()
    return _notice(n)


@router.delete("/society/notices/{nid}", status_code=204, dependencies=[Depends(limit("society-post", 20, 3600))])
def remove_notice(nid: int, x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    soc = _society(db, x_society_key)
    n = db.get(Notice, nid)
    if n is None or n.society_id != soc.id:
        raise HTTPException(404, "Notice not found.")
    n.status = "archived"
    db.commit()


# ---------- editors ----------

def _admin(soc: Society, db: Session) -> dict:
    now = svc.local_now()
    live = db.scalar(select(func.count()).select_from(Notice).where(
        Notice.society_id == soc.id, Notice.status == "published", Notice.ends_at > now)) or 0
    total = db.scalar(select(func.count()).select_from(Notice).where(Notice.society_id == soc.id)) or 0
    return {"id": soc.id, "name": soc.name, "area": _area_ref(soc.area), "address": soc.address, "homes": soc.homes,
            "contact_name": soc.contact_name, "phone": unseal(soc.phone_sealed), "message": soc.message,
            "status": soc.status, "approved_at": soc.approved_at, "has_link": bool(soc.key_hash),
            "editor_note": soc.editor_note, "created_at": soc.created_at, "live_notices": live, "notices": total}


def _get(db: Session, sid: int) -> Society:
    soc = db.get(Society, sid)
    if soc is None:
        raise HTTPException(404, "Association not found.")
    return soc


@router.get("/admin/societies", dependencies=[editor])
def admin_societies(db: Session = Depends(get_db)):
    rows = db.scalars(select(Society).order_by(Society.status != "pending", Society.created_at.desc())).all()
    return [_admin(r, db) for r in rows]


class NoteIn(BaseModel):
    note: str | None = Field(default=None, max_length=300)


@router.post("/admin/societies/{sid}/approve", dependencies=[editor])
def approve(sid: int, data: NoteIn | None = None, db: Session = Depends(get_db)):
    """Approve after calling the contact. Returns a new private link (shown once; an older one stops working)."""
    soc = _get(db, sid)
    k = new_key()
    soc.key_hash, soc.status = key_hash(k), "approved"
    soc.approved_at = soc.approved_at or svc.local_now()
    if data and data.note is not None:
        soc.editor_note = data.note
    db.commit()
    return {"link": locations.link("/society", k), **_admin(soc, db)}


@router.post("/admin/societies/{sid}/suspend", dependencies=[editor])
def suspend(sid: int, data: NoteIn | None = None, db: Session = Depends(get_db)):
    """Stop the association posting; its live notices come down too."""
    soc = _get(db, sid)
    soc.status = "suspended"
    if data and data.note is not None:
        soc.editor_note = data.note
    for n in db.scalars(select(Notice).where(Notice.society_id == soc.id, Notice.status == "published")).all():
        n.status = "archived"
    db.commit()
    return _admin(soc, db)


@router.delete("/admin/societies/{sid}", status_code=204, dependencies=[editor])
def delete_society(sid: int, db: Session = Depends(get_db)):
    """Removes the association and every notice it posted."""
    db.delete(_get(db, sid))
    db.commit()
