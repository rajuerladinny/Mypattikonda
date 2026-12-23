"""Turning phone alerts for pilot shops on and off: the shop's new requests, one request's answer, one item's price."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from .. import push
from .. import services as svc
from ..db import get_db
from ..models import Place, ShopItem, StockAlert
from ..ratelimit import limit
from ..stock_alerts import tell_alerts_on
from .push import EndpointIn, Keys
from .owner import _place_for_key
from .stock import _mine, _pilot, price_now, status_of

router = APIRouter(prefix="/api", tags=["shop stock alerts"], dependencies=[Depends(limit("stock-alerts", 120, 3600))])
MAX_PHONES_PER_SHOP = 5
MAX_PRICES_PER_PHONE = 5


def _alert_shop(key: str | None, db: Session) -> Place:
    """A shop with something to be told about: reservation requests, or enquiries."""
    p = _place_for_key(db, key)
    if not p.stock_pilot and not svc.takes_enquiries(p):
        raise HTTPException(403, "Switch on enquiries first, or ask the editors to add your shop to the stock pilot.")
    return p


class PhoneIn(EndpointIn):
    keys: Keys
    lang: Literal["en", "te", "kn"] = "en"


class RequestPhoneIn(PhoneIn):
    key: str = Field(min_length=10, max_length=80)


class PricePhoneIn(PhoneIn):
    below_paise: int = Field(strict=True, ge=50, le=10000000)


def _add(db: Session, data: PhoneIn, kind: str, place_id: int, **target) -> StockAlert:
    if not push.allowed_endpoint(data.endpoint):
        raise HTTPException(422, "This browser's push service isn't supported.")
    row = StockAlert(kind=kind, place_id=place_id, endpoint=data.endpoint, p256dh=data.keys.p256dh, auth=data.keys.auth,
                     lang=data.lang, created_at=datetime.now(timezone.utc), **target)
    db.add(row)
    db.commit()
    return row


def _count(db: Session, *where) -> int:
    return db.scalar(select(func.count()).select_from(StockAlert).where(*where)) or 0


def _of_shop(p: Place, endpoint: str):
    return (StockAlert.kind == "shop", StockAlert.place_id == p.id, StockAlert.endpoint == endpoint)


@router.post("/owner/stock/alerts", status_code=204)
def shop_on(data: PhoneIn, later: BackgroundTasks, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _alert_shop(x_owner_key, db)
    # Phones set with an older owner link no longer get anything, so they don't hold a place either.
    db.execute(delete(StockAlert).where(StockAlert.kind == "shop", StockAlert.place_id == p.id,
                                        (StockAlert.endpoint == data.endpoint) | (StockAlert.owner_key_hash != p.owner_key_hash)))
    if _count(db, StockAlert.kind == "shop", StockAlert.place_id == p.id) >= MAX_PHONES_PER_SHOP:
        raise HTTPException(409, f"{MAX_PHONES_PER_SHOP} phones already get this shop's alerts. Turn one off first.")
    _add(db, data, "shop", p.id, owner_key_hash=p.owner_key_hash)
    later.add_task(tell_alerts_on, p.id, data.endpoint)


@router.post("/owner/stock/alerts/status")
def shop_status(data: EndpointIn, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _alert_shop(x_owner_key, db)
    return {"on": _count(db, *_of_shop(p, data.endpoint), StockAlert.owner_key_hash == p.owner_key_hash) > 0}


@router.post("/owner/stock/alerts/off", status_code=204)
def shop_off(data: EndpointIn, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    db.execute(delete(StockAlert).where(*_of_shop(_alert_shop(x_owner_key, db), data.endpoint)))
    db.commit()


@router.post("/reservations/{ref}/alerts", status_code=204)
def answer_on(ref: str, data: RequestPhoneIn, db: Session = Depends(get_db)):
    r = _mine(ref, data.key, db)
    if status_of(r) not in ("requested", "accepted"):
        raise HTTPException(409, "This request is already closed.")
    db.execute(delete(StockAlert).where(StockAlert.kind == "reservation", StockAlert.reservation_id == r.id))  # one phone per request
    _add(db, data, "reservation", r.place_id, reservation_id=r.id)


@router.post("/places/{slug}/items/{iid}/price-alert", status_code=201)
def price_on(slug: str, iid: int, data: PricePhoneIn, db: Session = Depends(get_db)):
    p = _pilot(slug, db)
    item = db.scalar(select(ShopItem).where(ShopItem.id == iid, ShopItem.place_id == p.id))
    if not item:
        raise HTTPException(404, "The shop no longer lists this item.")
    if data.below_paise >= price_now(item):
        raise HTTPException(422, "Choose a price below today's.")
    phone = (StockAlert.kind == "price", StockAlert.endpoint == data.endpoint)
    db.execute(delete(StockAlert).where(*phone, StockAlert.item_id == item.id))
    if _count(db, *phone) >= MAX_PRICES_PER_PHONE:
        raise HTTPException(409, f"You can have up to {MAX_PRICES_PER_PHONE} price alerts. Remove one first.")
    row = _add(db, data, "price", p.id, item_id=item.id, below_paise=data.below_paise)
    return {"id": row.id, "item_id": item.id, "below_paise": row.below_paise}


@router.post("/stock-price-alerts/list")
def my_price_alerts(data: EndpointIn, db: Session = Depends(get_db)):
    rows = db.execute(select(StockAlert, ShopItem, Place).join(ShopItem, ShopItem.id == StockAlert.item_id).join(Place, Place.id == StockAlert.place_id)
                      .where(StockAlert.kind == "price", StockAlert.endpoint == data.endpoint).order_by(StockAlert.id)).all()
    return [{"id": a.id, "item_id": i.id, "below_paise": a.below_paise, "item": f"{i.name}, {i.qty} {i.unit}",
             "shop": {"slug": p.slug, "name_en": p.name_en, "name_te": p.name_te}} for a, i, p in rows]


@router.post("/stock-price-alerts/{aid}/delete", status_code=204)
def price_off(aid: int, data: EndpointIn, db: Session = Depends(get_db)):
    db.execute(delete(StockAlert).where(StockAlert.id == aid, StockAlert.kind == "price", StockAlert.endpoint == data.endpoint))
    db.commit()
