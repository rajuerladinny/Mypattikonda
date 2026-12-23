"""Property: houses, rooms, PGs and shops to rent; houses, plots, land and shops for sale.

No editor has to approve a listing. It goes on the site at once when it passes the automatic checks:
- a sensible price for what it is (no "₹5" plots or "₹50 crore" rooms);
- at most FREE_PER_PHONE live listings per mobile number (dealers on the paid plan get more);
- no links, no repeat of the same listing from the same number, a hidden field bots fill in;
- plots and land must give their size.
Visitors can report a listing; after three different people do, it is hidden until an editor looks
(the same rule as the community board). Listings close by themselves after LISTING_DAYS unless the
poster taps "still available".

Money: posting is free for owners. Paid: a 7-day highlight (rent or sale price), the monthly dealer plan
for brokers and layout builders, and the "property" banner placement for new layouts (sold as an ad).
The site never takes money itself: people pay the site's UPI ID and an editor records it.
"""

from __future__ import annotations

import json
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field, ValidationError, field_validator, model_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import (FACINGS, RENT_KINDS, SALE_KINDS, AdminUser, Property, PropertyDealer, Town)
from ..ratelimit import limit
from ..security import INDIAN_MOBILE, key_hash, new_key, normalise_phone, public_phone_tag
from ..storage import MAX_UPLOAD_BYTES, get_storage, og_key, process_photo
from ..towns import public_town_id, town_ref

router = APIRouter(prefix="/api", tags=["property"])
editor = Depends(require_editor)

FREE_PER_PHONE = 2
LISTING_DAYS = 30
SHOW_DONE_DAYS = 7  # a rented or sold listing stays (marked) for a week, so people see things move
MAX_PHOTOS = 5
# Sensible prices in rupees: rent is a month, sale is the full price. Outside these, it's almost always a typo.
PRICE_LIMITS: dict[tuple[str, str], tuple[int, int]] = {
    ("rent", "house"): (1_000, 2_00_000), ("rent", "room"): (500, 50_000), ("rent", "pg"): (1_000, 50_000),
    ("rent", "commercial"): (500, 5_00_000),
    ("sale", "house"): (2_00_000, 50_00_00_000), ("sale", "plot"): (30_000, 50_00_00_000),
    ("sale", "land"): (50_000, 50_00_00_000), ("sale", "commercial"): (1_00_000, 50_00_00_000),
}
_URL = re.compile(r"https?://|www\.|\.com\b", re.I)


def _inr(n: int) -> str:
    """Indian grouping: 12,50,000."""
    s = str(n)
    if len(s) <= 3:
        return s
    head, tail = s[:-3], s[-3:]
    parts = []
    while len(head) > 2:
        parts.insert(0, head[-2:])
        head = head[:-2]
    return ",".join([head, *parts, tail]) if head else ",".join([*parts, tail])


class PropertyIn(BaseModel):
    deal: Literal["rent", "sale"]
    kind: Literal["house", "plot", "land", "commercial", "room", "pg"]
    title: str = Field(min_length=6, max_length=140)
    description: str = Field(min_length=10, max_length=2000)
    town_slug: str | None = Field(default=None, max_length=80)
    locality: str | None = Field(default=None, max_length=120)
    price_rupees: int = Field(ge=0, le=5_000_000_000)
    negotiable: bool = False
    deposit_rupees: int | None = Field(default=None, ge=0, le=10_000_000)
    size_value: float | None = Field(default=None, gt=0, le=10_000_000)
    size_unit: Literal["sqft", "sqyd", "acre", "cent"] | None = None
    bedrooms: int | None = Field(default=None, ge=1, le=10)
    for_whom: Literal["family", "men", "women", "any"] | None = None
    facing: Literal[FACINGS] | None = None  # type: ignore[valid-type]
    approval_note: str | None = Field(default=None, max_length=80)
    poster_type: Literal["owner", "broker", "builder"] = "owner"
    contact_name: str = Field(min_length=2, max_length=80)
    contact_phone: str = Field(max_length=20)
    lang: Literal["en", "te", "kn"] = "en"
    agree: bool = False  # "show my name and number"
    website: str | None = None  # honeypot

    @field_validator("contact_phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        p = normalise_phone(v)
        if not INDIAN_MOBILE.match(p):
            raise ValueError("Enter a 10-digit mobile number.")
        return p

    @field_validator("title", "description", "locality", "approval_note", "contact_name")
    @classmethod
    def _text(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if _URL.search(v):
            raise ValueError("Links aren't allowed in listings.")
        return v.strip() or None

    @model_validator(mode="after")
    def _fits(self):
        if self.kind not in (RENT_KINDS if self.deal == "rent" else SALE_KINDS):
            raise ValueError("Plots and land are only for sale; rooms and PGs only for rent." if self.deal == "rent"
                             else "Rooms and PGs are only for rent.")
        lo, hi = PRICE_LIMITS[(self.deal, self.kind)]
        if not lo <= self.price_rupees <= hi:
            what = "rent a month" if self.deal == "rent" else "price"
            raise ValueError(f"Please check the {what}: it should be between ₹{_inr(lo)} and ₹{_inr(hi)}.")
        if self.kind in ("plot", "land") and not (self.size_value and self.size_unit):
            raise ValueError("Give the size of the plot or land (for example 200 square yards, or 2 acres).")
        if (self.size_value is None) != (self.size_unit is None):
            raise ValueError("Give the size with its unit.")
        if self.deal != "rent":
            self.deposit_rupees = self.for_whom = None
        if self.kind not in ("room", "pg"):
            self.for_whom = None
        if self.kind != "house":
            self.bedrooms = None
        if self.kind not in ("plot", "land", "house", "commercial"):
            self.facing = None
        if self.deal != "sale":
            self.approval_note = None
        return self


def _photo_out(ph: dict) -> dict:
    st = get_storage()
    return {"src": st.url(ph["key"]), "width": ph.get("width"), "height": ph.get("height"),
            "variants": [{"width": v["width"], "height": v["height"], "url": st.url(v["key"])} for v in ph.get("variants") or []]}


def _drop_photos(photos: list[dict]) -> None:
    st = get_storage()
    for ph in photos or []:
        for k in {v["key"] for v in ph.get("variants") or []} | {ph["key"], og_key(ph["key"])}:
            try:
                st.delete(k)
            except Exception:  # noqa: BLE001
                pass


def _dealer_out(d: PropertyDealer | None) -> dict | None:
    if not d:
        return None
    return {"name": d.name, "firm": d.firm, "is_builder": d.is_builder, "on_plan": d.plan_until >= svc.local_today()}


def out(p: Property, private: bool = False) -> dict:
    today = svc.local_today()
    o = {"id": p.id, "deal": p.deal, "kind": p.kind, "title": p.title, "description": p.description, "locality": p.locality,
         "town": town_ref(p.town), "price_rupees": p.price_rupees, "negotiable": p.negotiable, "deposit_rupees": p.deposit_rupees,
         "size_value": p.size_value, "size_unit": p.size_unit, "bedrooms": p.bedrooms, "for_whom": p.for_whom, "facing": p.facing,
         "approval_note": p.approval_note, "poster_type": p.poster_type, "dealer": _dealer_out(p.dealer),
         "contact_name": p.contact_name, "contact_phone": p.contact_phone, "author": public_phone_tag(p.contact_phone),
         "photos": [_photo_out(x) for x in p.photos or []],
         "expires_on": p.expires_on, "published_at": p.published_at, "resolved_at": p.resolved_at,
         "highlighted": bool(p.boosted_until and p.boosted_until >= today), "boosted_until": p.boosted_until}
    if private:
        o.update({"reference": p.reference, "status": p.status, "views": p.views, "calls": p.calls, "editor_note": p.editor_note,
                  "boost_requested": p.boost_requested_at is not None, "created_at": p.created_at})
    return o


def _live(q):
    """Published, not expired, and either still available or done within the last week."""
    since = datetime.now(timezone.utc) - timedelta(days=SHOW_DONE_DAYS)
    return q.where(Property.status == "published", Property.expires_on >= svc.local_today(),
                   or_(Property.resolved_at.is_(None), Property.resolved_at >= since))


def _active_count(db: Session, *, phone: str | None = None, dealer_id: int | None = None, but: int | None = None) -> int:
    q = select(func.count()).select_from(Property).where(
        Property.status == "published", Property.resolved_at.is_(None), Property.expires_on >= svc.local_today())
    q = q.where(Property.dealer_id == dealer_id) if dealer_id else q.where(Property.contact_phone == phone, Property.dealer_id.is_(None))
    if but:
        q = q.where(Property.id != but)
    return db.scalar(q) or 0


# ======================= public =======================

@router.get("/property")
def listings(response: Response, deal: Literal["rent", "sale"] | None = None, kind: str | None = None, area: str | None = None,
             sort: Literal["new", "low", "high"] = "new", max_items: int = Query(200, alias="limit", ge=1, le=200),
             db: Session = Depends(get_db)):
    """Highlighted listings first, then by `sort`; rented or sold ones at the bottom for a week."""
    q = _live(select(Property))
    if deal:
        q = q.where(Property.deal == deal)
    if kind:
        q = q.where(Property.kind == kind)
    if area:
        q = q.join(Town, Property.town_id == Town.id).where(Town.slug == area)
    today = svc.local_today()
    order = {"new": Property.published_at.desc(), "low": Property.price_rupees.asc(), "high": Property.price_rupees.desc()}[sort]
    q = q.order_by(Property.resolved_at.is_not(None), func.coalesce(Property.boosted_until >= today, False).desc(), order, Property.id.desc())
    response.headers["Cache-Control"] = "public, max-age=60"
    return [out(p) for p in db.scalars(q.limit(max_items)).unique().all()]


@router.get("/property/summary")
def summary(response: Response, db: Session = Depends(get_db)):
    """For the home page strip and the menus: how many of each, and the newest few (highlighted first)."""
    rows = db.execute(_live(select(Property.deal, Property.kind, func.count())).where(Property.resolved_at.is_(None))
                      .group_by(Property.deal, Property.kind)).all()
    counts = {"rent": 0, "sale": 0, "plot": 0, "land": 0, "house_sale": 0}
    for deal, kind, n in rows:
        counts[deal] += n
        if deal == "sale" and kind in ("plot", "land"):
            counts[kind] += n
        if deal == "sale" and kind == "house":
            counts["house_sale"] += n
    today = svc.local_today()
    newest = db.scalars(_live(select(Property)).where(Property.resolved_at.is_(None)).order_by(
        func.coalesce(Property.boosted_until >= today, False).desc(), Property.published_at.desc()).limit(8)).unique().all()
    response.headers["Cache-Control"] = "public, max-age=120"
    return {"counts": counts, "total": counts["rent"] + counts["sale"], "newest": [out(p) for p in newest]}


@router.get("/property/{pid}")
def listing(pid: int, db: Session = Depends(get_db)):
    p = db.get(Property, pid)
    if not p or p.status != "published" or p.expires_on < svc.local_today():
        raise HTTPException(404, "This listing isn't on the site any more.")
    p.views = (p.views or 0) + 1
    db.commit()
    return out(p)


@router.post("/property/{pid}/call", status_code=204, dependencies=[Depends(limit("property-call", 60, 3600))])
def count_call(pid: int, db: Session = Depends(get_db)):
    """Someone tapped Call or WhatsApp: counted, so the poster sees the interest (no visitor data kept)."""
    p = db.get(Property, pid)
    if p and p.status == "published":
        p.calls = (p.calls or 0) + 1
        db.commit()


def _dealer_by_key(db: Session, key: str | None) -> PropertyDealer | None:
    if not key:
        return None
    d = db.scalar(select(PropertyDealer).where(PropertyDealer.key_hash == key_hash(key.strip()), PropertyDealer.status == "published"))
    if not d:
        raise HTTPException(403, "This dealer link isn't valid any more. Ask the editors for a new one.")
    return d


@router.post("/property", status_code=201, dependencies=[Depends(limit("property-post", 20, 3600))])
async def post_listing(data: str = Form(..., max_length=8000), photos: list[UploadFile] = File(default=[]),
                       x_dealer_key: str | None = Header(default=None, max_length=100), db: Session = Depends(get_db)):
    """`data`: the listing as JSON (PropertyIn); `photos`: up to five pictures. Live at once if the checks pass."""
    try:
        d = PropertyIn.model_validate(json.loads(data))
    except (ValueError, ValidationError) as exc:
        msg = exc.errors()[0]["msg"].removeprefix("Value error, ") if isinstance(exc, ValidationError) else "Something in the form isn't right."
        raise HTTPException(422, msg) from exc
    key, ref = new_key(), "PRP-" + secrets.token_hex(3).upper()
    if d.website:
        return {"id": 0, "reference": ref, "manage_key": key}
    if not d.agree:
        raise HTTPException(422, "Tick the box to agree that your name and phone are shown on the listing.")
    dealer = _dealer_by_key(db, x_dealer_key)
    if dealer:
        if dealer.plan_until < svc.local_today():
            raise HTTPException(403, f"Your dealer plan ended on {dealer.plan_until:%d %b %Y}. Renew it to post more listings.")
        if _active_count(db, dealer_id=dealer.id) >= dealer.max_listings:
            raise HTTPException(422, f"You have {dealer.max_listings} listings up, the most your plan allows. Mark one as sold or rented first.")
        d.poster_type = "builder" if dealer.is_builder else "broker"
        d.contact_phone = dealer.phone
    elif _active_count(db, phone=d.contact_phone) >= FREE_PER_PHONE:
        raise HTTPException(422, f"This number already has {FREE_PER_PHONE} listings up. Mark one as sold or rented, "
                                 "or ask about the dealer plan for brokers and builders.")
    same = db.scalar(select(Property.id).where(Property.contact_phone == d.contact_phone, func.lower(Property.title) == d.title.lower(),
                                               Property.status == "published", Property.expires_on >= svc.local_today()))
    if same:
        raise HTTPException(409, "You've already posted this listing. Find it with your reference and private code.")
    photos = [ph for ph in photos if ph is not None and ph.filename][:MAX_PHOTOS]
    stored = []
    try:
        for ph in photos:
            raw = await ph.read(MAX_UPLOAD_BYTES + 1)
            img = await process_photo(raw)
            stored.append({"key": img.storage_key, "variants": img.variants, "width": img.width, "height": img.height})
    except ValueError as exc:
        _drop_photos(stored)
        raise HTTPException(422, str(exc)) from exc
    p = Property(**d.model_dump(exclude={"town_slug", "agree", "website"}), town_id=public_town_id(db, d.town_slug),
                 dealer_id=dealer.id if dealer else None, photos=stored, reference=ref, manage_hash=key_hash(key),
                 expires_on=svc.local_today() + timedelta(days=LISTING_DAYS), status="published", published_at=datetime.now(timezone.utc))
    db.add(p)
    db.commit()
    return {"id": p.id, "reference": ref, "manage_key": key}


# ======================= the poster's own listing =======================

class ManageIn(BaseModel):
    reference: str = Field(max_length=20)
    key: str = Field(max_length=100)
    action: Literal["view", "renew", "done", "remove"] = "view"


def _mine(db: Session, ref: str, key: str) -> Property:
    p = db.scalar(select(Property).where(Property.reference == ref.strip().upper()))
    if not p or p.status == "archived" or not secrets.compare_digest(p.manage_hash, key_hash(key.strip())):
        raise HTTPException(404, "No listing matches that reference and private code.")
    return p


def _act(db: Session, p: Property, action: str) -> dict:
    if action == "renew":  # "still available": another LISTING_DAYS from today
        live_now = p.resolved_at is None and p.expires_on >= svc.local_today()
        if not live_now:  # bringing back a sold or closed listing counts against the limit again
            cap = p.dealer.max_listings if p.dealer else FREE_PER_PHONE
            if _active_count(db, phone=p.contact_phone, dealer_id=p.dealer_id, but=p.id) >= cap:
                raise HTTPException(422, f"This number already has {cap} listings up. Mark one as sold or rented first.")
        p.expires_on = svc.local_today() + timedelta(days=LISTING_DAYS)
        p.resolved_at = None
    elif action == "done":
        p.resolved_at = p.resolved_at or datetime.now(timezone.utc)
    elif action == "remove":
        p.status = "archived"
        _drop_photos(p.photos)
        p.photos = []
    db.commit()
    return out(p, private=True)


@router.post("/property/manage", dependencies=[Depends(limit("property-manage", 30, 3600))])
def manage(data: ManageIn, db: Session = Depends(get_db)):
    """View (with how many people looked and tapped Call), keep it up another 30 days, mark it rented or
    sold, or remove it."""
    return _act(db, _mine(db, data.reference, data.key), data.action)


# ======================= dealers (brokers and layout builders on the plan) =======================

@router.get("/property/dealer/me", dependencies=[Depends(limit("property-dealer", 120, 3600))])
def dealer_me(x_dealer_key: str = Header(max_length=100), db: Session = Depends(get_db)):
    d = _dealer_by_key(db, x_dealer_key)
    rows = db.scalars(select(Property).where(Property.dealer_id == d.id, Property.status != "archived")
                      .order_by(Property.created_at.desc())).unique().all()
    return {"name": d.name, "firm": d.firm, "phone": d.phone, "is_builder": d.is_builder, "plan_until": d.plan_until,
            "on_plan": d.plan_until >= svc.local_today(), "max_listings": d.max_listings, "active": _active_count(db, dealer_id=d.id),
            "listings": [out(p, private=True) for p in rows]}


@router.post("/property/dealer/listings/{pid}/{action}", dependencies=[Depends(limit("property-dealer", 120, 3600))])
def dealer_act(pid: int, action: Literal["renew", "done", "remove"], x_dealer_key: str = Header(max_length=100), db: Session = Depends(get_db)):
    d = _dealer_by_key(db, x_dealer_key)
    p = db.get(Property, pid)
    if not p or p.dealer_id != d.id or p.status == "archived":
        raise HTTPException(404, "Listing not found.")
    if action == "renew" and d.plan_until < svc.local_today():
        raise HTTPException(403, "Your dealer plan has ended. Renew it to keep listings up.")
    return _act(db, p, action)


# ======================= editors =======================

@router.get("/admin/property", dependencies=[editor])
def admin_listings(status_filter: str | None = None, db: Session = Depends(get_db)):
    q = select(Property)
    if status_filter:
        q = q.where(Property.status == status_filter)
    return [out(p, private=True) for p in db.scalars(q.order_by(Property.created_at.desc()).limit(300)).unique().all()]


@router.post("/admin/property/{pid}/status/{value}", dependencies=[editor])
def admin_status(pid: int, value: Literal["published", "draft", "archived"], db: Session = Depends(get_db)):
    p = db.get(Property, pid)
    if not p:
        raise HTTPException(404, "Listing not found.")
    p.status = value
    if value == "published":
        p.published_at = p.published_at or datetime.now(timezone.utc)
        p.editor_note = None
        from ..models import ContentReport
        for r in db.scalars(select(ContentReport).where(ContentReport.target_kind == "property", ContentReport.target_id == p.id)).all():
            r.resolved = True
    db.commit()
    return out(p, private=True)


class DealerIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    firm: str | None = Field(default=None, max_length=120)
    phone: str = Field(max_length=20)
    is_builder: bool = False
    months: int = Field(default=1, ge=1, le=24)
    max_listings: int = Field(default=15, ge=1, le=200)
    amount_rupees: int | None = Field(default=None, ge=0, le=1_000_000)
    reference: str | None = Field(default=None, max_length=60)  # UPI reference of the payment
    note: str | None = Field(default=None, max_length=300)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        p = normalise_phone(v)
        if not INDIAN_MOBILE.match(p):
            raise ValueError("Enter a 10-digit mobile number.")
        return p


def _dealer_admin(db: Session, d: PropertyDealer) -> dict:
    return {"id": d.id, "name": d.name, "firm": d.firm, "phone": d.phone, "is_builder": d.is_builder, "plan_until": d.plan_until,
            "on_plan": d.plan_until >= svc.local_today(), "max_listings": d.max_listings, "status": d.status, "note": d.note,
            "active": _active_count(db, dealer_id=d.id)}


@router.get("/admin/property-dealers", dependencies=[editor])
def admin_dealers(db: Session = Depends(get_db)):
    return [_dealer_admin(db, d) for d in db.scalars(select(PropertyDealer).where(PropertyDealer.status != "archived")
                                                     .order_by(PropertyDealer.plan_until.desc())).all()]


@router.post("/admin/property-dealers", status_code=201)
def add_dealer(data: DealerIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    """Start or extend a dealer's monthly plan (the same phone number extends the existing plan). A new
    dealer gets a private link, shown once: send it to them on WhatsApp."""
    from .growth import _add_months
    from .income import record_payment

    d = db.scalar(select(PropertyDealer).where(PropertyDealer.phone == data.phone, PropertyDealer.status != "archived"))
    today = svc.local_today()
    url = None
    if d:
        start = max(today, d.plan_until + timedelta(days=1))
        d.name, d.firm, d.is_builder, d.max_listings = data.name.strip(), (data.firm or "").strip() or None, data.is_builder, data.max_listings
    else:
        start = today
        d = PropertyDealer(name=data.name.strip(), firm=(data.firm or "").strip() or None, phone=data.phone, is_builder=data.is_builder,
                           max_listings=data.max_listings, plan_until=today)
        db.add(d)
    d.plan_until = _add_months(start, data.months) - timedelta(days=1)
    d.note = (data.note or "").strip() or d.note
    if not d.key_hash:
        key = new_key()
        d.key_hash = key_hash(key)
        url = _dealer_url(key)
    record_payment(db, user, "plan", data.amount_rupees, d.firm or d.name, data.reference, f"Property dealer plan to {d.plan_until}")
    db.commit()
    return {**_dealer_admin(db, d), "url": url}


def _dealer_url(key: str) -> str:
    from .. import locations
    from ..whatsapp import _site

    return f"{_site()}{locations.prefix()}/property/dealer#{key}"


@router.post("/admin/property-dealers/{did}/link", dependencies=[editor])
def new_dealer_link(did: int, db: Session = Depends(get_db)):
    """A fresh private link (the old one stops working), e.g. when a dealer lost theirs."""
    d = db.get(PropertyDealer, did)
    if not d:
        raise HTTPException(404, "Dealer not found.")
    key = new_key()
    d.key_hash = key_hash(key)
    db.commit()
    return {"url": _dealer_url(key)}


@router.post("/admin/property-dealers/{did}/stop", dependencies=[editor])
def stop_dealer(did: int, db: Session = Depends(get_db)):
    d = db.get(PropertyDealer, did)
    if not d:
        raise HTTPException(404, "Dealer not found.")
    d.status, d.key_hash = "archived", None
    db.commit()
    return {"ok": True}


def live_count(db: Session) -> int:
    """For /api/sections."""
    return db.scalar(_live(select(func.count()).select_from(Property)).where(Property.resolved_at.is_(None))) or 0

