"""The evening game reminder (push topic "games", which people choose themselves).

At 6:30 pm India time, once a day per town, phones that asked for it get "Today's word is live", with how
many people from the town already played (a real count, from the anonymous results). On Mondays it also
says a new town quiz is out. Nothing is sent in a town where neither game is switched on.
"""

from __future__ import annotations

import asyncio
from datetime import date, timedelta
import logging

from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from . import locations
from . import services as svc
from .db import SessionLocal
from .models import GameResult, SiteSetting

log = logging.getLogger(__name__)
SEND_AT = (18, 30)  # India time: after school and work, with time left to keep a streak
KEY = "games_reminder"


ORDINAL = {1: ("1st", "1వ", "1ನೇ"), 2: ("2nd", "2వ", "2ನೇ"), 3: ("3rd", "3వ", "3ನೇ")}


def last_week_line(db: Session, today: date) -> dict | None:
    """Monday's look back: last week's finishes against the week before, and the town's league place when
    two or more towns were ranked. Only real numbers, and only once last week had enough finishes."""
    from .routers import league

    last_monday = today - timedelta(days=7)
    last = league._town_week(db, last_monday)
    if not last or last["plays"] < league.MIN_PLAYS:
        return None
    before = league._town_week(db, last_monday - timedelta(days=7))
    n, b = last["plays"], before["plays"] if before else 0
    if b >= league.MIN_PLAYS and n > b:
        line = {"en": f"Last week {n} plays, up from {b} 🎉", "te": f"గత వారం {n} ఆటలు, అంతకు ముందు {b} 🎉",
                "kn": f"ಕಳೆದ ವಾರ {n} ಆಟ, ಹಿಂದಿನ ವಾರ {b} 🎉"}
    else:
        line = {"en": f"Last week {n} plays", "te": f"గత వారం {n} ఆటలు", "kn": f"ಕಳೆದ ವಾರ {n} ಆಟ"}
    rows = league.table(db, last_monday)
    if len(rows) >= 2:
        order = [r["slug"] for r in sorted(rows, key=lambda r: (-r["plays"], r["slug"]))]
        place = order.index(last["slug"]) + 1 if last["slug"] in order else None
        if place:
            en, te, kn = ORDINAL.get(place, (f"{place}th", f"{place}వ", f"{place}ನೇ"))
            medal = "🏆" if place == 1 else "🏅"
            line = {"en": f"{line['en']} · {medal} {en} of {len(order)} towns",
                    "te": f"{line['te']} · {medal} {len(order)} ఊళ్లలో {te} స్థానం",
                    "kn": f"{line['kn']} · {medal} {len(order)} ಊರುಗಳಲ್ಲಿ {kn} ಸ್ಥಾನ"}
    return line


def build(db: Session) -> tuple[dict, dict, str] | None:
    from .routers.games import state as padham_state
    from .routers.quiz import state as quiz_state

    padham, quiz = padham_state(db)["on"], quiz_state(db)["on"]
    today = svc.local_today()
    monday = today.weekday() == 0
    if not padham and not (quiz and monday):
        return None
    h = locations.here()
    if padham:
        played = db.scalar(select(func.count()).select_from(GameResult).where(GameResult.game.in_(("padham", "padham-en")), GameResult.day == today)) or 0
        title = {"en": "🧩 Today's word is live", "te": "🧩 నేటి పదం వచ్చేసింది", "kn": "🧩 ಇಂದಿನ ಪದ ಬಂದಿದೆ"}
        if played >= 3:
            body = {"en": f"{played} people from {h.name_en} already played. Keep your 🔥 streak!",
                    "te": f"{h.name_te} నుంచి ఇప్పటికే {played} మంది ఆడారు. మీ 🔥 వరుస కొనసాగించండి!",
                    "kn": f"{h.name_te} ಇಂದ ಈಗಾಗಲೇ {played} ಜನ ಆಡಿದ್ದಾರೆ. ನಿಮ್ಮ 🔥 ಸರಣಿ ಮುಂದುವರಿಸಿ!"}
        else:
            body = {"en": "One word, one minute. Keep your 🔥 streak!", "te": "ఒక పదం, ఒక నిమిషం. మీ 🔥 వరుస కొనసాగించండి!",
                    "kn": "ಒಂದು ಪದ, ಒಂದು ನಿಮಿಷ. ನಿಮ್ಮ 🔥 ಸರಣಿ ಮುಂದುವರಿಸಿ!"}
        url = "/play"
        if quiz and monday:
            body = {k: v + {"en": " New town quiz is out too 🧠", "te": " కొత్త ఊరి క్విజ్ కూడా వచ్చింది 🧠",
                            "kn": " ಹೊಸ ಊರಿನ ಕ್ವಿಜ್ ಕೂಡ ಬಂದಿದೆ 🧠"}[k] for k, v in body.items()}
    else:
        title = {"en": "🧠 This week's town quiz is out", "te": "🧠 ఈ వారం ఊరి క్విజ్ వచ్చింది", "kn": "🧠 ಈ ವಾರದ ಊರಿನ ಕ್ವಿಜ್ ಬಂದಿದೆ"}
        body = {"en": f"5 questions. How well do you know {h.name_en}?", "te": f"5 ప్రశ్నలు. {h.name_te} మీకెంత తెలుసు?",
                "kn": f"5 ಪ್ರಶ್ನೆ. {h.name_te} ನಿಮಗೆಷ್ಟು ಗೊತ್ತು?"}
        url = "/quiz"
    if monday:
        line = last_week_line(db, today)
        if line:
            body = {k: f"{line[k]}. {v}" for k, v in body.items()}
    return title, body, url


def claim_today(db: Session, today: str) -> bool:
    key = locations.key(KEY)
    db.execute(insert(SiteSetting).values(key=key, value={}).on_conflict_do_nothing(index_elements=["key"]))
    claimed = db.execute(text(
        "UPDATE site_settings SET value = jsonb_build_object('sent_on', CAST(:today AS text)) "
        "WHERE key = :key AND coalesce(value->>'sent_on', '') <> :today"), {"key": key, "today": today}).rowcount
    db.commit()
    return bool(claimed)


def send_if_due(db: Session) -> dict | None:
    from .push import send_topic

    now = svc.local_now()
    if (now.hour, now.minute) < SEND_AT:
        return None
    message = build(db)
    if message is None or not claim_today(db, now.date().isoformat()):
        return None
    title, body, url = message
    return send_topic(db, "games", title, body, url=url, tag=f"games-{now.date().isoformat()}")


def run_all_towns() -> None:
    for town in locations.published():
        try:
            with locations.using(town), SessionLocal() as db:
                result = send_if_due(db)
                if result:
                    log.info("game reminder sent for %s: %s", town.slug, result)
        except Exception:  # noqa: BLE001 - one town failing never stops the others
            log.exception("game reminder failed for %s", town.slug)


async def loop(every_seconds: int = 300) -> None:
    while True:
        await asyncio.to_thread(run_all_towns)
        await asyncio.sleep(every_seconds)
