"""Home services: book a local plumber, electrician, beautician and more by time slot.

How it works:
- Workers sign up (name, mobile, skills, area, charges, a photo). Nothing shows until an editor approves
  them; an editor can also mark them "ID checked". Each worker gets a private link to manage bookings.
- A resident picks a worker, a day (today and the next BOOK_DAYS-1 days) and a three-hour slot, and
  describes the job. One open booking per worker per slot (a database rule, so two people can't take
  the same slot). The resident gets a private link to follow the booking.
- The worker accepts or declines from their link. Once accepted, the resident sees the worker's number
  and the worker sees the address. After the visit the worker marks it done and the resident can rate
  it (1-5 stars and a few words); ratings show on the worker's profile.
- Workers can mark days off. No money goes through the site: residents pay the worker directly.

Phones: a worker's number shows on their public profile (they signed up for that). A resident's number
and address are only ever shown to the worker they booked.
"""

from __future__ import annotations

import re
import secrets
import unicodedata
from datetime import date, datetime, timedelta, timezone
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..auth import require_editor
from ..db import get_db
from ..models import (HOME_SERVICE_SKILLS, HOME_SERVICE_SLOTS, OPEN_BOOKING_STATUSES, ServiceBooking,
                      ServiceWorker, Town)
from ..ratelimit import limit
from ..security import INDIAN_MOBILE, author_tag, key_hash, new_key, normalise_phone
from ..storage import MAX_UPLOAD_BYTES, process_photo
from .community2 import _drop_photo, _photo

router = APIRouter(prefix="/api", tags=["home-services"])
editor = Depends(require_editor)

IST = ZoneInfo("Asia/Kolkata")
BOOK_DAYS = 7          # today and the next six days
MAX_OPEN_PER_PHONE = 3  # open bookings one resident's number can hold at a time
_LINK = re.compile(r"https?://|www\.", re.I)
SLOT_ENDS = {"08-11": 11, "11-14": 14, "14-17": 17, "17-20": 20}


def today_ist() -> date:
    return datetime.now(IST).date()


def _clean(v: str | None) -> str | None:
    if v is None:
        return None
    if _LINK.search(v):
        raise HTTPException(422, "Links aren't allowed.")
    return v.strip() or None


def _phone(v: str, what: str = "Enter a 10-digit mobile number.") -> str:
    p = normalise_phone(v)
    if not INDIAN_MOBILE.match(p):
        raise HTTPException(422, what)
    return p


def _rating(w: ServiceWorker) -> float | None:
    return round(w.rating_sum / w.rating_count, 1) if w.rating_count else None


def worker_out(w: ServiceWorker) -> dict:
    return {"id": w.id, "name": w.name, "phone": w.phone, "skills": w.skills, "area": w.area, "about": w.about,
            "charges": w.charges, "years": w.years, "verified": w.verified, "rating": _rating(w),
            "rating_count": w.rating_count, "jobs_done": w.jobs_done,
            "photo": _photo(w.photo_key, w.photo_variants, w.photo_width, w.photo_height)}


def _taken(worker_ids: list[int], start: date, end: date, db: Session) -> set[tuple[int, date, str]]:
    """(worker, day, slot) already held by an open booking, for many workers in one query."""
    if not worker_ids:
        return set()
    return {(b.worker_id, b.day, b.slot) for b in db.scalars(select(ServiceBooking).where(
        ServiceBooking.worker_id.in_(worker_ids), ServiceBooking.day >= start, ServiceBooking.day <= end,
        ServiceBooking.status.in_(OPEN_BOOKING_STATUSES)))}


def _days(w: ServiceWorker, db: Session, taken: set[tuple[int, date, str]] | None = None) -> list[dict]:
    """The bookable days with each slot's state: free, taken, past (already over today) or off (day off)."""
    start = today_ist()
    days = [start + timedelta(days=i) for i in range(BOOK_DAYS)]
    if taken is None:
        taken = _taken([w.id], start, days[-1], db)
    hour = datetime.now(IST).hour
    off = set(w.off_days or [])
    out = []
    for d in days:
        slots = {}
        for s in HOME_SERVICE_SLOTS:
            if d.isoformat() in off:
                slots[s] = "off"
            elif d == start and hour >= SLOT_ENDS[s] - 1:  # less than an hour of the slot left
                slots[s] = "past"
            else:
                slots[s] = "taken" if (w.id, d, s) in taken else "free"
        out.append({"day": d.isoformat(), "slots": slots})
    return out


# Workers type their area in their own words. These words around a place name don't change the place.
_AREA_FILLER = {"near", "opp", "opposite", "behind", "beside", "around", "at", "in", "lake", "main", "road", "rd",
                "cross", "bengaluru", "bangalore", "blr", "karnataka", "ಹತ್ತಿರ", "ಬೆಂಗಳೂರು"}


def _norm_area(text: str) -> str:
    """Lower case, no dots ("K.R." -> "kr"), other punctuation and brackets as spaces."""
    text = text.casefold().replace(".", "")
    # Punctuation and symbols only: Kannada and Telugu vowel signs are "marks" and must stay.
    text = "".join(" " if unicodedata.category(c)[0] in "PS" else c for c in text)
    return " ".join(text.split())


def _area_parts(area: str | None) -> set[str]:
    """Each place a worker listed ("Near Kodigehalli lake, KR Puram" -> {"kodigehalli", "kr puram"}).
    Only filler words and PIN codes are dropped, so "Whitefield Extension" stays a different place."""
    parts = set()
    for part in re.split(r"[,;/&|]|\s[-–]\s|\band\b", (area or "").casefold()):
        words = [w for w in _norm_area(part).split() if w not in _AREA_FILLER and not w.isdigit()]
        if words:
            parts.add(" ".join(words))
    return parts


def _area_labels(town: Town) -> set[str]:
    """Names that mean this area: "Kodigehalli (KR Puram)" -> "kodigehalli kr puram" and "kodigehalli"."""
    labels = {_norm_area(town.slug.replace("-", " "))}
    for name in (town.name_en, town.name_te):
        if name:
            labels.add(_norm_area(name))
            labels.add(_norm_area(re.sub(r"\(.*?\)", " ", name)))
    return {x for x in labels if x}


def _next_free(days: list[dict]) -> dict | None:
    for d in days:
        for s, state in d["slots"].items():
            if state == "free":
                return {"day": d["day"], "slot": s}
    return None


# ---------------- residents ----------------

@router.get("/home-services")
def home_services(skill: str | None = None, verified: bool = False,
                  area: str | None = Query(default=None, max_length=80, pattern=r"^[a-z0-9-]+$"),
                  db: Session = Depends(get_db)):
    """Count published providers in the selected area before filtering by skill."""
    q = select(ServiceWorker).where(ServiceWorker.status == "published")
    if verified:
        q = q.where(ServiceWorker.verified.is_(True))
    rows = db.scalars(q).all()
    if area:
        town = db.scalar(select(Town).where(Town.slug == area, Town.kind == "area", Town.status == "published"))
        labels = _area_labels(town) if town else set()
        rows = [w for w in rows if labels.intersection(_area_parts(w.area))]
    counts: dict[str, int] = {}
    for w in rows:
        for s in w.skills or []:
            counts[s] = counts.get(s, 0) + 1
    if skill:
        rows = [w for w in rows if skill in (w.skills or [])]
    rows.sort(key=lambda w: (not w.verified, -(_rating(w) or 0), -w.jobs_done, w.name.lower()))
    start = today_ist()
    taken = _taken([w.id for w in rows], start, start + timedelta(days=BOOK_DAYS - 1), db)
    return {"skills": list(HOME_SERVICE_SKILLS), "slots": list(HOME_SERVICE_SLOTS), "counts": counts,
            "workers": [{**worker_out(w), "next_free": _next_free(_days(w, db, taken))} for w in rows]}


@router.get("/home-services/workers/{wid}")
def worker(wid: int, db: Session = Depends(get_db)):
    w = db.get(ServiceWorker, wid)
    if not w or w.status != "published":
        raise HTTPException(404, "Worker not found.")
    reviews = db.scalars(select(ServiceBooking).where(ServiceBooking.worker_id == w.id, ServiceBooking.stars.is_not(None),
                                                      ServiceBooking.review_hidden.is_(False))
                         .order_by(ServiceBooking.reviewed_at.desc()).limit(30)).all()
    return {**worker_out(w), "days": _days(w, db),
            "reviews": [{"id": b.id, "author": author_tag("review", b.id, b.phone), "stars": b.stars, "review": b.review, "name": b.name.split()[0] if b.name else "", "skill": b.skill,
                         "at": b.reviewed_at} for b in reviews]}


class BookingIn(BaseModel):
    worker_id: int
    skill: str = Field(max_length=40)
    day: date
    slot: Literal["08-11", "11-14", "14-17", "17-20"]
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(max_length=20)
    area: str | None = Field(default=None, max_length=120)
    address: str | None = Field(default=None, max_length=240)
    problem: str = Field(min_length=5, max_length=600)
    website: str | None = None  # honeypot

    @field_validator("name", "area", "address", "problem")
    @classmethod
    def _text(cls, v: str | None) -> str | None:
        if v is not None and _LINK.search(v):
            raise ValueError("Links aren't allowed.")
        return v.strip() if v else v


def booking_for_resident(b: ServiceBooking, w: ServiceWorker) -> dict:
    accepted = b.status in ("accepted", "done")
    return {"reference": b.reference, "status": b.status, "skill": b.skill, "day": b.day.isoformat(), "slot": b.slot,
            "name": b.name, "area": b.area, "address": b.address, "problem": b.problem, "worker_note": b.worker_note,
            "stars": b.stars, "review": b.review, "created_at": b.created_at,
            "worker": {"id": w.id, "name": w.name, "verified": w.verified, "rating": _rating(w),
                       "photo": _photo(w.photo_key, w.photo_variants, w.photo_width, w.photo_height),
                       "phone": w.phone if accepted else None}}


@router.post("/home-services/bookings", status_code=201, dependencies=[Depends(limit("service-book", 8, 3600))])
def book(data: BookingIn, db: Session = Depends(get_db)):
    ref = "HS-" + secrets.token_hex(3).upper()
    if data.website:  # bots fill every field
        return {"reference": ref, "key": new_key()}
    w = db.get(ServiceWorker, data.worker_id)
    if not w or w.status != "published":
        raise HTTPException(404, "This worker isn't taking bookings right now.")
    if data.skill not in (w.skills or []):
        raise HTTPException(422, "Pick one of this worker's skills.")
    phone = _phone(data.phone)
    if phone == w.phone:
        raise HTTPException(422, "You can't book yourself.")
    start = today_ist()
    if not start <= data.day < start + timedelta(days=BOOK_DAYS):
        raise HTTPException(422, f"Pick a day from today to {BOOK_DAYS - 1} days ahead.")
    state = next(d for d in _days(w, db) if d["day"] == data.day.isoformat())["slots"][data.slot]
    if state != "free":
        raise HTTPException(409, {"taken": "Someone just booked this slot. Please pick another.",
                                  "off": "The worker is off that day. Please pick another day.",
                                  "past": "That slot is over for today. Please pick a later one."}[state])
    open_n = db.scalar(select(func.count()).select_from(ServiceBooking).where(
        ServiceBooking.phone == phone, ServiceBooking.status.in_(OPEN_BOOKING_STATUSES), ServiceBooking.day >= start)) or 0
    if open_n >= MAX_OPEN_PER_PHONE:
        raise HTTPException(429, f"This number already has {MAX_OPEN_PER_PHONE} open bookings. Finish or cancel one first.")
    key = new_key()
    b = ServiceBooking(worker_id=w.id, skill=data.skill, day=data.day, slot=data.slot, name=data.name, phone=phone,
                       area=data.area or None, address=data.address or None, problem=data.problem, reference=ref,
                       resident_hash=key_hash(key))
    db.add(b)
    try:
        db.commit()
    except IntegrityError:  # two people pressed "Book" for the same slot at once
        db.rollback()
        raise HTTPException(409, "Someone just booked this slot. Please pick another.") from None
    return {"reference": ref, "key": key, "worker": {"name": w.name, "phone": w.phone}}


def _resident_booking(ref: str, key: str, db: Session) -> ServiceBooking:
    b = db.scalar(select(ServiceBooking).where(ServiceBooking.reference == ref.strip().upper()))
    if not b or not secrets.compare_digest(b.resident_hash, key_hash(key.strip())):
        raise HTTPException(404, "Booking not found. Check the link.")
    return b


class KeyIn(BaseModel):
    key: str = Field(min_length=10, max_length=80)


@router.post("/home-services/bookings/{ref}", dependencies=[Depends(limit("service-booking-view", 120, 3600))])
def booking_view(ref: str, data: KeyIn, db: Session = Depends(get_db)):
    b = _resident_booking(ref, data.key, db)
    return booking_for_resident(b, db.get(ServiceWorker, b.worker_id))


@router.post("/home-services/bookings/{ref}/cancel", dependencies=[Depends(limit("service-booking-act", 30, 3600))])
def booking_cancel(ref: str, data: KeyIn, db: Session = Depends(get_db)):
    b = _resident_booking(ref, data.key, db)
    if b.status not in OPEN_BOOKING_STATUSES:
        raise HTTPException(409, "This booking can't be cancelled now.")
    b.status = "cancelled"
    db.commit()
    return booking_for_resident(b, db.get(ServiceWorker, b.worker_id))


class ReviewIn(KeyIn):
    stars: int = Field(ge=1, le=5)
    review: str | None = Field(default=None, max_length=400)


@router.post("/home-services/bookings/{ref}/review", dependencies=[Depends(limit("service-booking-act", 30, 3600))])
def booking_review(ref: str, data: ReviewIn, db: Session = Depends(get_db)):
    b = _resident_booking(ref, data.key, db)
    if b.status != "done":
        raise HTTPException(409, "You can rate the job once the worker marks it done.")
    if b.stars is not None:
        raise HTTPException(409, "You already rated this job.")
    text = _clean(data.review)
    w = db.get(ServiceWorker, b.worker_id)
    b.stars, b.review, b.reviewed_at = data.stars, text, datetime.now(timezone.utc)
    w.rating_sum += data.stars
    w.rating_count += 1
    db.commit()
    return booking_for_resident(b, w)


# ---------------- workers ----------------

@router.post("/home-services/workers", status_code=201, dependencies=[Depends(limit("service-join", 6, 3600))])
async def join(
    name: str = Form(..., min_length=2, max_length=80),
    phone: str = Form(..., max_length=20),
    skills: str = Form(..., max_length=400),           # comma-separated skill keys
    area: str | None = Form(None, max_length=120),
    about: str | None = Form(None, max_length=600),
    charges: str | None = Form(None, max_length=160),
    years: int | None = Form(None, ge=0, le=60),
    lang: str = Form("te"),
    agree: bool = Form(False),
    website: str | None = Form(None),
    photo: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    """A worker signs up. An editor calls them and approves the profile before it shows."""
    ref, key = "HW-" + secrets.token_hex(3).upper(), new_key()
    if website:
        return {"reference": ref, "manage_key": key}
    if not agree:
        raise HTTPException(422, "Please agree to show your name, photo and number to residents.")
    p = _phone(phone)
    chosen = [s for s in dict.fromkeys(x.strip() for x in skills.split(",")) if s in HOME_SERVICE_SKILLS]
    if not chosen:
        raise HTTPException(422, "Pick at least one kind of work.")
    if len(chosen) > 4:
        raise HTTPException(422, "Pick up to four kinds of work.")
    if db.scalar(select(ServiceWorker.id).where(ServiceWorker.phone == p, ServiceWorker.status != "archived")):
        raise HTTPException(409, "This number already has a profile. Use your private link to manage it, or ask us to send it again.")
    w = ServiceWorker(name=_clean(name) or name.strip(), phone=p, skills=chosen, area=_clean(area), about=_clean(about),
                      charges=_clean(charges), years=years, lang="en" if lang == "en" else "te", reference=ref,
                      manage_hash=key_hash(key), status="draft")
    if photo is not None and photo.filename:
        data = await photo.read(MAX_UPLOAD_BYTES + 1)
        try:
            img = await process_photo(data)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        w.photo_key, w.photo_variants, w.photo_width, w.photo_height = img.storage_key, img.variants, img.width, img.height
    db.add(w)
    db.commit()
    return {"reference": ref, "manage_key": key}


def _me(key: str, db: Session) -> ServiceWorker:
    w = db.scalar(select(ServiceWorker).where(ServiceWorker.manage_hash == key_hash(key.strip()),
                                              ServiceWorker.status != "archived"))
    if not w:
        raise HTTPException(404, "Link not recognised. Check it, or ask us to send it again.")
    return w


def booking_for_worker(b: ServiceBooking) -> dict:
    accepted = b.status in ("accepted", "done")
    return {"id": b.id, "reference": b.reference, "status": b.status, "skill": b.skill, "day": b.day.isoformat(),
            "slot": b.slot, "name": b.name, "phone": b.phone, "area": b.area,
            "address": b.address if accepted else None, "problem": b.problem, "worker_note": b.worker_note,
            "stars": b.stars, "review": b.review, "created_at": b.created_at}


@router.post("/home-services/me", dependencies=[Depends(limit("service-me", 240, 3600))])
def me(data: KeyIn, db: Session = Depends(get_db)):
    """The worker's own page: their profile (even before approval), slots, and bookings."""
    w = _me(data.key, db)
    since = today_ist() - timedelta(days=14)
    rows = db.scalars(select(ServiceBooking).where(ServiceBooking.worker_id == w.id, ServiceBooking.day >= since)
                      .order_by(ServiceBooking.day, ServiceBooking.slot)).all()
    return {**worker_out(w), "status": w.status, "reference": w.reference, "off_days": w.off_days or [],
            "days": _days(w, db), "bookings": [booking_for_worker(b) for b in rows]}


class ActIn(KeyIn):
    note: str | None = Field(default=None, max_length=240)


@router.post("/home-services/me/bookings/{bid}/{action}", dependencies=[Depends(limit("service-me", 240, 3600))])
def act(bid: int, action: Literal["accept", "decline", "done"], data: ActIn, db: Session = Depends(get_db)):
    w = _me(data.key, db)
    b = db.get(ServiceBooking, bid)
    if not b or b.worker_id != w.id:
        raise HTTPException(404, "Booking not found.")
    allowed = {"accept": ("requested",), "decline": ("requested", "accepted"), "done": ("accepted",)}[action]
    if b.status not in allowed:
        raise HTTPException(409, f"This booking is {b.status}; it can't be changed that way.")
    if action == "done" and b.day > today_ist():
        raise HTTPException(409, "You can mark it done on the day of the visit.")
    b.status = {"accept": "accepted", "decline": "declined", "done": "done"}[action]
    if data.note is not None:
        b.worker_note = _clean(data.note)
    if action == "done":
        w.jobs_done += 1
    db.commit()
    return booking_for_worker(b)


class DaysIn(KeyIn):
    off_days: list[date] = Field(default_factory=list, max_length=60)


@router.post("/home-services/me/off-days", dependencies=[Depends(limit("service-me", 240, 3600))])
def off_days(data: DaysIn, db: Session = Depends(get_db)):
    """Days the worker can't work. Past days are dropped; open bookings on a new day off stay (call them)."""
    w = _me(data.key, db)
    start = today_ist()
    w.off_days = sorted({d.isoformat() for d in data.off_days if start <= d <= start + timedelta(days=60)})
    db.commit()
    return {"off_days": w.off_days, "days": _days(w, db)}


# ---------------- editors ----------------

@router.get("/admin/home-services", dependencies=[editor])
def admin_list(status_filter: str | None = None, db: Session = Depends(get_db)):
    q = select(ServiceWorker)
    if status_filter:
        q = q.where(ServiceWorker.status == status_filter)
    rows = db.scalars(q.order_by(ServiceWorker.created_at.desc()).limit(300)).all()
    stats = dict(db.execute(select(ServiceBooking.status, func.count()).group_by(ServiceBooking.status)).all())
    return {"bookings": stats,
            "workers": [{**worker_out(w), "status": w.status, "reference": w.reference, "created_at": w.created_at}
                        for w in rows]}


@router.post("/admin/home-services/{wid}/status/{value}", dependencies=[editor])
def admin_status(wid: int, value: Literal["draft", "published", "archived"], db: Session = Depends(get_db)):
    w = db.get(ServiceWorker, wid)
    if not w:
        raise HTTPException(404, "Worker not found.")
    w.status = value
    db.commit()
    return {"status": w.status}


@router.post("/admin/home-services/{wid}/verified/{value}", dependencies=[editor])
def admin_verified(wid: int, value: bool, db: Session = Depends(get_db)):
    w = db.get(ServiceWorker, wid)
    if not w:
        raise HTTPException(404, "Worker not found.")
    w.verified = value
    db.commit()
    return {"verified": w.verified}


@router.post("/admin/home-services/{wid}/new-link", dependencies=[editor])
def admin_new_link(wid: int, db: Session = Depends(get_db)):
    """A worker lost their link: make a new one (the old one stops working) for the editor to send them."""
    w = db.get(ServiceWorker, wid)
    if not w:
        raise HTTPException(404, "Worker not found.")
    key = new_key()
    w.manage_hash = key_hash(key)
    db.commit()
    return {"manage_key": key}


@router.delete("/admin/home-services/{wid}", status_code=204, dependencies=[editor])
def admin_delete(wid: int, db: Session = Depends(get_db)):
    w = db.get(ServiceWorker, wid)
    if w:
        _drop_photo(w.photo_key, w.photo_variants)
        db.delete(w)
        db.commit()
