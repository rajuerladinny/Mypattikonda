"""Pilot shops: what is in stock, at what price, and "keep one for me".

Three rules hold here, whatever the page shows:
- Stock goes stale. An item the owner hasn't confirmed for FRESH_HOURS is shown as "ask the shop" and can't be reserved.
- Prices compare per kg, litre or piece, worked out from the pack size. Weight, volume and pieces never compare.
- A reservation is a request until the shop accepts it, and an accepted one lasts only as long as the shop said.

Owners use the private link from owner.py (X-Owner-Key). An editor switches a shop on (Place.stock_pilot).
"""

from __future__ import annotations

import re
import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import services, stock_alerts
from ..auth import require_editor
from ..db import get_db
from ..models import Place, ShopItem, ShopReservation
from ..ratelimit import limit
from ..security import key_hash, lookup_hash, new_key, seal, unseal
from .owner import _place_for_key

router = APIRouter(prefix="/api", tags=["shop stock"])
editor = Depends(require_editor)

FRESH_HOURS = 24
ANSWER_HOURS = 12  # a request the shop hasn't answered by then has lapsed
MAX_ITEMS = 60
MAX_OPEN_PER_PHONE = 3
BASE = {"g": ("kg", 1000), "kg": ("kg", 1), "ml": ("l", 1000), "l": ("l", 1), "pc": ("pc", 1)}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _plain(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    if re.search(r"https?:|www\.|[<>]", text, re.I):
        raise ValueError("Please leave out links.")
    return text


def fresh(item: ShopItem) -> bool:
    return item.confirmed_at > _now() - timedelta(hours=FRESH_HOURS)


def price_now(item: ShopItem) -> int:
    on = item.offer_paise and (item.offer_until is None or item.offer_until >= services.local_today())
    return item.offer_paise if on else item.paise


def item_out(i: ShopItem) -> dict:
    per, size = BASE[i.unit]
    now = price_now(i)
    return {"id": i.id, "name": i.name, "qty": i.qty, "unit": i.unit, "paise": now,
            "was_paise": i.paise if now != i.paise else None, "offer_until": i.offer_until if now != i.paise else None,
            "per": per, "per_paise": round(now * size / i.qty),
            "state": i.stock if fresh(i) else "ask", "confirmed_at": i.confirmed_at}


def status_of(r: ShopReservation) -> str:
    """What the reservation is now: a request nobody answered, or a hold that ran out, has lapsed."""
    if r.status == "requested" and r.created_at < _now() - timedelta(hours=ANSWER_HOURS):
        return "lapsed"
    if r.status == "accepted" and r.hold_until and r.hold_until < _now():
        return "lapsed"
    return r.status


def reservation_out(r: ShopReservation) -> dict:
    return {"reference": r.reference, "item": r.item, "count": r.count, "paise": r.paise * r.count, "status": status_of(r),
            "shop_note": r.shop_note, "created_at": r.created_at, "hold_until": r.hold_until}


def _open():
    now = _now()
    return or_((ShopReservation.status == "requested") & (ShopReservation.created_at >= now - timedelta(hours=ANSWER_HOURS)),
               (ShopReservation.status == "accepted") & (ShopReservation.hold_until >= now))


# ---------------- residents ----------------

def _pilot(slug: str, db: Session) -> Place:
    p = db.scalar(select(Place).where(Place.slug == slug, Place.status == "published", Place.stock_pilot.is_(True)))
    if not p:
        raise HTTPException(404, "This shop doesn't list its items here.")
    return p


@router.get("/places/{slug}/items")
def shop_items(slug: str, db: Session = Depends(get_db)):
    """A shop's items. A shop outside the pilot has none, which is not an error on its page."""
    p = db.scalar(select(Place).where(Place.slug == slug, Place.status == "published", Place.stock_pilot.is_(True)))
    rows = db.scalars(select(ShopItem).where(ShopItem.place_id == p.id).order_by(ShopItem.name, ShopItem.id)).all() if p else []
    return {"pilot": bool(p), "fresh_hours": FRESH_HOURS, "items": [item_out(i) for i in rows]}


@router.get("/shop-items", dependencies=[Depends(limit("shop-items", 120, 3600))])
def find_items(q: str = "", db: Session = Depends(get_db)):
    """The same thing at different pilot shops: cheapest per kg, litre or piece first, stale stock last."""
    term = q.strip()[:60]
    query = select(ShopItem, Place).join(Place, Place.id == ShopItem.place_id).where(
        Place.status == "published", Place.stock_pilot.is_(True))
    if term:
        query = query.where(ShopItem.name.icontains(term, autoescape=True))
    rows = [{**item_out(i), "shop": {"slug": p.slug, "name_en": p.name_en, "name_te": p.name_te, "whatsapp": p.whatsapp, "phone": p.phone}}
            for i, p in db.execute(query.order_by(ShopItem.id).limit(300))]
    rows.sort(key=lambda r: (r["per"], r["state"] in ("ask", "out"), r["per_paise"], r["name"]))
    return {"items": rows, "fresh_hours": FRESH_HOURS}


class ReserveIn(BaseModel):
    item_id: int
    count: int = Field(ge=1, le=10)
    paise: int = Field(ge=1)  # the pack price the resident saw
    name: str = Field(min_length=2, max_length=60)
    phone: str = Field(min_length=10, max_length=20)
    website: str | None = None  # left empty by people

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        return _plain(v)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        digits = re.sub(r"\D", "", v)
        digits = digits[2:] if len(digits) == 12 and digits.startswith("91") else digits.lstrip("0")
        if not re.fullmatch(r"[6-9]\d{9}", digits):
            raise ValueError("Enter a 10-digit mobile number.")
        return digits


@router.post("/places/{slug}/reservations", status_code=201, dependencies=[Depends(limit("shop-reserve", 10, 3600))])
def reserve(slug: str, data: ReserveIn, background: BackgroundTasks, db: Session = Depends(get_db)):
    ref, key = "RS-" + secrets.token_hex(4).upper(), new_key()
    if data.website:
        return {"reference": ref, "key": key, "status": "requested"}
    p = _pilot(slug, db)
    item = db.scalar(select(ShopItem).where(ShopItem.id == data.item_id, ShopItem.place_id == p.id))
    if not item:
        raise HTTPException(404, "The shop no longer lists this item.")
    if not fresh(item):
        raise HTTPException(409, "The shop hasn't confirmed this item today. Please call or message them first.")
    if item.stock == "out":
        raise HTTPException(409, "This item is out of stock.")
    if price_now(item) != data.paise:
        raise HTTPException(409, "The price has just changed. Reload the page to see the new one.")
    phone_hash = lookup_hash(data.phone)
    taken = db.scalar(select(func.count()).select_from(ShopReservation).where(ShopReservation.phone_hash == phone_hash, _open())) or 0
    if taken >= MAX_OPEN_PER_PHONE:
        raise HTTPException(429, f"This number already has {MAX_OPEN_PER_PHONE} open requests. Cancel one or wait for an answer.")
    r = ShopReservation(place_id=p.id, item_id=item.id, item=f"{item.name}, {item.qty} {item.unit}", paise=data.paise, count=data.count,
                        name=data.name, phone_sealed=seal(data.phone), phone_hash=phone_hash, reference=ref, resident_hash=key_hash(key),
                        status="requested", created_at=_now())
    db.add(r)
    db.commit()
    background.add_task(stock_alerts.tell_shop, r.id)
    return {**reservation_out(r), "key": key}


class KeyIn(BaseModel):
    key: str = Field(min_length=10, max_length=80)


def _mine(ref: str, key: str, db: Session) -> ShopReservation:
    r = db.scalar(select(ShopReservation).where(ShopReservation.reference == ref.strip().upper()).with_for_update())
    if not r or not secrets.compare_digest(r.resident_hash, key_hash(key.strip())):
        raise HTTPException(404, "Request not found.")
    return r


@router.post("/reservations/{ref}", dependencies=[Depends(limit("shop-reserve-view", 240, 3600))])
def reservation(ref: str, data: KeyIn, db: Session = Depends(get_db)):
    return reservation_out(_mine(ref, data.key, db))


@router.post("/reservations/{ref}/cancel", dependencies=[Depends(limit("shop-reserve-act", 30, 3600))])
def cancel(ref: str, data: KeyIn, background: BackgroundTasks, db: Session = Depends(get_db)):
    r = _mine(ref, data.key, db)
    if status_of(r) not in ("requested", "accepted"):
        raise HTTPException(409, "This request is already closed.")
    r.status = "cancelled"
    db.commit()
    background.add_task(stock_alerts.tell_shop, r.id)
    return reservation_out(r)


# ---------------- the shop ----------------

class ItemIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=80)
    qty: int = Field(strict=True, ge=1, le=100000)
    unit: Literal["g", "kg", "ml", "l", "pc"]
    paise: int = Field(strict=True, ge=50, le=10000000)
    offer_paise: int | None = Field(default=None, strict=True, ge=50)
    offer_until: date | None = None
    stock: Literal["in", "low", "out"] = "in"

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        return _plain(v)

    @model_validator(mode="after")
    def _offer(self):
        if self.offer_paise is None:
            self.offer_until = None
        elif self.offer_paise >= self.paise:
            raise ValueError("The offer price must be below the usual price.")
        elif self.offer_until is None:
            raise ValueError("Give the offer's last day.")
        return self


def _shop(key: str | None, db: Session) -> Place:
    p = _place_for_key(db, key)
    if not p.stock_pilot:
        raise HTTPException(403, "Your shop isn't in the stock pilot yet. Ask the editors to switch it on.")
    return p


def _owner_view(p: Place, db: Session) -> dict:
    items = db.scalars(select(ShopItem).where(ShopItem.place_id == p.id).order_by(ShopItem.name, ShopItem.id)).all()
    asks = db.scalars(select(ShopReservation).where(ShopReservation.place_id == p.id)
                      .order_by(ShopReservation.created_at.desc()).limit(50)).all()
    now = services.local_now()
    return {"pilot": True, "fresh_hours": FRESH_HOURS, "answer_hours": ANSWER_HOURS,
            "items": [{**item_out(i), "review_today": i.confirmed_at.astimezone(now.tzinfo).date() < now.date(),
                       "usual_paise": i.paise, "offer_paise": i.offer_paise, "offer_until": i.offer_until, "stock": i.stock}
                      for i in items],
            "reservations": [{**reservation_out(r), "id": r.id, "name": r.name,
                              # the number is only needed while the request is open
                              "phone": unseal(r.phone_sealed) if status_of(r) in ("requested", "accepted") else None} for r in asks]}


owner_limit = Depends(limit("owner-stock", 300, 3600))


@router.get("/owner/stock", dependencies=[owner_limit])
def owner_stock(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _place_for_key(db, x_owner_key)
    return _owner_view(p, db) if p.stock_pilot else {"pilot": False}


@router.post("/owner/stock/items", status_code=201, dependencies=[owner_limit])
def add_item(data: ItemIn, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _shop(x_owner_key, db)
    if (db.scalar(select(func.count()).select_from(ShopItem).where(ShopItem.place_id == p.id)) or 0) >= MAX_ITEMS:
        raise HTTPException(409, f"You can list up to {MAX_ITEMS} items. Remove one first.")
    db.add(ShopItem(place_id=p.id, confirmed_at=_now(), **data.model_dump()))
    db.commit()
    return _owner_view(p, db)


def _item(iid: int, p: Place, db: Session) -> ShopItem:
    item = db.scalar(select(ShopItem).where(ShopItem.id == iid, ShopItem.place_id == p.id))
    if not item:
        raise HTTPException(404, "Item not found.")
    return item


@router.put("/owner/stock/items/{iid}", dependencies=[owner_limit])
def edit_item(iid: int, data: ItemIn, background: BackgroundTasks, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _shop(x_owner_key, db)
    item = _item(iid, p, db)
    for field, value in data.model_dump().items():
        setattr(item, field, value)
    item.confirmed_at = _now()
    db.commit()
    if item.stock != "out":
        background.add_task(stock_alerts.tell_price, item.id, price_now(item))
    return _owner_view(p, db)


@router.delete("/owner/stock/items/{iid}", dependencies=[owner_limit])
def remove_item(iid: int, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _shop(x_owner_key, db)
    db.delete(_item(iid, p, db))
    db.commit()
    return _owner_view(p, db)


class ConfirmIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=MAX_ITEMS)  # the items the owner was looking at


@router.post("/owner/stock/confirm", dependencies=[owner_limit])
def confirm_items(data: ConfirmIn, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    """"Still right": the listed prices and stock hold for another FRESH_HOURS."""
    p = _shop(x_owner_key, db)
    for item in db.scalars(select(ShopItem).where(ShopItem.place_id == p.id, ShopItem.id.in_(data.ids))):
        item.confirmed_at = _now()
    db.commit()
    return _owner_view(p, db)


class AnswerIn(BaseModel):
    note: str | None = Field(default=None, max_length=200)
    hold_hours: Literal[2, 6, 24, 48] = 6

    @field_validator("note")
    @classmethod
    def _note(cls, v):
        return _plain(v) or None if v else None


@router.post("/owner/stock/reservations/{rid}/{action}", dependencies=[owner_limit])
def answer(rid: int, action: Literal["accept", "decline", "collected"], data: AnswerIn,
           background: BackgroundTasks, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _shop(x_owner_key, db)
    # Locked, so "accept" and the resident's "cancel" can't both win.
    r = db.scalar(select(ShopReservation).where(ShopReservation.id == rid, ShopReservation.place_id == p.id).with_for_update())
    if not r:
        raise HTTPException(404, "Request not found.")
    if status_of(r) not in {"accept": ("requested",), "decline": ("requested", "accepted"), "collected": ("accepted",)}[action]:
        raise HTTPException(409, f"This request is {status_of(r)}; it can't be changed that way.")
    r.status = {"accept": "accepted", "decline": "declined", "collected": "collected"}[action]
    if action == "accept":
        r.hold_until = _now() + timedelta(hours=data.hold_hours)
    if data.note is not None:
        r.shop_note = data.note
    db.commit()
    background.add_task(stock_alerts.tell_resident, r.id)
    return _owner_view(p, db)


# ---------------- editors ----------------

@router.get("/admin/stock-pilot", dependencies=[editor])
def pilot_shops(db: Session = Depends(get_db)):
    counts = dict(db.execute(select(ShopItem.place_id, func.count()).group_by(ShopItem.place_id)).all())
    latest = dict(db.execute(select(ShopItem.place_id, func.max(ShopItem.confirmed_at)).group_by(ShopItem.place_id)).all())
    rows = db.scalars(select(Place).where(Place.stock_pilot.is_(True)).order_by(Place.name_en)).all()
    return [{"slug": p.slug, "name_en": p.name_en, "items": counts.get(p.id, 0), "confirmed_at": latest.get(p.id),
             "has_link": bool(p.owner_key_hash)} for p in rows]


@router.post("/admin/places/{slug}/stock-pilot/{value}", dependencies=[editor])
def set_pilot(slug: str, value: bool, db: Session = Depends(get_db)):
    """Switch a shop on or off. Off hides its items at once; nothing is deleted."""
    p = db.scalar(select(Place).where(Place.slug == slug))
    if not p:
        raise HTTPException(404, "Listing not found.")
    if value and not p.owner_key_hash:
        raise HTTPException(409, "Make the owner's private link first, after checking who runs the shop.")
    p.stock_pilot = value
    db.commit()
    return {"slug": p.slug, "stock_pilot": p.stock_pilot}
