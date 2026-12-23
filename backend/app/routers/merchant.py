"""M11: tools on the shop owner's private page. Taking enquiries, message drafts to share, their plan, and what they would pay.

Everything here is about the one shop the private key opens (see owner.py). The drafts are put together by fixed rules
from what is already published about that shop: no model writes them, so they can't claim anything the page doesn't.
Nothing is sent or posted from here. The owner reads, edits and shares a draft themselves.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import hours as hrs
from .. import locations
from .. import services as svc
from ..db import get_db
from ..auth import require_editor
from ..models import TRIAL_PRICES, Enquiry, Place, ShopItem, ShopPlan, ShopPlanAsk, ShopPriceAnswer
from ..ratelimit import limit
from ..stock_alerts import rupees
from .growth import active_plan, clear_ask, plan_info
from .income import _current_offers, prices
from .owner import _place_for_key
from .stock import fresh, price_now

router = APIRouter(prefix="/api", tags=["merchant tools"], dependencies=[Depends(limit("owner-tools", 240, 3600))])
admin = APIRouter(prefix="/api", tags=["merchant tools"], dependencies=[Depends(require_editor)])
MAX_ITEMS = 5  # in a "today's prices" draft


def _day(d, lang: str) -> str:
    months = {"te": ("జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జూలై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"),
              "kn": ("ಜನವರಿ", "ಫೆಬ್ರವರಿ", "ಮಾರ್ಚ್", "ಏಪ್ರಿಲ್", "ಮೇ", "ಜೂನ್", "ಜುಲೈ", "ಆಗಸ್ಟ್", "ಸೆಪ್ಟೆಂಬರ್", "ಅಕ್ಟೋಬರ್", "ನವೆಂಬರ್", "ಡಿಸೆಂಬರ್")}
    return f"{d.day} {months[lang][d.month - 1]}" if lang in months else f"{d.day} {d:%B}"


WORDS = {
    "en": {"at": "{name} is on Mana Ooru.", "where": "Where", "hours": "Hours", "phone": "Phone", "see": "See our page",
           "offer": "Offer at {name}", "until": "Until {day}", "prices": "Prices at {name}, {day}",
           "ask": "Prices can change; please check with us before you come."},
    "te": {"at": "{name} మన ఊరులో ఉంది.", "where": "ఎక్కడ", "hours": "సమయాలు", "phone": "ఫోన్", "see": "మా పేజీ చూడండి",
           "offer": "{name}లో ఆఫర్", "until": "{day} వరకు", "prices": "{name}లో ధరలు, {day}",
           "ask": "ధరలు మారవచ్చు; వచ్చే ముందు మమ్మల్ని అడగండి."},
    "kn": {"at": "{name} ನಮ್ಮ ಊರಿನಲ್ಲಿದೆ.", "where": "ಎಲ್ಲಿ", "hours": "ಸಮಯ", "phone": "ಫೋನ್", "see": "ನಮ್ಮ ಪುಟ ನೋಡಿ",
           "offer": "{name}ನಲ್ಲಿ ಆಫರ್", "until": "{day} ರವರೆಗೆ", "prices": "{name}ನಲ್ಲಿ ಬೆಲೆಗಳು, {day}",
           "ask": "ಬೆಲೆ ಬದಲಾಗಬಹುದು; ಬರುವ ಮೊದಲು ನಮ್ಮನ್ನು ಕೇಳಿ."},
}


def drafts(db: Session, p: Place) -> list[dict]:
    """One draft to introduce the shop, one for each offer running now, and one with today's confirmed prices."""
    second = locations.here().second_lang
    langs = ["en"] + ([second] if second in WORDS and second != "en" else [])
    url = locations.link(svc.place_path(p) + "?from=message")
    today = svc.local_today()
    offers = db.scalars(_current_offers(db).where(Place.id == p.id)).all()
    items = [i for i in db.scalars(select(ShopItem).where(ShopItem.place_id == p.id).order_by(ShopItem.name, ShopItem.id)).all()
             if i.stock != "out" and fresh(i)][:MAX_ITEMS] if p.stock_pilot else []
    rows = p.hours or hrs.display_rows(p.opening_hours or [])

    def build(lines) -> dict:
        out = {}
        for lang in langs:
            w = WORDS[lang]
            name = (p.name_te or p.name_en) if lang != "en" else p.name_en
            out[lang] = "\n".join(x for x in [*lines(lang, w, name), f"{w['see']}: {url}"] if x)
        return out

    def intro(lang, w, name):
        yield w["at"].format(name=name)
        if lang == "en" and p.summary:
            yield p.summary.strip()
        if p.landmark:
            yield f"{w['where']}: {p.landmark}"
        if rows:
            yield f"{w['hours']}: " + "; ".join(" ".join(x for x in (r.get("label"), r.get("value")) if x) for r in rows)
        if p.phone:
            yield f"{w['phone']}: {p.phone}"

    out = [{"kind": "intro", "title": None, "text": build(intro)}]
    for o in offers:
        def offer(lang, w, name, o=o):
            yield w["offer"].format(name=name)
            yield (o.title_te or o.title) if lang != "en" else o.title
            if o.details:
                yield o.details.strip()
            yield w["until"].format(day=_day(o.ends_on, lang))
        out.append({"kind": "offer", "title": o.title, "text": build(offer)})
    if items:
        def price_list(lang, w, name):
            yield w["prices"].format(name=name, day=_day(today, lang))
            for i in items:
                yield f"• {i.name}, {i.qty} {i.unit}: {rupees(price_now(i))}"
            yield w["ask"]
        out.append({"kind": "prices", "title": None, "text": build(price_list)})
    return out


@router.get("/owner/tools")
def owner_tools(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    """What the owner page needs besides the shop's own details."""
    p = _place_for_key(db, x_owner_key)
    live = p.status == "published"
    return {"published": live, "path": svc.place_path(p), "second_lang": locations.here().second_lang,
            "alerts": p.stock_pilot or svc.takes_enquiries(p),
            "enquiries": {"can": svc.may_take_enquiries(p), "always": svc.always_takes_enquiries(p), "on": svc.takes_enquiries(p),
                          "asked": p.enquiries_asked_on is not None},
            "drafts": drafts(db, p) if live else []}


class Switch(BaseModel):
    on: bool


@router.put("/owner/enquiries")
def switch_enquiries(data: Switch, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    """The owner chooses whether customers can send enquiries from the shop's page. Works at once."""
    p = _place_for_key(db, x_owner_key)
    if not svc.may_take_enquiries(p) or svc.always_takes_enquiries(p):
        raise HTTPException(422, "This kind of listing doesn't have that switch.")
    p.enquiries_on, p.enquiries_asked_on = data.on, svc.local_today()
    db.commit()
    return {"on": svc.takes_enquiries(p)}


def _enquiry(db: Session, key: str | None, eid: int) -> Enquiry:
    p = _place_for_key(db, key)
    e = db.scalar(select(Enquiry).where(Enquiry.id == eid, Enquiry.place_id == p.id))  # never another shop's
    if not e:
        raise HTTPException(404, "Enquiry not found.")
    return e


@router.post("/owner/enquiries/{eid}/{state}", status_code=204)
def mark_enquiry(eid: int, state: Literal["answered", "open"], x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    _enquiry(db, x_owner_key, eid).status = "closed" if state == "answered" else "seen"
    db.commit()


@router.delete("/owner/enquiries/{eid}", status_code=204)
def delete_enquiry(eid: int, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    """Removes the customer's name, number and message for good."""
    db.delete(_enquiry(db, x_owner_key, eid))
    db.commit()


# ---------- the shop's plan: the owner asks, an editor calls and does it ----------

def _plan_view(db: Session, p: Place) -> dict:
    ask = db.scalar(select(ShopPlanAsk).where(ShopPlanAsk.place_id == p.id))
    answer = db.scalar(select(ShopPriceAnswer.rupees).where(ShopPriceAnswer.place_id == p.id))
    now = prices(db)
    # A plan paid ahead starts after the current one: the last day covers all of them.
    until = db.scalar(select(func.max(ShopPlan.ends_on)).where(ShopPlan.place_id == p.id, ShopPlan.status == "published",
                                                               ShopPlan.ends_on >= svc.local_today()))
    return {"plan": plan_info(db, p.id), "paid_until": until,
            "ask": {"want": ask.want, "months": ask.months, "asked_at": ask.asked_at} if ask else None,
            "prices": {"plus": now["plan_plus"], "premium": now["plan_premium"]}, "trial": list(TRIAL_PRICES), "answer": answer}


@router.get("/owner/plan")
def owner_plan(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    return _plan_view(db, _place_for_key(db, x_owner_key))


class PlanAsk(BaseModel):
    want: Literal["plus", "premium", "stop"]
    months: int = Field(default=1, ge=1, le=12)


@router.put("/owner/plan/ask")
def ask_plan(data: PlanAsk, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    """Nothing starts, stops or is charged here. A new request replaces the last one."""
    p = _place_for_key(db, x_owner_key)
    if data.want == "stop" and not active_plan(db, p.id):
        raise HTTPException(422, "Your shop has no plan to stop.")
    ask = db.scalar(select(ShopPlanAsk).where(ShopPlanAsk.place_id == p.id)) or ShopPlanAsk(place_id=p.id)
    ask.want, ask.months, ask.asked_at = data.want, 1 if data.want == "stop" else data.months, datetime.now(timezone.utc)
    db.add(ask)
    db.commit()
    return _plan_view(db, p)


@router.delete("/owner/plan/ask")
def withdraw_plan_ask(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _place_for_key(db, x_owner_key)
    clear_ask(db, p.id)
    db.commit()
    return _plan_view(db, p)


class PriceAnswer(BaseModel):
    rupees: Literal[0, 199, 499, 999]


@router.put("/owner/price-answer")
def answer_price(data: PriceAnswer, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _place_for_key(db, x_owner_key)
    row = db.scalar(select(ShopPriceAnswer).where(ShopPriceAnswer.place_id == p.id)) or ShopPriceAnswer(place_id=p.id)
    row.rupees, row.answered_on = data.rupees, svc.local_today()
    db.add(row)
    db.commit()
    return _plan_view(db, p)


# ---------- editors ----------

ENOUGH_ANSWERS = 10  # fewer than this can't decide a price


@admin.get("/admin/plan-asks")
def plan_asks(db: Session = Depends(get_db)):
    rows = db.scalars(select(ShopPlanAsk).order_by(ShopPlanAsk.asked_at)).all()
    return [{"id": a.id, "want": a.want, "months": a.months, "asked_at": a.asked_at,
             "place": {"slug": a.place.slug, "name_en": a.place.name_en, "phone": a.place.phone}} for a in rows]


@admin.delete("/admin/plan-asks/{aid}", status_code=204)
def close_plan_ask(aid: int, db: Session = Depends(get_db)):
    ask = db.get(ShopPlanAsk, aid)
    if not ask:
        raise HTTPException(404, "Not found.")
    db.delete(ask)
    db.commit()


@admin.get("/admin/price-trial")
def price_trial(db: Session = Depends(get_db)):
    """How many shops chose each price. Totals only: not which shop said what. Sample listings don't count."""
    real = (Place.is_fictional.is_(False), Place.status != "archived")
    got = dict(db.execute(select(ShopPriceAnswer.rupees, func.count()).join(Place, Place.id == ShopPriceAnswer.place_id).where(*real)
                          .group_by(ShopPriceAnswer.rupees)).all())
    owners = db.scalar(select(func.count()).select_from(Place).where(Place.owner_key_hash.is_not(None), *real)) or 0
    total = sum(got.values())
    return {"owners": owners, "answers": total, "enough": total >= ENOUGH_ANSWERS, "needed": ENOUGH_ANSWERS,
            "tiers": [{"rupees": r, "shops": got.get(r, 0)} for r in TRIAL_PRICES]}
