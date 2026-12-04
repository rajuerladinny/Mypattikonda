"""This week's mandi prices against last week's, for every crop, worked out from the saved prices.

Nothing is estimated: a crop shows only when it has prices this week, and a change only when both weeks
have at least two market days. Weeks are the last 7 days up to today and the 7 days before them.
"""

from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import mandi
from .models import MarketPrice
from .price_alerts import display, price_value

MIN_DAYS = 2


def _shown(paise_per_kg: float, unit: str) -> float:
    """Rupees per kg, or rupees per quintal (paise per kg = rupees per quintal)."""
    return round(paise_per_kg / 100, 2) if unit == "kg" else round(paise_per_kg)


def week(db: Session, market: str, today: date) -> list[dict]:
    start, prev_start = today - timedelta(days=6), today - timedelta(days=13)
    rows = db.scalars(select(MarketPrice).where(MarketPrice.market == market, MarketPrice.price_date >= prev_start,
                                                MarketPrice.price_date <= today).order_by(MarketPrice.price_date)).all()
    by: dict[str, list[MarketPrice]] = {}
    for r in rows:
        by.setdefault(r.commodity, []).append(r)
    out = []
    for slug, (en, te, unit, _) in mandi.COMMODITIES.items():
        rs = by.get(slug, [])
        this = [r for r in rs if r.price_date >= start]
        last = [r for r in rs if r.price_date < start]
        if not this:
            continue
        this_avg = sum(price_value(r) for r in this) / len(this)
        last_avg = sum(price_value(r) for r in last) / len(last) if last else None
        change = (round((this_avg - last_avg) / last_avg * 100) if last_avg and len(this) >= MIN_DAYS and len(last) >= MIN_DAYS
                  else None)
        hi = max(this, key=lambda r: (r.max_paise, r.price_date))
        lo = min(this, key=lambda r: (r.min_paise, r.price_date))
        out.append({
            "slug": slug, "name_en": en, "name_te": te, "unit": unit,
            "average": _shown(this_avg, unit), "last_average": _shown(last_avg, unit) if last_avg else None,
            "change_pct": change, "days": len(this), "last_days": len(last),
            "high": {"price": _shown(hi.max_paise, unit), "date": hi.price_date.isoformat()},
            "low": {"price": _shown(lo.min_paise, unit), "date": lo.price_date.isoformat()},
            "latest": {"price": _shown(price_value(this[-1]), unit), "date": this[-1].price_date.isoformat()},
        })
    return out


def summary_lines(items: list[dict], limit: int = 3) -> dict[str, str]:
    """"Tomato ₹17/kg ▲12% · Onion ₹22/kg ▼5%", the biggest moves first, in English, Telugu and Kannada."""
    moved = sorted((x for x in items if x["change_pct"] is not None), key=lambda x: -abs(x["change_pct"]))[:limit]
    parts = {"en": [], "te": [], "kn": []}
    for x in moved:
        paise = round(x["average"] * 100) if x["unit"] == "kg" else round(x["average"])
        en, te = display(paise, x["slug"])
        arrow = "▲" if x["change_pct"] > 0 else "▼" if x["change_pct"] < 0 else "="
        pct = f"{arrow}{abs(x['change_pct'])}%" if x["change_pct"] else "="
        parts["en"].append(f"{x['name_en']} {en} {pct}")
        parts["te"].append(f"{x['name_te']} {te} {pct}")
        parts["kn"].append(f"{x['name_en']} {en} {pct}")
    return {k: " · ".join(v) for k, v in parts.items()}
