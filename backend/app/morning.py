"""The 7 am "Good morning Pattikonda" phone alert, for people who chose the "morning" alert topic.

Sent once a day (a row in site_settings records the day it went out, so several app processes or
restarts never send it twice). Uses today's tomato price, the weather and the number of notices,
and opens the morning card at /today.
"""

from __future__ import annotations

import asyncio
import logging

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from . import services as svc
from .db import SessionLocal
from .models import SiteSetting

log = logging.getLogger(__name__)
SEND_AT = (7, 0)  # India time
KEY = "morning_push"


def build(db: Session) -> tuple[dict, dict]:
    """(title, body) in {"en": ..., "te": ...} for today's message."""
    from .routers.wishes import today_card

    d = today_card(db)
    en, te = [], []
    if d["prices"]:
        p = d["prices"][0]
        en.append(f"{p['name_en']} {p['en']}")
        te.append(f"{p['name_te']} {p['te']}")
    w = d["weather"]
    if w and w.get("min_c") is not None and w.get("max_c") is not None:
        en.append(f"{round(w['min_c'])}–{round(w['max_c'])}°C" + (", rain likely" if w.get("rain_alert") else ""))
        te.append(f"{round(w['min_c'])}–{round(w['max_c'])}°C" + (", వర్షం అవకాశం" if w.get("rain_alert") else ""))
    n = len(d["notices"])
    if n:
        en.append(f"{n} notice{'s' if n > 1 else ''} today")
        te.append(f"ఈరోజు {n} ప్రకటనలు")
    title = {"en": "☀️ Good morning, Pattikonda", "te": "☀️ శుభోదయం పత్తికొండ"}
    body = {"en": " · ".join(en) or "Today's prices, weather and buses", "te": " · ".join(te) or "నేటి ధరలు, వాతావరణం, బస్సులు"}
    return title, body


def claim_today(db: Session, today: str) -> bool:
    """Atomically mark today as sent. True only for the one process that made the change."""
    db.execute(insert(SiteSetting).values(key=KEY, value={}).on_conflict_do_nothing(index_elements=["key"]))
    claimed = db.execute(text(
        "UPDATE site_settings SET value = jsonb_build_object('sent_on', CAST(:today AS text)) "
        "WHERE key = :key AND coalesce(value->>'sent_on', '') <> :today"), {"key": KEY, "today": today}).rowcount
    db.commit()
    return bool(claimed)


def send_if_due(db: Session, force: bool = False) -> dict | None:
    """Send today's message if it's past 7 am and it hasn't gone out yet. `force` (editor "send now")
    sends regardless and also counts as today's send."""
    from .push import send_topic

    now = svc.local_now()
    today = now.date().isoformat()
    if not force and (now.hour, now.minute) < SEND_AT:
        return None
    if not claim_today(db, today) and not force:
        return None
    title, body = build(db)
    return send_topic(db, "morning", title, body, url="/today", tag=f"morning-{today}")


async def loop(every_seconds: int = 300) -> None:
    """Checks every few minutes; sends once a day after 7 am."""
    while True:
        try:
            with SessionLocal() as db:
                result = send_if_due(db)
                if result:
                    log.info("morning alert sent: %s", result)
        except Exception:  # noqa: BLE001
            log.exception("morning alert failed")
        await asyncio.sleep(every_seconds)
