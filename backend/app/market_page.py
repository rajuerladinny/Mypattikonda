"""What a town's market price page shows: one crop's price and its last 30 days, the markets nearby that sell it, every
crop with its change against last week, and all the markets to choose from.

Works the same in every town. A town whose own market sends no prices opens on the nearest market that does, and says so.
Nothing is estimated: a market or crop without a recent price shows none. Road distances: data/markets.json (measured by
scripts/market_roads.py)."""

from __future__ import annotations

import math
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import locations, mandi, price_trends
from . import services as svc
from .models import MarketPrice
from .price_alerts import price_value

RECENT = 3  # days: prices this new are set side by side, each with its own date
STILL_SENDS = 7  # days: a neighbouring market with a price this new can stand in for one that sends none
NEARBY, IN_TOWN = 100, 25  # km by road
MOST = 6
DAYS = 30
VEGETABLES = ("tomato", "onion", "potato", "brinjal", "green-chilli", "okra", "carrot", "cabbage")
BASKET, SMALLEST_BASKET = 5, 3
# slug: (picture, Kannada name)
LOOK = {"tomato": ("🍅", "ಟೊಮೆಟೊ"), "onion": ("🧅", "ಈರುಳ್ಳಿ"), "potato": ("🥔", "ಆಲೂಗಡ್ಡೆ"), "brinjal": ("🍆", "ಬದನೆಕಾಯಿ"),
        "green-chilli": ("🌶️", "ಹಸಿ ಮೆಣಸಿನಕಾಯಿ"), "okra": ("🫛", "ಬೆಂಡೆಕಾಯಿ"), "carrot": ("🥕", "ಕ್ಯಾರೆಟ್"), "cabbage": ("🥬", "ಎಲೆಕೋಸು"),
        "groundnut": ("🥜", "ಕಡಲೆಕಾಯಿ"), "cotton": ("☁️", "ಹತ್ತಿ"), "redgram": ("🫘", "ತೊಗರಿ"), "bengalgram": ("🫘", "ಕಡಲೆ"),
        "chillies": ("🌶️", "ಒಣ ಮೆಣಸಿನಕಾಯಿ"), "jowar": ("🌾", "ಜೋಳ"), "maize": ("🌽", "ಮೆಕ್ಕೆಜೋಳ"), "paddy": ("🌾", "ಭತ್ತ"),
        "sunflower": ("🌻", "ಸೂರ್ಯಕಾಂತಿ"), "castor": ("🌱", "ಹರಳು")}


def roads(town: str | None = None) -> dict[str, int]:
    """Markets around a town with their distance by road, nearest first."""
    return mandi.MARKET_DATA["roads"].get(town or locations.here().slug, {})


def _name(market: str) -> list[str]:
    m = mandi.MARKET_DATA["markets"].get(market)
    return [x or m["name"][0] for x in m["name"]] if m else [market] * 3


def _rythu(market: str) -> bool:
    """A farmers' market, where growers sell to households: not a wholesale price."""
    return bool(mandi.MARKET_DATA["markets"].get(market, {}).get("rythu"))


def shown(db: Session) -> str:
    """The market this town's prices come from: its own, or when that sends none another in the same city, or the nearest."""
    own, today = locations.here().mandi_market, svc.local_today()
    near = [own, *(m for m, km in roads().items() if km <= NEARBY)]
    newest: dict[str, list[date]] = {}
    for m, last in db.execute(select(MarketPrice.market, func.max(MarketPrice.price_date))
                              .where(MarketPrice.market.in_(near), MarketPrice.price_date <= today,
                                     MarketPrice.commodity.in_(mandi.COMMODITIES))
                              .group_by(MarketPrice.market, MarketPrice.commodity)):
        newest.setdefault(m, []).append(last)
    if own in newest and (today - max(newest[own])).days <= STILL_SENDS:
        return own
    fresh = {m: n for m in near[1:] if (n := sum((today - d).days <= STILL_SENDS for d in newest.get(m, [])))}
    if not fresh:
        return own
    inside = [m for m in fresh if roads()[m] <= IN_TOWN]  # in the same city: the one with the most to show
    return max(inside, key=fresh.__getitem__) if inside else next(iter(fresh))


def in_town(market: str) -> bool:
    """Is this the town's own market, or one inside the same city? Only those get crop pages of their own in Google."""
    return market == locations.here().mandi_market or roads().get(market, NEARBY) <= IN_TOWN


def _crop(slug: str) -> dict:
    en, te, unit, _ = mandi.COMMODITIES[slug]
    icon, kn = LOOK[slug]
    return {"slug": slug, "name": [en, te, kn], "icon": icon, "unit": unit}


def _money(p: MarketPrice) -> float:
    return price_trends._shown(price_value(p), mandi.COMMODITIES[p.commodity][2])


def titles(market: str, slug: str, report: date | None, basket: bool = False) -> list[str]:
    """Use the same names, date and units for HTML, link previews and client navigation."""
    en, te, kn = _name(market)
    if not report:
        return [f"{en} market prices", f"{te} మార్కెట్ ధరలు", f"{kn} ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು"]
    when = report.strftime("%-d %b %Y")
    now = report == svc.local_today()
    if basket:
        return [f"{en} vegetable prices · ₹/kg · {when}", f"{te} కూరగాయల ధరలు · ₹/కిలో · {when}",
                f"{kn} ತರಕಾರಿ ಬೆಲೆಗಳು · ₹/ಕೆಜಿ · {when}"]
    crop, telugu, unit, _ = mandi.COMMODITIES[slug]
    # The words people search for stay in the title on every day; "today" only when the report is today's.
    place = en if _rythu(market) else f"{en} market"
    full = f"{crop} price today at {place}" if now else f"{crop} price at {place} · {when}"
    priced = f"{full} (₹ per {unit})"
    return [priced if now and len(priced) <= 60 else full,
            f"{telugu} ధర {'ఈరోజు' if now else when} · {te} మార్కెట్ (₹ {'కిలోకు' if unit == 'kg' else 'క్వింటాలుకు'})",
            f"{LOOK[slug][1]} ಬೆಲೆ {'ಇಂದು' if now else when} · {kn} (₹/{'ಕೆಜಿ' if unit == 'kg' else 'ಕ್ವಿಂಟಲ್'})"]


def _basis(row: MarketPrice) -> str:
    if row.modal_paise is None:
        return "midpoint"
    if not row.observations:
        return "recorded"
    return "average" if sum(o["modal"] is not None for o in row.observations) > 1 else "modal"


def _lots(row: MarketPrice) -> dict:
    unit = mandi.COMMODITIES[row.commodity][2]
    groups = {}
    for o in row.observations or []:
        if o["grade"] and o["variety"] and o["modal"] is not None:
            groups.setdefault((o["variety"], o["grade"]), []).append(o["modal"])
    return {key: price_trends._shown(sum(values) / len(values), unit) for key, values in groups.items()}


def _price(rows: list[MarketPrice]) -> dict:
    """The newest of a crop's rows (oldest first), with the market day before it."""
    last, unit = rows[-1], mandi.COMMODITIES[rows[-1].commodity][2]
    before = rows[-2] if len(rows) > 1 else None
    was = price_value(before) if before else 0
    return {"price": _money(last), "low": price_trends._shown(last.min_paise, unit), "high": price_trends._shown(last.max_paise, unit),
            "date": last.price_date.isoformat(), "basis": _basis(last),
            "source": ("Agmarknet" if last.source.startswith("Agmarknet") else "editor") if (last.source or "").strip() else None,
            "before": {"price": _money(before), "date": before.price_date.isoformat(),
                       "pct": round((price_value(last) - was) / was * 100)} if before and was else None}


def _basket(crops: list[dict], today: date) -> dict | None:
    """One kilo each of up to five vegetables, and what the same ones cost last week when every one has a price then."""
    fresh = (today - timedelta(days=RECENT)).isoformat()
    latest = max((c["date"] for c in crops), default="")
    has = [c for c in crops if c["slug"] in VEGETABLES and c["date"] == latest and latest >= fresh][:BASKET]
    if len(has) < SMALLEST_BASKET:
        return None
    last = [c["last_week"] for c in has]
    return {"crops": [c["slug"] for c in has], "total": round(sum(c["price"] for c in has), 2),
            "last_week": round(sum(last), 2) if all(last) else None}


def data(db: Session, market: str | None = None, crop: str | None = None) -> dict:
    here, today = locations.here(), svc.local_today()
    own, km = here.mandi_market, roads()
    known = set(mandi.MARKETS) | {own}
    market = market if market in known else shown(db)
    since = today - timedelta(days=DAYS - 1)
    by: dict[str, dict[str, list[MarketPrice]]] = {}
    for r in db.scalars(select(MarketPrice).where(MarketPrice.price_date.between(since, today), MarketPrice.market.in_(known),
                                                  MarketPrice.commodity.in_(mandi.COMMODITIES)).order_by(MarketPrice.price_date)):
        by.setdefault(r.market, {}).setdefault(r.commodity, []).append(r)
    mine = by.get(market, {})
    opens = mandi.opening_crop({c: rows[-1].price_date for c, rows in mine.items()}, today) or "tomato"
    default = crop not in mandi.COMMODITIES
    if default:
        crop = opens

    week = {x["slug"]: x for x in price_trends.week(db, market, today)}
    crops = [{**_crop(c), **_price(mine[c]), "change": week.get(c, {}).get("change_pct"), "last_week": week.get(c, {}).get("last_average")}
             for c in mandi.COMMODITIES if c in mine]

    def about(m: str) -> dict:
        return {"market": m, "name": _name(m), "km": km.get(m), "own": m == own, "rythu": _rythu(m)}

    side = [{**about(m), **_price(c[crop])} for m, c in by.items()
            if crop in c and (today - c[crop][-1].price_date).days <= RECENT and _rythu(m) == _rythu(market)
            and (m in (own, market) or km.get(m, NEARBY + 1) <= NEARBY)]
    side.sort(key=lambda x: (-x["price"], x["km"] or 0))

    def far(m: str) -> tuple:
        """The town's own first, then by road, then the rest by how far they are on the map."""
        point = mandi.MARKET_DATA["markets"].get(m, {}).get("point")
        return (m != own, m not in km, km.get(m) or (math.hypot(point[0] - here.latitude, point[1] - here.longitude) if point else 99), m)

    markets = [{**about(m), "now": _price(by[m][crop]) if crop in by.get(m, {}) else None,
                "sells": [_crop(c)["name"] for c in mandi.COMMODITIES if c in by.get(m, {})][:3]}
               for m in sorted({own, market, *by}, key=far)]
    rows = mine.get(crop, [])
    basket = _basket(crops, today) if here.kind == "city" else None
    earlier = []
    lots = []
    if rows:
        earlier = db.scalars(select(MarketPrice).where(MarketPrice.market == market, MarketPrice.commodity == crop,
                             MarketPrice.price_date.between(today - timedelta(days=89), since - timedelta(days=1)))
                             .order_by(MarketPrice.price_date)).all()
        for (variety, grade), value in _lots(rows[-1]).items():
            peers = []
            for other in side:
                other_row = by[other["market"]][crop][-1]
                if other_row.market == market or other_row.price_date != rows[-1].price_date:
                    continue
                peer = _lots(other_row).get((variety, grade))
                if peer is not None:
                    peers.append({"name": other["name"], "price": peer})
            lots.append({"variety": variety, "grade": grade, "price": value, "peers": peers})
    line = [{"date": r.price_date.isoformat(), "price": _money(r)} for r in rows]
    return {
        "market": about(market), "town_market": about(own), "city": here.kind == "city",
        "opens": opens, "crop": {**_crop(crop), **(_price(rows) if rows else {"price": None})},
        "titles": titles(market, crop, rows[-1].price_date if rows else None, bool(default and basket)),
        "lots": lots, "earlier": [{"date": r.price_date.isoformat(), "price": _money(r)} for r in earlier],
        "line": line, "days": DAYS,
        "highest": max(line, key=lambda x: (x["price"], x["date"])) if len(line) > 1 else None,
        "lowest": min(line, key=lambda x: (x["price"], x["date"])) if len(line) > 1 else None,
        "crops": crops, "side": side[:MOST] if len(side) > 1 else [], "markets": markets,
        "basket": basket,
        "updated": rows[-1].updated_at if rows else None,
        "from_government": bool(rows) and (rows[-1].source or "").startswith("Agmarknet"),
    }
