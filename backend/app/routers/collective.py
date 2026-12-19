"""Non-binding weekly interest. A resident sees their own kilograms and society totals."""
from datetime import date, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import locations, services
from ..db import get_db
from ..models import PoolInterest, PoolQuote, SocietyMember
from ..ratelimit import limit
from .retail_quotes import Product
from .society_space import _who

router = APIRouter(prefix="/api/society/space/pool", tags=["society-space"])


def access(response: Response, x_member_key: str = Header(default="", max_length=100),
           x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    if locations.here().slug != "bengaluru":
        raise HTTPException(404)
    society, member = _who(db, x_member_key, x_society_key)
    today = services.local_today()
    return society, member, today - timedelta(days=today.weekday())


class Choice(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product: Product
    week: date


class Interest(Choice):
    kg: int = Field(strict=True, ge=0, le=25)


class Terms(BaseModel):
    model_config = ConfigDict(extra="forbid")
    minimum_kg: int = Field(strict=True, ge=1, le=10000)
    paise_per_kg: int = Field(strict=True, ge=1, le=1000000)


class Quote(Choice):
    terms: Terms | None


@router.get("")
def totals(auth=Depends(access), db: Session = Depends(get_db)):
    society, me, week = auth
    town = locations.here().id
    active = (select(PoolInterest.product, func.sum(PoolInterest.kg), func.count(PoolInterest.id))
              .join(SocietyMember, SocietyMember.id == PoolInterest.member_id)
              .where(PoolInterest.week == week, PoolInterest.location_id == town,
                     SocietyMember.society_id == society.id, SocietyMember.status == "approved")
              .group_by(PoolInterest.product))
    mine = dict(db.execute(select(PoolInterest.product, PoolInterest.kg).where(
        PoolInterest.member_id == me.id, PoolInterest.location_id == town, PoolInterest.week == week)).all()) if me else {}
    quotes = db.scalars(select(PoolQuote).where(PoolQuote.society_id == society.id,
                        PoolQuote.week == week, PoolQuote.location_id == town))
    return {"week": week, "through": week + timedelta(days=6), "mine": mine,
            "totals": {p: {"kg": kg, "members": count} for p, kg, count in db.execute(active)},
            "quotes": {q.product: {"minimum_kg": q.minimum_kg, "paise_per_kg": q.paise_per_kg} for q in quotes}}


def write(db, model, constraint, choice, week, owner, values):
    if choice.week != week:
        raise HTTPException(409, "Week changed. Refresh to continue.")
    fields = dict(location_id=locations.here().id, product=choice.product, week=week, **owner)
    if values is None:
        db.execute(delete(model).filter_by(**fields))
    else:
        stmt = insert(model).values(**fields, **values)
        db.execute(stmt.on_conflict_do_update(constraint=constraint, set_=values))
    db.commit()
    return {"ok": True}


@router.post("/interest", dependencies=[Depends(limit("pool-interest", 60, 3600))])
def interest(data: Interest, auth=Depends(access), db: Session = Depends(get_db)):
    _, me, week = auth
    if not me:
        raise HTTPException(403, "A member link is required.")
    return write(db, PoolInterest, "uq_pool_interest", data, week, {"member_id": me.id},
                 {"kg": data.kg} if data.kg else None)


@router.post("/quote", dependencies=[Depends(limit("pool-quote", 60, 3600))])
def quote(data: Quote, auth=Depends(access), db: Session = Depends(get_db)):
    society, me, week = auth
    if me:
        raise HTTPException(403, "An association link is required.")
    return write(db, PoolQuote, "uq_pool_quote", data, week, {"society_id": society.id},
                 data.terms.model_dump() if data.terms else None)
