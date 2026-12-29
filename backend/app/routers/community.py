"""Public Phase 2 endpoints (essential numbers, notices, events, jobs) and the privacy-friendly
page-view counter."""

from __future__ import annotations

import re
import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from .. import found
from .. import hours as hrs
from .. import schemas as s
from .. import schemas_extra as x
from .. import services as svc
from .. import air as air_svc
from .. import weather as weather_svc
from ..auth import require_admin
from ..config import get_settings
from ..db import get_db
from ..models import Doctor, EssentialNumber, SiteSetting, Event, Job, Notice, PageStat, Place, SearchStat, Town, VisitStat
from ..security import public_phone_tag
from ..ratelimit import limit
from ..towns import public_town_id

router = APIRouter(prefix="/api", tags=["community"])


@router.get("/essential-numbers", response_model=list[x.NumberOut])
def essential_numbers(db: Session = Depends(get_db)):
    rows = db.scalars(select(EssentialNumber).where(EssentialNumber.status == "published")
                      .order_by(EssentialNumber.is_emergency.desc(), EssentialNumber.sort_order, EssentialNumber.id)).all()
    from .confirm import confirmed_flags, due

    local = [r for r in rows if r.scope != "national"]
    flags = confirmed_flags(db, "number", local)
    today = svc.local_today()
    out = []
    for r in rows:
        n = x.NumberOut.model_validate(r)
        if r.scope != "national":
            n.confirmed_by_residents = flags[r.id]
            n.ask_confirm = due("number", r.checked_on, today)
        out.append(n)
    return out


@router.get("/notices", response_model=x.NoticesOut)
def notices(db: Session = Depends(get_db)):
    """Current notices, plus upcoming ones within 14 days. Ended notices drop out automatically."""
    now = svc.local_now()
    rows = db.scalars(
        select(Notice).where(Notice.status == "published", (Notice.ends_at.is_(None)) | (Notice.ends_at > now),
                             Notice.starts_at <= now + timedelta(days=14))
        .order_by(Notice.starts_at)
    ).all()
    return x.NoticesOut(
        current=[x.NoticeOut.model_validate(n) for n in rows if n.starts_at <= now],
        upcoming=[x.NoticeOut.model_validate(n) for n in rows if n.starts_at > now],
    )


REPORT_KINDS = {"power": ("Power cut", "కరెంట్ కోత"), "water": ("No water", "నీళ్లు రావడం లేదు"),
                "road": ("Road problem", "రోడ్డు సమస్య"), "health": ("Health problem", "ఆరోగ్య సమస్య"),
                "general": ("Problem reported", "సమస్య")}
REPORT_HOURS = 12  # a published report shows for half a day unless the editor changes it


class ReportIn(BaseModel):
    kind: Literal["power", "water", "road", "health", "general"]
    area: str = Field(min_length=2, max_length=120)
    details: str = Field(min_length=10, max_length=1000)
    contact: str | None = Field(default=None, max_length=120)
    town_slug: str | None = Field(default=None, max_length=80)
    website: str | None = None  # honeypot: people never fill it


@router.post("/notices/report", status_code=201, dependencies=[Depends(limit("notice-report", 5, 3600))])
def report_problem(data: ReportIn, db: Session = Depends(get_db)):
    """A resident reports a power cut, no water, a blocked road… It is saved as a draft notice; an editor
    checks it (calls the contact, asks the office) and publishes it to the Notices page and live feed."""
    if data.website:
        return {"ok": True}
    en, te = REPORT_KINDS[data.kind]
    area = data.area.strip()
    now = svc.local_now()
    n = Notice(kind=data.kind, title_en=f"{en}: {area}", title_te=f"{te}: {area}", body_en=data.details.strip(),
               body_te=data.details.strip(), area=area, starts_at=now, ends_at=now + timedelta(hours=REPORT_HOURS),
               source="Resident report", reporter_contact=(data.contact or "").strip() or None,
               town_id=public_town_id(db, data.town_slug), status="draft")
    db.add(n)
    db.commit()
    return {"ok": True}


def expand_events(events: list[Event], start: datetime, days: int) -> list[x.EventOccurrence]:
    """One-off events that haven't ended, plus each weekly event's occurrences in the window."""
    end = start + timedelta(days=days)
    out: list[x.EventOccurrence] = []
    for e in events:
        place = {"place_slug": e.place.slug if e.place else None,
                 "place_path": svc.place_path(e.place) if e.place and e.place.status == "published" else None}
        area = ({"slug": e.town.slug, "name_en": e.town.name_en, "name_te": e.town.name_te}
                if e.town is not None and e.town.status == "published" else None)
        base = dict(id=e.id, kind=e.kind, title_en=e.title_en, title_te=e.title_te, description_en=e.description_en,
                    description_te=e.description_te, venue=e.venue, all_day=e.all_day, area=area,
                    source_url=e.source if (e.source or "").startswith("https://") else None, **place)
        if e.weekly_weekday is None:
            finish = e.ends_at or e.starts_at + (timedelta(days=1) if e.all_day else timedelta(hours=3))
            if finish >= start and e.starts_at <= end:
                out.append(x.EventOccurrence(**base, starts_at=e.starts_at, ends_at=e.ends_at, weekly=False))
            continue
        local_start = e.starts_at.astimezone(start.tzinfo)
        last_day = min(end, e.ends_at.astimezone(start.tzinfo) if e.ends_at else end).date()
        for offset in range(days + 1):
            d = start.date() + timedelta(days=offset)
            if d.weekday() != e.weekly_weekday or d < local_start.date() or d > last_day:
                continue
            occurrence = datetime.combine(d, local_start.timetz())
            if occurrence + timedelta(hours=6) >= start:
                out.append(x.EventOccurrence(**base, starts_at=occurrence, ends_at=None, weekly=True))
    return sorted(out, key=lambda o: o.starts_at)


@router.get("/events", response_model=list[x.EventOccurrence])
def events(days: int = 60, area: str | None = Query(default=None, max_length=80, pattern=r"^[a-z0-9-]+$"),
           db: Session = Depends(get_db)):
    """Upcoming events. With ``area`` (a city area or village): the events there, at a listing there, and the
    events for the whole town, which have no area."""
    q = select(Event).where(Event.status == "published").options(selectinload(Event.place).selectinload(svc.Place.category))
    if area:
        here = Town.slug == area
        q = q.where(Event.town.has(here) | Event.place.has(Place.town.has(here))
                    | (Event.town_id.is_(None) & ~Event.place.has(Place.town_id.is_not(None))))
    rows = db.scalars(q).all()
    return expand_events(list(rows), svc.local_now(), max(1, min(days, 180)))


@router.get("/jobs", response_model=list[x.JobOut])
def jobs(db: Session = Depends(get_db)):
    today = svc.local_today()
    highlighted = func.coalesce(Job.boosted_until >= today, False)
    rows = db.scalars(select(Job).where(Job.status == "published", Job.expires_on >= today)
                      .order_by(highlighted.desc(), Job.published_at.desc())).all()
    from .growth import bump
    bump(db, "job", [j.id for j in rows if j.boosted_until and j.boosted_until >= today])
    return [x.JobOut.model_validate(j).model_copy(update={"author": public_phone_tag(j.contact_phone)}) for j in rows]


@router.post("/jobs", response_model=x.JobReceipt, status_code=201, dependencies=[Depends(limit("jobs", 5, 3600))])
def submit_job(data: x.JobIn, db: Session = Depends(get_db)):
    """Anyone can post a vacancy; it stays private until an editor approves it."""
    ref = "JOB-" + secrets.token_hex(3).upper()
    if data.website:  # honeypot
        return x.JobReceipt(reference=ref)
    job = Job(**data.model_dump(exclude={"days_open", "website"}), reference=ref, status="draft",
              expires_on=svc.local_today() + timedelta(days=data.days_open))
    db.add(job)
    db.commit()
    return x.JobReceipt(reference=ref)


# ---------- statistics (no IPs, cookies or identifiers are stored) ----------

BOT_RE = re.compile(r"bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless", re.I)
COUNTED = re.compile(r"^/(|about|shops(/[a-z0-9-]+)?|education(/[a-z0-9-]+)?|cinemas(/[a-z0-9-]+)?|places/[a-z0-9-]+|"
                     r"buses(/[a-z0-9-]+)?|contact|search|market-prices(/[a-z]+)?|share-photos|news(/[a-z]+)?|learn(/[a-z0-9-]+)?|"
                     r"sankranti|whatsapp-sim|shivaratri|ugadi|distance(/[a-z-]+)?|emergency|services|notices|updates|events(/submit)?|jobs(/post)?|map|privacy|weather|doctors|visit(/trips)?(/[a-z0-9-]+)?|temples(/[a-z0-9-]+)?|list-your-shop|board|rentals(/post)?|property(/[a-z0-9-]+)?|plots|blood|exams|terms|today|timings|holidays|this-week|trains|pilgrimage|temple-trip|issues(/report)?|tirumala|deadlines|metro(/[a-z0-9-]+)?|play|quiz|me|photo-contest|get-a-website|wishes(/[0-9]+)?|schemes(/[a-z0-9-]+)?|towns(/[a-z0-9-]+)?|local-news(/[0-9]+)?|sports(/[a-z0-9-]+)?|offers|advertise|weddings|farmers|farm-hire|banks(/[A-Z0-9]+)?|directory|guides(/[a-z0-9-]+)?|ask(/[0-9]+)?|missing|polls|help-check|journey(/(hyderabad|visakhapatnam|bengaluru|vijayawada))?|trips(/my)?|add-place|volunteer|gold|links|near(/[a-z0-9-]+){0,2}|neighbourhood)/?$")


@router.post("/stats/view", status_code=204, dependencies=[Depends(limit("views", 240, 60))])
def count_view(data: x.ViewIn, request: Request, db: Session = Depends(get_db)):
    path = data.path.split("?")[0].split("#")[0].rstrip("/") or "/"
    if BOT_RE.search(request.headers.get("user-agent", "")):
        return None
    if data.visit:
        back = 1 if data.visit == "returning" else 0
        stmt = insert(VisitStat).values(day=svc.local_today(), visitors=1, returning=back)
        db.execute(stmt.on_conflict_do_update(constraint="uq_visit_stat", set_={"visitors": VisitStat.visitors + 1,
                                                                             "returning": VisitStat.returning + back}))
        db.commit()
    if not COUNTED.match(path):
        return None
    path = "/".join(path.split("/")[:3]) if path.startswith("/near/") else path  # an area's lists count for the area
    stmt = insert(PageStat).values(day=svc.local_today(), path=path[:200], views=1)
    db.execute(stmt.on_conflict_do_update(constraint="uq_page_stat", set_={"views": PageStat.views + 1}))
    if data.source:
        found.arrived(db, data.source, path)
    db.commit()
    return None


class AlertTap(BaseModel):
    url: str = Field(min_length=1, max_length=300)


@router.post("/stats/alert", status_code=204, dependencies=[Depends(limit("alert-taps", 60, 3600))])
def count_alert_tap(data: AlertTap, db: Session = Depends(get_db)):
    """Somebody tapped an alert on their phone (public/sw.js). One more for that town, day and page; nothing about the
    phone. The alert's own address says which town it was for."""
    from .. import locations

    path = data.url.split("?")[0].split("#")[0].rstrip("/") or "/"
    head, _, rest = path[1:].partition("/")
    town = locations.get(head)
    town, path = (town, "/" + rest) if town else (locations.default(), path)
    if not COUNTED.match(path):
        return None
    with locations.using(town):
        found.arrived(db, "alert", path)
        db.commit()
    return None


class LinkTap(BaseModel):
    link: str = Field(min_length=1, max_length=40)


@router.post("/stats/tap", status_code=204, dependencies=[Depends(limit("link-taps", 120, 3600))])
def count_link_tap(data: LinkTap, request: Request, db: Session = Depends(get_db)):
    """Somebody tapped one of our links to the trips or the festival page (app/taps.py). One more for that town, day and link."""
    from .. import taps

    if data.link not in taps.LINKS:
        raise HTTPException(422, "Unknown link")
    if not BOT_RE.search(request.headers.get("user-agent", "")):
        taps.tapped(db, data.link)
        db.commit()
    return None


def record_search(db: Session, query: str, results: int, count: int = 1) -> None:
    """One search page asks several lists (the directory, the city's places, bus routes). The directory counts the
    search; the others only add what they found (``count=0``), in whichever order they answer. ``results`` is the most
    any list found that day, so 0 means nobody found anything. Phone numbers and e-mail addresses are never kept."""
    q = re.sub(r"\s+", " ", query.strip().lower())[:80]
    if len(q) < 2 or "@" in q or sum(c.isdigit() for c in q) >= 8 or (not count and not results):
        return
    stmt = insert(SearchStat).values(day=svc.local_today(), query=q, searches=count, results=results)
    db.execute(stmt.on_conflict_do_update(constraint="uq_search_stat", set_={
        "searches": SearchStat.searches + count, "results": func.greatest(SearchStat.results, results)}))
    db.commit()


@router.get("/weather")
def weather(db: Session = Depends(get_db)):
    """7-day forecast for Pattikonda (MET Norway). 503 only if no forecast was ever fetched."""
    data = weather_svc.get_forecast(db)
    if data is None:
        raise HTTPException(503, "Weather forecast is not available right now.")
    today = svc.local_today().isoformat()
    return {**data, "warnings": weather_svc.warnings(data, today), "line": weather_svc.week_line(data, today)}


@router.get("/timings")
def timings(days: int = Query(default=7, ge=1, le=31)):
    """Sunrise, sunset, Rahu kalam, Yamagandam and Gulika for the town centre, from today."""
    from .. import locations, suntimes

    h = locations.here()
    return {"town": h.name_en, "latitude": h.latitude, "longitude": h.longitude,
            "days": suntimes.week(svc.local_today(), h.latitude, h.longitude, days)}


@router.get("/air")
def air_quality(db: Session = Depends(get_db)):
    """CPCB stations near this town, nearest first. {"available": false} when it's off or none is near."""
    data = air_svc.for_town(db)
    return {"available": True, **data} if data else {"available": False}


class AirSettingIn(BaseModel):
    enabled: bool


@router.get("/admin/settings/air-quality", dependencies=[Depends(require_admin)])
def read_air_setting(db: Session = Depends(get_db)):
    row = db.get(SiteSetting, air_svc.SETTING_KEY)
    return {"enabled": bool(row and row.value.get("enabled")), "key_set": bool(get_settings().data_gov_api_key)}


@router.put("/admin/settings/air-quality", dependencies=[Depends(require_admin)])
def save_air_setting(data: AirSettingIn, db: Session = Depends(get_db)):
    if data.enabled and not get_settings().data_gov_api_key:
        raise HTTPException(422, "Set DATA_GOV_API_KEY on the server first (the same key as market prices).")
    row = db.get(SiteSetting, air_svc.SETTING_KEY) or SiteSetting(key=air_svc.SETTING_KEY)
    row.value = {"enabled": data.enabled}
    db.add(row)
    db.commit()
    return read_air_setting(db)


# ---------- doctors ----------


def doctor_out(d: Doctor) -> x.DoctorOut:
    clinic = None
    if d.place is not None and d.place.status == "published":
        clinic = x.ClinicRef(slug=d.place.slug, name_en=d.place.name_en, name_te=d.place.name_te,
                             path=svc.place_path(d.place))
    return x.DoctorOut(
        id=d.id, name=d.name, name_te=d.name_te, qualification=d.qualification, specialty=d.specialty,
        clinic=clinic, clinic_text=d.clinic_text, opd_rows=hrs.display_rows(d.opd_hours or []),
        opd_hours_spec=hrs.to_spec(d.opd_hours or []) or None,
        open_status=hrs.open_status(d.opd_hours or [], svc.local_now()), phone=d.phone, languages=d.languages,
        notes_en=d.notes_en, notes_te=d.notes_te, verified_at=d.verified_at, is_fictional=d.is_fictional,
        token=token_today(d),
    )


def token_today(d: Doctor) -> dict | None:
    """Today's token, or None: yesterday's number is never shown as today's."""
    if d.token_day != svc.local_today() or not d.token_state:
        return None
    return {"now": d.token_now, "state": d.token_state, "at": d.token_at.isoformat() if d.token_at else None}


@router.get("/doctors", response_model=list[x.DoctorOut])
def doctors(specialty: str | None = None, open_now: bool = False,
            area: str | None = Query(default=None, max_length=80, pattern=r"^[a-z0-9-]+$"), db: Session = Depends(get_db)):
    """Published doctors; those in OPD right now come first. ``open_now`` keeps only those in OPD now
    (doctors with no OPD hours are left out, never shown as available). ``area`` (a city area) keeps
    doctors whose clinic listing is in that area."""
    q = select(Doctor).where(Doctor.status == "published").options(selectinload(Doctor.place).selectinload(Place.category))
    if specialty:
        q = q.where(Doctor.specialty == specialty)
    if area:
        q = q.where(Doctor.place.has(Place.town.has(Town.slug == area)))
    out = [doctor_out(d) for d in db.scalars(q.order_by(Doctor.name)).all()]
    if open_now:
        out = [d for d in out if (d.open_status or {}).get("is_open")]
    return sorted(out, key=lambda d: not (d.open_status or {}).get("is_open", False))


# ---------- public event submissions ----------


@router.post("/events/submit", status_code=201, dependencies=[Depends(limit("event-submit", 5, 3600))])
def submit_event(data: x.EventSubmitIn, db: Session = Depends(get_db)):
    """Organisers suggest an event. It is saved as a draft for editors; the contact stays private."""
    if data.website:
        return {"reference": "PTK-" + secrets.token_hex(3).upper()}
    if data.starts_at < svc.local_now() - timedelta(hours=1):
        raise HTTPException(422, "The event date is in the past.")
    ev = Event(kind=data.kind, title_en=data.title.strip(), venue=data.venue.strip(), description_en=data.description,
               starts_at=data.starts_at, status="draft", source="Submitted by the organiser through the website")
    db.add(ev)
    db.flush()
    sub = svc.create_submission(db, s.SubmissionIn(
        kind="other", reply_contact=data.contact,
        message=f"Event submitted for approval (event #{ev.id}): {data.title}\nWhen: {data.starts_at.isoformat()}\nWhere: {data.venue}"
                + (f"\n{data.description}" if data.description else "")), None)
    return {"reference": sub.reference}
