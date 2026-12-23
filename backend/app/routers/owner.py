"""Shop owner self-service and UPI payments.

An editor makes a private edit link for a shop (`/owner#<key>`). The key sits after `#`, so it is
never sent in page requests, logs or referrers; the app sends it in the X-Owner-Key header. Only the
SHA-256 of the key is stored. The owner can ask to change their phone, WhatsApp, description, hours
and UPI ID, and send photos. Nothing goes live until an editor approves it: a changed phone or UPI ID could otherwise
redirect customers' calls or payments.
"""

from __future__ import annotations

import io
import re
from datetime import datetime, timezone
from urllib.parse import quote

import segno
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..auth import require_editor
from .. import locations, map_claims
from .. import services as svc
from ..db import get_db
from ..hours import display_rows, overlapping, parse_spec, to_spec
from ..models import Photo, Place
from ..ratelimit import limit
from ..security import key_hash, new_key
from ..storage import process_photo

router = APIRouter(prefix="/api", tags=["owner"])
editor = Depends(require_editor)

UPI_RE = re.compile(r"^[a-zA-Z0-9.\-_]{2,100}@[a-zA-Z][a-zA-Z0-9]{1,63}$")
PHONE_RE = re.compile(r"^[0-9+\- ]{6,20}$")
MAX_PHOTOS = 5
OWNER_PHOTO = map_claims.OWNER_PHOTO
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
    opening_hours: str | None = Field(default=None, max_length=600)  # days and times chosen by buttons; used instead of ``hours``
    upi_id: str | None = Field(default=None, max_length=120)
    note: str | None = Field(default=None, max_length=500)  # message to the editors

    @field_validator("phone", "whatsapp")
    @classmethod
    def _phone(cls, v):
        if v and not PHONE_RE.match(v.strip()):
            raise ValueError("Enter a phone number with digits only.")
        return v.strip() if v else v

    @field_validator("opening_hours")
    @classmethod
    def _opening(cls, v):
        if overlapping(parse_spec(v)):
            raise ValueError("Two of the times are for the same hours of the same day. Check the days and times.")
        return v

    @field_validator("upi_id")
    @classmethod
    def _upi(cls, v):
        if v and not UPI_RE.match(v.strip()):
            raise ValueError("A UPI ID looks like name@bank, for example ramstores@okaxis.")
        return v.strip() if v else v


def _place_for_key(db: Session, key: str | None) -> Place:
    if not key or len(key) > 100:
        raise HTTPException(401, "This edit link isn't valid. Ask the editors for a new one.")
    p = db.scalar(select(Place).where(Place.owner_key_hash == key_hash(key)))
    if not p or p.status == "archived":
        raise HTTPException(401, "This edit link isn't valid. Ask the editors for a new one.")
    return p


def _current(p: Place) -> dict:
    return {"phone": p.phone, "whatsapp": p.whatsapp, "summary": p.summary, "description": p.description,
            "hours": p.hours or display_rows(p.opening_hours or []), "upi_id": p.upi_id}


@router.get("/owner/me", dependencies=[Depends(limit("owner", 60, 3600))])
def owner_me(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _place_for_key(db, x_owner_key)
    return {"slug": p.slug, "name_en": p.name_en, "name_te": p.name_te, "status": p.status, "current": _current(p),
            "opening_hours": p.opening_hours or [], "pending": p.owner_pending or {}, "pending_at": p.owner_pending_at,
            "photos": [_photo_out(ph) for ph in p.photos if ph.status != "archived"], "max_photos": MAX_PHOTOS}


def _photo_out(ph: Photo) -> dict:
    return {**svc.photo_out(ph).model_dump(), "id": ph.id, "live": svc.photo_is_public(ph), "mine": ph.permission_note == OWNER_PHOTO}


@router.post("/owner/photos", status_code=201, dependencies=[Depends(limit("owner-photo", 20, 3600))])
async def owner_photo(file: UploadFile = File(...), may_share: bool = Form(False), x_owner_key: str | None = Header(default=None),
                      db: Session = Depends(get_db)):
    """A photo of the shop, kept as a draft until an editor approves it."""
    p = _place_for_key(db, x_owner_key)
    if not may_share:
        raise HTTPException(422, "Please confirm that you took this photo or may share it.")
    kept = [ph for ph in p.photos if ph.status != "archived"]
    if len(kept) >= MAX_PHOTOS:
        raise HTTPException(409, f"A shop's page has up to {MAX_PHOTOS} photos. Remove one first.")
    try:
        img = await process_photo(await file.read())
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    ph = Photo(place=p, kind="storefront", storage_key=img.storage_key, variants=img.variants, width=img.width, height=img.height,
               alt_text=p.name_en, credit=p.name_en, permission_note=OWNER_PHOTO, permission_recorded=True,
               sort_order=max((x.sort_order for x in p.photos), default=-1) + 1, status="draft")
    db.add(ph)
    db.commit()
    return _photo_out(ph)


@router.delete("/owner/photos/{photo_id}", status_code=204, dependencies=[Depends(limit("owner-photo", 20, 3600))])
def owner_photo_remove(photo_id: int, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    """The owner takes back a photo they sent, waiting or live."""
    p = _place_for_key(db, x_owner_key)
    ph = next((x for x in p.photos if x.id == photo_id and x.permission_note == OWNER_PHOTO), None)
    if ph is None:
        raise HTTPException(404, "Photo not found.")
    svc.delete_photo(db, ph)


@router.post("/owner/me", dependencies=[Depends(limit("owner-save", 10, 3600))])
def owner_save(data: OwnerChanges, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _place_for_key(db, x_owner_key)
    cur = _current(p)
    changes = {}
    rules = parse_spec(data.opening_hours)
    if rules and (p.status == "draft" or p.hours or to_spec(rules) != to_spec(p.opening_hours or [])):
        changes.update(hours=display_rows(rules), opening_hours=rules)  # the rows are what the editor and the owner read
    for f in FIELDS:
        v = getattr(data, f)
        if v is None or (rules and f == "hours"):
            continue
        v = [r.model_dump() for r in v] if f == "hours" else v
        if v != cur[f] or (v and p.status == "draft"):  # a hidden page goes live once its details are looked at, old or new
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
    return {"url": locations.link("/owner", key), "name": p.name_en}


@router.delete("/admin/places/{slug}/owner-link", status_code=204, dependencies=[editor])
def revoke_owner_link(slug: str, db: Session = Depends(get_db)):
    p = db.scalar(select(Place).where(Place.slug == slug))
    if p:
        p.owner_key_hash = None
        db.commit()


@router.get("/admin/owner-updates", dependencies=[editor])
def owner_updates(db: Session = Depends(get_db)):
    rows = db.scalars(select(Place).where(waiting()).order_by(Place.owner_pending_at.nulls_last(), Place.id)).all()
    return [{"slug": p.slug, "name_en": p.name_en, "status": p.status, "goes_live": _goes_live(p), "current": _current(p),
             "pending": p.owner_pending or {}, "photos": [_photo_out(ph) for ph in _sent(p)],
             "pending_at": p.owner_pending_at or max(ph.created_at for ph in _sent(p))} for p in rows]


def waiting():
    """Listings whose owner sent changes or photos that no editor has looked at."""
    return or_(Place.owner_pending_at.is_not(None),
               Place.photos.any((Photo.status == "draft") & (Photo.permission_note == OWNER_PHOTO)))


def count_waiting(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(Place).where(waiting())) or 0


def _sent(p: Place) -> list[Photo]:
    return [ph for ph in p.photos if ph.status == "draft" and ph.permission_note == OWNER_PHOTO]


def _goes_live(p: Place) -> bool:
    """A listing made from the map list waits for its owner's first approved details before it is shown."""
    return p.status == "draft" and map_claims.from_map(p)


class Decision(BaseModel):
    approve: bool
    fields: list[str] | None = None  # approve only some of the changes
    photos: list[int] | None = Field(default=None, max_length=20)  # the photos the editor saw; none = every waiting one


@router.post("/admin/owner-updates/{slug}", dependencies=[editor])
def decide_owner_update(slug: str, data: Decision, db: Session = Depends(get_db)):
    p = db.scalar(select(Place).where(Place.slug == slug))
    if not p or not (p.owner_pending_at or _sent(p)):
        raise HTTPException(404, "No changes are waiting for this listing.")
    applied = []
    if data.approve:
        for f, v in (p.owner_pending or {}).items():
            if f in FIELDS and (data.fields is None or f in data.fields):
                setattr(p, f, v or None if f != "hours" else v)
                applied.append(f)
                if f == "hours" and (rules := p.owner_pending.get("opening_hours")):
                    p.opening_hours, p.hours = rules, []
                elif f == "hours":  # the owner's own words replace the times an editor typed, also behind "open now"
                    p.opening_hours = []
    seen = [ph for ph in _sent(p) if data.photos is None or ph.id in data.photos]
    if data.approve:
        for ph in seen:
            ph.status = "published"
        if (applied or seen) and _goes_live(p):
            p.status = "published"
    p.owner_pending, p.owner_pending_at = {}, None
    db.commit()
    if not data.approve:
        for ph in seen:
            svc.delete_photo(db, ph)
    return {"applied": applied, "photos": len(seen) if data.approve else 0, "status": p.status}
