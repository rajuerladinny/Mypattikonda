"""Mandi (wholesale market) prices: crops, units and importing from Agmarknet.

Two ways in, both optional to manual entry:
- CSV upload: an editor downloads a price report from the Agmarknet portal (or the data.gov.in
  dataset) and uploads it in the admin; rows for our market are picked out.
- API fetch: with DATA_GOV_API_KEY set, prices are fetched from data.gov.in every six hours (data_gov.py).

Agmarknet quotes rupees per quintal (100 kg). Prices are stored per kg; vegetables are shown per kg, field
crops per quintal, as farmers quote them. The markets, their names and road distances: data/markets.json.
"""

from __future__ import annotations

import csv
import io
import json
import logging
import math
import re
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path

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
    "potato": ("Potato", "బంగాళాదుంప", "kg", ("potato",)),
    "brinjal": ("Brinjal", "వంకాయ", "kg", ("brinjal",)),
    "green-chilli": ("Green chilli", "పచ్చిమిర్చి", "kg", ("green chilli",)),
    "okra": ("Okra (bhendi)", "బెండకాయ", "kg", ("bhindi", "ladies finger", "okra")),
    "carrot": ("Carrot", "క్యారెట్", "kg", ("carrot",)),
    "cabbage": ("Cabbage", "క్యాబేజీ", "kg", ("cabbage",)),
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


# Agmarknet goods whose names contain one of our crops but sell at a different price: Sweet Potato, Onion Green,
# Arhar Dal, Cotton Seed, Groundnut (Split), Turmeric ("tur"), oils and so on.
OTHER_GOODS = re.compile(r"\bgreen\b(?! chill)|\bsweet potato\b|\bdal\b|\bsplit\b|\boil\b|\bcake\b|\bcotton seed\b|\bturmeric\b|\bturnip\b|\bcapsicum\b")


def commodity_slug(name: str) -> str | None:
    n = (name or "").lower()
    if OTHER_GOODS.search(n):
        return None
    if "green chill" in n:  # sold fresh, at another price than the dry ones
        return "green-chilli"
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
        value = float((text or "").replace(",", ""))
        return value if math.isfinite(value) and 0 <= value <= 2_147_483_647 else None
    except ValueError:
        return None


MARKET_DATA: dict = json.loads((Path(__file__).resolve().parents[2] / "data" / "markets.json").read_text(encoding="utf-8"))

# Markets we show: stored name -> (English, the local language: Kannada in Karnataka, else Telugu). Agmarknet calls
# Bengaluru's market and district "Bangalore".
MARKETS: dict[str, tuple[str, str]] = {
    k: (m["name"][0], m["name"][2] if m["state"] == "Karnataka" else m["name"][1]) for k, m in MARKET_DATA["markets"].items()}


OPENING_DAYS = 30


def opening_crop(latest: dict[str, date], today: date) -> str | None:
    """Prefer the newest report day. Tomato wins ties by commodity order."""
    latest = {c: d for c, d in latest.items() if c in COMMODITIES and 0 <= (today - d).days < OPENING_DAYS}
    if not latest:
        return None
    order = list(COMMODITIES)
    return min(latest, key=lambda c: (-latest[c].toordinal(), order.index(c)))


def newest_dates(db: Session, market: str, today: date) -> dict[str, date]:
    """Each known crop's newest price date at a market."""
    rows = db.execute(select(MarketPrice.commodity, func.max(MarketPrice.price_date))
                      .where(MarketPrice.market == market, MarketPrice.price_date <= today)
                      .group_by(MarketPrice.commodity)).all()
    return {c: d for c, d in rows if c in COMMODITIES}


def market_name(raw: str, state: str | None = None) -> str | None:
    """Agmarknet market name ("Adoni", "Kurnool (Uzhavar Sandhai)") -> one of MARKETS, or None. The state, where the
    record has one, keeps apart places with the same name (Alur in Kurnool district and Alur in Hassan)."""
    low = (raw or "").lower()
    for key, m in MARKET_DATA["markets"].items():
        if state and state.strip().lower() != m["state"].lower():
            continue
        if key == "Bangalore":  # A separate yard or district containing the city name is not this market.
            if _norm(low) in {"bangalore", "bengaluru", "bangaloreapmc", "bengaluruapmc"}:
                return key
            continue
        if any(re.search(rf"\b{re.escape(w)}", low) for w in m["match"]):
            return key
    return None


def _market_of(record: dict) -> str | None:
    return market_name(_field(record, "market") or "", _field(record, "state"))


def normalise_all(records: list[dict]) -> tuple[list[dict], int]:
    """Rows for every market we show, each tagged with "market". Returns (rows, skipped)."""
    by_market: dict[str, list[dict]] = defaultdict(list)
    for r in records:
        m = _market_of(r)
        if m:
            by_market[m].append(r)
    rows, skipped = [], 0
    for m, recs in by_market.items():
        got, sk = normalise(recs, m)
        rows += [{**g, "market": m} for g in got]
        skipped += sk
    return rows, skipped


def _observation(r: dict) -> tuple[dict | None, str]:
    slug = commodity_slug(_field(r, "commodity") or "")
    d = _date(_field(r, "date"))
    lo, hi, mo = _num(_field(r, "min", "price")), _num(_field(r, "max", "price")), _num(_field(r, "modal"))
    if not slug:
        return None, "unsupported crop"
    if not d:
        return None, "invalid date"
    if lo is None or hi is None or hi < lo or not hi:
        return None, "invalid range"
    return {"commodity": slug, "price_date": d, "min": lo, "max": hi,
            "modal": mo if mo and lo <= mo <= hi else None,
            "variety": (_field(r, "variety") or "")[:80], "grade": (_field(r, "grade") or "")[:80]}, ""


def normalise(records: list[dict], market: str) -> tuple[list[dict], int]:
    """Aggregate within a market day and retain the reported lots in rupees per quintal."""
    groups = defaultdict(list)
    skipped = 0
    for r in records:
        if _market_of(r) != market:
            continue
        lot, _ = _observation(r)
        if lot is None:
            skipped += 1
            continue
        groups[(lot.pop("commodity"), lot.pop("price_date"))].append(lot)
    rows = []
    for (slug, d), vals in sorted(groups.items()):
        modals = [v["modal"] for v in vals if v["modal"] is not None]
        rows.append({"commodity": slug, "price_date": d, "min": min(v["min"] for v in vals),
                     "max": max(v["max"] for v in vals), "observations": sorted(vals, key=str),
                     "modal": sum(modals) / len(modals) if modals else None})
    return rows, skipped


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


def save(db: Session, rows: list[dict], source: str, replace: bool = False, market: str = "Pattikonda",
         *, changes: dict | None = None) -> dict:
    """Store per-quintal rows as per-kg prices. Existing days are kept unless replace=True."""
    added = updated = kept = 0
    saved: list[MarketPrice] = []
    for r in rows:
        mk = r.get("market", market)
        existing = db.scalar(select(MarketPrice).where(MarketPrice.market == mk, MarketPrice.commodity == r["commodity"],
                                                       MarketPrice.price_date == r["price_date"]).with_for_update())
        revisable = (existing and source == API_SOURCE and existing.source == API_SOURCE
                     and existing.entered_by_id is None and not existing.note)
        if existing and not replace and (not revisable or existing.observations == r.get("observations")):
            kept += 1
            continue
        row = existing or MarketPrice(market=mk, commodity=r["commodity"], price_date=r["price_date"])
        row.min_paise, row.max_paise = round(r["min"]), round(r["max"])  # Rs/quintal == paise/kg
        row.modal_paise = round(r["modal"]) if r["modal"] is not None else None
        if row.modal_paise is not None and not (row.min_paise <= row.modal_paise <= row.max_paise):
            row.modal_paise = None
        row.source = source
        row.observations = r.get("observations")
        if changes is not None:
            changes[(mk, row.commodity, row.price_date)] = "updated" if existing else "added"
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
    """Agmarknet districts to import: every town's district (Kurnool, Bangalore…) and those of the markets around them."""
    from . import locations

    own = {h.mandi_district for h in locations.everywhere() if h.mandi_district} or {get_settings().mandi_district}
    return [*sorted(own), *(d for d in MARKET_DATA["districts"] if d not in own)]


API_SOURCE = "Agmarknet via data.gov.in"


def import_from_api(db: Session, client: httpx.Client | None = None) -> dict:
    from .market_import import run
    return run(db, client)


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
