"""Mandi (wholesale market) prices: crops, units and importing from Agmarknet.

Two ways in, both optional to manual entry:
- CSV upload: an editor downloads a price report from the Agmarknet portal (or the data.gov.in
  dataset) and uploads it in the admin; rows for our market are picked out.
- API fetch: with DATA_GOV_API_KEY set, prices are fetched from data.gov.in every six hours (data_gov.py).

Agmarknet quotes rupees per quintal (100 kg). Prices are stored per kg; tomato and onion are shown per
kg, field crops per quintal, as farmers quote them.
"""

from __future__ import annotations

import csv
import io
import logging
import re
from collections import defaultdict
from datetime import date, datetime

import httpx
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import data_gov
from .config import get_settings
from .models import MarketPrice

log = logging.getLogger("pattikonda.mandi")

# slug: (English, Telugu, display unit, keywords matched against Agmarknet commodity names)
COMMODITIES: dict[str, tuple[str, str, str, tuple[str, ...]]] = {
    "tomato": ("Tomato", "టమాటా", "kg", ("tomato",)),
    "onion": ("Onion", "ఉల్లిపాయ", "kg", ("onion",)),
    "groundnut": ("Groundnut", "వేరుశనగ", "quintal", ("groundnut",)),
    "cotton": ("Cotton", "పత్తి", "quintal", ("cotton",)),
    "redgram": ("Red gram (tur)", "కంది", "quintal", ("arhar", "red gram", "tur")),
    "bengalgram": ("Bengal gram", "శనగ", "quintal", ("bengal gram", "gram(whole)", "chana")),
    "chillies": ("Dry chillies", "ఎండు మిర్చి", "quintal", ("dry chillies", "chilli")),
    "jowar": ("Jowar", "జొన్న", "quintal", ("jowar",)),
    "maize": ("Maize", "మొక్కజొన్న", "quintal", ("maize",)),
    "paddy": ("Paddy", "వరి", "quintal", ("paddy",)),
    "sunflower": ("Sunflower", "పొద్దుతిరుగుడు", "quintal", ("sunflower",)),
    "castor": ("Castor seed", "ఆముదం", "quintal", ("castor",)),
}


# Agmarknet goods whose names contain one of our crops but sell at a different price: Green Chilli, Onion Green,
# Arhar Dal, Cotton Seed, Groundnut (Split), Turmeric ("tur"), oils and so on.
OTHER_GOODS = re.compile(r"\bgreen\b|\bdal\b|\bsplit\b|\boil\b|\bcake\b|\bcotton seed\b|\bturmeric\b|\bturnip\b|\bcapsicum\b")


def commodity_slug(name: str) -> str | None:
    n = (name or "").lower()
    if OTHER_GOODS.search(n):
        return None
    for slug, (_, _, _, keys) in COMMODITIES.items():
        if any(re.search(rf"\b{re.escape(k)}", n) for k in keys):
            return slug
    return None


def _norm(h: str) -> str:
    return re.sub(r"[^a-z]", "", (h or "").lower().replace("_x0020_", ""))


def _field(row: dict, *wanted: str) -> str | None:
    """Find a column whose normalised name contains all the wanted fragments."""
    for k, v in row.items():
        nk = _norm(k)
        if all(w in nk for w in wanted):
            return (v or "").strip() if isinstance(v, str) else (str(v) if v is not None else None)
    return None


def _date(text: str | None) -> date | None:
    t = (text or "").strip()
    for fmt in ("%d/%m/%Y", "%d-%m-%Y", "%Y-%m-%d", "%d-%b-%Y", "%d %b %Y", "%d-%b-%y"):
        try:
            return datetime.strptime(t, fmt).date()
        except ValueError:
            continue
    return None


def _num(text: str | None) -> float | None:
    try:
        return float(re.sub(r"[^\d.]", "", text or "")) if text and re.search(r"\d", text) else None
    except ValueError:
        return None


# Markets we show: stored name -> (English, the local language). Kurnool district's markets in Telugu;
# Hyderabad's Bowenpally vegetable market in Telugu; Bengaluru's (Agmarknet calls the city's market and district "Bangalore") in Kannada.
MARKETS: dict[str, tuple[str, str]] = {
    "Pattikonda": ("Pattikonda", "పత్తికొండ"),
    "Adoni": ("Adoni", "ఆదోని"),
    "Kurnool": ("Kurnool", "కర్నూలు"),
    "Guntakal": ("Guntakal", "గుంతకల్లు"),
    "Gooty": ("Gooty", "గుత్తి"),
    "Anantapur": ("Anantapur", "అనంతపురం"),
    "Bangalore": ("Bengaluru", "ಬೆಂಗಳೂರು"),
    "Bowenpally": ("Bowenpally", "బోయిన్‌పల్లి"),
    "Vijayawada": ("Vijayawada", "విజయవాడ"),
    "Visakhapatnam": ("Visakhapatnam", "విశాఖపట్నం"),
}


OPENING_DAYS = 30


def opening_crop(latest: dict[str, date], today: date) -> str | None:
    """The crop a market's price page opens on, from each crop's newest price date: tomato while its price is
    recent, else the crop with the newest price. None when the market has no price at all."""
    if not latest:
        return None
    if "tomato" in latest and (today - latest["tomato"]).days <= OPENING_DAYS:
        return "tomato"
    order = list(COMMODITIES)
    return min(latest, key=lambda c: (-latest[c].toordinal(), order.index(c)))


def newest_dates(db: Session, market: str, today: date) -> dict[str, date]:
    """Each known crop's newest price date at a market."""
    rows = db.execute(select(MarketPrice.commodity, func.max(MarketPrice.price_date))
                      .where(MarketPrice.market == market, MarketPrice.price_date <= today)
                      .group_by(MarketPrice.commodity)).all()
    return {c: d for c, d in rows if c in COMMODITIES}


def market_name(raw: str) -> str | None:
    """Agmarknet market name ("Adoni", "Kurnool (Uzhavar Sandhai)") -> one of MARKETS, or None."""
    low = (raw or "").lower()
    return next((m for m in MARKETS if m.lower() in low), None)


def normalise_all(records: list[dict]) -> tuple[list[dict], int]:
    """Rows for every market we show, each tagged with "market". Returns (rows, skipped)."""
    by_market: dict[str, list[dict]] = defaultdict(list)
    for r in records:
        m = market_name(_field(r, "market") or "")
        if m:
            by_market[m].append(r)
    rows, skipped = [], 0
    for m, recs in by_market.items():
        got, sk = normalise(recs, m)
        rows += [{**g, "market": m} for g in got]
        skipped += sk
    return rows, skipped


def normalise(records: list[dict], market: str) -> tuple[list[dict], int]:
    """Agmarknet-style rows -> [{commodity, price_date, min, max, modal}] per quintal, for our market.
    Several varieties of one crop on one day are combined (lowest min, highest max, average modal)."""
    groups: dict[tuple[str, date], list[tuple[float, float, float | None]]] = defaultdict(list)
    skipped = 0
    want = market.lower()
    for r in records:
        m = _field(r, "market") or ""
        if want not in m.lower():
            continue
        slug = commodity_slug(_field(r, "commodity") or "")
        d = _date(_field(r, "date"))
        lo, hi, mo = _num(_field(r, "min", "price")), _num(_field(r, "max", "price")), _num(_field(r, "modal"))
        if not (slug and d and lo is not None and hi is not None) or hi < lo or hi == 0:
            skipped += 1
            continue
        groups[(slug, d)].append((lo, hi, mo))
    rows = []
    for (slug, d), vals in groups.items():
        modals = [v[2] for v in vals if v[2] is not None]
        rows.append({"commodity": slug, "price_date": d, "min": min(v[0] for v in vals), "max": max(v[1] for v in vals),
                     "modal": sum(modals) / len(modals) if modals else None})
    return sorted(rows, key=lambda r: (r["commodity"], r["price_date"])), skipped


def parse_csv(data: bytes) -> list[dict]:
    text = data.decode("utf-8-sig", errors="replace")
    sample = text[:2048]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t")
    except csv.Error:
        dialect = csv.excel
    reader = csv.reader(io.StringIO(text), dialect)
    rows = list(reader)
    # Agmarknet reports can have title lines before the header: find the row naming the columns.
    header_i = next((i for i, r in enumerate(rows) if any("modal" in _norm(c) for c in r)), None)
    if header_i is None:
        raise ValueError("Couldn't find the price columns (Min/Max/Modal Price) in this file.")
    header = rows[header_i]
    return [dict(zip(header, r)) for r in rows[header_i + 1:] if any(c.strip() for c in r)]


def save(db: Session, rows: list[dict], source: str, replace: bool = False, market: str = "Pattikonda") -> dict:
    """Store per-quintal rows as per-kg prices. Existing days are kept unless replace=True."""
    added = updated = kept = 0
    saved: list[MarketPrice] = []
    for r in rows:
        mk = r.get("market", market)
        existing = db.scalar(select(MarketPrice).where(MarketPrice.market == mk, MarketPrice.commodity == r["commodity"],
                                                       MarketPrice.price_date == r["price_date"]))
        if existing and not replace:
            kept += 1
            continue
        row = existing or MarketPrice(market=mk, commodity=r["commodity"], price_date=r["price_date"])
        row.min_paise, row.max_paise = round(r["min"]), round(r["max"])  # Rs/quintal == paise/kg
        row.modal_paise = round(r["modal"]) if r["modal"] is not None else None
        if row.modal_paise is not None and not (row.min_paise <= row.modal_paise <= row.max_paise):
            row.modal_paise = None
        row.source = source
        if existing:
            updated += 1
        else:
            db.add(row)
            added += 1
        saved.append(row)
    db.commit()
    from .price_alerts import check_rows
    check_rows(db, saved)
    return {"added": added, "updated": updated, "kept": kept}


def districts() -> list[str]:
    """Agmarknet districts to import: every town's district (Kurnool, Bangalore…), else the setting."""
    from . import locations

    found = sorted({h.mandi_district for h in locations.everywhere() if h.mandi_district})
    return found or [get_settings().mandi_district]


def fetch_api(client: httpx.Client | None = None) -> list[dict]:
    """All markets in each town's district; we keep the ones in MARKETS. One district failing doesn't
    lose the others, but if every one fails the last error is raised."""
    resource = get_settings().data_gov_resource
    found: list[dict] = []
    failed: data_gov.DataGovError | None = None
    worked = False
    for district in districts():
        try:
            found += data_gov.records(resource, client, timeout=15, limit="500", **{"filters[district]": district})
            worked = True
        except data_gov.DataGovError as exc:
            log.warning("mandi prices for %s district: %s", district, exc)
            failed = exc
    if failed and not worked:
        raise failed
    return found


API_SOURCE = "Agmarknet via data.gov.in"


def import_from_api(db: Session, client: httpx.Client | None = None) -> dict:
    got = fetch_api(client)
    rows, skipped = normalise_all(got)
    result = save(db, rows, API_SOURCE, replace=False)
    missing = sorted(set(MARKETS) - {r["market"] for r in rows})
    if missing:  # says why a town has no price: its market isn't in the list, or is spelt another way
        sent = sorted({_field(r, "market") or "" for r in got})
        log.warning("mandi import: %d records; no prices for %s; markets sent: %s", len(got), ", ".join(missing), ", ".join(sent)[:1500])
    return {**result, "skipped": skipped}


async def refresh_loop(every_hours: int = 6) -> None:
    import asyncio

    from .db import SessionLocal

    from .runtime_health import tracked

    while True:
        try:
            def run():
                with SessionLocal() as db:
                    log.info("mandi import: %s", import_from_api(db))
            await asyncio.to_thread(tracked("prices", run))
        except Exception:  # noqa: BLE001
            log.exception("mandi import failed")
        await asyncio.sleep(every_hours * 3600)
