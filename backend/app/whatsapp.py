"""WhatsApp bot on the Meta WhatsApp Cloud API.

People message the site's WhatsApp number and get instant answers, in English or Telugu:
  price / ధర          today's prices at the town's market (also "price adoni", "groundnut")
  <town> <command>    answer for another live town, e.g. "adoni bus"
  weather / వాతావరణం   today's and tomorrow's forecast
  notices / ప్రకటనలు   current power cut, water and town notices
  exams / పరీక్షలు      latest exam and result notices
  blood / రక్తం         how to find a blood donor
  help / సహాయం         the list of commands

Setup (see docs/WHATSAPP.md): set WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_VERIFY_TOKEN and
WHATSAPP_APP_SECRET, then point the app's webhook at https://<site>/api/whatsapp/webhook.
Every incoming request's X-Hub-Signature-256 is checked against the app secret.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import re
from datetime import timedelta

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import locations, mandi, textkit
from . import services as svc
from .weather import cache_key as weather_key
from .config import get_settings
from .models import MarketPrice, Notice, SiteSetting

log = logging.getLogger(__name__)
GRAPH = "https://graph.facebook.com/v21.0"
TELUGU = re.compile(r"[ఀ-౿]")


def enabled() -> bool:
    s = get_settings()
    return bool(s.whatsapp_token and s.whatsapp_phone_id and s.whatsapp_app_secret)


def valid_signature(body: bytes, header: str | None) -> bool:
    secret = get_settings().whatsapp_app_secret
    if not secret or not header or not header.startswith("sha256="):
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header[7:])


def _site() -> str:
    """This town's address: the default town's site, or /adoni for Adoni."""
    return get_settings().site_url.rstrip("/") + locations.prefix()


def _prices(db: Session, text: str, te: bool) -> str:
    market = next((m for m in mandi.MARKETS if m.lower() in text or (mandi.MARKETS[m][1] or "") in text),
                  locations.here().mandi_market)
    crop = next((c for c, v in mandi.COMMODITIES.items() if c in text or v[0].lower() in text or (v[1] and v[1] in text)), None)
    since = svc.local_today() - timedelta(days=3)
    q = select(MarketPrice).where(MarketPrice.market == market, MarketPrice.price_date >= since)
    if crop:
        q = q.where(MarketPrice.commodity == crop)
    rows = db.scalars(q.order_by(MarketPrice.price_date.desc())).all()
    newest: dict[str, MarketPrice] = {}
    for r in rows:
        newest.setdefault(r.commodity, r)
    m_en, m_te = mandi.MARKETS.get(market, (market, market))
    if not newest:
        return (f"{m_te} మార్కెట్ ధరలు ఇంకా రాలేదు. {_site()}/market-prices" if te
                else f"No recent prices for {m_en} market yet. {_site()}/market-prices")
    from .price_alerts import display, price_value
    lines = []
    for c, r in list(newest.items())[:8]:
        en, te_name, _, _ = mandi.COMMODITIES.get(c, (c, None, "kg", ()))
        p_en, p_te = display(price_value(r), c)
        lines.append(f"• {te_name or en}: {p_te}" if te else f"• {en}: {p_en}")
    head = f"{m_te} మార్కెట్ ధరలు" if te else f"Prices at {m_en} market"
    return f"*{head}*\n" + "\n".join(lines) + f"\n\n{_site()}/market-prices?market={market}"


def _weather(db: Session, te: bool) -> str:
    from . import weather
    data = weather.get_forecast(db)
    days = (data or {}).get("days") or []
    if not days:
        return ("వాతావరణ సమాచారం ఇప్పుడు అందుబాటులో లేదు." if te else "The forecast isn't available right now.") + f" {_site()}/weather"
    out = []
    now = (data.get("current") or {}).get("temp_c")
    for d in days[:2]:
        rain = d.get("rain_mm") or 0
        if d.get("rest"):  # today's high is no longer in the forecast
            if now is not None:
                out.append(f"• ఇప్పుడు: {round(now)}°C, రాత్రి వరకు వర్షం {rain} మి.మీ" if te else f"• Now: {round(now)}°C, rain until midnight {rain} mm")
            continue
        hi, lo = d.get("max_c"), d.get("min_c")
        if te:
            out.append(f"• {d.get('date')}: {lo}°–{hi}°C, వర్షం {rain} మి.మీ")
        else:
            out.append(f"• {d.get('date')}: {lo}°–{hi}°C, rain {rain} mm")
    h = locations.here()
    head = f"*{h.name_te} వాతావరణం*" if te else f"*{h.name_en} weather*"
    return head + "\n" + "\n".join(out) + f"\n\n{_site()}/weather"


def _notices(db: Session, te: bool, kind: str | None = None) -> str:
    now = svc.local_now()
    q = select(Notice).where(Notice.status == "published", Notice.starts_at <= now + timedelta(days=2),
                             (Notice.ends_at.is_(None)) | (Notice.ends_at > now))
    q = q.where(Notice.kind == "exam") if kind == "exam" else q.where(Notice.kind != "exam")
    rows = db.scalars(q.order_by(Notice.starts_at.desc()).limit(5)).all()
    page = "/exams" if kind == "exam" else "/notices"
    if not rows:
        return ("ప్రస్తుతం ప్రకటనలు లేవు." if te else "No current notices.") + f" {_site()}{page}"
    lines = [f"• {(n.title_te if te and n.title_te else n.title_en)}" for n in rows]
    return "\n".join(lines) + f"\n\n{_site()}{page}"


HELP_EN = ("Mana Ooru bot. Send:\n• *price* (or *price adoni*, *groundnut*)\n• *bus* (or *bus gooty*)\n• *weather*\n• *spray* (farm advice)\n"
           "• *ifsc* (or *sbi ifsc*)\n• *doctor*\n• *notices*\n• *exams*\n• *offers*\n• *wishes*\n• *wedding*\n• *blood*\n• *telugu* for Telugu replies\n"
           "Another town? Start with its name: *adoni bus*")
HELP_TE = ("మన ఊరు బాట్. ఇలా పంపండి:\n• *ధర* (లేదా *వేరుశనగ*)\n• *బస్సు* (లేదా *బస్సు గుత్తి*)\n• *వాతావరణం*\n• *పిచికారీ* (వ్యవసాయ సలహా)\n"
           "• *డాక్టర్*\n• *ప్రకటనలు*\n• *పరీక్షలు*\n• *ఆఫర్లు*\n• *శుభాకాంక్షలు*\n• *పెళ్లి*\n• *రక్తం*\n"
           "వేరే ఊరు? ఊరి పేరుతో మొదలుపెట్టండి: *ఆదోని బస్సు*")


def _buses(db: Session, t: str, te: bool) -> str:
    """Next departures today: for one destination if named, else the next bus on each route."""
    from .models import BusRoute

    now = svc.local_now()
    mins = now.hour * 60 + now.minute
    routes = db.scalars(select(BusRoute).where(BusRoute.status == "published").order_by(BusRoute.destination)).all()
    wanted = [r for r in routes if r.destination.lower() in t or (r.destination_te and r.destination_te in t)]
    lines = []
    for r in wanted or routes:
        times = [d.departs.strftime("%H:%M") for d in r.departures
                 if (not d.days or now.weekday() in d.days) and d.departs.hour * 60 + d.departs.minute >= mins - 1]
        if not times and not wanted:
            continue
        name = r.destination_te if te and r.destination_te else r.destination
        shown = ", ".join(times[: 6 if wanted else 2]) or ("ఈరోజు ఇక లేవు" if te else "no more today")
        lines.append(f"🚌 {name}: {shown}")
    if not lines:
        return ("ఈరోజు ఇక బస్సులు లేవు." if te else "No more buses today.") + f" {_site()}/buses"
    return "\n".join(lines) + f"\n\n{_site()}/buses"


def _spray(db: Session, te: bool) -> str:
    from .routers.m4 import advice

    row = db.get(SiteSetting, weather_key())
    tips = advice(row.value if row else None)
    if not tips:
        return ("వాతావరణ సూచన ప్రస్తుతం అందుబాటులో లేదు." if te else "The forecast isn't available right now.") + f" {_site()}/farmers"
    mark = {"go": "✅", "wait": "⚠️", "stop": "⛔"}
    return "\n".join(f"{mark[a['level']]} {a['te'] if te else a['en']}" for a in tips) + f"\n\n{_site()}/farmers"


def _banks(db: Session, t: str, te: bool) -> str:
    from .models import BankBranch

    rows = db.scalars(select(BankBranch).where(BankBranch.status == "published").order_by((BankBranch.area != locations.here().name_en),
                                                                                          BankBranch.sort_order)).all()
    # what people type -> words in the bank's name
    alias = {"sbi": "state bank", "ఎస్బీఐ": "state bank", "ఎస్‌బీఐ": "state bank", "union": "union", "andhra": "union",
             "hdfc": "hdfc", "canara": "canara", "apgb": "grameena", "grameena": "grameena", "coop": "co-operative",
             "cooperative": "co-operative", "co-op": "co-operative", "dccb": "co-operative", "సహకార": "co-operative"}
    words = [alias.get(w, w) for w in re.split(r"[^\w-]+", t) if len(w) >= 3 and w not in ("bank", "ifsc", "code", "branch", locations.here().slug)]
    pick = [b for b in rows if any(w in b.bank.lower() or w in b.branch.lower() for w in words)] or rows
    lines = [f"🏦 {(b.bank_te if te and b.bank_te else b.bank)}, {b.branch}: *{b.ifsc}*" + (f" (MICR {b.micr})" if b.micr else "")
             for b in pick[:8]]
    if not lines:
        return f"{_site()}/banks"
    return "\n".join(lines) + f"\n\n{_site()}/banks"


def _offers(db: Session, te: bool) -> str:
    from .routers.income import _current_offers

    rows = db.scalars(_current_offers(db).limit(5)).all()
    if not rows:
        return ("ప్రస్తుతం ఆఫర్లు లేవు." if te else "No shop offers right now.") + f" {_site()}/offers"
    return "\n".join(f"🏷️ {(o.place.name_te if te and o.place.name_te else o.place.name_en)}: {(o.title_te if te and o.title_te else o.title)}"
                     for o in rows) + f"\n\n{_site()}/offers"


def reply_for(db: Session, text: str) -> str:
    """The answer to one incoming message. Pure apart from reading the database.

    One WhatsApp number serves every town: a message that starts with a live town's name ("adoni bus",
    "ఆదోని ధర") is answered for that town; anything else for the default town."""
    sent = (text or "").strip().lower()[:200]
    te = bool(TELUGU.search(sent)) or sent.startswith("telugu")  # as sent, before spelling is put right
    # "bus kurnol", "tamata dhara", "wether": each word is matched against what the bot knows, in any
    # spelling or script (app/textkit.py), so the answer is the one that was meant.
    t = textkit.understood(sent, _vocabulary(db))
    first, _, rest = t.partition(" ")
    town = next((h for h in locations.published() if first in (h.slug, h.name_en.lower(), h.name_te)), None)
    if town is not None and rest.strip():
        with locations.using(town):  # that town's bus destinations
            return _reply(db, textkit.understood(sent.partition(" ")[2].strip(), _vocabulary(db)), te)
    return _reply(db, t, te)


# What each answer listens for (also the vocabulary that misspelt words are matched against).
KEYWORDS: dict[str, tuple[str, ...]] = {
    "price": ("price", "rate", "ధర", "mandi", "మార్కెట్"),
    "spray": ("spray", "farm", "sowing", "పిచికారీ", "రైతు", "విత్తన"),
    "missing": ("missing", "lost child", "తప్పిపోయ"),
    "pin_code": ("pin code", "pincode", "std code", "పిన్ కోడ్"),
    "certificate": ("certificate", "aadhaar", "aadhar", "adangal", "land record", "సర్టిఫికెట్", "ధృవీకరణ", "ఆధార్", "అడంగల్"),
    "ifsc": ("ifsc", "bank", "micr", "బ్యాంక్", "బ్యాంకు"),
    "bus": ("bus", "బస్"),
    "weather": ("weather", "rain", "వాతావరణ", "వర్ష"),
    "offer": ("offer", "sale", "discount", "ఆఫర్", "తగ్గింపు"),
    "wish": ("wish", "birthday", "condolence", "శుభాకాంక్ష", "పుట్టినరోజు", "శ్రద్ధాంజలి"),
    "wedding": ("wedding", "marriage", "function hall", "పెళ్లి", "కళ్యాణ", "ఫంక్షన్"),
    "exam": ("exam", "result", "hall ticket", "పరీక్ష", "ఫలితా"),
    "notice": ("notice", "power", "current", "water", "ప్రకటన", "కరెంట్", "నీరు"),
    "blood": ("blood", "donor", "రక్త"),
    "doctor": ("doctor", "hospital", "clinic", "opd", "డాక్టర్", "వైద్య", "ఆసుపత్రి", "హాస్పిటల్"),
}


def _vocabulary(db: Session) -> list[str]:
    """Words the bot knows, for matching misspelt ones: commands, crops, markets, bus destinations, towns."""
    from .models import BusRoute

    out: list[str] = []
    for group in KEYWORDS.values():
        for phrase in group:
            out += phrase.split()  # "pin code": "pin" is a word the bot knows, not a misspelt "పిన్"
    for slug, (en, te, _, keys) in mandi.COMMODITIES.items():
        out += [slug, en, *(k for k in keys if " " not in k)] + ([te] if te else [])
    for en, te in mandi.MARKETS.values():
        out += [en, te]
    for r in db.scalars(select(BusRoute).where(BusRoute.status == "published")).all():
        out += [r.destination] + ([r.destination_te] if r.destination_te else [])
    for h in locations.published():
        out += [h.slug, h.name_en, h.name_te]
    out += ["telugu", "notices", "exams", "offers", "wishes"]
    return list(dict.fromkeys(w.lower() for w in out if w))


def _reply(db: Session, t: str, te: bool) -> str:
    if any(w in t for w in KEYWORDS["price"]) or any(
            c in t or v[0].lower() in t or (v[1] and v[1] in t) for c, v in mandi.COMMODITIES.items()):
        return _prices(db, t, te)
    if any(w in t for w in KEYWORDS["spray"]):
        return _spray(db, te)
    if any(w in t for w in KEYWORDS["missing"]):
        from .models import MissingAlert
        from .routers.ask import _public_missing
        rows = [m for m in db.scalars(_public_missing(db).order_by(MissingAlert.published_at.desc()).limit(5)).all() if not m.found_at]
        if not rows:
            return ("ప్రస్తుతం తప్పిపోయిన వారి హెచ్చరికలు లేవు." if te else "No missing person or animal alerts right now.") + f" {_site()}/missing"
        return "\n".join(f"🔎 {m.name}{f', {m.age}' if m.age else ''}: {m.last_seen_place} · ☎ {m.contact_phone}" for m in rows) + f"\n\n{_site()}/missing"
    if any(w in t for w in KEYWORDS["pin_code"]) or t.strip() == "pin":
        from .routers.directory import facts

        h = locations.here()
        known = {f["key"]: f["value"] for f in facts(db)}
        if "pin" not in known:
            return (f"{h.name_te} పిన్ కోడ్ ఇంకా చేర్చలేదు." if te else f"{h.name_en}'s PIN code hasn't been added yet.") + f" {_site()}/directory"
        std = known.get("std")
        return ((f"{h.name_te} పిన్ కోడ్ {known['pin']}" + (f", STD కోడ్ {std}." if std else ".")) if te else
                (f"{h.name_en} PIN code {known['pin']}" + (f", STD code {std}." if std else "."))) + f" {_site()}/directory"
    if any(w in t for w in KEYWORDS["certificate"]):
        return (f"సర్టిఫికెట్లు, ఆధార్, భూమి రికార్డులు ఎలా పొందాలి: {_site()}/guides" if te
                else f"How to get certificates, update Aadhaar and see land records: {_site()}/guides")
    if any(w in t for w in KEYWORDS["ifsc"]):
        return _banks(db, t, te)
    if any(w in t for w in KEYWORDS["bus"]):
        return _buses(db, t, te)
    if any(w in t for w in KEYWORDS["weather"]):
        return _weather(db, te)
    if any(w in t for w in KEYWORDS["offer"]):
        return _offers(db, te)
    if any(w in t for w in KEYWORDS["wish"]):
        return (f"శుభాకాంక్షలు, శ్రద్ధాంజలి: {_site()}/wishes — మీది పెట్టడానికి: {_site()}/wishes/post" if te
                else f"Wishes and condolences: {_site()}/wishes — post yours: {_site()}/wishes/post")
    if any(w in t for w in KEYWORDS["wedding"]):
        return (f"ఫంక్షన్ హాళ్ల ఖాళీ తేదీలు, క్యాటరర్లు, ఫోటోగ్రాఫర్లు: {_site()}/weddings" if te
                else f"Function halls with free dates, caterers, photographers and more: {_site()}/weddings")
    if any(w in t for w in KEYWORDS["exam"]):
        return _notices(db, te, "exam")
    if any(w in t for w in KEYWORDS["notice"]):
        return _notices(db, te)
    if any(w in t for w in KEYWORDS["blood"]):
        return (f"రక్తం కావాలా? ఇక్కడ అభ్యర్థించండి: {_site()}/blood — దాతగా చేరడానికి కూడా అదే పేజీ." if te
                else f"Need blood? Ask here and our volunteers will call matching donors: {_site()}/blood")
    if any(w in t for w in KEYWORDS["doctor"]):
        return (f"డాక్టర్లు, ఓపీ సమయాలు: {_site()}/doctors" if te
                else f"Doctors and OPD timings: {_site()}/doctors")
    return HELP_TE if te else HELP_EN


def send_text(to: str, body: str) -> bool:
    s = get_settings()
    try:
        r = httpx.post(f"{GRAPH}/{s.whatsapp_phone_id}/messages", timeout=10,
                       headers={"Authorization": f"Bearer {s.whatsapp_token}"},
                       json={"messaging_product": "whatsapp", "to": to, "type": "text",
                             "text": {"body": body[:4000], "preview_url": True}})
        return r.status_code < 300
    except httpx.HTTPError as exc:
        log.warning("whatsapp send failed: %s", exc)
        return False


def incoming_messages(payload: dict) -> list[tuple[str, str]]:
    """[(sender, text)] from a webhook payload. Ignores statuses, media and anything malformed."""
    out = []
    try:
        for entry in payload.get("entry", [])[:10]:
            for change in entry.get("changes", [])[:10]:
                for m in (change.get("value") or {}).get("messages", [])[:20]:
                    if m.get("type") == "text" and re.fullmatch(r"\d{8,15}", str(m.get("from", ""))):
                        out.append((m["from"], str((m.get("text") or {}).get("body", ""))))
    except (AttributeError, TypeError):
        return []
    return out
