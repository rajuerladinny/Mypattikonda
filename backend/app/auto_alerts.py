"""Phone alerts that need no editor: worked out by the site itself, once per town.

- Weather: heat and heavy-rain warnings from MET Norway's forecast (app/weather.py), the evening before
  (from 6 pm), or in the morning (6 to 10 am) when a warning first appears for the same day.
- Tithi: Ekadashi, Purnima and Amavasya from the calculated panchangam (app/panchang.py), the evening
  before. Only while an admin has the panchangam switched on (it was compared with a printed one).

Each alert is claimed in the database before it is sent, so two server processes never both send it.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import date, datetime, timedelta

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from . import locations, panchang, weather
from . import services as svc
from .db import SessionLocal
from .models import SiteSetting

log = logging.getLogger(__name__)
EVENING = range(18, 23)  # 6 pm to 10:59 pm: about tomorrow
MORNING = range(6, 11)  # 6 am to 10:59 am: about today, if it was not sent the evening before
KEY = "auto_alerts_sent"


def claim(db: Session, mark: str) -> bool:
    """Mark this alert as sent in the current town. True only for the one process that did it."""
    key = locations.key(KEY)
    db.execute(insert(SiteSetting).values(key=key, value={"sent": []}).on_conflict_do_nothing(index_elements=["key"]))
    done = db.execute(text(
        "UPDATE site_settings SET value = jsonb_build_object('sent', (coalesce(value->'sent', '[]'::jsonb) || jsonb_build_array(CAST(:m AS text)))) "
        "WHERE key = :key AND NOT coalesce(value->'sent', '[]'::jsonb) @> jsonb_build_array(CAST(:m AS text))"), {"key": key, "m": mark}).rowcount
    db.commit()
    return bool(done)


def _when(day: date, today: date) -> tuple[str, str, str]:
    return ("Today", "ఈరోజు", "ಇಂದು") if day == today else ("Tomorrow", "రేపు", "ನಾಳೆ")


# ---------- weather ----------

def weather_due(db: Session, now: datetime, forecast: dict | None) -> list[dict]:
    today = now.date()
    want = []
    if now.hour in EVENING:
        want.append(today + timedelta(days=1))
    if now.hour in MORNING:
        want.append(today)
    days = {d.isoformat() for d in want}
    return [w for w in weather.warnings(forecast, today.isoformat()) if w["date"] in days]


def weather_message(w: dict, today: date) -> tuple[dict, dict]:
    when = _when(date.fromisoformat(w["date"]), today)
    unit = "°C" if w["kind"] != "heavy_rain" else " mm"
    icon = "🌧️" if w["kind"] == "heavy_rain" else "🥵"
    value = f"{round(w['value'])}{unit}"
    title = {k: f"{icon} {when[i]}: {w['title'][k]} ({value})" for i, k in enumerate(("en", "te", "kn"))}
    return title, dict(w["tips"])


def send_weather(db: Session, now: datetime, forecast: dict | None) -> int:
    from .push import send_topic

    sent = 0
    for w in weather_due(db, now, forecast):
        kind = "rain" if w["kind"] == "heavy_rain" else "heat"  # extreme heat after a heat alert is not sent twice
        if claim(db, f"weather:{w['date']}:{kind}"):
            title, body = weather_message(w, now.date())
            send_topic(db, "weather", title, body, url="/weather", tag=f"wx-{w['date']}-{kind}")
            sent += 1
    return sent


# ---------- Ekadashi, Purnima, Amavasya ----------

def tithi_due(now: datetime) -> list[dict]:
    if now.hour not in EVENING:
        return []
    h = locations.here()
    tomorrow = now.date() + timedelta(days=1)
    return panchang.special_days(tomorrow, 1, h.latitude, h.longitude)


TITHI_TIP = {
    "ekadashi": ("Those who fast break it the next morning (Dwadashi). Your temple may observe it a day apart.",
                 "ఉపవాసం ఉండేవారు మరుసటి రోజు (ద్వాదశి) ఉదయం విరమిస్తారు. మీ ఆలయం ఒక రోజు తేడాతో పాటించవచ్చు.",
                 "ಉಪವಾಸ ಮಾಡುವವರು ಮರುದಿನ (ದ್ವಾದಶಿ) ಬೆಳಿಗ್ಗೆ ಮುಗಿಸುತ್ತಾರೆ. ನಿಮ್ಮ ದೇವಾಲಯ ಒಂದು ದಿನದ ಅಂತರದಲ್ಲಿ ಆಚರಿಸಬಹುದು."),
    "purnima": ("Full moon day. Satyanarayana vratam and temple visits are common.",
                "పౌర్ణమి. సత్యనారాయణ వ్రతం, ఆలయ దర్శనాలు చేస్తారు.",
                "ಹುಣ್ಣಿಮೆ. ಸತ್ಯನಾರಾಯಣ ವ್ರತ, ದೇವಾಲಯ ದರ್ಶನ ಮಾಡುತ್ತಾರೆ."),
    "amavasya": ("New moon day. Many offer tarpanam to their elders.",
                 "అమావాస్య. చాలామంది పెద్దలకు తర్పణం విడుస్తారు.",
                 "ಅಮಾವಾಸ್ಯೆ. ಅನೇಕರು ಹಿರಿಯರಿಗೆ ತರ್ಪಣ ಬಿಡುತ್ತಾರೆ."),
}


def tithi_message(s: dict, today: date) -> tuple[dict, dict]:
    when = _when(date.fromisoformat(s["date"]), today)
    icon = {"ekadashi": "🪔", "purnima": "🌕", "amavasya": "🌑"}[s["kind"]]
    title = {k: f"{icon} {when[i]}: {s['name'][k]}" for i, k in enumerate(("en", "te", "kn"))}
    body = dict(zip(("en", "te", "kn"), TITHI_TIP[s["kind"]]))
    return title, body


def send_tithi(db: Session, now: datetime) -> int:
    from .push import send_topic
    from .routers.panchang import state

    if not state(db)["on"]:
        return 0
    sent = 0
    for s in tithi_due(now):
        if claim(db, f"tithi:{s['date']}:{s['kind']}"):
            title, body = tithi_message(s, now.date())
            send_topic(db, "tithi", title, body, url="/timings", tag=f"tithi-{s['date']}")
            sent += 1
    return sent


# ---------- Sunday evening: prices this week ----------

def send_price_week(db: Session, now: datetime) -> int:
    """Every Sunday evening, the week's biggest price moves at the town's market, to phones that chose prices."""
    from . import mandi, price_trends
    from .push import send_topic

    if now.weekday() != 6 or now.hour not in EVENING:
        return 0
    market = locations.here().mandi_market
    if market not in mandi.MARKETS:
        return 0
    lines = price_trends.summary_lines(price_trends.week(db, market, now.date()))
    if not lines["en"]:
        return 0  # not enough market days to compare: say nothing rather than guess
    year, wk, _ = now.date().isocalendar()
    if not claim(db, f"prices-week:{year}-{wk}"):
        return 0
    en, te = mandi.MARKETS[market]
    title = {"en": f"📊 Prices this week · {en} market", "te": f"📊 ఈ వారం ధరలు · {te} మార్కెట్", "kn": f"📊 ಈ ವಾರದ ಬೆಲೆಗಳು · {en}"}
    body = {k: f"{v} (vs last week)" if k == "en" else f"{v} (గత వారంతో పోలిస్తే)" if k == "te" else f"{v} (ಕಳೆದ ವಾರಕ್ಕೆ ಹೋಲಿಸಿದರೆ)"
            for k, v in lines.items()}
    send_topic(db, "prices", title, body, url="/market-prices#week", tag=f"prices-week-{year}-{wk}")
    return 1


# ---------- Sunday evening: the week ahead ----------

def send_week(db: Session, now: datetime) -> int:
    """One message on Sunday evening about the coming week, to phones that chose it. A week with nothing that
    needs anyone's attention sends nothing. The tap opens next week's page, so that is written first."""
    from sqlalchemy import select

    from . import week_page
    from .models import PushSubscription, WeeklyDigest
    from .push import send_topic
    from .routers.digest import headline

    if now.weekday() != 6 or now.hour not in EVENING:
        return 0
    if not db.scalar(select(PushSubscription.id).where(PushSubscription.topics.contains(["week"])).limit(1)):
        return 0
    monday = now.date() + timedelta(days=1)
    body = headline(db, monday)
    if not body:
        return 0
    week_page.write(db, now, monday)
    page = db.scalar(select(WeeklyDigest).where(WeeklyDigest.week_start == monday))
    if page is None or page.status != "published":  # an editor is still writing that week, or hid it
        return 0
    tag = f"week-{monday}"
    if not claim(db, tag):
        return 0
    h = locations.here()
    own = h.name_te or h.name_en
    title = {"en": f"📰 Your week in {h.name_en}", "te": f"📰 ఈ వారం {own}", "kn": f"📰 ಈ ವಾರ {own}"}
    send_topic(db, "week", title, dict(zip(("en", "te", "kn"), body)), url="/this-week", tag=tag)
    return 1


def send_event_eve(db: Session, now: datetime) -> int:
    """One opt-in digest per audience, using the same local calendar as the events page."""
    from sqlalchemy import select
    from sqlalchemy.orm import selectinload

    from .models import Event, Place, PushSubscription
    from .push import send_topic
    from .routers.community import expand_events

    if now.hour not in EVENING:
        return 0
    audience = select(PushSubscription.area_id).where(PushSubscription.topics.contains(["event_eve"])).distinct()
    areas = set(db.scalars(audience))
    if not areas:
        return 0
    start = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=1)
    events = list(db.scalars(select(Event).where(
        Event.status == "published", Event.starts_at < end,
        (Event.starts_at >= start) | Event.weekly_weekday.is_not(None)
    ).options(selectinload(Event.place).selectinload(Place.category)).order_by(Event.id)))
    targets = {e.id: e.town_id or (e.place.town_id if e.place else None) for e in events}
    groups = {}
    for item in expand_events(events, start, 1):
        if start <= item.starts_at < end:
            area = targets[item.id] if locations.here().kind == "city" else None
            if area is None or area in areas:
                groups.setdefault(area, []).append(item)
    sent = 0
    for area, items in groups.items():
        tag = f"event-eve-{start.date()}-{area or 0}"
        if not claim(db, tag):
            continue
        title = {"en": f"Tomorrow · {len(items)}", "te": f"రేపు · {len(items)}", "kn": f"ನಾಳೆ · {len(items)}"}
        body = {lang: " · ".join((x.title_te if lang != "en" else None) or x.title_en for x in items[:3])[:180]
                for lang in title}
        send_topic(db, "event_eve", title, body, url="/events", area_id=area, tag=tag,
                   ttl=int((start - now).total_seconds()))
        sent += 1
    return sent


# ---------- loop ----------

def send_rentals(db: Session, now: datetime) -> int:
    """One digest per opted-in area for the 24 hours ending at 6 pm IST."""
    from sqlalchemy import func, select

    from .models import Property, PushSubscription, Town
    from .push import send_topic

    if now.hour not in EVENING or locations.here().kind != "city":
        return 0
    end = now.replace(hour=18, minute=0, second=0, microsecond=0)
    audience = select(PushSubscription.area_id).where(PushSubscription.topics.contains(["rentals"]))
    rows = db.execute(select(Town.id, Town.name_en, func.count(Property.id)).join(Property, Property.town_id == Town.id)
                      .where(Town.id.in_(audience), Town.kind == "area", Town.status == "published",
                             Property.deal == "rent", Property.status == "published", Property.resolved_at.is_(None),
                             Property.expires_on >= now.date(), Property.published_at >= end - timedelta(days=1),
                             Property.published_at < end).group_by(Town.id, Town.name_en)).all()
    sent = 0
    for area, name, count in rows:
        tag = f"rentals-{area}-{end.date()}"
        if not claim(db, tag):
            continue
        title = {"en": "New rentals", "te": "కొత్త అద్దె ప్రకటనలు", "kn": "ಹೊಸ ಬಾಡಿಗೆ ಜಾಹೀರಾತುಗಳು"}
        send_topic(db, "rentals", title, {"en": f"{name} · {count}"}, url="/rentals",
                   area_id=area, tag=tag, ttl=12 * 3600)
        sent += 1
    return sent


def run_town(db: Session, now: datetime | None = None) -> int:
    from .contest_alerts import send_open
    from .exam_timetables import send_eve

    now = now or svc.local_now()
    n = send_open(db, now) + send_tithi(db, now) + send_price_week(db, now) + send_event_eve(db, now) + send_eve(db, now) + send_week(db, now)
    n += send_rentals(db, now)
    if now.hour in EVENING or now.hour in MORNING:
        n += send_weather(db, now, weather.get_forecast(db))
    return n


def run_all_towns() -> None:
    for town in locations.published():
        try:
            with locations.using(town), SessionLocal() as db:
                n = run_town(db)
                if n:
                    log.info("automatic alerts sent for %s: %s", town.slug, n)
        except Exception:  # noqa: BLE001
            log.exception("automatic alerts failed for %s", town.slug)
    try:
        from .contest_alerts import remind

        with locations.using(locations.default()), SessionLocal() as db:
            remind(db, svc.local_now())
    except Exception:  # noqa: BLE001
        log.exception("photo reminder failed")
    try:
        from .message_alerts import send_new

        with locations.using(locations.default()), SessionLocal() as db:
            send_new(db, svc.local_now())
    except Exception:  # noqa: BLE001
        log.exception("new message alert failed")


async def loop(every_seconds: int = 900) -> None:
    while True:
        await asyncio.to_thread(run_all_towns)
        await asyncio.sleep(every_seconds)
