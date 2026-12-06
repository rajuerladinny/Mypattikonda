"""The 7 am "Good morning <town>" phone alert, for people who chose the "morning" alert topic.

Sent once a day (a row in site_settings records the day it went out, so several app processes or
restarts never send it twice; each town has its own row). Uses today's tomato price, the weather and the number of notices,
and opens the morning card at /today.
"""

from __future__ import annotations

import asyncio
import logging

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from . import locations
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
    en, te, kn = [], [], []  # kn: Kannada, for Kannada towns (crop prices stay in English there for now)
    if d["prices"]:
        p = d["prices"][0]
        en.append(f"{p['name_en']} {p['en']}")
        te.append(f"{p['name_te']} {p['te']}")
        kn.append(f"{p['name_en']} {p['en']}")
    w = d["weather"]
    if w and w.get("min_c") is not None and w.get("max_c") is not None:
        en.append(f"{round(w['min_c'])}–{round(w['max_c'])}°C" + (", rain likely" if w.get("rain_alert") else ""))
        te.append(f"{round(w['min_c'])}–{round(w['max_c'])}°C" + (", వర్షం అవకాశం" if w.get("rain_alert") else ""))
        kn.append(f"{round(w['min_c'])}–{round(w['max_c'])}°C" + (", ಮಳೆ ಸಾಧ್ಯತೆ" if w.get("rain_alert") else ""))
    n = len(d["notices"])
    if n:
        en.append(f"{n} notice{'s' if n > 1 else ''} today")
        te.append(f"ఈరోజు {n} ప్రకటనలు")
        kn.append(f"ಇಂದು {n} ಪ್ರಕಟಣೆಗಳು")
    hol = d.get("holiday")
    if hol and hol["in_days"] == 0:
        en.append(f"🎉 {hol['name_en']}")
        te.append(f"🎉 {hol['name_te'] or hol['name_en']}")
        kn.append(f"🎉 {hol['name_te'] or hol['name_en']}")
    tm = d.get("timings")
    if tm:
        r = f"{tm['rahu']['start']}–{tm['rahu']['end']}"
        en.append(f"Rahu kalam {r}")
        te.append(f"రాహుకాలం {r}")
        kn.append(f"ರಾಹುಕಾಲ {r}")
    h = locations.here()
    title = {"en": f"☀️ Good morning, {h.name_en}", "te": f"☀️ శుభోదయం {h.name_te}", "kn": f"☀️ ಶುಭೋದಯ {h.name_te}"}
    body = {"en": " · ".join(en) or "Today's prices, weather and buses", "te": " · ".join(te) or "నేటి ధరలు, వాతావరణం, బస్సులు",
            "kn": " · ".join(kn) or "ಇಂದಿನ ಬೆಲೆಗಳು, ಹವಾಮಾನ, ಬಸ್ಸುಗಳು"}
    return title, body


def claim_today(db: Session, today: str) -> bool:
    """Atomically mark today as sent. True only for the one process that made the change."""
    key = locations.key(KEY)
    db.execute(insert(SiteSetting).values(key=key, value={}).on_conflict_do_nothing(index_elements=["key"]))
    claimed = db.execute(text(
        "UPDATE site_settings SET value = jsonb_build_object('sent_on', CAST(:today AS text)) "
        "WHERE key = :key AND coalesce(value->>'sent_on', '') <> :today"), {"key": key, "today": today}).rowcount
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


def run_all_towns() -> None:
    """One pass over every published town; one town failing never stops the others."""
    for town in locations.published():
        try:
            with locations.using(town), SessionLocal() as db:
                result = send_if_due(db)
                if result:
                    log.info("morning alert sent for %s: %s", town.slug, result)
        except Exception:  # noqa: BLE001
            log.exception("morning alert failed for %s", town.slug)


async def loop(every_seconds: int = 300) -> None:
    """Checks every few minutes; sends once a day after 7 am. Database work runs in a worker thread so
    the web server keeps answering meanwhile."""
    while True:
        await asyncio.to_thread(run_all_towns)
        await asyncio.sleep(every_seconds)


POST_KEY = "channel_post"


def channel_post(db: Session) -> dict:
    """Today's post for the town's WhatsApp channel, written from the same facts as the 7 am alert:
    one fact per line and a link to the morning card. WhatsApp has no way for a site to post to a
    channel by itself, so an editor shares it (one tap) and marks it posted."""
    from .whatsapp import _site

    title, body = build(db)
    link = f"{_site()}/today"
    out = {}
    for lang in ("en", "te", "kn"):
        lines = [f"• {x}" for x in body[lang].split(" · ")]
        more = {"en": "Prices, buses and today's card", "te": "ధరలు, బస్సులు, నేటి కార్డు", "kn": "ಬೆಲೆಗಳು, ಬಸ್ಸುಗಳು, ಇಂದಿನ ಕಾರ್ಡ್"}[lang]
        out[lang] = "\n".join([f"*{title[lang]}*", *lines, "", f"👉 {more}: {link}"])
    return out


def posted_on(db: Session) -> str | None:
    row = db.get(SiteSetting, locations.key(POST_KEY))
    return (row.value or {}).get("posted_on") if row else None


def mark_posted(db: Session) -> str:
    today = svc.local_today().isoformat()
    db.merge(SiteSetting(key=locations.key(POST_KEY), value={"posted_on": today}))
    db.commit()
    return today
