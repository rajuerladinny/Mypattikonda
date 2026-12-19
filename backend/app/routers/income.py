"""Milestone 3: first income.

- Shop offers: a listed shop posts an offer from its private owner link (or an editor adds one). It
  appears in the live feed, on /offers and on the shop page once an editor publishes it, usually
  after the small fee has been paid by UPI.
- Morning card sponsor: "Sponsored by …" on the daily card for a day or a week.
- Featured listings: shown first in Shop Listings with a star until a date.
- Income: every payment an editor confirms is recorded, with monthly totals.

The site never handles money. People pay the site's UPI ID; an editor checks the bank app and
records the payment here.
"""

from __future__ import annotations

import calendar
from datetime import date, datetime, timedelta, timezone

from fastapi import Query, APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .. import services as svc
from ..auth import require_admin, require_editor
from ..db import get_db
from ..models import PAYMENT_KINDS, AdminUser, Payment, Place, ShopOffer, SiteSetting, Sponsorship
from ..ratelimit import limit
from .owner import _place_for_key

router = APIRouter(prefix="/api", tags=["income"])
editor = Depends(require_editor)

PRICES_KEY = "prices"
DEFAULT_PRICES = {"offer_week": 99, "sponsor_day": 149, "sponsor_week": 699, "featured_year": 499,
                  "plan_plus": 299, "plan_premium": 599, "highlight_board": 49, "highlight_job": 99,
                  "highlight_rent": 49, "highlight_sale": 99, "property_dealer": 699}
MAX_OFFER_DAYS = 31


# ---------- prices ----------

class PricesIn(BaseModel):
    offer_week: int = Field(ge=0, le=100_000)
    sponsor_day: int = Field(ge=0, le=100_000)
    sponsor_week: int = Field(ge=0, le=100_000)
    featured_year: int = Field(ge=0, le=100_000)
    plan_plus: int = Field(default=299, ge=0, le=100_000)       # per month
    plan_premium: int = Field(default=599, ge=0, le=100_000)    # per month
    highlight_board: int = Field(default=49, ge=0, le=100_000)  # per board post, 7 days
    highlight_job: int = Field(default=99, ge=0, le=100_000)    # per job, 15 days
    highlight_rent: int = Field(default=49, ge=0, le=100_000)   # per rent listing, 7 days
    highlight_sale: int = Field(default=99, ge=0, le=100_000)   # per sale listing (house, plot, land), 7 days
    property_dealer: int = Field(default=699, ge=0, le=100_000)  # brokers and builders, per month


def prices(db: Session) -> dict:
    from .wishes import site_payments

    from .wishes import town_or_shared

    value, own = town_or_shared(db, PRICES_KEY)  # a town may set its own prices; else the shared ones
    out = {**DEFAULT_PRICES, **value}
    pay = site_payments(db)
    return {**out, "upi_id": pay["upi_id"], "payee": pay["payee"], "wish_highlight": pay["price_rupees"],
            "town_own_prices": own, "town_own_payments": pay["town_own"]}


@router.get("/site/prices")
def get_prices(db: Session = Depends(get_db)):
    """Public price list for the "Grow your business" page and the offer form."""
    return prices(db)


@router.put("/admin/site/prices", dependencies=[Depends(require_admin)])
def set_prices(data: PricesIn, scope: str = Query("all", pattern="^(all|town)$"), db: Session = Depends(get_db)):
    """scope=all: the shared prices; scope=town: this town's own (a big city may charge more)."""
    from .wishes import save_town_or_shared

    save_town_or_shared(db, PRICES_KEY, data.model_dump(), scope)
    return prices(db)


@router.delete("/admin/site/prices/town", dependencies=[Depends(require_admin)])
def reset_town_prices(db: Session = Depends(get_db)):
    """This town goes back to the shared prices."""
    from .. import locations

    row = db.get(SiteSetting, locations.key(PRICES_KEY))
    if row is not None:
        db.delete(row)
        db.commit()
    return prices(db)


# ---------- payments (the income ledger) ----------

class PaymentIn(BaseModel):
    kind: str = Field(pattern=r"^(offer|sponsor|featured|wish|listing|ad|other)$")
    amount_rupees: int = Field(ge=1, le=1_000_000)
    payer: str = Field(min_length=2, max_length=160)
    reference: str | None = Field(default=None, max_length=60)
    note: str | None = Field(default=None, max_length=300)
    received_on: date | None = None


def record_payment(db: Session, user: AdminUser | None, kind: str, amount: int | None, payer: str,
                   reference: str | None = None, note: str | None = None) -> Payment | None:
    if not amount:
        return None
    p = Payment(kind=kind, amount_rupees=amount, payer=payer[:160], reference=(reference or "").strip()[:60] or None,
                note=note, received_on=svc.local_today(), recorded_by_id=user.id if user else None)
    db.add(p)
    return p


def payment_out(p: Payment) -> dict:
    return {"id": p.id, "kind": p.kind, "amount_rupees": p.amount_rupees, "payer": p.payer, "reference": p.reference,
            "note": p.note, "received_on": p.received_on, "created_at": p.created_at}


def _month_start(d: date, back: int = 0) -> date:
    y, m = d.year, d.month - back
    while m < 1:
        y, m = y - 1, m + 12
    return date(y, m, 1)


@router.get("/admin/income", dependencies=[editor])
def income(db: Session = Depends(get_db)):
    """Totals for this month and the last five, by kind, and the latest payments."""
    today = svc.local_today()
    months = []
    for back in range(6):
        start = _month_start(today, back)
        end = date(start.year, start.month, calendar.monthrange(start.year, start.month)[1])
        rows = dict(db.execute(select(Payment.kind, func.sum(Payment.amount_rupees))
                               .where(Payment.received_on >= start, Payment.received_on <= end)
                               .group_by(Payment.kind)).all())
        months.append({"month": start.isoformat()[:7], "total": int(sum(rows.values())),
                       "by_kind": {k: int(rows.get(k, 0)) for k in PAYMENT_KINDS if rows.get(k)}})
    latest = db.scalars(select(Payment).order_by(Payment.received_on.desc(), Payment.id.desc()).limit(100)).all()
    hosting = 1200
    return {"months": months, "payments": [payment_out(p) for p in latest], "hosting_cost": hosting,
            "covers_hosting": months[0]["total"] >= hosting}


@router.post("/admin/payments", status_code=201)
def add_payment(data: PaymentIn, user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    p = Payment(**data.model_dump(exclude={"received_on"}), received_on=data.received_on or svc.local_today(),
                recorded_by_id=user.id)
    db.add(p)
    db.commit()
    return payment_out(p)


@router.delete("/admin/payments/{pid}", status_code=204, dependencies=[Depends(require_admin)])
def delete_payment(pid: int, db: Session = Depends(get_db)):
    p = db.get(Payment, pid)
    if p:
        db.delete(p)
        db.commit()


# ---------- shop offers ----------

def offer_out(o: ShopOffer) -> dict:
    p = o.place
    return {"id": o.id, "title": o.title, "title_te": o.title_te, "details": o.details, "starts_on": o.starts_on,
            "ends_on": o.ends_on, "place": {"slug": p.slug, "name_en": p.name_en, "name_te": p.name_te,
                                            "group": p.category.group_key, "category": p.category.slug,
                                            "latitude": p.latitude, "longitude": p.longitude,
                                            "landmark": p.landmark, "phone": p.phone, "whatsapp": p.whatsapp}}


def _current_offers(db: Session):
    today = svc.local_today()
    return (select(ShopOffer).join(ShopOffer.place).where(
        ShopOffer.status == "published", ShopOffer.starts_on <= today, ShopOffer.ends_on >= today,
        Place.status == "published")
        .options(selectinload(ShopOffer.place).selectinload(Place.category)))


@router.get("/offers")
def list_offers(place: str | None = None, db: Session = Depends(get_db)):
    q = _current_offers(db)
    if place:
        q = q.where(Place.slug == place)
    rows = db.scalars(q.order_by(ShopOffer.published_at.desc().nulls_last())).all()
    from .growth import bump
    bump(db, "offer", [o.id for o in rows])
    return [offer_out(o) for o in rows]


class OfferIn(BaseModel):
    title: str = Field(min_length=5, max_length=120)
    title_te: str | None = Field(default=None, max_length=160)
    details: str | None = Field(default=None, max_length=500)
    starts_on: date
    ends_on: date
    payment_ref: str | None = Field(default=None, max_length=60)

    @model_validator(mode="after")
    def _dates(self):
        if self.ends_on < self.starts_on:
            raise ValueError("The offer must end on or after the day it starts.")
        if (self.ends_on - self.starts_on).days >= MAX_OFFER_DAYS:
            raise ValueError(f"An offer can run for up to {MAX_OFFER_DAYS} days.")
        if self.ends_on < svc.local_today():
            raise ValueError("That offer has already ended.")
        return self


def _clean(data: OfferIn) -> dict:
    d = data.model_dump()
    for k in ("title_te", "details", "payment_ref"):
        d[k] = (d[k] or "").strip() or None
    d["title"] = d["title"].strip()
    return d


@router.get("/owner/offers", dependencies=[Depends(limit("owner", 60, 3600))])
def owner_offers(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    from .growth import plan_info

    p = _place_for_key(db, x_owner_key)
    rows = db.scalars(select(ShopOffer).where(ShopOffer.place_id == p.id).order_by(ShopOffer.created_at.desc()).limit(20)).all()
    return {"offers": [{"id": o.id, "title": o.title, "starts_on": o.starts_on, "ends_on": o.ends_on, "status": o.status,
                        "editor_note": o.editor_note, "in_plan": o.in_plan} for o in rows], "prices": prices(db),
            "plan": plan_info(db, p.id)}


@router.post("/owner/offers", status_code=201, dependencies=[Depends(limit("owner-offer", 5, 3600))])
def owner_new_offer(data: OfferIn, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    """The shop owner sends an offer. It waits for an editor (who checks the payment)."""
    p = _place_for_key(db, x_owner_key)
    waiting = db.scalar(select(func.count()).select_from(ShopOffer).where(ShopOffer.place_id == p.id, ShopOffer.status == "draft"))
    if waiting and waiting >= 3:
        raise HTTPException(429, "You already have 3 offers waiting for the editors.")
    from .growth import plan_info
    plan = plan_info(db, p.id)
    o = ShopOffer(place_id=p.id, **_clean(data), status="draft", in_plan=bool(plan and plan["offers_left"] > 0))
    db.add(o)
    db.commit()
    return {"id": o.id, "status": o.status, "in_plan": o.in_plan}


def admin_offer_out(o: ShopOffer) -> dict:
    return {**offer_out(o), "status": o.status, "payment_ref": o.payment_ref, "editor_note": o.editor_note, "in_plan": o.in_plan,
            "created_at": o.created_at}


@router.get("/admin/offers", dependencies=[editor])
def admin_offers(status_filter: str | None = None, db: Session = Depends(get_db)):
    q = select(ShopOffer).options(selectinload(ShopOffer.place).selectinload(Place.category))
    if status_filter:
        q = q.where(ShopOffer.status == status_filter)
    return [admin_offer_out(o) for o in db.scalars(q.order_by(ShopOffer.created_at.desc()).limit(200)).all()]


class AdminOfferIn(OfferIn):
    place_slug: str = Field(max_length=160)


@router.post("/admin/offers", status_code=201, dependencies=[editor])
def admin_new_offer(data: AdminOfferIn, db: Session = Depends(get_db)):
    p = db.scalar(select(Place).where(Place.slug == data.place_slug))
    if not p:
        raise HTTPException(404, "No listing with that address.")
    o = ShopOffer(place_id=p.id, **_clean(OfferIn(**data.model_dump(exclude={"place_slug"}))), status="draft")
    db.add(o)
    db.commit()
    return admin_offer_out(o)


class PublishIn(BaseModel):
    amount_rupees: int | None = Field(default=None, ge=0, le=1_000_000)  # recorded in Income when given
    reference: str | None = Field(default=None, max_length=60)


@router.post("/admin/offers/{oid}/publish")
def publish_offer(oid: int, data: PublishIn, user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    o = db.get(ShopOffer, oid)
    if not o:
        raise HTTPException(404, "Offer not found.")
    o.status, o.published_at = "published", o.published_at or datetime.now(timezone.utc)
    record_payment(db, user, "offer", data.amount_rupees, o.place.name_en, data.reference or o.payment_ref, f"Offer: {o.title}")
    db.commit()
    return admin_offer_out(o)


class RejectIn(BaseModel):
    note: str | None = Field(default=None, max_length=300)


@router.post("/admin/offers/{oid}/archive", dependencies=[editor])
def archive_offer(oid: int, data: RejectIn, db: Session = Depends(get_db)):
    o = db.get(ShopOffer, oid)
    if not o:
        raise HTTPException(404, "Offer not found.")
    o.status, o.editor_note = "archived", data.note or o.editor_note
    db.commit()
    return admin_offer_out(o)


def count_live_offers(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(_current_offers(db).subquery())) or 0


def count_waiting_offers(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(ShopOffer).where(ShopOffer.status == "draft")) or 0


# ---------- morning card sponsor ----------


def sponsor_today(db: Session, day: date | None = None) -> dict | None:
    day = day or svc.local_today()
    s = db.scalar(select(Sponsorship).where(Sponsorship.status == "published", Sponsorship.starts_on <= day,
                                            Sponsorship.ends_on >= day).order_by(Sponsorship.starts_on.desc(), Sponsorship.id))
    if not s:
        return None
    link = svc.place_path(s.place) if s.place and s.place.status == "published" else None
    return {"id": s.id, "name": s.sponsor_name, "name_te": s.sponsor_name_te, "tagline": s.tagline, "tagline_te": s.tagline_te, "link": link}


class SponsorIn(BaseModel):
    sponsor_name: str = Field(min_length=2, max_length=80)
    sponsor_name_te: str | None = Field(default=None, max_length=120)
    tagline: str | None = Field(default=None, max_length=80)
    tagline_te: str | None = Field(default=None, max_length=120)
    place_slug: str | None = Field(default=None, max_length=160)
    starts_on: date
    ends_on: date
    amount_rupees: int | None = Field(default=None, ge=0, le=1_000_000)
    reference: str | None = Field(default=None, max_length=60)

    @model_validator(mode="after")
    def _dates(self):
        if self.ends_on < self.starts_on:
            raise ValueError("The end date must be on or after the start date.")
        return self


def sponsor_out(s: Sponsorship) -> dict:
    return {"id": s.id, "sponsor_name": s.sponsor_name, "sponsor_name_te": s.sponsor_name_te, "tagline": s.tagline,
            "tagline_te": s.tagline_te, "place_slug": s.place.slug if s.place else None, "starts_on": s.starts_on,
            "ends_on": s.ends_on, "status": s.status}


@router.get("/admin/sponsors", dependencies=[editor])
def admin_sponsors(db: Session = Depends(get_db)):
    rows = db.scalars(select(Sponsorship).options(selectinload(Sponsorship.place))
                      .where(Sponsorship.ends_on >= svc.local_today() - timedelta(days=60))
                      .order_by(Sponsorship.starts_on.desc())).all()
    return [sponsor_out(s) for s in rows]


@router.post("/admin/sponsors", status_code=201)
def add_sponsor(data: SponsorIn, user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    place = None
    if data.place_slug:
        place = db.scalar(select(Place).where(Place.slug == data.place_slug.strip()))
        if not place:
            raise HTTPException(404, "No listing with that address.")
    clash = db.scalar(select(Sponsorship).where(Sponsorship.status == "published", Sponsorship.starts_on <= data.ends_on,
                                                Sponsorship.ends_on >= data.starts_on))
    if clash:
        raise HTTPException(409, f"{clash.sponsor_name} already sponsors the card from {clash.starts_on} to {clash.ends_on}.")
    s = Sponsorship(**data.model_dump(exclude={"place_slug", "amount_rupees", "reference"}), place=place, status="published")
    db.add(s)
    record_payment(db, user, "sponsor", data.amount_rupees, data.sponsor_name, data.reference,
                   f"Morning card {data.starts_on} to {data.ends_on}")
    db.commit()
    return sponsor_out(s)


@router.post("/admin/sponsors/{sid}/archive", dependencies=[editor])
def archive_sponsor(sid: int, db: Session = Depends(get_db)):
    s = db.get(Sponsorship, sid)
    if not s:
        raise HTTPException(404, "Not found.")
    s.status = "archived"
    db.commit()
    return sponsor_out(s)


# ---------- featured listings ----------

class FeatureIn(BaseModel):
    months: int = Field(default=12, ge=1, le=24)
    amount_rupees: int | None = Field(default=None, ge=0, le=1_000_000)
    reference: str | None = Field(default=None, max_length=60)


def is_featured(p: Place) -> bool:
    return bool(p.featured_until and p.featured_until >= svc.local_today())


@router.post("/admin/places/{slug}/feature")
def feature_place(slug: str, data: FeatureIn, user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    """Feature a listing for N months (extends an existing featured period)."""
    p = db.scalar(select(Place).where(Place.slug == slug))
    if not p:
        raise HTTPException(404, "Listing not found.")
    start = max(svc.local_today(), p.featured_until or date.min)
    y, m = start.year, start.month + data.months
    while m > 12:
        y, m = y + 1, m - 12
    p.featured_until = date(y, m, min(start.day, calendar.monthrange(y, m)[1]))
    record_payment(db, user, "featured", data.amount_rupees, p.name_en, data.reference, f"Featured until {p.featured_until}")
    db.commit()
    return {"slug": p.slug, "featured_until": p.featured_until}


@router.delete("/admin/places/{slug}/feature", dependencies=[editor])
def unfeature_place(slug: str, db: Session = Depends(get_db)):
    p = db.scalar(select(Place).where(Place.slug == slug))
    if not p:
        raise HTTPException(404, "Listing not found.")
    p.featured_until = None
    db.commit()
    return {"slug": p.slug, "featured_until": None}


@router.get("/admin/featured", dependencies=[editor])
def featured_list(db: Session = Depends(get_db)):
    rows = db.scalars(select(Place).where(Place.featured_until >= svc.local_today()).order_by(Place.featured_until)).all()
    return [{"slug": p.slug, "name_en": p.name_en, "featured_until": p.featured_until} for p in rows]
