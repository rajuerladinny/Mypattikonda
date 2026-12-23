"""Weekly digest: "This week in <town>" in one message, ready to forward on WhatsApp.

Built only from what the site already has for the week Monday to Sunday: last dates, the forecast, holidays,
events, notices, market prices, new jobs. Nothing is invented, and a part with nothing to say is left out.
The site publishes it by itself (app/week_page.py); once an editor saves their own text, that text stays.
The local-language text is Telugu, or Kannada for Karnataka towns.
"""

from __future__ import annotations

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
from ..models import Event, Holiday, Job, Notice, WeeklyDigest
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


def _weather(db: Session, today: date, week_end: date) -> list[tuple[str, str, str]]:
    """The rest of the week in two or three lines, from a forecast fetched just now or not at all."""
    f = weather.get_forecast(db)
    if not f or f.get("stale"):
        return []
    days = [(date.fromisoformat(d["date"]), d) for d in f["days"] if today.isoformat() <= d["date"] <= week_end.isoformat()]
    if not days:
        return []
    low, high = min(d["min_c"] for _, d in days), max(d["max_c"] for _, d in days)
    first, last = days[0][0], days[-1][0]
    out = [tuple(f"{_day(first, i)}{f' – {_day(last, i)}' if last > first else ''}: {low}–{high}°C" for i in range(3))]
    wet = [(day, d) for day, d in days if d["rain_mm"] >= RAIN_DAY_MM or (d["rain_prob"] or 0) >= weather.RAIN_ALERT_PROB]
    out.append(tuple(f"{L['rain'][i]}: " + ", ".join(_day(day, i) + (f" ({round(d['rain_mm'])} mm)" if d["rain_mm"] >= 1 else "") for day, d in wet)
                     for i in range(3)) if wet else L["dry"])
    for w in weather.warnings(f, today.isoformat(), days=7):
        if w["kind"] != "heavy_rain" and w["date"] <= week_end.isoformat():
            out.append(tuple(f"{w['title'][k]}: {_day(date.fromisoformat(w['date']), i)} ({round(w['value'])}°C)" for i, k in enumerate(("en", "te", "kn"))))
    return out


def is_quiet(texts: dict[str, str]) -> bool:
    """True when the week has nothing of its own to say, only the scam alert."""
    return L["quiet"][0] in texts["en"]


def build(db: Session, week_start: date) -> dict[str, str]:
    """{"en": ..., "te": ...} drafts for the week starting on that Monday, from published content only."""
    from .community import expand_events
    from .deadlines import local_text, upcoming
    from .panchang import state as panchang_state
    from .wishes import today_card

    h = locations.here()
    today = svc.local_today()
    local = 2 if h.second_lang == "kn" else 1
    tz = svc.local_now().tzinfo
    start = datetime.combine(week_start, datetime.min.time(), tz)
    end = start + timedelta(days=7)
    week_end = week_start + timedelta(days=6)

    # Last dates from today to the Sunday after this week: one that closes next Tuesday needs acting on now.
    closing = [d for d in upcoming(db, max(today, week_start)) if d.last_day <= week_end + timedelta(days=7)] if today <= week_end else []
    sky = _weather(db, max(today, week_start), week_end)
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

    out = {}
    for lang, i in (("en", 0), ("te", local)):
        def pick(en: str | None, te: str | None) -> str:
            return (te or en or "") if i else (en or "")
        town = h.name_en if i == 0 else (h.name_te or h.name_en)
        lines = [L["title"][i].format(town=town) + f" ({_day(week_start, i)} – {_day(week_end, i)})"]
        if closing:
            lines += ["", L["last_dates"][i]]
            for day, rows in groupby(closing[:MAX_ITEMS], key=lambda x: x.last_day):
                lines += [f"{_date(day, i)}:"] + [f"• {pick(x.title_en, local_text(x)[0])}" for x in rows]
            lines.append(locations.link("/deadlines"))
        if sky:
            lines += ["", L["weather"][i]] + [f"• {x[i]}" for x in sky]
        if special:
            lines += ["", L["special"][i]] + [f"• {_day(date.fromisoformat(x['date']), i)}: {x['name'][('en', 'te', 'kn')[i]]}" for x in special]
        if hol:
            lines += ["", L["holidays"][i]] + [f"• {_day(x.day, i)}: {pick(x.name_en, x.name_te)}" for x in hol[:MAX_ITEMS]]
        if events:
            lines += ["", L["events"][i]]
            for e in events[:MAX_ITEMS]:
                when = e.starts_at.astimezone(tz)
                d = L["weekly"][i].format(d=(EN_DAYS, TE_DAYS, KN_DAYS)[i][when.weekday()]) if e.weekly else _day(when.date(), i)
                t = "" if e.all_day else f" {when:%H:%M}"
                lines.append(f"• {d}{t}: {pick(e.title_en, e.title_te)}" + (f", {e.venue}" if e.venue else ""))
        if notices:
            lines += ["", L["notices"][i]]
            for n in notices:
                when = n.starts_at.astimezone(tz).date()
                lines.append(f"• {_day(when, i) + ': ' if when >= week_start else ''}{pick(n.title_en, n.title_te)}"
                             + (f" ({n.area})" if n.area else ""))
        if prices:
            lines += ["", L["prices"][i]] + [f"• {p['name_en'] if i != 1 else (p['name_te'] or p['name_en'])}: {p['en'] if i != 1 else p['te']}"
                                             for p in prices]
        if jobs:
            lines += ["", L["jobs"][i].format(n=jobs, s="" if jobs == 1 else "s")]
        if len(lines) == 1:
            lines += ["", L["quiet"][i]]
        # Scam alert of the week (turns over by itself each Monday).
        al, lg = alert_for(week_start), ("en", "te", "kn")[i]
        lines += ["", f"{L['scam'][i]}: {al['icon']} {al['title_' + lg]}", al["body_" + lg], al["help_" + lg]]
        lines += ["", L["more"][i], locations.link("/this-week")]
        out[lang] = "\n".join(lines)
    return out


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
