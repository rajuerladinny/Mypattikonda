"""Weekly digest: "This week in <town>" in one message, ready to forward on WhatsApp.

Built only from what the site already has for the week Monday to Sunday: last dates, the forecast, holidays,
events, notices, market prices, new jobs. Nothing is invented, and a part with nothing to say is left out.
The site publishes it by itself (app/week_page.py); once an editor saves their own text, that text stays.
The local-language text is Telugu, or Kannada for Karnataka towns.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from itertools import groupby

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import locations, panchang, weather
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import Deadline, Event, Holiday, Job, Notice, WeeklyDigest
from ..scam_alerts import alert_for

router = APIRouter(tags=["digest"])
editor = Depends(require_editor)

EN_DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
TE_DAYS = ("సోమ", "మంగళ", "బుధ", "గురు", "శుక్ర", "శని", "ఆది")
KN_DAYS = ("ಸೋಮ", "ಮಂಗಳ", "ಬುಧ", "ಗುರು", "ಶುಕ್ರ", "ಶನಿ", "ಭಾನು")
# (English, Telugu, Kannada) headings and phrases.
L = {
    "title": ("📰 *This week in {town}*", "📰 *ఈ వారం {town}*", "📰 *ಈ ವಾರ {town}*"),
    "last_dates": ("⏳ *Last dates*", "⏳ *చివరి తేదీలు*", "⏳ *ಕೊನೆಯ ದಿನಾಂಕಗಳು*"),
    "weather": ("🌦️ *Weather* (forecast: MET Norway)", "🌦️ *వాతావరణం* (అంచనా: MET Norway)", "🌦️ *ಹವಾಮಾನ* (ಮುನ್ಸೂಚನೆ: MET Norway)"),
    "one_last": ("Last date", "చివరి తేదీ", "ಕೊನೆಯ ದಿನಾಂಕ"),
    "many_last": ("{n} last dates, the first on {d}", "{n} చివరి తేదీలు, మొదటిది {d}", "{n} ಕೊನೆಯ ದಿನಾಂಕಗಳು, ಮೊದಲನೆಯದು {d}"),
    "until": ("until {d}", "{d} వరకు", "{d} ವರೆಗೆ"),
    "rain": ("Rain likely", "వర్షం అవకాశం", "ಮಳೆ ಸಾಧ್ಯತೆ"),
    "dry": ("Little or no rain expected", "వర్షం దాదాపు ఉండదు", "ಮಳೆ ಬಹುತೇಕ ಇಲ್ಲ"),
    "special": ("🪔 *Special days*", "🪔 *ప్రత్యేక రోజులు*", "🪔 *ವಿಶೇಷ ದಿನಗಳು*"),
    "holidays": ("🎉 *Holidays and festivals*", "🎉 *సెలవులు, పండుగలు*", "🎉 *ರಜೆಗಳು, ಹಬ್ಬಗಳು*"),
    "events": ("📅 *Events*", "📅 *కార్యక్రమాలు*", "📅 *ಕಾರ್ಯಕ್ರಮಗಳು*"),
    "notices": ("📢 *Notices*", "📢 *ప్రకటనలు*", "📢 *ಪ್ರಕಟಣೆಗಳು*"),
    "prices": ("🍅 *Market prices today*", "🍅 *నేటి మార్కెట్ ధరలు*", "🍅 *ಇಂದಿನ ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು*"),
    "jobs": ("💼 {n} new job{s} posted this week", "💼 ఈ వారం {n} కొత్త ఉద్యోగాలు", "💼 ಈ ವಾರ {n} ಹೊಸ ಉದ್ಯೋಗಗಳು"),
    "weekly": ("every {d}", "ప్రతి {d}", "ಪ್ರತಿ {d}"),
    "more": ("More, and every day's update:", "మరిన్ని, రోజువారీ సమాచారం:", "ಇನ್ನಷ್ಟು, ಪ್ರತಿದಿನದ ಮಾಹಿತಿ:"),
    "scam": ("⚠️ *Scam alert of the week*", "⚠️ *ఈ వారం మోసం హెచ్చరిక*", "⚠️ *ಈ ವಾರದ ಮೋಸ ಎಚ್ಚರಿಕೆ*"),
    "quiet": ("A quiet week: nothing new on the site yet.", "ప్రశాంత వారం: సైట్‌లో ఇంకా కొత్తవి లేవు.", "ಶಾಂತ ವಾರ: ಸೈಟ್‌ನಲ್ಲಿ ಇನ್ನೂ ಹೊಸದೇನೂ ಇಲ್ಲ."),
}
MONTHS = (("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"),
          ("జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జూలై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"),
          ("ಜನವರಿ", "ಫೆಬ್ರವರಿ", "ಮಾರ್ಚ್", "ಏಪ್ರಿಲ್", "ಮೇ", "ಜೂನ್", "ಜುಲೈ", "ಆಗಸ್ಟ್", "ಸೆಪ್ಟೆಂಬರ್", "ಅಕ್ಟೋಬರ್", "ನವೆಂಬರ್", "ಡಿಸೆಂಬರ್"))
MAX_ITEMS = 6
PUSH_CHARS = 180  # what a phone shows of a message
RAIN_DAY_MM = 2.5  # India's weather office counts a day with this much as a rainy day


def week_of(d: date) -> date:
    """The Monday of the week a digest covers: this week, or next week from Saturday on."""
    monday = d - timedelta(days=d.weekday())
    return monday + timedelta(days=7) if d.weekday() >= 5 else monday


def _day(d: date, i: int) -> str:
    names = (EN_DAYS, TE_DAYS, KN_DAYS)[i]
    return f"{names[d.weekday()]} {d.day}"


def _date(d: date, i: int) -> str:
    return f"{_day(d, i)} {MONTHS[i][d.month - 1]}"


def _weather(db: Session, today: date, week_end: date) -> tuple[list[tuple[str, str, str]], list[tuple[str, str, str]]]:
    """The rest of the week in two or three lines, from a forecast fetched just now or not at all, and those of
    them worth a phone message: rain and very hot days."""
    f = weather.get_forecast(db)
    if not f or f.get("stale"):
        return [], []
    days = [(date.fromisoformat(d["date"]), d) for d in f["days"] if today.isoformat() <= d["date"] <= week_end.isoformat()]
    if not days:
        return [], []
    low, high = min(d["min_c"] for _, d in days), max(d["max_c"] for _, d in days)
    first, last = days[0][0], days[-1][0]
    out = [tuple(f"{_day(first, i)}{f' – {_day(last, i)}' if last > first else ''}: {low}–{high}°C" for i in range(3))]
    wet = [(day, d) for day, d in days if d["rain_mm"] >= RAIN_DAY_MM or (d["rain_prob"] or 0) >= weather.RAIN_ALERT_PROB]
    out.append(tuple(f"{L['rain'][i]}: " + ", ".join(_day(day, i) + (f" ({round(d['rain_mm'])} mm)" if d["rain_mm"] >= 1 else "") for day, d in wet)
                     for i in range(3)) if wet else L["dry"])
    for w in weather.warnings(f, today.isoformat(), days=7):
        if w["kind"] != "heavy_rain" and w["date"] <= week_end.isoformat():
            out.append(tuple(f"{w['title'][k]}: {_day(date.fromisoformat(w['date']), i)} ({round(w['value'])}°C)" for i, k in enumerate(("en", "te", "kn"))))
    return out, out[1 if wet else 2:]


def is_quiet(texts: dict[str, str]) -> bool:
    """True when the week has nothing of its own to say, only the scam alert."""
    return L["quiet"][0] in texts["en"]


@dataclass
class Week:
    """What the site has for one week, from published content only."""

    closing: list[Deadline]
    sky: list[tuple[str, str, str]]
    warn: list[tuple[str, str, str]]
    special: list[dict]
    holidays: list[Holiday]
    events: list[EventOut]
    notices: list[Notice]
    prices: list[dict]
    jobs: int


def _pick(en: str | None, own: str | None, i: int) -> str:
    return (own or en or "") if i else (en or "")


def _event_days(e: EventOut, week_start: date, i: int) -> str:
    """"Fri 15", "Fri 15 – Sun 24 Jan" for one of several days, "until Sun 24 Jan" once it has begun."""
    tz = svc.local_now().tzinfo
    first = e.starts_at.astimezone(tz).date()
    last = e.ends_at.astimezone(tz).date() if e.ends_at else first
    if last <= first:
        return _day(first, i)
    return L["until"][i].format(d=_date(last, i)) if first < week_start else f"{_day(first, i)} – {_date(last, i)}"


def gather(db: Session, week_start: date) -> Week:
    from .community import expand_events
    from .deadlines import upcoming
    from .panchang import state as panchang_state
    from .wishes import today_card

    h = locations.here()
    today = svc.local_today()
    tz = svc.local_now().tzinfo
    start = datetime.combine(week_start, datetime.min.time(), tz)
    end = start + timedelta(days=7)
    week_end = week_start + timedelta(days=6)

    # Last dates from today to the Sunday after this week: one that closes next Tuesday needs acting on now.
    closing = [d for d in upcoming(db, max(today, week_start)) if d.last_day <= week_end + timedelta(days=7)] if today <= week_end else []
    sky, warn = _weather(db, max(today, week_start), week_end)
    special = panchang.special_days(week_start, 7, h.latitude, h.longitude) if panchang_state(db)["on"] else []
    hol = db.scalars(select(Holiday).where(Holiday.status == "published", Holiday.day >= week_start, Holiday.day <= week_end)
                     .order_by(Holiday.day, Holiday.kind)).all()
    evs = [e for e in expand_events(list(db.scalars(select(Event).where(Event.status == "published")).all()), start, 6)
           if e.starts_at.astimezone(tz) < end]
    seen_weekly: set[int] = set()
    events = []
    for e in evs:  # a weekly event (market day) once, not every day it repeats
        if e.weekly:
            if e.id in seen_weekly:
                continue
            seen_weekly.add(e.id)
        events.append(e)
    notices = db.scalars(select(Notice).where(Notice.status == "published", Notice.starts_at < end,
                                              (Notice.ends_at.is_(None)) | (Notice.ends_at >= start))
                         .order_by(Notice.starts_at).limit(MAX_ITEMS)).all()
    prices = today_card(db)["prices"][:3]
    jobs = db.scalar(select(func.count()).select_from(Job).where(
        Job.status == "published", Job.published_at >= start - timedelta(days=7), Job.published_at < end)) or 0
    return Week(closing, sky, warn, special, list(hol), events, list(notices), prices, jobs)


def build(db: Session, week_start: date) -> dict[str, str]:
    """{"en": ..., "te": ...} for the week starting on that Monday."""
    from .deadlines import local_text

    h = locations.here()
    tz = svc.local_now().tzinfo
    w = gather(db, week_start)
    week_end = week_start + timedelta(days=6)
    out = {}
    for lang, i in (("en", 0), ("te", {"te": 1, "kn": 2}.get(h.second_lang, 0))):
        town = h.name_en if i == 0 else (h.name_te or h.name_en)
        lines = [L["title"][i].format(town=town) + f" ({_day(week_start, i)} – {_day(week_end, i)})"]
        if w.closing:
            lines += ["", L["last_dates"][i]]
            for day, rows in groupby(w.closing[:MAX_ITEMS], key=lambda x: x.last_day):
                lines += [f"{_date(day, i)}:"] + [f"• {_pick(x.title_en, local_text(x)[0], i)}" for x in rows]
            lines.append(locations.link("/deadlines"))
        if w.sky:
            lines += ["", L["weather"][i]] + [f"• {x[i]}" for x in w.sky]
        if w.special:
            lines += ["", L["special"][i]] + [f"• {_day(date.fromisoformat(x['date']), i)}: {x['name'][('en', 'te', 'kn')[i]]}" for x in w.special]
        if w.holidays:
            lines += ["", L["holidays"][i]] + [f"• {_day(x.day, i)}: {_pick(x.name_en, x.name_te, i)}" for x in w.holidays[:MAX_ITEMS]]
        if w.events:
            lines += ["", L["events"][i]]
            for e in w.events[:MAX_ITEMS]:
                when = e.starts_at.astimezone(tz)
                d = L["weekly"][i].format(d=(EN_DAYS, TE_DAYS, KN_DAYS)[i][when.weekday()]) if e.weekly else _event_days(e, week_start, i)
                t = "" if e.all_day else f" {when:%H:%M}"
                lines.append(f"• {d}{t}: {_pick(e.title_en, e.title_te, i)}" + (f", {e.venue}" if e.venue else ""))
        if w.notices:
            lines += ["", L["notices"][i]]
            for n in w.notices:
                when = n.starts_at.astimezone(tz).date()
                lines.append(f"• {_day(when, i) + ': ' if when >= week_start else ''}{_pick(n.title_en, n.title_te, i)}"
                             + (f" ({n.area})" if n.area else ""))
        if w.prices:
            lines += ["", L["prices"][i]] + [f"• {p['name_en'] if i != 1 else (p['name_te'] or p['name_en'])}: {p['en'] if i != 1 else p['te']}"
                                             for p in w.prices]
        if w.jobs:
            lines += ["", L["jobs"][i].format(n=w.jobs, s="" if w.jobs == 1 else "s")]
        if len(lines) == 1:
            lines += ["", L["quiet"][i]]
        # Scam alert of the week (turns over by itself each Monday).
        al, lg = alert_for(week_start), ("en", "te", "kn")[i]
        lines += ["", f"{L['scam'][i]}: {al['icon']} {al['title_' + lg]}", al["body_" + lg], al["help_" + lg]]
        lines += ["", L["more"][i], locations.link("/this-week")]
        out[lang] = "\n".join(lines)
    return out


def headline(db: Session, week_start: date) -> tuple[str, str, str] | None:
    """The week in one phone message (English, Telugu, Kannada), or None when nothing in it needs anyone's attention."""
    from .deadlines import local_text

    w, tz = gather(db, week_start), svc.local_now().tzinfo
    # An open-ended notice stays on the page, but is news on the phone only once.
    begins = [e for e in w.events if e.starts_at.astimezone(tz).date() >= week_start]
    new = [n for n in w.notices if n.starts_at.astimezone(tz).date() >= week_start - timedelta(days=7)]
    out = []
    for i in range(3):
        parts = []
        if len(w.closing) == 1:
            parts.append(f"⏳ {L['one_last'][i]} {_date(w.closing[0].last_day, i)}: {_pick(w.closing[0].title_en, local_text(w.closing[0])[0], i)}")
        elif w.closing:
            parts.append("⏳ " + L["many_last"][i].format(n=len(w.closing), d=_date(w.closing[0].last_day, i)))
        parts += [x[i] for x in w.warn]
        parts += [f"🪔 {_day(date.fromisoformat(x['date']), i)}: {x['name'][('en', 'te', 'kn')[i]]}" for x in w.special]
        parts += [f"🎉 {_day(x.day, i)}: {_pick(x.name_en, x.name_te, i)}" for x in w.holidays[:2]]
        parts += [f"📅 {_event_days(e, week_start, i)}: {_pick(e.title_en, e.title_te, i)}" for e in begins[:2]]
        parts += [f"📢 {_pick(n.title_en, n.title_te, i)}" + (f" ({n.area})" if n.area else "") for n in new[:2]]
        if not parts:
            return None
        text = parts[0][:PUSH_CHARS]
        for p in parts[1:]:
            if len(text) + len(p) + 3 <= PUSH_CHARS:
                text += f" · {p}"
        out.append(text)
    return out[0], out[1], out[2]


class DigestOut(BaseModel):
    id: int | None = None
    week_start: date
    text_en: str
    text_te: str | None
    status: str
    published_at: datetime | None = None
    by_site: bool = False


def _out(d: WeeklyDigest) -> DigestOut:
    return DigestOut(id=d.id, week_start=d.week_start, text_en=d.text_en, text_te=d.text_te, status=d.status,
                     published_at=d.published_at, by_site=d.by_site)


def _monday(week: date) -> date:
    if week.weekday() != 0:
        raise HTTPException(422, "A week starts on a Monday.")
    return week


# ---------- public ----------

@router.get("/api/this-week")
def this_week(week: date | None = None, db: Session = Depends(get_db)):
    """The latest published digest (or the one for ``week``), and the dates of earlier ones."""
    q = select(WeeklyDigest).where(WeeklyDigest.status == "published")
    d = db.scalar((q.where(WeeklyDigest.week_start == week) if week else q).order_by(WeeklyDigest.week_start.desc()).limit(1))
    if week and d is None:
        raise HTTPException(404, "No digest for that week.")
    earlier = db.scalars(select(WeeklyDigest.week_start).where(WeeklyDigest.status == "published")
                         .order_by(WeeklyDigest.week_start.desc()).limit(12)).all()
    return {"digest": _out(d) if d else None, "weeks": earlier}


# ---------- editors ----------

@router.get("/api/admin/digest", dependencies=[editor])
def admin_digest(week: date | None = None, db: Session = Depends(get_db)):
    """The saved digest for the week (this or next), or a fresh draft built from the site, plus a fresh
    draft anyway so the editor can pull in anything added since."""
    wk = _monday(week) if week else week_of(svc.local_today())
    saved = db.scalar(select(WeeklyDigest).where(WeeklyDigest.week_start == wk))
    fresh = build(db, wk)
    recent = db.scalars(select(WeeklyDigest).order_by(WeeklyDigest.week_start.desc()).limit(8)).all()
    return {"week_start": wk, "saved": _out(saved) if saved else None, "draft": {"text_en": fresh["en"], "text_te": fresh["te"]},
            "recent": [{"week_start": r.week_start, "status": r.status} for r in recent]}


class DigestIn(BaseModel):
    text_en: str = Field(min_length=10, max_length=4000)
    text_te: str | None = Field(default=None, max_length=4000)


@router.put("/api/admin/digest/{week}", response_model=DigestOut, dependencies=[editor])
def save_digest(week: date, data: DigestIn, db: Session = Depends(get_db)):
    wk = _monday(week)
    d = db.scalar(select(WeeklyDigest).where(WeeklyDigest.week_start == wk))
    if d is None:
        d = WeeklyDigest(week_start=wk, status="draft", text_en="")
        db.add(d)
    d.text_en, d.text_te = data.text_en.strip(), (data.text_te or "").strip() or None
    d.by_site = False  # an editor's own words: the site leaves them alone from now on
    db.commit()
    return _out(d)


@router.post("/api/admin/digest/{week}/status/{value}", response_model=DigestOut, dependencies=[editor])
def digest_status(week: date, value: str, db: Session = Depends(get_db)):
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    d = db.scalar(select(WeeklyDigest).where(WeeklyDigest.week_start == _monday(week)))
    if d is None:
        raise HTTPException(404, "Save the digest first.")
    d.status = value
    if value == "published" and d.published_at is None:
        d.published_at = svc.local_now()
    db.commit()
    return _out(d)
