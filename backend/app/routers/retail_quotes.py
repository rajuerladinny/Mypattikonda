"""Retail shelf prices only. The agricultural market feed uses different units."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import area_places, locations, services
from ..auth import require_editor
from ..db import get_db
from ..models import AreaPlace, RetailQuote

router = APIRouter(prefix="/api", tags=["retail prices"])
Product = Literal["tomato", "onion", "potato", "carrot", "rice-sona", "toor-dal", "sugar", "atta"]


class QuoteKey(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ref_id: str = Field(min_length=1, max_length=64)
    product: Product


class ShelfPrice(QuoteKey):
    paise: int = Field(strict=True, ge=1, le=10000000)
    grams: int = Field(strict=True, ge=10, le=50000)


def shops():
    if locations.here().slug != "bengaluru":
        raise HTTPException(404)
    return select(AreaPlace).where(
        AreaPlace.area == "kodigehalli", AreaPlace.active.is_(True), AreaPlace.gone_on.is_(None),
        AreaPlace.category.in_(("kirana", "fruit-veg-flowers")),
    )


@router.get("/retail-prices")
def list_prices(db: Session = Depends(get_db)):
    today = services.local_today()
    query = shops().add_columns(RetailQuote).join(RetailQuote, RetailQuote.area_place_id == AreaPlace.id).where(
        RetailQuote.checked_on == today)
    return {"day": today, "quotes": [
        {"ref_id": shop.ref_id, "product": q.product, "paise": q.paise, "grams": q.grams}
        for shop, q in db.execute(query) if area_places.shown(shop)
    ]}


def find_shop(data: QuoteKey, db: Session) -> AreaPlace:
    shop = db.scalar(shops().where(AreaPlace.ref_id == data.ref_id))
    if not shop or not area_places.shown(shop):
        raise HTTPException(404, "Shop is not currently listed.")
    return shop


@router.post("/admin/retail-prices", dependencies=[Depends(require_editor)])
def publish(data: ShelfPrice, db: Session = Depends(get_db)):
    shop = find_shop(data, db)
    values = dict(grams=data.grams, paise=data.paise, checked_on=services.local_today())
    stmt = insert(RetailQuote).values(location_id=locations.here().id, area_place_id=shop.id,
                                      product=data.product, **values)
    db.execute(stmt.on_conflict_do_update(constraint="uq_retail_quote", set_=values))
    db.commit()
    return {"ok": True}


@router.post("/admin/retail-prices/remove", dependencies=[Depends(require_editor)])
def withdraw(data: QuoteKey, db: Session = Depends(get_db)):
    shop = find_shop(data, db)
    row = db.scalar(select(RetailQuote).where(RetailQuote.area_place_id == shop.id, RetailQuote.product == data.product))
    if row:
        db.delete(row)
        db.commit()
    return {"ok": True}
