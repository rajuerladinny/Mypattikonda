"""Two automatic home-page cards, with nothing for an editor to write:

- Scam alert of the week (app/scam_alerts.py), which turns over each Monday.
- Festival countdown: the next festival in the town's published events (kind "festival") or in its
  state's published holiday list (festivals and public holidays), up to three weeks ahead. While a
  festival event is on, it says so and asks people to share their photos.
"""

from __future__ import annotations

from datetime import datetime, time, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import services as svc
from ..db import get_db
from ..models import Event, Holiday
from ..scam_alerts import alert_for

router = APIRouter(prefix="/api", tags=["safety"])

AHEAD_DAYS = 21


@router.get("/scam-alert")
def scam_alert():
    return alert_for(svc.local_today())


@router.get("/countdown")
def countdown(db: Session = Depends(get_db)):
    """Up to three coming festivals, nearest first; days_left 0 means today, live means it is on now."""
    now = svc.local_now()
    tz, today = now.tzinfo, now.date()
    horizon = datetime.combine(today + timedelta(days=AHEAD_DAYS + 1), time.min, tz)
    out = []
    for e in db.scalars(select(Event).where(Event.status == "published", Event.kind == "festival",
                                            Event.weekly_weekday.is_(None), Event.starts_at < horizon)).all():
        start = e.starts_at.astimezone(tz)
        end = e.ends_at.astimezone(tz) if e.ends_at else datetime.combine(start.date() + timedelta(days=1), time.min, tz)
        if end <= now:
            continue
        live = start <= now
        out.append({"kind": "event", "id": e.id, "title_en": e.title_en, "title_te": e.title_te, "day": start.date(),
                    "ends": (end - timedelta(seconds=1)).date(), "days_left": 0 if live else (start.date() - today).days,
                    "live": live, "venue": e.venue, "time": None if e.all_day else start.strftime("%H:%M")})
    taken = {(x["day"], x["title_en"].lower()) for x in out}
    for h in db.scalars(select(Holiday).where(Holiday.status == "published", Holiday.kind.in_(("festival", "public")),
                                              Holiday.day >= today, Holiday.day <= today + timedelta(days=AHEAD_DAYS))
                        .order_by(Holiday.day)).all():
        if (h.day, h.name_en.lower()) in taken:
            continue
        taken.add((h.day, h.name_en.lower()))
        out.append({"kind": "holiday", "id": h.id, "title_en": h.name_en, "title_te": h.name_te, "day": h.day, "ends": h.day,
                    "days_left": (h.day - today).days, "live": h.day == today, "venue": None, "time": None})
    # A town's own festival (an event) comes before a state holiday on the same day.
    out.sort(key=lambda x: (x["days_left"], x["kind"] != "event"))
    return out[:3]
