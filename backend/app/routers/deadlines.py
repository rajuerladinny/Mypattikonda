"""Last dates people must not miss: exam applications, admissions, scheme applications, document drives
(ration card e-KYC, Aadhaar linking) and tax filings.

Every last date is entered by an editor from the official page and is a draft until they have checked it
there. Only pages on government or university sites (and a few official exam bodies) can be published,
so a rumour forwarded on WhatsApp never becomes a "last date" here. Rows belong to the town's state;
central ones (NEET, income tax) show everywhere.

Phones that chose "Last dates" get a reminder 3 days before and on the day before, each once per town,
from 9 am. Anyone can add a last date to their phone's calendar (an .ics file).
"""

from __future__ import annotations

import asyncio
import logging
from datetime import date, datetime, timezone
from typing import Literal
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import null, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import check_shared, require_editor, shared_admin
from ..db import SessionLocal, get_db
from ..models import AdminUser, Deadline, SiteSetting

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["deadlines"])
editor = Depends(require_editor)
shared = Depends(shared_admin)
Kind = Literal["exam", "admission", "scheme", "documents", "tax", "other"]

# Government, university and research sites end in these; the others are official bodies that recruit or
# run exams on their own domains.
OFFICIAL_SUFFIXES = ("gov.in", "nic.in", "ac.in", "edu.in", "res.in", "gov")
OFFICIAL_HOSTS = ("ibps.in", "sbi.co.in", "rbi.org.in", "tirumala.org")
REMIND_DAYS = (3, 1)
REMIND_FROM_HOUR = 9
RECENT_DAYS = 7  # closed ones stay listed (greyed) this long, for people who come late


def official(url: str) -> bool:
    u = urlparse(url)
    host = (u.hostname or "").lower()
    return u.scheme == "https" and any(host == h or host.endswith("." + h) for h in OFFICIAL_SUFFIXES + OFFICIAL_HOSTS)


class DeadlineOut(BaseModel):
    id: int
    kind: str
    title_en: str
    title_te: str | None
    body_en: str | None
    body_te: str | None
    opens_on: date | None
    last_day: date
    days_left: int
    source_url: str
    checked_on: date | None
    everywhere: bool


class DeadlineAdminOut(DeadlineOut):
    title_kn: str | None
    body_kn: str | None
    status: str
    official: bool


def local_text(d: Deadline) -> tuple[str | None, str | None]:
    """Title and text in this town's language. An all-India row holds Telugu and Kannada; a Kannada town
    gets the Kannada (or English when there is none), never the Telugu."""
    if d.state is None and locations.here().second_lang == "kn":
        return d.title_kn, d.body_kn
    if d.state is None and locations.here().second_lang == "hi":
        return None, None
    return d.title_te, d.body_te


def out(d: Deadline, today: date, admin: bool = False) -> DeadlineOut:
    title, body = (d.title_te, d.body_te) if admin else local_text(d)
    data = dict(id=d.id, kind=d.kind, title_en=d.title_en, title_te=title, body_en=d.body_en, body_te=body,
                opens_on=d.opens_on, last_day=d.last_day, days_left=(d.last_day - today).days, source_url=d.source_url,
                checked_on=d.checked_on, everywhere=d.state is None)
    return DeadlineAdminOut(**data, status=d.status, official=official(d.source_url),
                            title_kn=d.title_kn, body_kn=d.body_kn) if admin else DeadlineOut(**data)


def upcoming(db: Session, today: date, recent: int = 0, limit: int | None = None) -> list[Deadline]:
    q = (select(Deadline).where(Deadline.status == "published", Deadline.last_day >= date.fromordinal(today.toordinal() - recent))
         .order_by(Deadline.last_day, Deadline.title_en))
    return list(db.scalars(q.limit(limit) if limit else q).all())


@router.get("/deadlines", response_model=list[DeadlineOut])
def deadlines(kind: Kind | None = None, db: Session = Depends(get_db)):
    """Open ones first (soonest last date first), then those closed in the past week."""
    today = svc.local_today()
    rows = [d for d in upcoming(db, today, recent=RECENT_DAYS) if not kind or d.kind == kind]
    rows.sort(key=lambda d: (d.last_day < today, d.last_day.toordinal() * (-1 if d.last_day < today else 1)))
    return [out(d, today) for d in rows]


def soon(db: Session, within: int = 10, limit: int = 3) -> list[dict]:
    """The next few last dates within `within` days, for the home page."""
    today = svc.local_today()
    return [out(d, today).model_dump(mode="json") for d in upcoming(db, today, limit=limit) if (d.last_day - today).days <= within]


@router.get("/deadlines/soon")
def deadlines_soon(db: Session = Depends(get_db)):
    return soon(db)


def ics(d: Deadline, base: str) -> str:
    """An all-day event on the last date, with an alarm two days before at 9 am."""
    def esc(s: str) -> str:
        return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")
    nxt = date.fromordinal(d.last_day.toordinal() + 1)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    desc = f"Last date. Check and apply only on the official site: {d.source_url}"
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mana Ooru//Last dates//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
        "BEGIN:VEVENT", f"UID:deadline-{d.id}@{urlparse(base).hostname or 'manaooru'}", f"DTSTAMP:{stamp}",
        f"DTSTART;VALUE=DATE:{d.last_day:%Y%m%d}", f"DTEND;VALUE=DATE:{nxt:%Y%m%d}",
        f"SUMMARY:{esc('Last date: ' + d.title_en)}", f"DESCRIPTION:{esc(desc)}", f"URL:{d.source_url}",
        "TRANSP:TRANSPARENT",
        "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{esc('Last date in 2 days: ' + d.title_en)}", "TRIGGER:-P1DT15H", "END:VALARM",
        "END:VEVENT", "END:VCALENDAR",
    ]
    return "\r\n".join(lines) + "\r\n"


@router.get("/deadlines/{did}.ics")
def deadline_ics(did: int, db: Session = Depends(get_db)):
    d = db.get(Deadline, did)
    if not d or d.status != "published":
        raise HTTPException(404, "Not found.")
    body = ics(d, locations.link("/deadlines"))
    return Response(body, media_type="text/calendar; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="last-date-{d.id}.ics"', "Cache-Control": "public, max-age=3600"})


# ---------- editors ----------

class DeadlineIn(BaseModel):
    kind: Kind = "exam"
    title_en: str = Field(min_length=4, max_length=200)
    title_te: str | None = Field(default=None, max_length=240)
    body_en: str | None = Field(default=None, max_length=2000)
    body_te: str | None = Field(default=None, max_length=2400)
    title_kn: str | None = Field(default=None, max_length=240)  # used when the row is for all of India
    body_kn: str | None = Field(default=None, max_length=2400)
    opens_on: date | None = None
    last_day: date
    source_url: str = Field(min_length=10, max_length=500, pattern=r"^https://")
    everywhere: bool = False  # a central last date (NEET, income tax): shows in every state


def _clean(s: str | None) -> str | None:
    return (s or "").strip() or None


def _apply(d: Deadline, data: DeadlineIn) -> None:
    if data.opens_on and data.opens_on > data.last_day:
        raise HTTPException(422, "The opening date is after the last date.")
    d.kind, d.title_en, d.title_te = data.kind, data.title_en.strip(), _clean(data.title_te)
    d.body_en, d.body_te, d.opens_on, d.last_day = _clean(data.body_en), _clean(data.body_te), data.opens_on, data.last_day
    d.title_kn, d.body_kn = _clean(data.title_kn), _clean(data.body_kn)
    if d.source_url != data.source_url.strip():
        d.checked_on = None  # a new page has not been checked yet
    d.source_url = data.source_url.strip()
    # an explicit None would let the column default (this town's state) fill it in; null() really stores NULL
    d.state = null() if data.everywhere else locations.here().state


@router.get("/admin/deadlines", response_model=list[DeadlineAdminOut], dependencies=[editor])
def admin_deadlines(past: bool = Query(default=False), db: Session = Depends(get_db)):
    today = svc.local_today()
    q = select(Deadline).order_by(Deadline.last_day.desc() if past else Deadline.last_day)
    q = q.where(Deadline.last_day < today) if past else q.where(Deadline.last_day >= today)
    return [out(d, today, admin=True) for d in db.scalars(q.limit(200)).all()]


@router.post("/admin/deadlines", response_model=DeadlineAdminOut, status_code=201, dependencies=[editor])
def create_deadline(data: DeadlineIn, db: Session = Depends(get_db)):
    d = Deadline(status="draft", source_url="")
    _apply(d, data)
    db.add(d)
    db.commit()
    db.refresh(d)
    return out(d, svc.local_today(), admin=True)


@router.put("/admin/deadlines/{did}", response_model=DeadlineAdminOut)
def update_deadline(did: int, data: DeadlineIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    d = db.get(Deadline, did)
    if not d:
        raise HTTPException(404, "Not found.")
    check_shared(user, d)
    _apply(d, data)
    if d.status == "published" and not d.checked_on:
        d.status = "draft"  # a changed page must be checked again before it shows
    db.commit()
    db.refresh(d)
    return out(d, svc.local_today(), admin=True)


@router.post("/admin/deadlines/{did}/status/{value}", response_model=DeadlineAdminOut, dependencies=[shared])
def deadline_status(did: int, value: Literal["draft", "published", "archived"], db: Session = Depends(get_db)):
    """Publishing says: I opened the official page today and the last date there matches."""
    d = db.get(Deadline, did)
    if not d:
        raise HTTPException(404, "Not found.")
    if value == "published":
        if not official(d.source_url):
            raise HTTPException(422, "Link the official page (a government, university or exam-body site) before publishing.")
        d.checked_on = svc.local_today()
    d.status = value
    db.commit()
    return out(d, svc.local_today(), admin=True)


@router.delete("/admin/deadlines/{did}", status_code=204)
def delete_deadline(did: int, user: AdminUser = editor, db: Session = Depends(get_db)):
    d = db.get(Deadline, did)
    if d:
        check_shared(user, d)
        db.delete(d)
        db.commit()


# ---------- reminders ----------

def due(db: Session, today: date) -> list[tuple[Deadline, int]]:
    rows = db.scalars(select(Deadline).where(Deadline.status == "published", Deadline.last_day.in_(
        [date.fromordinal(today.toordinal() + n) for n in REMIND_DAYS]))).all()
    return [(d, (d.last_day - today).days) for d in rows]


def claim(db: Session, mark: str) -> bool:
    """Mark this reminder as sent in the current town. True only for the one process that did it."""
    key = locations.key("deadline_reminded")
    db.execute(insert(SiteSetting).values(key=key, value={"sent": []}).on_conflict_do_nothing(index_elements=["key"]))
    done = db.execute(text(
        "UPDATE site_settings SET value = jsonb_build_object('sent', coalesce(value->'sent', '[]'::jsonb) || jsonb_build_array(CAST(:m AS text))) "
        "WHERE key = :key AND NOT coalesce(value->'sent', '[]'::jsonb) @> jsonb_build_array(CAST(:m AS text))"), {"key": key, "m": mark}).rowcount
    db.commit()
    return bool(done)


def message(d: Deadline, days: int) -> tuple[dict, dict]:
    when = {1: ("tomorrow", "రేపే", "ನಾಳೆಯೇ"), 3: ("in 3 days", "3 రోజుల్లో", "3 ದಿನಗಳಲ್ಲಿ")}.get(days, (f"in {days} days", f"{days} రోజుల్లో", f"{days} ದಿನಗಳಲ್ಲಿ"))
    local = local_text(d)[0] or d.title_en
    title = {"en": f"⏳ Last date {when[0]}: {d.title_en}",
             "te": f"⏳ చివరి తేదీ {when[1]}: {local}",
             "kn": f"⏳ ಕೊನೆಯ ದಿನಾಂಕ {when[2]}: {local}"}
    day = d.last_day.strftime("%d %b").lstrip("0")
    body = {"en": f"Closes {day}. Apply only on the official website.",
            "te": f"{day}తో ముగుస్తుంది. అధికారిక వెబ్‌సైట్‌లో మాత్రమే దరఖాస్తు చేయండి.",
            "kn": f"{day}ಕ್ಕೆ ಮುಕ್ತಾಯ. ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿ ಮಾತ್ರ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ."}
    return title, body


def remind_due(db: Session, now: datetime | None = None) -> int:
    from ..push import send_topic

    now = now or svc.local_now()
    if now.hour < REMIND_FROM_HOUR:
        return 0
    sent = 0
    for d, days in due(db, now.date()):
        if claim(db, f"{d.id}:{d.last_day.isoformat()}:{days}"):
            title, body = message(d, days)
            send_topic(db, "deadlines", title, body, url="/deadlines", tag=f"deadline-{d.id}")
            sent += 1
    return sent


def run_all_towns() -> None:
    for town in locations.published():
        try:
            with locations.using(town), SessionLocal() as db:
                n = remind_due(db)
                if n:
                    log.info("last-date reminders sent for %s: %s", town.slug, n)
        except Exception:  # noqa: BLE001
            log.exception("last-date reminders failed for %s", town.slug)


async def loop(every_seconds: int = 900) -> None:
    while True:
        await asyncio.to_thread(run_all_towns)
        await asyncio.sleep(every_seconds)
