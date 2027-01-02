"""Round 8: community board (lost and found, buy and sell, residents' notices), blood donors,
government schemes, exam alerts and nearby towns.

Privacy rules:
- Community posts are hidden until an editor approves them. The poster's phone is shown only
  because they asked for it to be shown, and the post drops off when it expires.
- Blood donors are NEVER listed publicly. The public sees only how many donors each blood group
  has; editors see the encrypted details when someone needs blood.
"""

from __future__ import annotations

import re
import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .. import locations, textkit, villages
from .. import services as svc
from ..auth import check_shared, require_admin, require_editor, shared_admin
from ..db import get_db
from ..models import AdminUser
from ..towns import check, public_town_id, scope
from ..models import (BLOOD_GROUPS, CLASSIFIED_KINDS, HIRE_ITEMS, RENT_ITEMS, WORK_ITEMS, SCHEME_TOPICS, BloodDonor, BloodRequest, Classified, Notice, Place,
                      Scheme, SiteSetting, Town)
from ..ratelimit import limit
from ..security import INDIAN_MOBILE, key_hash, lookup_hash, new_key, normalise_phone, public_phone_tag, seal, unseal

router = APIRouter(prefix="/api", tags=["local"])
admin_router = APIRouter(prefix="/api/admin", tags=["admin-local"])
editor = Depends(require_editor)
shared = Depends(shared_admin)

_URL = re.compile(r"https?://|www\.", re.I)


def _ref(prefix: str) -> str:
    return f"{prefix}-" + secrets.token_hex(3).upper()


def _phone(v: str) -> str:
    p = normalise_phone(v)
    if not INDIAN_MOBILE.match(p):
        raise ValueError("Enter a 10-digit mobile number.")
    return p


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ======================= community board =======================

class ClassifiedIn(BaseModel):
    kind: Literal["lost", "found", "sell", "buy", "rent", "notice", "hire", "work"]
    subtype: str | None = Field(default=None, max_length=20)   # hire: tractor…; work: available / needed
    price_unit: Literal["hour", "acre", "day", "trip"] | None = None
    town_slug: str | None = Field(default=None, max_length=80)  # empty = Pattikonda
    # "To rent" only: price_rupees is the monthly rent.
    deposit_rupees: int | None = Field(default=None, ge=0, le=10_000_000)
    bedrooms: int | None = Field(default=None, ge=1, le=10)
    for_whom: Literal["family", "men", "women", "any"] | None = None
    by_owner: bool | None = None
    title: str = Field(min_length=4, max_length=140)
    description: str = Field(min_length=10, max_length=1500)
    area: str | None = Field(default=None, max_length=120)
    price_rupees: int | None = Field(default=None, ge=0, le=10_000_000)
    contact_name: str = Field(min_length=2, max_length=80)
    contact_phone: str = Field(max_length=20)
    days_open: int = Field(default=30, ge=1, le=60)
    lang: Literal["en", "te", "kn"] = "en"
    agree: bool = False  # "Show my name and phone on the post"
    website: str | None = None  # honeypot: people never fill it, bots do

    @field_validator("contact_phone")
    @classmethod
    def _check_phone(cls, v: str) -> str:
        return _phone(v)

    @field_validator("title", "description")
    @classmethod
    def _no_links(cls, v: str) -> str:
        if _URL.search(v):
            raise ValueError("Links aren't allowed in posts.")
        return v.strip()


class ClassifiedOut(Out):
    id: int
    kind: str
    boosted_until: date | None = None
    town: dict | None = None

    @field_validator("town", mode="before")
    @classmethod
    def _town(cls, v):
        from ..towns import town_ref
        return v if v is None or isinstance(v, dict) else town_ref(v)
    subtype: str | None = None
    price_unit: str | None = None
    deposit_rupees: int | None = None
    bedrooms: int | None = None
    for_whom: str | None = None
    by_owner: bool | None = None
    title: str
    description: str
    area: str | None
    price_rupees: int | None
    contact_name: str
    contact_phone: str
    author: str = ""
    lang: str
    expires_on: date
    published_at: datetime | None
    resolved_at: datetime | None


class ClassifiedAdminOut(ClassifiedOut):
    reference: str
    status: str
    created_at: datetime
    editor_note: str | None


@router.get("/board", response_model=list[ClassifiedOut])
def board(kind: str | None = None, subtype: str | None = None, area: str | None = None, db: Session = Depends(get_db)):
    """`area`: one village or city area (its slug), e.g. rentals in Whitefield."""
    q = select(Classified).where(Classified.status == "published", Classified.expires_on >= svc.local_today())
    if area:
        q = q.join(Town, Classified.town_id == Town.id).where(Town.slug == area)
    if kind:
        if kind not in CLASSIFIED_KINDS:
            raise HTTPException(422, "Unknown kind.")
        q = q.where(Classified.kind == kind)
    if subtype:
        q = q.where(Classified.subtype == subtype)
    today = svc.local_today()
    highlighted = func.coalesce(Classified.boosted_until >= today, False)
    rows = db.scalars(q.order_by(Classified.resolved_at.is_not(None), highlighted.desc(), Classified.published_at.desc()).limit(200)).all()
    from .growth import bump
    bump(db, "board", [r.id for r in rows if r.boosted_until and r.boosted_until >= today])
    return [ClassifiedOut.model_validate(r).model_copy(update={"author": public_phone_tag(r.contact_phone)}) for r in rows]


@router.post("/board", status_code=201, dependencies=[Depends(limit("board", 5, 3600))])
def post_board(data: ClassifiedIn, db: Session = Depends(get_db)):
    """Anyone can post; editors approve it first. Returns a private key to manage the post later."""
    key, ref = new_key(), _ref("BRD")
    if data.website:
        return {"reference": ref, "manage_key": key}
    if not data.agree:
        raise HTTPException(422, "Tick the box to agree that your name and phone are shown on the post.")
    if data.kind == "rent":  # houses and rooms to rent now live on the Property page (with photos)
        raise HTTPException(422, "Post houses and rooms to rent on the Property page.")
    if data.kind == "hire" and data.subtype not in HIRE_ITEMS:
        raise HTTPException(422, "Choose the machine you hire out.")
    if data.kind == "work" and data.subtype not in WORK_ITEMS:
        raise HTTPException(422, "Say whether you need workers or are available for work.")
    if data.kind == "rent":
        if data.subtype is not None and data.subtype not in RENT_ITEMS:
            raise HTTPException(422, "Choose what you are renting out.")
        if data.subtype != "house":
            data.bedrooms = None
        if data.subtype not in ("room", "pg"):
            data.for_whom = None
    else:
        data.deposit_rupees = data.bedrooms = data.for_whom = data.by_owner = None
    if data.kind not in ("hire", "work", "rent"):
        data.subtype = None
    if data.kind not in ("sell", "buy", "rent", "hire", "work"):
        data.price_rupees = None
    if data.kind not in ("hire", "work"):
        data.price_unit = None
    c = Classified(**data.model_dump(exclude={"days_open", "website", "agree", "town_slug"}), town_id=public_town_id(db, data.town_slug),
                   reference=ref, manage_hash=key_hash(key),
                   expires_on=svc.local_today() + timedelta(days=data.days_open), status="draft")
    db.add(c)
    db.commit()
    return {"reference": ref, "manage_key": key}


class ManageIn(BaseModel):
    reference: str = Field(max_length=20)
    key: str = Field(max_length=100)
    action: Literal["resolve", "remove"]


@router.post("/board/manage", dependencies=[Depends(limit("board-manage", 20, 3600))])
def manage_board(data: ManageIn, db: Session = Depends(get_db)):
    """The poster marks their post found/sold, or removes it, with the key they were given."""
    c = db.scalar(select(Classified).where(Classified.reference == data.reference.strip().upper()))
    if not c or not secrets.compare_digest(c.manage_hash, key_hash(data.key.strip())):
        raise HTTPException(404, "No post matches that reference and key.")
    if data.action == "resolve":
        c.resolved_at = c.resolved_at or datetime.now(timezone.utc)
    else:
        c.status = "archived"
    db.commit()
    return {"ok": True}


@admin_router.get("/board", response_model=list[ClassifiedAdminOut])
def admin_board(status_filter: str | None = None, user: AdminUser = editor, db: Session = Depends(get_db)):
    q = scope(select(Classified), Classified, user)
    if status_filter:
        q = q.where(Classified.status == status_filter)
    return [ClassifiedAdminOut.model_validate(c) for c in db.scalars(q.order_by(Classified.created_at.desc()).limit(300)).all()]


# ---------- lost and found: possible matches for editors ----------

# Words that say nothing about the item itself.
_STOP = set("""a an the and or of in on at to near by for from with my our your his her their is was were has have
lost found missing missed someone somebody please contact call if anyone any one today yesterday morning evening
night road street bus stand stop area colony market
దగ్గర పోయింది పోయినది దొరికింది దొరికినది ఉంది ఉన్న ఎవరైనా దయచేసి ఫోన్ చేయండి రోడ్డు బస్టాండ్ మార్కెట్""".split())
MATCH_DAYS = 30


def _words(c: Classified) -> set[str]:
    text = f"{c.title} {c.description} {c.area or ''}".lower()
    return {w for w in re.findall(r"[\w\u0C00-\u0C7F]+", text) if len(w) >= 3 and not w.isdigit() and w not in _STOP}


def _dismiss_key() -> str:
    return f"board_matches_dismissed:{locations.here().slug}"


def _dismissed(db: Session) -> set[str]:
    row = db.get(SiteSetting, _dismiss_key())
    return set(row.value.get("pairs", [])) if row else set()


@admin_router.get("/board/matches")
def board_matches(user: AdminUser = editor, db: Session = Depends(get_db)):
    """A "found" post that may answer a "lost" one: both open (not resolved, not removed), in the same
    village or area, posted within MATCH_DAYS of each other, and sharing at least two words about the item
    ("black", "purse"). Only a suggestion: the editor calls both people before connecting them."""
    since = datetime.now(timezone.utc) - timedelta(days=MATCH_DAYS * 2)
    rows = db.scalars(scope(select(Classified), Classified, user).where(
        Classified.kind.in_(("lost", "found")), Classified.status != "archived", Classified.resolved_at.is_(None),
        Classified.created_at >= since)).all()
    lost = [c for c in rows if c.kind == "lost"]
    found = [c for c in rows if c.kind == "found"]
    skip = _dismissed(db)
    # Shared words in any spelling or script ("purse" and "పర్సు", "mobail" and "mobile"): app/textkit.py
    shared = {(a, b): w for a, b, w in textkit.pairs([(str(c.id), sorted(_words(c))) for c in lost],
                                                     [(str(c.id), sorted(_words(c))) for c in found])}
    out = []
    for lo in lost:
        for fo in found:
            if lo.town_id != fo.town_id or abs((lo.created_at - fo.created_at).days) > MATCH_DAYS or f"{lo.id}-{fo.id}" in skip:
                continue
            common = shared.get((str(lo.id), str(fo.id)))
            if common:
                out.append({"lost": ClassifiedAdminOut.model_validate(lo), "found": ClassifiedAdminOut.model_validate(fo),
                            "words": common, "pair": f"{lo.id}-{fo.id}"})
    return sorted(out, key=lambda m: -len(m["words"]))


@admin_router.post("/board/matches/{pair}/dismiss", dependencies=[editor])
def dismiss_match(pair: str, db: Session = Depends(get_db)):
    """Not the same item: stop suggesting this pair."""
    if not re.fullmatch(r"\d{1,10}-\d{1,10}", pair):
        raise HTTPException(422, "Bad pair.")
    row = db.get(SiteSetting, _dismiss_key())
    pairs = sorted(_dismissed(db) | {pair})[-500:]
    if row is None:
        db.add(SiteSetting(key=_dismiss_key(), value={"pairs": pairs}))
    else:
        row.value = {"pairs": pairs}
    db.commit()
    return {"ok": True}


@admin_router.post("/board/{cid}/status/{value}", response_model=ClassifiedAdminOut)
def board_status(cid: int, value: str, user: AdminUser = editor, db: Session = Depends(get_db)):
    c = db.get(Classified, cid)
    if not c:
        raise HTTPException(404, "Post not found.")
    check(user, c)
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    c.status = value
    if value == "published" and not c.published_at:
        c.published_at = datetime.now(timezone.utc)
    db.commit()
    return ClassifiedAdminOut.model_validate(c)


@admin_router.delete("/board/{cid}", status_code=204)
def board_delete(cid: int, user: AdminUser = editor, db: Session = Depends(get_db)):
    c = db.get(Classified, cid)
    if c:
        check(user, c)
        db.delete(c)
        db.commit()


# ======================= blood donors =======================

class DonorIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(max_length=20)
    blood_group: Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
    area: str | None = Field(default=None, max_length=120)
    last_donated_on: date | None = None
    age_ok: bool = False  # "I am 18-65 and weigh over 45 kg"
    consent: bool = False  # "Editors may call me when someone needs my blood group"
    website: str | None = None

    @field_validator("phone")
    @classmethod
    def _check_phone(cls, v: str) -> str:
        return _phone(v)


@router.get("/blood/summary")
def blood_summary(db: Session = Depends(get_db)):
    """Only counts per blood group. Never names or numbers."""
    rows = dict(db.execute(select(BloodDonor.blood_group, func.count()).where(BloodDonor.available.is_(True))
                           .group_by(BloodDonor.blood_group)).all())
    return {"groups": [{"group": g, "donors": rows.get(g, 0)} for g in BLOOD_GROUPS], "total": sum(rows.values())}


@router.post("/blood/donors", status_code=201, dependencies=[Depends(limit("donor", 5, 3600))])
def register_donor(data: DonorIn, db: Session = Depends(get_db)):
    if data.website:
        return {"ok": True}
    if not (data.consent and data.age_ok):
        raise HTTPException(422, "Please tick both boxes to join the donor list.")
    if data.last_donated_on and data.last_donated_on > svc.local_today():
        raise HTTPException(422, "The last donation date is in the future.")
    h = lookup_hash(data.phone)
    d = db.scalar(select(BloodDonor).where(BloodDonor.phone_hash == h)) or BloodDonor(phone_hash=h)
    d.name_sealed, d.phone_sealed = seal(data.name.strip()), seal(data.phone)
    d.blood_group, d.area, d.last_donated_on = data.blood_group, data.area, data.last_donated_on
    d.available, d.consent_at = True, datetime.now(timezone.utc)
    db.add(d)
    db.commit()
    return {"ok": True}


class LeaveIn(BaseModel):
    phone: str = Field(max_length=20)


@router.post("/blood/donors/leave", dependencies=[Depends(limit("donor-leave", 5, 3600))])
def leave_donors(data: LeaveIn, db: Session = Depends(get_db)):
    """Removes the donor completely. Same answer whether or not the number was on the list."""
    d = db.scalar(select(BloodDonor).where(BloodDonor.phone_hash == lookup_hash(normalise_phone(data.phone))))
    if d:
        db.delete(d)
        db.commit()
    return {"ok": True}


class BloodRequestIn(BaseModel):
    blood_group: Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
    units: int = Field(default=1, ge=1, le=10)
    hospital: str = Field(min_length=3, max_length=160)
    needed_by: date
    contact_name: str = Field(min_length=2, max_length=80)
    contact_phone: str = Field(max_length=20)
    website: str | None = None

    @field_validator("contact_phone")
    @classmethod
    def _check_phone(cls, v: str) -> str:
        return _phone(v)


@router.post("/blood/requests", status_code=201, dependencies=[Depends(limit("blood-request", 3, 3600))])
def request_blood(data: BloodRequestIn, db: Session = Depends(get_db)):
    ref = _ref("BLD")
    if data.website:
        return {"reference": ref}
    if data.needed_by < svc.local_today():
        raise HTTPException(422, "The date is in the past.")
    db.add(BloodRequest(reference=ref, blood_group=data.blood_group, units=data.units, hospital=data.hospital.strip(),
                        needed_by=data.needed_by, contact_sealed=seal(f"{data.contact_name.strip()} · {data.contact_phone}")))
    db.commit()
    return {"reference": ref}


# Who can receive from whom (red cells).
COMPATIBLE = {
    "O-": ["O-"], "O+": ["O+", "O-"], "A-": ["A-", "O-"], "A+": ["A+", "A-", "O+", "O-"],
    "B-": ["B-", "O-"], "B+": ["B+", "B-", "O+", "O-"], "AB-": ["AB-", "A-", "B-", "O-"],
    "AB+": list(BLOOD_GROUPS),
}


def _donor_admin(d: BloodDonor) -> dict:
    rest = d.last_donated_on and (svc.local_today() - d.last_donated_on).days < 90
    return {"id": d.id, "name": unseal(d.name_sealed), "phone": unseal(d.phone_sealed), "blood_group": d.blood_group,
            "area": d.area, "last_donated_on": d.last_donated_on, "available": d.available, "resting": bool(rest),
            "last_contacted_at": d.last_contacted_at}


@admin_router.get("/blood/requests", dependencies=[editor])
def admin_blood_requests(db: Session = Depends(get_db)):
    rows = db.scalars(select(BloodRequest).order_by(BloodRequest.created_at.desc()).limit(100)).all()
    return [{"id": r.id, "reference": r.reference, "blood_group": r.blood_group, "units": r.units, "hospital": r.hospital,
             "needed_by": r.needed_by, "contact": unseal(r.contact_sealed), "status": r.status, "created_at": r.created_at,
             "compatible": COMPATIBLE[r.blood_group]} for r in rows]


class BloodRequestPatch(BaseModel):
    status: Literal["new", "helping", "done", "closed"]


@admin_router.patch("/blood/requests/{rid}", dependencies=[editor])
def admin_blood_request_status(rid: int, data: BloodRequestPatch, db: Session = Depends(get_db)):
    r = db.get(BloodRequest, rid)
    if not r:
        raise HTTPException(404, "Request not found.")
    r.status = data.status
    db.commit()
    return {"ok": True}


@admin_router.get("/blood/donors", dependencies=[editor])
def admin_donors(group: str | None = None, for_patient: bool = False, db: Session = Depends(get_db)):
    """Donors of a group. With for_patient, every group that can give to that patient, rested donors first."""
    q = select(BloodDonor).where(BloodDonor.available.is_(True))
    if group:
        if group not in BLOOD_GROUPS:
            raise HTTPException(422, "Unknown blood group.")
        q = q.where(BloodDonor.blood_group.in_(COMPATIBLE[group] if for_patient else [group]))
    rows = [_donor_admin(d) for d in db.scalars(q.order_by(BloodDonor.last_donated_on.asc().nulls_first()).limit(200)).all()]
    return sorted(rows, key=lambda r: r["resting"])


@admin_router.post("/blood/donors/{did}/contacted", dependencies=[editor])
def donor_contacted(did: int, db: Session = Depends(get_db)):
    d = db.get(BloodDonor, did)
    if not d:
        raise HTTPException(404, "Donor not found.")
    d.last_contacted_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@admin_router.delete("/blood/donors/{did}", status_code=204, dependencies=[Depends(require_admin)])
def donor_delete(did: int, db: Session = Depends(get_db)):
    d = db.get(BloodDonor, did)
    if d:
        db.delete(d)
        db.commit()


# ======================= government schemes =======================

class SchemeOut(Out):
    slug: str
    level: str
    topic: str
    name_en: str
    name_te: str | None
    benefit_en: str
    benefit_te: str | None
    who_en: str
    who_te: str | None
    how_en: str
    how_te: str | None
    documents: list[str]
    official_url: str
    checked_on: date


class SchemeAdminOut(SchemeOut):
    id: int
    status: str
    sort_order: int


class SchemeIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9-]{3,120}$")
    level: Literal["central", "state"]
    topic: Literal["farmers", "women", "students", "health", "housing", "pensions", "jobs", "other"]
    name_en: str = Field(min_length=2, max_length=200)
    name_te: str | None = Field(default=None, max_length=200)
    benefit_en: str = Field(min_length=5, max_length=3000)
    benefit_te: str | None = Field(default=None, max_length=3000)
    who_en: str = Field(min_length=5, max_length=3000)
    who_te: str | None = Field(default=None, max_length=3000)
    how_en: str = Field(min_length=5, max_length=3000)
    how_te: str | None = Field(default=None, max_length=3000)
    documents: list[str] = Field(default_factory=list, max_length=20)
    official_url: str = Field(pattern=r"^https://[^\s]+$", max_length=500)
    checked_on: date
    sort_order: int = 0


@router.get("/schemes", response_model=list[SchemeOut])
def schemes(topic: str | None = None, db: Session = Depends(get_db)):
    q = select(Scheme).where(Scheme.status == "published")
    if topic and topic in SCHEME_TOPICS:
        q = q.where(Scheme.topic == topic)
    return [SchemeOut.model_validate(r) for r in db.scalars(q.order_by(Scheme.sort_order, Scheme.name_en)).all()]


@router.get("/schemes/{slug}", response_model=SchemeOut)
def scheme(slug: str, db: Session = Depends(get_db)):
    r = db.scalar(select(Scheme).where(Scheme.slug == slug, Scheme.status == "published"))
    if not r:
        raise HTTPException(404, "Scheme not found.")
    return SchemeOut.model_validate(r)


@admin_router.get("/schemes", response_model=list[SchemeAdminOut], dependencies=[editor])
def admin_schemes(db: Session = Depends(get_db)):
    return [SchemeAdminOut.model_validate(r) for r in db.scalars(select(Scheme).order_by(Scheme.sort_order, Scheme.name_en)).all()]


@admin_router.post("/schemes", response_model=SchemeAdminOut, status_code=201, dependencies=[editor])
def create_scheme(data: SchemeIn, db: Session = Depends(get_db)):
    if db.scalar(select(Scheme).where(Scheme.slug == data.slug).execution_options(all_locations=True)):
        raise HTTPException(409, "That slug is already in use.")
    # A central scheme applies in every state; a state scheme only in this town's state.
    r = Scheme(**data.model_dump(), status="draft", state=None if data.level == "central" else locations.here().state)
    db.add(r)
    db.commit()
    return SchemeAdminOut.model_validate(r)


@admin_router.put("/schemes/{sid}", response_model=SchemeAdminOut)
def update_scheme(sid: int, data: SchemeIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    r = db.get(Scheme, sid)
    if not r:
        raise HTTPException(404, "Scheme not found.")
    check_shared(user, r)
    for k, v in data.model_dump().items():
        setattr(r, k, v)
    r.state = None if r.level == "central" else (r.state or locations.here().state)
    db.commit()
    return SchemeAdminOut.model_validate(r)


@admin_router.post("/schemes/{sid}/status/{value}", response_model=SchemeAdminOut, dependencies=[shared])
def scheme_status(sid: int, value: str, db: Session = Depends(get_db)):
    r = db.get(Scheme, sid)
    if not r:
        raise HTTPException(404, "Scheme not found.")
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    r.status = value
    db.commit()
    return SchemeAdminOut.model_validate(r)


# ======================= exams and results =======================

class ExamOut(Out):
    id: int
    title_en: str
    title_te: str | None
    body_en: str | None
    body_te: str | None
    starts_at: datetime
    ends_at: datetime | None
    source: str | None


@router.get("/exam-timetables")
def exam_timetables(response: Response):
    """The board exam timetables of this town's state (data/exams.json)."""
    from ..exam_timetables import boards

    response.headers["Cache-Control"] = "public, max-age=600"
    return [{k: b[k] for k in ("id", "short", "name", "site", "issued", "tentative", "papers")} for b in boards()]


@router.get("/exams", response_model=list[ExamOut])
def exams(db: Session = Depends(get_db)):
    """Exam dates, hall tickets and results (notices of kind "exam"), newest first, last 60 days."""
    now = svc.local_now()
    rows = db.scalars(select(Notice).where(Notice.kind == "exam", Notice.status == "published",
                                           Notice.starts_at >= now - timedelta(days=60),
                                           (Notice.ends_at.is_(None)) | (Notice.ends_at > now - timedelta(days=1)))
                      .order_by(Notice.starts_at.desc()).limit(50)).all()
    return [ExamOut.model_validate(n) for n in rows]


# ======================= nearby towns =======================

class TownOut(Out):
    slug: str
    name_en: str
    name_te: str | None
    kind: str
    mandal: str | None
    summary_en: str | None
    summary_te: str | None
    road_km: float | None
    latitude: float | None
    longitude: float | None
    source: str | None


class VillageOut(TownOut):
    """With what is known about it from the map (villages.py)."""
    mandal_te: str | None = None
    district_en: str | None = None  # only where it isn't this town's
    district_te: str | None = None
    kinds: list[str] = []
    site: str | None = None
    stories: bool = False
    near: bool = False


def village_out(t: Town) -> VillageOut:
    return VillageOut(**{**TownOut.model_validate(t).model_dump(), **villages.facts(t)})


class TownAdminOut(TownOut):
    id: int
    status: str
    sort_order: int


class TownIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9-]{2,80}$")
    name_en: str = Field(min_length=2, max_length=120)
    name_te: str | None = Field(default=None, max_length=120)
    kind: Literal["mandal", "village", "town"] = "mandal"
    mandal: str | None = Field(default=None, max_length=120)
    summary_en: str | None = Field(default=None, max_length=3000)
    summary_te: str | None = Field(default=None, max_length=3000)
    road_km: float | None = Field(default=None, ge=0, le=500)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    source: str | None = Field(default=None, max_length=1000)
    sort_order: int = 0


@router.get("/towns", response_model=list[VillageOut])
def towns(db: Session = Depends(get_db)):
    rows = db.scalars(select(Town).where(Town.status == "published").order_by(Town.sort_order, Town.name_en)).all()
    return [village_out(t) for t in rows]


@router.get("/towns/{slug}")
def town(slug: str, db: Session = Depends(get_db)):
    t = db.scalar(select(Town).where(Town.slug == slug, Town.status == "published"))
    if not t:
        raise HTTPException(404, "Town not found.")
    places = db.scalars(select(Place).where(Place.town_id == t.id, Place.status == "published")
                        .options(selectinload(Place.category)).order_by(Place.name_en)).all()
    return {"town": village_out(t), "around": villages.places(t),
            "places": [{"slug": p.slug, "name_en": p.name_en, "name_te": p.name_te, "path": svc.place_path(p),
                        "category_en": p.category.name_en, "category_te": p.category.name_te} for p in places],
            **town_feed(db, t.id)}


def town_feed(db: Session, town_id: int) -> dict:
    """The town's own notices, events, local news and board posts (its local editor keeps these)."""
    from ..models import Event, LocalNews
    from .community import expand_events
    from .community2 import news_out

    now, today = svc.local_now(), svc.local_today()
    notices = db.scalars(select(Notice).where(Notice.town_id == town_id, Notice.status == "published",
                                              (Notice.ends_at.is_(None)) | (Notice.ends_at > now))
                         .order_by(Notice.starts_at.desc()).limit(10)).all()
    evs = expand_events(list(db.scalars(select(Event).where(Event.town_id == town_id, Event.status == "published")).all()), now, 30)
    news = db.scalars(select(LocalNews).where(LocalNews.town_id == town_id, LocalNews.status == "published")
                      .order_by(LocalNews.published_at.desc()).limit(10)).all()
    posts = db.scalars(select(Classified).where(Classified.town_id == town_id, Classified.status == "published",
                                                Classified.expires_on >= today, Classified.resolved_at.is_(None))
                       .order_by(Classified.published_at.desc()).limit(10)).all()
    return {"notices": [{"id": n.id, "kind": n.kind, "title_en": n.title_en, "title_te": n.title_te, "area": n.area,
                         "starts_at": n.starts_at, "ends_at": n.ends_at} for n in notices],
            "events": [{"title_en": e.title_en, "title_te": e.title_te, "venue": e.venue, "starts_at": e.starts_at, "all_day": e.all_day}
                       for e in evs[:8]],
            "news": [news_out(n) for n in news],
            "board": [ClassifiedOut.model_validate(c).model_dump(mode="json") for c in posts]}


@admin_router.get("/towns/mine")
def my_town(user: AdminUser = editor):
    """For a town editor's screens: which town they look after."""
    from ..towns import town_ref
    return {"town": town_ref(user.town), "role": user.role}


@admin_router.get("/towns", response_model=list[TownAdminOut], dependencies=[editor])
def admin_towns(db: Session = Depends(get_db)):
    return [TownAdminOut.model_validate(t) for t in db.scalars(select(Town).order_by(Town.sort_order, Town.name_en)).all()]


@admin_router.post("/towns", response_model=TownAdminOut, status_code=201, dependencies=[editor])
def create_town(data: TownIn, db: Session = Depends(get_db)):
    if db.scalar(select(Town).where(Town.slug == data.slug)):
        raise HTTPException(409, "That slug is already in use.")
    t = Town(**data.model_dump(), status="draft")
    db.add(t)
    db.commit()
    return TownAdminOut.model_validate(t)


@admin_router.put("/towns/{tid}", response_model=TownAdminOut, dependencies=[editor])
def update_town(tid: int, data: TownIn, db: Session = Depends(get_db)):
    t = db.get(Town, tid)
    if not t:
        raise HTTPException(404, "Town not found.")
    for k, v in data.model_dump().items():
        setattr(t, k, v)
    db.commit()
    return TownAdminOut.model_validate(t)


def _hidden_key() -> str:
    return locations.key("areas_hidden_by_only")


def _hidden(db: Session) -> list[str]:
    row = db.get(SiteSetting, _hidden_key())
    return list((row.value or {}).get("slugs", [])) if row else []


@admin_router.get("/towns/hidden-areas", dependencies=[editor])
def hidden_areas(db: Session = Depends(get_db)):
    """The areas that "Show only this area" took off the site (so they can be brought back)."""
    return {"slugs": _hidden(db)}


@admin_router.post("/towns/only/{slug}", dependencies=[Depends(require_admin)])
def show_only_area(slug: str, db: Session = Depends(get_db)):
    """Keep one area of this city on the site and unpublish its other areas. Nothing is deleted:
    the areas it hid are remembered, and "Bring back hidden areas" publishes exactly those again."""
    keep = db.scalar(select(Town).where(Town.slug == slug, Town.kind == "area"))
    if not keep:
        raise HTTPException(404, "Area not found.")
    others = db.scalars(select(Town).where(Town.kind == "area", Town.status == "published", Town.id != keep.id)).all()
    hidden = _hidden(db)
    for t in others:
        t.status = "draft"
        if t.slug not in hidden:
            hidden.append(t.slug)
    hidden = [s for s in hidden if s != keep.slug]
    keep.status = "published"
    row = db.get(SiteSetting, _hidden_key())
    if row:
        row.value = {"slugs": hidden}
    else:
        db.add(SiteSetting(key=_hidden_key(), value={"slugs": hidden}))
    db.commit()
    return {"kept": keep.slug, "hidden": hidden}


@admin_router.post("/towns/hidden-areas/restore", dependencies=[Depends(require_admin)])
def restore_hidden_areas(db: Session = Depends(get_db)):
    """Publish again the areas that "Show only this area" hid (areas unpublished by hand stay as they are)."""
    slugs = _hidden(db)
    rows = db.scalars(select(Town).where(Town.kind == "area", Town.slug.in_(slugs))).all() if slugs else []
    for t in rows:
        if t.status == "draft":
            t.status = "published"
    row = db.get(SiteSetting, _hidden_key())
    if row:
        db.delete(row)
    db.commit()
    return {"restored": sorted(t.slug for t in rows)}


@admin_router.post("/towns/{tid}/status/{value}", response_model=TownAdminOut, dependencies=[editor])
def town_status(tid: int, value: str, db: Session = Depends(get_db)):
    t = db.get(Town, tid)
    if not t:
        raise HTTPException(404, "Town not found.")
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    t.status = value
    db.commit()
    return TownAdminOut.model_validate(t)


class PlaceTownIn(BaseModel):
    town: str | None = None  # town slug, or null for Pattikonda


@admin_router.put("/places/{slug}/town", dependencies=[editor])
def set_place_town(slug: str, data: PlaceTownIn, db: Session = Depends(get_db)):
    p = db.scalar(select(Place).where(Place.slug == slug))
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found.")
    t = db.scalar(select(Town).where(Town.slug == data.town)) if data.town else None
    if data.town and not t:
        raise HTTPException(404, "Town not found.")
    p.town_id = t.id if t else None
    db.commit()
    return {"town": t.slug if t else None}


# ======================= daily price card =======================

@router.get("/market-prices/week", dependencies=[Depends(limit("market-read", 120, 60))])
def price_week(market: str | None = None, db: Session = Depends(get_db)):
    """Every crop's average this week (last 7 days) against the 7 days before, with the week's high and low."""
    from .. import locations, mandi, price_trends

    market = market or locations.here().mandi_market
    if market not in mandi.MARKETS and market != locations.here().mandi_market:  # a town may be ahead of the price data
        raise HTTPException(404, "Unknown market.")
    en, te = mandi.MARKETS.get(market, (market, None))
    return {"market": market, "market_en": en, "market_te": te, "items": price_trends.week(db, market, svc.local_today())}


@router.get("/market-prices/options")
def price_options():
    """Alert choices include markets and crops which have not reported yet."""
    from .. import mandi, market_page
    return {"markets": [{"market": m, "name": market_page._name(m)} for m in mandi.MARKETS],
            "crops": [market_page._crop(c) for c in mandi.COMMODITIES]}


@router.get("/market-prices/page", dependencies=[Depends(limit("market-read", 120, 60))])
def price_page(market: str | None = Query(None, max_length=80), crop: str | None = Query(None, max_length=40), db: Session = Depends(get_db)):
    """Everything the market price page shows for one market and crop (market_page.py)."""
    from .. import market_page
    return market_page.data(db, market, crop)


@router.get("/market-prices/summary", dependencies=[Depends(limit("market-read", 120, 60))])
def price_summary(market: str | None = None, db: Session = Depends(get_db)):
    """Newest price of every crop at a market (last 3 days), for the shareable daily price card."""
    from .. import locations

    market = market or locations.here().mandi_market
    from .. import mandi, market_page
    from ..models import MarketPrice
    from ..price_alerts import price_value

    if market not in mandi.MARKETS and market != locations.here().mandi_market:  # a town may be ahead of the price data
        raise HTTPException(404, "Unknown market.")
    since = svc.local_today() - timedelta(days=3)
    rows = db.scalars(select(MarketPrice).where(MarketPrice.market == market, MarketPrice.price_date.between(since - timedelta(days=7), svc.local_today()))
                      .order_by(MarketPrice.price_date.desc())).all()
    newest: dict[str, list] = {}
    for r in rows:
        newest.setdefault(r.commodity, []).append(r)
    items = []
    for slug, (en, te, unit, _) in mandi.COMMODITIES.items():
        rs = newest.get(slug)
        if not rs or rs[0].price_date < since:
            continue
        conv = (lambda v: v / 100) if unit == "kg" else (lambda v: v)  # rupees per kg, or rupees per quintal
        prev = rs[1] if len(rs) > 1 else None
        items.append({"slug": slug, "name_en": en, "name_te": te, "name_kn": market_page.LOOK[slug][1],
                      "unit": unit, "date": rs[0].price_date,
                      "source": rs[0].source,
                      "price": conv(price_value(rs[0])), "min": conv(rs[0].min_paise), "max": conv(rs[0].max_paise),
                      "previous": conv(price_value(prev)) if prev else None})
    en, te = mandi.MARKETS.get(market, (market, None))
    h = locations.here()
    return {"market": market, "market_en": en, "market_te": te, "market_kn": market_page._name(market)[2],
            "rythu": market_page._rythu(market), "town_en": h.name_en, "town_te": h.name_te, "items": items}


class GuideFilter(BaseModel):
    model_config = ConfigDict(extra="forbid")
    category: Literal["pharmacies", "kirana", "schools", "colleges", "tuition-preschools", "restaurants",
                      "bakeries", "apartments", "hospitals", "places-of-worship", "cafes-juice", "salons",
                      "banks-atms", "auto-repair", "fruit-veg-flowers", "gyms-yoga", "parks", "pet-care",
                      "transport-stops", "repairs-services", "home-hardware", "hotels-lodges",
                      "stationery-gifts", "malls-entertainment", "other"]
    radius: Literal[1, 3, 5]


class GuideMiss(GuideFilter):
    reason: Literal["no match", "hours unknown", "food info"]


@router.post("/guide-miss", dependencies=[Depends(limit("guide-miss", 15, 3600))])
def guide_miss(miss: GuideMiss, db: Session = Depends(get_db)):
    """Aggregate only allowlisted labels in the existing editor search report."""
    from .community import record_search

    if locations.here().slug != "bengaluru":
        raise HTTPException(404)
    record_search(db, f"kodigehalli · {miss.category} · {miss.radius} km · {miss.reason}", 0)
    return {"ok": True}


class GuideSearch(GuideFilter):
    found: bool = Field(strict=True)


@router.post("/guide-search", dependencies=[Depends(limit("guide-search", 60, 3600))])
def guide_search(search: GuideSearch, db: Session = Depends(get_db)):
    """A directory search outcome. No search words, listing IDs or coordinates."""
    from .community import record_search

    if locations.here().slug != "bengaluru":
        raise HTTPException(404)
    outcome = "match" if search.found else "no match"
    record_search(db, f"kodigehalli map · {search.category} · {search.radius} km · {outcome}", int(search.found))
    return {"ok": True}


@admin_router.get("/launch-stats", dependencies=[editor])
def launch_stats(days: int = 7, db: Session = Depends(get_db)):
    """Aggregate only this city's activity, using the same India dates as Stats."""
    from ..models import SearchStat, Submission, VisitStat
    from .growth import shares

    city = locations.here()
    if city.slug != "bengaluru":
        raise HTTPException(404)
    if days not in (7, 30, 90):
        raise HTTPException(422, "Choose 7, 30 or 90 days.")
    today = svc.local_today()
    since = today - timedelta(days=days - 1)
    midnight = datetime.combine(since, datetime.min.time(), tzinfo=timezone(timedelta(hours=5, minutes=30)))
    contacts = dict(db.execute(select(Submission.kind, func.count(Submission.id)).where(
        Submission.location_id == city.id, Submission.created_at >= midnight,
        Submission.created_at < midnight + timedelta(days=days),
        Submission.kind.in_(["correction", "new_listing"])).group_by(Submission.kind)).all())
    visits, returning = db.execute(select(func.sum(VisitStat.visitors), func.sum(VisitStat.returning)).where(
        VisitStat.location_id == city.id, VisitStat.day.between(since, today))).one()
    directory = SearchStat.query.startswith("kodigehalli map · ")
    guide = SearchStat.query.startswith("kodigehalli · ")
    searches, misses, gaps = db.execute(select(
        func.sum(SearchStat.searches).filter(directory),
        func.sum(SearchStat.searches).filter(directory, SearchStat.results == 0),
        func.sum(SearchStat.searches).filter(guide, SearchStat.results == 0),
    ).where(SearchStat.location_id == city.id, SearchStat.day.between(since, today), directory | guide)).one()
    return {"visits": visits or 0, "returning": returning or 0, "searches": searches or 0,
            "misses": misses or 0, "guide_gaps": gaps or 0, "corrections": contacts.get("correction", 0),
            "suggestions": contacts.get("new_listing", 0), "shares": shares(db, since).get("directory", 0)}


class NeedVote(BaseModel):
    model_config = ConfigDict(extra="forbid")
    week: date
    token: str = Field(pattern=r"^[a-f0-9]{32}$")
    category: Literal["kirana", "pharmacies", "schools", "colleges", "tuition-preschools",
                      "bakeries", "fruit-veg-flowers", "hospitals", "auto-repair", "transport-stops"] | None
    radius: Literal[1, 3, 5]


def _need_week() -> date:
    if locations.here().slug != "bengaluru":
        raise HTTPException(404)
    now = svc.local_today()
    return now - timedelta(days=now.weekday())


@router.get("/neighbour-needs")
def needs(radius: int, db: Session = Depends(get_db)):
    """Aggregate voluntary requests only. Search history stays editor-only."""
    from ..models import NeighbourNeed as N

    week = _need_week()
    if radius not in (1, 3, 5):
        raise HTTPException(422, "Choose 1, 3 or 5 km.")
    count = func.count(N.id)
    query = (select(N.category, count).where(N.location_id == locations.here().id, N.week == week, N.radius == radius)
             .group_by(N.category).having(count >= 3).order_by(count.desc(), N.category))
    return {"week": week, "through": week + timedelta(days=6),
            "needs": [{"category": c, "count": n} for c, n in db.execute(query)]}


@router.post("/neighbour-needs", dependencies=[Depends(limit("neighbour-needs", 24, 3600))])
def vote_need(data: NeedVote, db: Session = Depends(get_db)):
    from sqlalchemy import delete
    from sqlalchemy.dialects.postgresql import insert
    from ..models import NeighbourNeed as N

    week = _need_week()
    if data.week != week:
        raise HTTPException(409, "A new week has started. Refresh before voting.")
    town = locations.here().id
    token = key_hash(f"needs/{week}/{data.token}")
    if data.category is None:
        db.execute(delete(N).where(N.location_id == town, N.week == week, N.token_hash == token))
    else:
        fields = {"category": data.category, "radius": data.radius}
        stmt = insert(N).values(location_id=town, week=week, token_hash=token, **fields)
        db.execute(stmt.on_conflict_do_update(constraint="uq_neighbour_need", set_=fields))
    db.commit()
    return {"ok": True}


@router.get("/neighbour-needs/pulse", dependencies=[Depends(limit("pulse-read", 240, 3600))])
def weekly_pulse(radius: int, db: Session = Depends(get_db)):
    """Current published needs, closed weeks and this week's approved directory changes."""
    from sqlalchemy import and_, or_
    from ..models import AreaPlace as A, PulseTotal as P, ShopPosition as S
    from .positions import ANCHOR, _metres

    current = needs(radius, db)
    week = current["week"]
    today = svc.local_today()
    town = locations.here().id
    history = db.scalars(select(P).where(
        P.location_id == town, P.radius == radius, P.week < week,
        P.week >= week - timedelta(weeks=8), P.requests >= 3,
    ).order_by(P.week.desc(), P.requests.desc(), P.category))
    totals = [{"week": h.week, "category": h.category, "count": h.requests} for h in history]
    approved = and_(A.decided == "confirmed", A.decided_on.between(week, today))
    changes = (select(A, S).outerjoin(S, and_(A.location_id == S.location_id, A.ref_id == S.ref_id))
               .where(A.location_id == town, A.area == "kodigehalli", A.active.is_(True),
                      A.gone_on.is_(None), or_(A.decided == "confirmed",
                                             and_(A.check.is_(False), A.decided.is_(None))),
                      or_(approved, S.saved_on.between(week, today))))
    updates = []
    for place, pin in db.execute(changes):
        if pin is None and (place.pos_source == "estimate" or place.lat is None or place.lon is None):
            continue
        point = pin or place
        distance = _metres(ANCHOR, (point.lat, point.lon))
        if distance > radius * 1000:
            continue
        new = place.decided == "confirmed" and place.decided_on and place.decided_on >= week
        updates.append({"id": place.ref_id, "name": place.name, "area": place.locality,
                        "lat": round(point.lat, 5), "lon": round(point.lon, 5),
                        "kind": "confirmed" if new else "pin",
                        "day": place.decided_on if new else pin.saved_on})
    updates.sort(key=lambda u: (u["day"], u["name"]), reverse=True)
    return {**current, "history": totals, "updates": updates,
            "as_of": datetime.now(timezone.utc)}
