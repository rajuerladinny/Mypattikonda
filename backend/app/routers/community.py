"""Public Phase 2 endpoints (essential numbers, notices, events, jobs) and the privacy-friendly
page-view counter."""

from __future__ import annotations

import re
import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from .. import schemas_extra as x
from .. import services as svc
from ..db import get_db
from ..models import EssentialNumber, Event, Job, Notice, PageStat, SearchStat
from ..ratelimit import limit

router = APIRouter(prefix="/api", tags=["community"])


@router.get("/essential-numbers", response_model=list[x.NumberOut])
def essential_numbers(db: Session = Depends(get_db)):
    rows = db.scalars(select(EssentialNumber).where(EssentialNumber.status == "published")
                      .order_by(EssentialNumber.is_emergency.desc(), EssentialNumber.sort_order, EssentialNumber.id)).all()
    return [x.NumberOut.model_validate(r) for r in rows]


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


def expand_events(events: list[Event], start: datetime, days: int) -> list[x.EventOccurrence]:
    """One-off events that haven't ended, plus each weekly event's occurrences in the window."""
    end = start + timedelta(days=days)
    out: list[x.EventOccurrence] = []
    for e in events:
        place = {"place_slug": e.place.slug if e.place else None,
                 "place_path": svc.place_path(e.place) if e.place and e.place.status == "published" else None}
        base = dict(id=e.id, kind=e.kind, title_en=e.title_en, title_te=e.title_te, description_en=e.description_en,
                    description_te=e.description_te, venue=e.venue, all_day=e.all_day, **place)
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
def events(days: int = 60, db: Session = Depends(get_db)):
    rows = db.scalars(select(Event).where(Event.status == "published")
                      .options(selectinload(Event.place).selectinload(svc.Place.category))).all()
    return expand_events(list(rows), svc.local_now(), max(1, min(days, 180)))


@router.get("/jobs", response_model=list[x.JobOut])
def jobs(db: Session = Depends(get_db)):
    rows = db.scalars(select(Job).where(Job.status == "published", Job.expires_on >= svc.local_today())
                      .order_by(Job.published_at.desc())).all()
    return [x.JobOut.model_validate(j) for j in rows]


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
                     r"buses(/[a-z0-9-]+)?|contact|search|market-prices|share-photos|news(/[a-z]+)?|learn(/[a-z0-9-]+)?|"
                     r"emergency|services|notices|events|jobs(/post)?|map|privacy|visit(/trips)?(/[a-z0-9-]+)?|temples(/[a-z0-9-]+)?|list-your-shop)/?$")


@router.post("/stats/view", status_code=204, dependencies=[Depends(limit("views", 240, 60))])
def count_view(data: x.ViewIn, request: Request, db: Session = Depends(get_db)):
    path = data.path.split("?")[0].split("#")[0].rstrip("/") or "/"
    if BOT_RE.search(request.headers.get("user-agent", "")) or not COUNTED.match(path):
        return None
    stmt = insert(PageStat).values(day=svc.local_today(), path=path[:200], views=1)
    db.execute(stmt.on_conflict_do_update(constraint="uq_page_stat", set_={"views": PageStat.views + 1}))
    db.commit()
    return None


def record_search(db: Session, query: str, results: int) -> None:
    q = re.sub(r"\s+", " ", query.strip().lower())[:80]
    if len(q) < 2:
        return
    stmt = insert(SearchStat).values(day=svc.local_today(), query=q, searches=1, results=results)
    db.execute(stmt.on_conflict_do_update(constraint="uq_search_stat",
                                          set_={"searches": SearchStat.searches + 1, "results": results}))
    db.commit()
