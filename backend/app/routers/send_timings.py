"""Temples, churches, mosques and clinics send their own timings.

An editor sends the place a link (WhatsApp) to a short form. What comes back waits; the editor calls the number given
and approves. A place of worship then shows the hours on its own page; a clinic's doctor joins the Doctors page. The
answer, with its phone number, is deleted as soon as an editor decides.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Path
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from .. import area_places, locations, map_claims
from .. import hours as hrs
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import SPECIALTIES, TIMING_ROLES, AreaPlace, Category, Doctor, Place, TimingReport
from ..ratelimit import limit
from ..security import INDIAN_MOBILE, lookup_hash, normalise_phone, seal, unseal

router = APIRouter(prefix="/api", tags=["timings"])
editor = Depends(require_editor)

WORSHIP = ("temples", svc.TOWN_TEMPLES, "places-of-worship")
CLINIC = "hospitals"
MAP_KINDS = ("places-of-worship", CLINIC)
MAX_OPEN = 20  # waiting answers from one phone: a hospital sends one for each doctor
TOLD = "The people who run it"


def _kind(category: str) -> str:
    return "clinic" if category == CLINIC else "worship"


def _pages(db: Session) -> list[Place]:
    """Places with a page, and the town's temples that wait as drafts for someone to confirm them."""
    waiting = (Place.status == "draft") & (Category.slug == svc.TOWN_TEMPLES)
    return list(db.scalars(select(Place).join(Place.category).where(
        Category.slug.in_((*WORSHIP, CLINIC)), Place.is_fictional.is_(False), or_(svc.public_place_filter(), waiting)).order_by(Place.name_en)))


def _on_map(db: Session) -> list[AreaPlace]:
    where = area_places._town_rows(MAP_KINDS)
    rows = db.scalars(select(AreaPlace).where(*where).order_by(AreaPlace.name)) if where is not None else ()
    return [r for r in rows if r.type != "lab"]


def _page_out(p: Place) -> dict:
    return {"id": p.slug, "kind": _kind(p.category.slug), "name_en": p.name_en, "name_te": p.name_te, "locality": p.locality}


def _map_out(r: AreaPlace) -> dict:
    return {"id": r.ref_id, "kind": _kind(r.category), "name_en": r.name, "name_te": None, "locality": r.locality}


def _all(db: Session) -> list[tuple[dict, Place | AreaPlace]]:
    pages = _pages(db)
    # Several places can share a name ("Hindu Temple"): one that got its page from the map list stands only for itself.
    made = {p.import_key for p in pages if map_claims.from_map(p)}
    own = {area_places._norm(p.name_en) for p in pages if not map_claims.from_map(p)}
    far = [(_page_out(p), p) for p in pages if p.category.slug == "temples"]  # places to visit, some of them hours away: last
    return ([(_page_out(p), p) for p in pages if p.category.slug != "temples"]
            + [(_map_out(r), r) for r in _on_map(db)
               if area_places._norm(r.name) not in own and map_claims._key(r.ref_id) not in made] + far)


def _find(db: Session, pid: str) -> tuple[dict, Place | AreaPlace]:
    for p in _pages(db):
        if p.slug == pid:
            return _page_out(p), p
    r = map_claims.on_list(db, pid)
    if r is None or r.category not in MAP_KINDS or r.type == "lab":
        raise HTTPException(404, "This place isn't on the list.")
    made = map_claims.listing(db, pid)
    return _map_out(r), made if made is not None and made.status == "published" else r


# ---------- the form ----------

class Span(BaseModel):
    days: list[int] = Field(min_length=1, max_length=7)
    opens: str = Field(max_length=5)
    closes: str = Field(max_length=5)

    @model_validator(mode="after")
    def _times(self):
        if any(d not in range(7) for d in self.days):
            raise ValueError("Choose the days again.")
        try:
            o, c = hrs._minutes(self.opens), hrs._minutes(self.closes)
        except hrs.HoursError as exc:
            raise ValueError(str(exc)) from exc
        if c <= o:
            raise ValueError("A closing time is before its opening time. Check am and pm.")
        self.days, self.opens, self.closes = sorted(set(self.days)), hrs._fmt(o), hrs._fmt(c)
        return self


def _no_overlap(rules: list[Span]) -> None:
    seen: list[tuple[int, str, str]] = []
    for r in rules:
        for d in r.days:
            if any(d == day and r.opens < c and o < r.closes for day, o, c in seen):
                raise ValueError("Two of the times overlap on the same day. Check them again.")
            seen.append((d, r.opens, r.closes))


class ReportIn(BaseModel):
    hours: list[Span] = Field(min_length=1, max_length=14)
    note: str | None = Field(default=None, max_length=300)
    role: Literal[TIMING_ROLES]  # type: ignore[valid-type]
    phone: str = Field(max_length=20)
    doctor: str | None = Field(default=None, max_length=120)
    qualification: str | None = Field(default=None, max_length=160)
    specialty: Literal[SPECIALTIES] = "general"  # type: ignore[valid-type]
    public_phone: str | None = Field(default=None, max_length=20, pattern=r"^[0-9+\- ]*$")
    agreed: bool = False
    website: str | None = None  # honeypot

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        v = normalise_phone(v)
        if not INDIAN_MOBILE.match(v):
            raise ValueError("Enter a 10-digit mobile number.")
        return v

    @field_validator("note", "doctor", "qualification", "public_phone")
    @classmethod
    def _tidy(cls, v: str | None) -> str | None:
        return " ".join((v or "").split()) or None

    @field_validator("hours")
    @classmethod
    def _apart(cls, v: list[Span]) -> list[Span]:
        _no_overlap(v)
        return v


@router.get("/send-timings")
def timing_places(db: Session = Depends(get_db)):
    """The town's places of worship and clinics, for someone who opened the form without a place."""
    return [out for out, _ in _all(db)]


@router.get("/send-timings/{pid}")
def timing_place(pid: str = Path(max_length=140), db: Session = Depends(get_db)):
    return _find(db, pid)[0]


@router.post("/send-timings/{pid}", status_code=201, dependencies=[Depends(limit("send-timings", 20, 3600))])
def send_timings(data: ReportIn, pid: str = Path(max_length=140), db: Session = Depends(get_db)):
    out, _ = _find(db, pid)
    if data.website:  # bots fill every field
        return {"ok": True}
    clinic = out["kind"] == "clinic"
    if clinic and len(data.doctor or "") < 3:
        raise HTTPException(422, "Write the doctor's name.")
    if clinic and not data.agreed:
        raise HTTPException(422, "The doctor must agree before their name and timings are shown.")
    phash, doctor = lookup_hash(data.phone), data.doctor if clinic else None
    # The same phone sending again corrects what it sent before.
    db.execute(delete(TimingReport).where(TimingReport.phone_hash == phash, TimingReport.place == pid, TimingReport.doctor.is_not_distinct_from(doctor)))
    if (db.scalar(select(func.count()).select_from(TimingReport).where(TimingReport.phone_hash == phash)) or 0) >= MAX_OPEN:
        raise HTTPException(429, "You already have timings waiting. An editor will call you soon.")
    db.add(TimingReport(place=pid, name=out["name_en"], kind=out["kind"], hours=[h.model_dump() for h in data.hours], note=data.note, role=data.role,
                        phone_sealed=seal(data.phone), phone_hash=phash, doctor=doctor, qualification=data.qualification if clinic else None,
                        specialty=data.specialty if clinic else None, public_phone=data.public_phone if clinic else None))
    db.commit()
    return {"ok": True}


# ---------- editors ----------

def waiting(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(TimingReport)) or 0


def _clinic_text(out: dict) -> str:
    return ", ".join(x for x in (out["name_en"], out["locality"]) if x)[:200]


def _same_doctor(db: Session, name: str, place: Place | None, text: str) -> Doctor | None:
    for d in db.scalars(select(Doctor).where(Doctor.is_fictional.is_(False), Doctor.status != "archived")):
        if area_places._norm(d.name) == area_places._norm(name) and (d.clinic_text == text or (place is not None and d.place_id == place.id)):
            return d
    return None


def _target(db: Session, r: TimingReport) -> tuple[dict, Place | AreaPlace] | None:
    try:
        return _find(db, r.place)
    except HTTPException:
        return None  # closed or hidden since


@router.get("/admin/timing-reports", dependencies=[editor])
def timing_reports(db: Session = Depends(get_db)):
    items = []
    for r in db.scalars(select(TimingReport).order_by(TimingReport.created_at, TimingReport.id).limit(100)):
        found = _target(db, r)
        now = None
        if found:
            out, at = found
            page = at if isinstance(at, Place) else None
            if r.kind == "worship":
                now = hrs.to_spec(page.opening_hours or []) if page else None
            elif d := _same_doctor(db, r.doctor or "", page, _clinic_text(out)):
                now = hrs.to_spec(d.opd_hours or [])
        items.append({"id": r.id, "kind": r.kind, "name": r.name, "locality": found[0]["locality"] if found else None, "gone": found is None,
                      "hours_spec": hrs.to_spec(r.hours), "now_spec": now or None, "note": r.note, "role": r.role,
                      "phone": unseal(r.phone_sealed), "doctor": r.doctor, "qualification": r.qualification, "specialty": r.specialty,
                      "public_phone": r.public_phone, "sent_on": r.created_at})
    has_doctor = {(d.place_id, d.clinic_text) for d in db.scalars(select(Doctor).where(Doctor.status == "published"))}
    pages, texts = {p for p, _ in has_doctor if p}, {t for _, t in has_doctor if t}
    ask = []
    for out, at in _all(db):
        page = at if isinstance(at, Place) else None
        done = bool(page and page.opening_hours) if out["kind"] == "worship" else (_clinic_text(out) in texts or bool(page and page.id in pages))
        ask.append({**out, "has": done, "url": locations.link(f"/send-timings/{out['id']}")})
    return {"waiting": items, "ask": ask}


class Decision(BaseModel):
    approve: bool
    hours_spec: str | None = Field(default=None, max_length=400)  # corrected on the call
    note: str | None = Field(default=None, max_length=300)


@router.post("/admin/timing-reports/{rid}", dependencies=[editor])
def decide_timing_report(rid: int, data: Decision, db: Session = Depends(get_db)):
    """Approve after calling: the timings go on the site. Either way the answer and its phone number are deleted."""
    r = db.get(TimingReport, rid)
    if r is None:
        raise HTTPException(404, "This was already decided.")
    if not data.approve:
        db.delete(r)
        db.commit()
        return {"path": None}
    found = _target(db, r)
    if found is None:
        raise HTTPException(409, "This place is no longer on the site.")
    try:
        rules = hrs.parse_spec(data.hours_spec) if data.hours_spec is not None else r.hours
    except hrs.HoursError as exc:
        raise HTTPException(422, f"Timings: {exc}") from exc
    if not rules:
        raise HTTPException(422, "Timings: write at least one.")
    note = " ".join((data.note or "").split()) or None
    out, at = found
    today = svc.local_today()
    telugu = bool(note) and any("\u0c00" <= ch <= "\u0c7f" for ch in note)
    if r.kind == "worship":
        p = at if isinstance(at, Place) else map_claims.make_listing(db, at)
        if p.import_key and map_claims.from_map(p) and p.source == map_claims.SOURCE:
            p.source = "Name and position: OpenStreetMap and Overture. Timings: the people who run it."
        p.opening_hours, p.hours, p.status, p.verified_at = rules, [], "published", today
        old = {k: v for k, v in (p.travel or {}).items() if not k.startswith("timings_")}
        p.travel = {**old, "timings_source": {"title": TOLD}, "timings_checked": today.isoformat(), "timings_told": True,
                    **({"timings_note_en": note} if note else {}), **({"timings_note_te": note} if telugu else {})}
        db.flush()
        path = svc.place_path(p)
    else:
        page = at if isinstance(at, Place) else None
        d = _same_doctor(db, r.doctor or "", page, _clinic_text(out))
        if d is None:
            d = Doctor(name=r.doctor, clinic_text=None if page else _clinic_text(out), place=page)
            db.add(d)
        d.qualification, d.specialty = r.qualification or d.qualification, r.specialty or "general"
        d.phone = r.public_phone or d.phone
        d.opd_hours, d.verified_at, d.status = rules, today, "published"
        d.notes_en, d.notes_te = note, note if telugu else None
        path = "/doctors"
    db.delete(r)
    db.commit()
    return {"path": path}
