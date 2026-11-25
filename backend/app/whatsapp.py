"""WhatsApp bot on the Meta WhatsApp Cloud API.

People message the site's WhatsApp number and get instant answers, in English or Telugu:
  price / ధర          today's prices at Pattikonda (also "price adoni", "groundnut")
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

from . import mandi
from . import services as svc
from .config import get_settings
from .models import MarketPrice, Notice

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
    return get_settings().site_url.rstrip("/")


def _prices(db: Session, text: str, te: bool) -> str:
    market = next((m for m in mandi.MARKETS if m.lower() in text or (mandi.MARKETS[m][1] or "") in text), "Pattikonda")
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
        return "వాతావరణ సమాచారం ఇప్పుడు అందుబాటులో లేదు." if te else "The forecast isn't available right now."
    out = []
    for d in days[:2]:
        rain = d.get("rain_mm") or 0
        hi, lo = d.get("max_c"), d.get("min_c")
        if te:
            out.append(f"• {d.get('date')}: {lo}°–{hi}°C, వర్షం {rain} మి.మీ")
        else:
            out.append(f"• {d.get('date')}: {lo}°–{hi}°C, rain {rain} mm")
    head = "*పత్తికొండ వాతావరణం*" if te else "*Pattikonda weather*"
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


HELP_EN = ("Pattikonda bot. Send:\n• *price* (or *price adoni*, *groundnut*)\n• *weather*\n• *notices*\n• *exams*\n"
           "• *blood*\n• *telugu* for Telugu replies")
HELP_TE = ("పత్తికొండ బాట్. ఇలా పంపండి:\n• *ధర* (లేదా *వేరుశనగ*)\n• *వాతావరణం*\n• *ప్రకటనలు*\n• *పరీక్షలు*\n• *రక్తం*")


def reply_for(db: Session, text: str) -> str:
    """The answer to one incoming message. Pure apart from reading the database."""
    t = (text or "").strip().lower()[:200]
    te = bool(TELUGU.search(t)) or t.startswith("telugu")
    if any(w in t for w in ("price", "rate", "ధర", "mandi", "మార్కెట్")) or any(
            c in t or v[0].lower() in t or (v[1] and v[1] in t) for c, v in mandi.COMMODITIES.items()):
        return _prices(db, t, te)
    if any(w in t for w in ("weather", "rain", "వాతావరణ", "వర్ష")):
        return _weather(db, te)
    if any(w in t for w in ("exam", "result", "hall ticket", "పరీక్ష", "ఫలితా")):
        return _notices(db, te, "exam")
    if any(w in t for w in ("notice", "power", "current", "water", "ప్రకటన", "కరెంట్", "నీరు")):
        return _notices(db, te)
    if any(w in t for w in ("blood", "donor", "రక్త")):
        return (f"రక్తం కావాలా? ఇక్కడ అభ్యర్థించండి: {_site()}/blood — దాతగా చేరడానికి కూడా అదే పేజీ." if te
                else f"Need blood? Ask here and our volunteers will call matching donors: {_site()}/blood")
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
