"""Price alerts: "tell me when tomato at Pattikonda goes above ₹20/kg".

Checked whenever prices are saved (typed in, CSV import or the data.gov.in fetch). Only the newest
price for a crop and market counts, it must be from the last two days, and each alert fires at most
once per price day. Thresholds are stored like prices: paise per kg, which for crops priced per
quintal is the same number as rupees per quintal.
"""

from __future__ import annotations

import logging
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import mandi
from . import services as svc
from .models import MarketPrice, PriceAlert

log = logging.getLogger(__name__)
MAX_PER_PHONE = 5


def price_value(p: MarketPrice) -> int:
    """The figure an alert compares: most common price, or the middle of the range."""
    return p.modal_paise if p.modal_paise is not None else (p.min_paise + p.max_paise) // 2


def display(paise_per_kg: int, commodity: str) -> tuple[str, str]:
    """(English, Telugu) for a price in the crop's own unit, e.g. ("₹16/kg", "కిలోకు ₹16")."""
    unit = mandi.COMMODITIES.get(commodity, ("", "", "kg", ()))[2]
    if unit == "quintal":
        v = f"₹{paise_per_kg:,}"
        return f"{v}/quintal", f"క్వింటాలుకు {v}"
    v = f"₹{paise_per_kg / 100:g}"
    return f"{v}/kg", f"కిలోకు {v}"


def matches(alert: PriceAlert, value: int) -> bool:
    return value > alert.threshold_paise if alert.direction == "above" else value < alert.threshold_paise


def check_rows(db: Session, rows: list[MarketPrice]) -> int:
    """Send alerts for newly saved prices. Returns how many were sent. Never raises.

    Markets are shared between towns (Adoni's market serves people in several towns), so this looks at
    every town's subscribers, not only the town of the editor who saved the price."""
    from . import locations

    with locations.all_towns():
        return _check_rows(db, rows)


def _check_rows(db: Session, rows: list[MarketPrice]) -> int:
    from . import push

    sent = 0
    recent = svc.local_today() - timedelta(days=2)
    seen: set[tuple[str, str]] = set()
    try:
        for row in rows:
            key = (row.market, row.commodity)
            if key in seen:
                continue
            seen.add(key)
            newest = db.scalar(select(MarketPrice).where(MarketPrice.market == row.market, MarketPrice.commodity == row.commodity)
                               .order_by(MarketPrice.price_date.desc()).limit(1))
            if newest is None or newest.price_date < recent:
                continue
            value = price_value(newest)
            alerts = db.scalars(select(PriceAlert).where(PriceAlert.market == newest.market, PriceAlert.commodity == newest.commodity,
                                                         (PriceAlert.last_sent_on.is_(None)) | (PriceAlert.last_sent_on != newest.price_date))).all()
            crop_en, crop_te, _, _ = mandi.COMMODITIES.get(newest.commodity, (newest.commodity, None, "kg", ()))
            market_en, market_te = mandi.MARKETS.get(newest.market, (newest.market, newest.market))
            now_en, now_te = display(value, newest.commodity)
            for a in alerts:
                if not a.once_available and not matches(a, value):
                    continue
                th_en, th_te = display(a.threshold_paise, newest.commodity)
                if a.subscription.lang == "te":
                    word = "పైకి" if a.direction == "above" else "కిందికి"
                    title = f"{crop_te or crop_en} ధర {th_te} {word}: {now_te}"
                    body = f"{market_te} మార్కెట్, {newest.price_date.strftime('%d-%m-%Y')}"
                else:
                    word = "above" if a.direction == "above" else "below"
                    title = f"{crop_en} is {word} {th_en}: now {now_en}"
                    body = f"{market_en} market, {newest.price_date.strftime('%-d %b')}"
                if a.once_available:
                    if a.subscription.lang == "te":
                        title = f"{crop_te} ధర అందింది · {now_te}"
                    elif a.subscription.lang == "kn":
                        from .market_page import LOOK
                        title = f"{LOOK[newest.commodity][1]} ಬೆಲೆ ಲಭ್ಯ · {now_en}"
                    else:
                        title = f"{crop_en} price available · {now_en}"
                a.last_sent_on = newest.price_date
                db.commit()
                result = push.send_one(db, a.subscription, title, body,
                                       f"/market-prices?crop={newest.commodity}&market={newest.market}", f"price-{a.id}")
                sent += result == "sent"
                if result == "sent" and a.once_available:
                    db.delete(a)
                    db.commit()
    except Exception:  # noqa: BLE001 - alerts must never break saving prices
        log.exception("price alerts failed")
        db.rollback()
    return sent


def count_for(db: Session, subscription_id: int) -> int:
    return db.scalar(select(func.count()).select_from(PriceAlert).where(PriceAlert.subscription_id == subscription_id)) or 0
