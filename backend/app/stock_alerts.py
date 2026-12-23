"""Sends the phone alerts for pilot shops. The text shows on a locked screen, so it never holds a name or a number."""

from __future__ import annotations

import logging

from sqlalchemy import select

from . import locations, push
from .db import SessionLocal
from .models import Place, ShopItem, ShopReservation, StockAlert

log = logging.getLogger(__name__)


def rupees(paise: int) -> str:
    return f"₹{paise // 100:,}" if paise % 100 == 0 else f"₹{paise / 100:,.2f}"


def _send(db, rows: list[StockAlert], title: dict, body: dict, url: str, tag: str, ttl: int, once: bool = False) -> None:
    if not rows:
        return
    vapid, subject = push._vapid(db), push._subject()
    for row in rows:
        payload = {"title": push.text_for(title, row.lang), "body": push.text_for(body, row.lang),
                   "url": locations.path(url, locations.by_id(row.location_id)), "tag": tag, "icon": push.town_icon(row.location_id)}
        result = push._deliver(row, vapid, subject, payload, ttl)
        if result == "gone" or (once and result == "sent"):
            db.delete(row)
    db.commit()


def _background(job):
    """Runs after the answer has gone out, with its own database session. A failed alert never breaks anything else."""
    def run(row_id: int, *args) -> None:
        with SessionLocal() as db:
            try:
                job(db, row_id, *args)
            except Exception:  # noqa: BLE001
                db.rollback()
                log.exception("stock alert failed")
    return run


def _names(p: Place) -> dict:
    return {"en": p.name_en, "te": p.name_te or p.name_en, "kn": p.name_te or p.name_en}


@_background
def tell_shop(db, rid: int) -> None:
    """A new request, or one the resident cancelled."""
    r = db.get(ShopReservation, rid)
    if not r or r.status not in ("requested", "cancelled"):
        return
    p = db.get(Place, r.place_id)
    if not p.stock_pilot or not p.owner_key_hash:
        return
    rows = db.scalars(select(StockAlert).where(StockAlert.kind == "shop", StockAlert.place_id == p.id,
                                               StockAlert.owner_key_hash == p.owner_key_hash)).all()
    title = ({"en": "New request: please answer", "te": "కొత్త అభ్యర్థన: జవాబు ఇవ్వండి", "kn": "ಹೊಸ ವಿನಂತಿ: ದಯವಿಟ್ಟು ಉತ್ತರಿಸಿ"} if r.status == "requested"
             else {"en": "A request was cancelled", "te": "ఒక అభ్యర్థన రద్దయింది", "kn": "ಒಂದು ವಿನಂತಿ ರದ್ದಾಗಿದೆ"})
    text = f"{r.count} × {r.item} · {rupees(r.paise * r.count)}"
    _send(db, rows, title, {"en": text}, "/owner", f"request-{r.id}", push.MAX_TTL)


@_background
def tell_alerts_on(db, place_id: int, endpoint: str) -> None:
    """Right after an owner turns alerts on: one alert to that phone, so they see that it works."""
    p = db.get(Place, place_id)
    if not p or not p.owner_key_hash:
        return
    rows = db.scalars(select(StockAlert).where(StockAlert.kind == "shop", StockAlert.place_id == p.id, StockAlert.endpoint == endpoint,
                                               StockAlert.owner_key_hash == p.owner_key_hash)).all()
    _send(db, rows, {"en": "Alerts are on", "te": "అలర్ట్‌లు వస్తాయి", "kn": "ಎಚ್ಚರಿಕೆಗಳು ಆನ್ ಆಗಿವೆ"}, _names(p), "/owner", f"alerts-on-{p.id}", 600)


@_background
def tell_enquiry(db, place_id: int) -> None:
    """A customer sent an enquiry. Says only that, and which business it is for."""
    p = db.get(Place, place_id)
    if not p or not p.owner_key_hash:
        return
    rows = db.scalars(select(StockAlert).where(StockAlert.kind == "shop", StockAlert.place_id == p.id,
                                               StockAlert.owner_key_hash == p.owner_key_hash)).all()
    _send(db, rows, {"en": "New enquiry: please answer", "te": "కొత్త ఎంక్వైరీ: జవాబు ఇవ్వండి", "kn": "ಹೊಸ ವಿಚಾರಣೆ: ದಯವಿಟ್ಟು ಉತ್ತರಿಸಿ"},
          _names(p), "/owner", f"enquiry-{p.id}", push.MAX_TTL)


@_background
def tell_resident(db, rid: int) -> None:
    r = db.get(ShopReservation, rid)
    if not r or r.status not in ("accepted", "declined"):
        return
    p = db.get(Place, r.place_id)
    n = _names(p)
    if r.status == "accepted":
        title = {"en": f"{n['en']} is keeping your item", "te": f"{n['te']} మీ వస్తువును పక్కన పెట్టింది", "kn": f"{n['kn']} ನಿಮ್ಮ ವಸ್ತುವನ್ನು ಎತ್ತಿಟ್ಟಿದೆ"}
    else:
        title = {"en": f"{n['en']} can't keep your item", "te": f"{n['te']} మీ వస్తువును ఉంచలేదు", "kn": f"{n['kn']} ನಿಮ್ಮ ವಸ್ತುವನ್ನು ಎತ್ತಿಡಲು ಆಗುವುದಿಲ್ಲ"}
    rows = db.scalars(select(StockAlert).where(StockAlert.kind == "reservation", StockAlert.reservation_id == r.id)).all()
    _send(db, rows, title, {"en": f"{r.count} × {r.item}"}, f"/shops/{p.slug}", f"reservation-{r.id}", push.MAX_TTL)


@_background
def tell_price(db, item_id: int, paise: int) -> None:
    """The item is in stock at `paise`. Each alert goes once and is then deleted."""
    item = db.get(ShopItem, item_id)
    p = db.get(Place, item.place_id) if item else None
    if not p or not p.stock_pilot:
        return
    rows = db.scalars(select(StockAlert).where(StockAlert.kind == "price", StockAlert.item_id == item.id, StockAlert.below_paise >= paise)).all()
    n = _names(p)
    title = {"en": f"{item.name} is now {rupees(paise)}", "te": f"{item.name} ఇప్పుడు {rupees(paise)}", "kn": f"{item.name} ಈಗ {rupees(paise)}"}
    _send(db, rows, title, {k: f"{item.qty} {item.unit} · {n[k]}" for k in n}, f"/shops/{p.slug}", f"item-{item.id}", push.MAX_TTL, once=True)
