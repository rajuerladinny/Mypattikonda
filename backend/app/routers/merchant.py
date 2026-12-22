"""M11: tools on the shop owner's private page. Taking enquiries, and message drafts to share.

Everything here is about the one shop the private key opens (see owner.py). The drafts are put together by fixed rules
from what is already published about that shop: no model writes them, so they can't claim anything the page doesn't.
Nothing is sent or posted from here. The owner reads, edits and shares a draft themselves.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import hours as hrs
from .. import locations
from .. import services as svc
from ..db import get_db
from ..models import Enquiry, Place, ShopItem
from ..ratelimit import limit
from ..stock_alerts import rupees
from .income import _current_offers
from .owner import _place_for_key
from .stock import fresh, price_now

router = APIRouter(prefix="/api", tags=["merchant tools"], dependencies=[Depends(limit("owner-tools", 240, 3600))])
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
            "enquiries": {"can": svc.may_take_enquiries(p), "always": svc.always_takes_enquiries(p), "on": svc.takes_enquiries(p)},
            "drafts": drafts(db, p) if live else []}


class Switch(BaseModel):
    on: bool


@router.put("/owner/enquiries")
def switch_enquiries(data: Switch, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    """The owner chooses whether customers can send enquiries from the shop's page. Works at once."""
    p = _place_for_key(db, x_owner_key)
    if not svc.may_take_enquiries(p) or svc.always_takes_enquiries(p):
        raise HTTPException(422, "This kind of listing doesn't have that switch.")
    p.enquiries_on = data.on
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
