"""Shop owner self-service and UPI payments.

An editor makes a private edit link for a shop (`/owner#<key>`). The key sits after `#`, so it is
never sent in page requests, logs or referrers; the app sends it in the X-Owner-Key header. Only the
SHA-256 of the key is stored. The owner can ask to change their phone, WhatsApp, description, hours
and UPI ID. Nothing goes live until an editor approves it: a changed phone or UPI ID could otherwise
redirect customers' calls or payments.
"""

from __future__ import annotations

import io
import re
from datetime import datetime, timezone
from urllib.parse import quote

import segno
from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import require_editor
from ..config import get_settings
from ..db import get_db
from ..models import Place
from ..ratelimit import limit
from ..security import key_hash, new_key

router = APIRouter(prefix="/api", tags=["owner"])
editor = Depends(require_editor)

UPI_RE = re.compile(r"^[a-zA-Z0-9.\-_]{2,100}@[a-zA-Z][a-zA-Z0-9]{1,63}$")
PHONE_RE = re.compile(r"^[0-9+\- ]{6,20}$")
FIELDS = ("phone", "whatsapp", "summary", "description", "hours", "upi_id")


def upi_link(place: Place) -> str | None:
    if not place.upi_id:
        return None
    return f"upi://pay?pa={quote(place.upi_id, safe='@')}&pn={quote(place.name_en[:50])}&cu=INR"


class HoursRow(BaseModel):
    label: str = Field(max_length=60)
    value: str = Field(max_length=120)


class OwnerChanges(BaseModel):
    phone: str | None = Field(default=None, max_length=20)
    whatsapp: str | None = Field(default=None, max_length=20)
    summary: str | None = Field(default=None, max_length=300)
    description: str | None = Field(default=None, max_length=4000)
    hours: list[HoursRow] | None = Field(default=None, max_length=10)
    upi_id: str | None = Field(default=None, max_length=120)
    note: str | None = Field(default=None, max_length=500)  # message to the editors

    @field_validator("phone", "whatsapp")
    @classmethod
    def _phone(cls, v):
        if v and not PHONE_RE.match(v.strip()):
            raise ValueError("Enter a phone number with digits only.")
        return v.strip() if v else v

    @field_validator("upi_id")
    @classmethod
    def _upi(cls, v):
        if v and not UPI_RE.match(v.strip()):
            raise ValueError("A UPI ID looks like name@bank, for example ramstores@okaxis.")
        return v.strip() if v else v


def _place_for_key(db: Session, key: str | None) -> Place:
    if not key or len(key) > 100:
        raise HTTPException(401, "This edit link isn't valid. Ask the Pattikonda editors for a new one.")
    p = db.scalar(select(Place).where(Place.owner_key_hash == key_hash(key)))
    if not p or p.status == "archived":
        raise HTTPException(401, "This edit link isn't valid. Ask the Pattikonda editors for a new one.")
    return p


def _current(p: Place) -> dict:
    return {"phone": p.phone, "whatsapp": p.whatsapp, "summary": p.summary, "description": p.description,
            "hours": p.hours or [], "upi_id": p.upi_id}


@router.get("/owner/me", dependencies=[Depends(limit("owner", 60, 3600))])
def owner_me(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _place_for_key(db, x_owner_key)
    return {"slug": p.slug, "name_en": p.name_en, "name_te": p.name_te, "status": p.status, "current": _current(p),
            "pending": p.owner_pending or {}, "pending_at": p.owner_pending_at}


@router.post("/owner/me", dependencies=[Depends(limit("owner-save", 10, 3600))])
def owner_save(data: OwnerChanges, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _place_for_key(db, x_owner_key)
    cur = _current(p)
    changes = {}
    for f in FIELDS:
        v = getattr(data, f)
        if v is None:
            continue
        v = [r.model_dump() for r in v] if f == "hours" else v
        if v != cur[f]:
            changes[f] = v
    if not changes:
        raise HTTPException(422, "Nothing has changed.")
    if data.note:
        changes["note"] = data.note
    p.owner_pending, p.owner_pending_at = changes, datetime.now(timezone.utc)
    db.commit()
    return {"pending": changes}


@router.get("/places/{slug}/upi.svg")
def upi_qr(slug: str, db: Session = Depends(get_db)):
    """QR code for paying the shop by UPI (any UPI app: PhonePe, Google Pay, Paytm, BHIM)."""
    p = db.scalar(select(Place).where(Place.slug == slug, Place.status == "published"))
    link = upi_link(p) if p else None
    if not link:
        raise HTTPException(404, "This shop doesn't take UPI payments through the site.")
    buf = io.BytesIO()
    segno.make(link, error="m").save(buf, kind="svg", scale=6, border=2, dark="#111", light="#fff", xmldecl=False)
    return Response(buf.getvalue(), media_type="image/svg+xml", headers={"Cache-Control": "public, max-age=3600"})


# ---------- editors ----------

@router.post("/admin/places/{slug}/owner-link", dependencies=[editor])
def make_owner_link(slug: str, db: Session = Depends(get_db)):
    """New private edit link for the owner. Any older link stops working. Shown only once."""
    p = db.scalar(select(Place).where(Place.slug == slug))
    if not p:
        raise HTTPException(404, "Listing not found.")
    key = new_key()
    p.owner_key_hash = key_hash(key)
    db.commit()
    return {"url": f"{get_settings().site_url.rstrip('/')}/owner#{key}"}


@router.delete("/admin/places/{slug}/owner-link", status_code=204, dependencies=[editor])
def revoke_owner_link(slug: str, db: Session = Depends(get_db)):
    p = db.scalar(select(Place).where(Place.slug == slug))
    if p:
        p.owner_key_hash = None
        db.commit()


@router.get("/admin/owner-updates", dependencies=[editor])
def owner_updates(db: Session = Depends(get_db)):
    rows = db.scalars(select(Place).where(Place.owner_pending_at.is_not(None)).order_by(Place.owner_pending_at)).all()
    return [{"slug": p.slug, "name_en": p.name_en, "current": _current(p), "pending": p.owner_pending,
             "pending_at": p.owner_pending_at} for p in rows]


class Decision(BaseModel):
    approve: bool
    fields: list[str] | None = None  # approve only some of the changes


@router.post("/admin/owner-updates/{slug}", dependencies=[editor])
def decide_owner_update(slug: str, data: Decision, db: Session = Depends(get_db)):
    p = db.scalar(select(Place).where(Place.slug == slug))
    if not p or not p.owner_pending_at:
        raise HTTPException(404, "No changes are waiting for this listing.")
    applied = []
    if data.approve:
        for f, v in (p.owner_pending or {}).items():
            if f in FIELDS and (data.fields is None or f in data.fields):
                setattr(p, f, v or None if f != "hours" else v)
                applied.append(f)
    p.owner_pending, p.owner_pending_at = {}, None
    db.commit()
    return {"applied": applied}
