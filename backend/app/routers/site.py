"""Site-wide helpers for launch: which sections have content, the grievance contact, reporting a
post, browser error reports, and the editors' "Today" checklist.
"""

from __future__ import annotations

import logging
import re
from datetime import datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import exam_timetables, locations, market_page, page_facts, usage
from .. import services as svc
from ..area_places import SEO_AREA, section_counts
from ..weather import cache_key as weather_key
from ..auth import require_admin, require_editor
from ..db import get_db
from ..models import (ContestEntry, Memory, ServiceBooking, SocietyPost, PlaceClaim, Property, TripPlan, Answer, Question, Article, Guide, Greeting, LocalNews, Tournament, BloodRequest, BusDeparture, BusRoute, Category, Classified, ContentReport, Doctor, Event,
                      HistoryEntry, Job, MarketPrice, MetalRate, NewsItem, Notice, PageStat, Place, PushSubscription, SearchStat,
                      ShopPlanAsk, SiteSetting, Submission, Town, VisitStat)
from ..ratelimit import client_ip, limit
from ..security import lookup_hash
from .autofill import waiting_tips
from .send_timings import waiting as timings_waiting
from .civic import waiting as civic_waiting
from .contest import state as contest_state
from .owner import count_waiting as owners_waiting
from .games import state as games_state
from .instagram import published_count as instagram_count
from .quiz import state as quiz_state
from .metro import state as metro_state

router = APIRouter(prefix="/api", tags=["site"])
log = logging.getLogger("pattikonda.client")
AUTO_HIDE_AFTER = 3


# ---------- which sections have content ----------

def _places(db: Session, *, group: str | None = None, category: str | None = None) -> int:
    q = select(func.count()).select_from(Place).join(Place.category).where(svc.public_place_filter())
    if group:
        q = q.where(Category.group_key == group)
    if category:
        q = q.where(Category.slug == category)
    return db.scalar(q) or 0


@router.get("/sections")
def sections(db: Session = Depends(get_db)):
    """How much each section has, so menus and shortcuts can hide sections that are still empty."""
    today, now = svc.local_today(), svc.local_now()
    week = now - timedelta(days=7)
    count = lambda q: db.scalar(q) or 0  # noqa: E731
    news = dict(db.execute(select(NewsItem.section, func.count()).join(NewsItem.feed).where(NewsItem.hidden.is_(False), NewsItem.published_at >= week)
                           .group_by(NewsItem.section)).all())
    area = section_counts(db)  # Kodigehalli's list fills Bengaluru's Education and Doctors pages, a town's own list all seven
    town = {} if locations.here().slug in SEO_AREA else area
    return {
        **{page.replace("-", "_"): int(has) for page, has in page_facts.filled(db).items()},
        "shops": _places(db, group="shops") + town.get("shops", 0),
        "gold": count(select(func.count()).select_from(MetalRate).where(MetalRate.day >= today - timedelta(days=2))),
        "property": count(select(func.count()).select_from(Property).where(
            Property.status == "published", Property.expires_on >= today, Property.resolved_at.is_(None))),
        "temples": _places(db, category="pattikonda-temples") + count(select(func.count()).select_from(TripPlan).where(TripPlan.status == "published"))
        + town.get("temples", 0),
        "visit": _places(db, group="visit"),
        "education": _places(db, group="education") + area.get("education", 0),
        "cinemas": _places(db, group="movies") + town.get("cinemas", 0),
        "services": _places(db, group="services") + town.get("services", 0),
        "doctors": count(select(func.count()).select_from(Doctor).where(Doctor.status == "published")) + area.get("doctors", 0),
        "buses": count(select(func.count()).select_from(BusRoute).where(BusRoute.status == "published")),
        "bus_times": count(select(func.count()).select_from(BusDeparture).join(BusRoute).where(BusRoute.status == "published")),
        "bus_stops": town.get("buses", 0),  # bus stands and railway stations on the town's map
        "events": count(select(func.count()).select_from(Event).where(Event.status == "published")),
        "jobs": count(select(func.count()).select_from(Job).where(Job.status == "published", Job.expires_on >= today)),
        "learn": count(select(func.count()).select_from(Article).where(Article.status == "published")),
        "stories": count(select(func.count()).select_from(HistoryEntry).where(HistoryEntry.status == "published", HistoryEntry.section == "story")),
        "towns": count(select(func.count()).select_from(Town).where(Town.status == "published")),
        "wishes": _wish_count(db, today),
        "offers": _offers_live(db),
        "weddings": _weddings(db),
        "banks": _banks(db),
        "questions": count(select(func.count()).select_from(Question).where(Question.status == "published")),
        "guides": count(select(func.count()).select_from(Guide).where(Guide.status == "published")),
        "farm_hire": count(select(func.count()).select_from(Classified).where(Classified.kind.in_(("hire", "work")),
                                                                               Classified.status == "published", Classified.expires_on >= today)),
        "local_news": count(select(func.count()).select_from(LocalNews).where(LocalNews.status == "published")),
        "sports": count(select(func.count()).select_from(Tournament).where(Tournament.status == "published",
                                                                          (Tournament.ends_on.is_(None)) | (Tournament.ends_on >= today - timedelta(days=30)))),
        "exams": count(select(func.count()).select_from(Notice).where(Notice.kind == "exam", Notice.status == "published",
                                                                       Notice.starts_at >= now - timedelta(days=60))) + exam_timetables.listed(today),
        "prices": count(select(func.count()).select_from(MarketPrice).where(
            MarketPrice.market == market_page.shown(db), MarketPrice.price_date.between(today - timedelta(days=7), today))),
        "cricket": news.get("cricket", 0),
        "cinema": news.get("cinema", 0),
        "tech_news": news.get("tech", 0),
        "agri_news": news.get("agri", 0),
        "health_news": news.get("health", 0),
        "job_news": news.get("jobs", 0),
        "news": sum(news.values()),
        "metro": int(metro_state(db)["on"]),
        "play": int(games_state(db)["on"]),  # Padham, the daily word game, once an admin switched it on
        "quiz": int(quiz_state(db)["on"]),  # the weekly town quiz, once an admin switched it on
        "contest": int(contest_state(db)["on"]),  # the weekly photo contest, once an admin switched it on
        "instagram": instagram_count(db),  # Instagram posts about the town, added or approved by an editor
        "studio": int(studio_ready(db)),
        # "On the way to Mantralayam" page for pilgrims passing through Pattikonda. Its text is about Pattikonda, so other towns don't offer it.
        "mantralayam_route": int(locations.here().slug == locations.DEFAULT_SLUG and bool(db.scalar(select(func.count()).select_from(Place).join(Place.category).where(
            Place.slug == "mantralayam", svc.public_place_filter())))),  # our own "website & app for your shop" offer, once a contact is filled in
    }


# ---------- grievance contact (shown on Terms and Contact) ----------

CONTACT_KEY = "grievance_contact"


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    phone: str | None = Field(default=None, max_length=20, pattern=r"^[0-9+\- ]*$")
    address: str | None = Field(default=None, max_length=300)


@router.get("/site/contact")
def site_contact(db: Session = Depends(get_db)):
    row = db.get(SiteSetting, CONTACT_KEY)
    return row.value if row else None


@router.put("/admin/site/contact", dependencies=[Depends(require_admin)])
def set_site_contact(data: ContactIn, db: Session = Depends(get_db)):
    db.merge(SiteSetting(key=CONTACT_KEY, value=data.model_dump()))
    db.commit()
    return data.model_dump()


# ---------- our own offer: websites and apps for local shops ----------
# One setting for every town: the email and WhatsApp number people use to ask for a website or app. Until
# at least one is filled in, the page says the details are coming and nothing links to it.

STUDIO_KEY = "studio_contact"
STUDIO_NAME = "Websites & apps by Mana Ooru"


class StudioIn(BaseModel):
    name: str = Field(default=STUDIO_NAME, min_length=2, max_length=80)
    email: str | None = Field(default=None, max_length=200, pattern=r"^([^@\s]+@[^@\s]+\.[^@\s]+)?$")
    whatsapp: str | None = Field(default=None, max_length=20, pattern=r"^(\+?[0-9 ]{10,16})?$")


def studio_contact(db: Session) -> dict:
    row = db.get(SiteSetting, STUDIO_KEY)
    v = dict(row.value) if row else {}
    return {"name": v.get("name") or STUDIO_NAME, "email": v.get("email") or None, "whatsapp": v.get("whatsapp") or None}


def studio_ready(db: Session) -> bool:
    c = studio_contact(db)
    return bool(c["email"] or c["whatsapp"])


@router.get("/studio")
def studio(db: Session = Depends(get_db)):
    c = studio_contact(db)
    digits = re.sub(r"\D", "", c["whatsapp"] or "")
    if len(digits) == 10:
        digits = "91" + digits  # an Indian mobile number typed without the country code
    return {**c, "ready": bool(c["email"] or c["whatsapp"]), "wa": digits or None}


@router.put("/admin/studio", dependencies=[Depends(require_admin)])
def set_studio(data: StudioIn, db: Session = Depends(get_db)):
    value = {"name": data.name.strip(), "email": (data.email or "").strip() or None,
             "whatsapp": re.sub(r"\s+", " ", (data.whatsapp or "").strip()) or None}
    db.merge(SiteSetting(key=STUDIO_KEY, value=value))
    db.commit()
    return studio(db)


# ---------- report a post ----------

_TARGETS = {"board": Classified, "job": Job, "wish": Greeting, "news": LocalNews, "question": Question, "answer": Answer, "property": Property, "notice": Notice,
            "memory": Memory, "contest": ContestEntry, "review": ServiceBooking, "member": SocietyPost}


def _on_site(kind: str, t) -> bool:
    if kind == "review":
        return t.stars is not None and not t.review_hidden
    if kind == "member":
        return not t.removed
    return t.status == ("approved" if kind == "contest" else "published")


def _put(kind: str, t, up: bool, down: str) -> None:
    """Show a post, or take it off the site: `down` is "draft" (an editor should look) or "archived" (taken down)."""
    if kind == "review":
        t.review_hidden = not up
    elif kind == "member":
        t.removed = not up
    elif kind == "contest":
        t.status = "approved" if up else "pending"
    else:
        t.status = "published" if up else down


class ReportIn(BaseModel):
    kind: str = Field(pattern=r"^(board|job|wish|news|question|answer|property|notice|memory|contest|review)$")
    id: int
    reason: str = Field(pattern=r"^(scam|wrong|offensive|private|other)$")
    detail: str | None = Field(default=None, max_length=500)


@router.post("/report", status_code=201, dependencies=[Depends(limit("report", 10, 3600))])
def report_post(data: ReportIn, request: Request, db: Session = Depends(get_db)):
    """Flag a board post or job. After 3 different people report it, it is hidden until an editor checks."""
    target = db.get(_TARGETS[data.kind], data.id)
    if not target or not _on_site(data.kind, target):
        raise HTTPException(404, "That post isn't on the site.")
    return take_report(db, target, data, lookup_hash(f"report:{client_ip(request)}"))


def take_report(db: Session, target, data, who: str) -> dict:
    """`who` is a keyed hash of the reporter: one report each."""
    db.add(ContentReport(target_kind=data.kind, target_id=data.id, reason=data.reason,
                         detail=(data.detail or "").strip() or None, reporter_hash=who))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return {"ok": True, "hidden": False}  # this visitor already reported it
    n = db.scalar(select(func.count()).select_from(ContentReport).where(
        ContentReport.target_kind == data.kind, ContentReport.target_id == data.id, ContentReport.resolved.is_(False))) or 0
    hidden = n >= AUTO_HIDE_AFTER
    if hidden:
        _put(data.kind, target, False, "draft")
        if data.kind in ("board", "wish", "news", "property"):
            target.editor_note = f"Hidden automatically after {n} reports. Check it, then publish again or delete."
        db.commit()
    return {"ok": True, "hidden": hidden}


@router.get("/admin/reports", dependencies=[Depends(require_editor)])
def list_reports(db: Session = Depends(get_db)):
    rows = db.execute(select(ContentReport.target_kind, ContentReport.target_id, func.count(), func.max(ContentReport.created_at),
                             func.array_agg(ContentReport.reason), func.array_agg(ContentReport.detail))
                      .where(ContentReport.resolved.is_(False))
                      .group_by(ContentReport.target_kind, ContentReport.target_id)
                      .order_by(func.max(ContentReport.created_at).desc())).all()
    out = []
    for kind, tid, n, last, reasons, details in rows:
        t = db.get(_TARGETS[kind], tid)
        title = (t.person_name if kind == "wish" else t.body[:90] if kind in ("answer", "memory", "member") else (t.review or f"{t.stars} stars") if kind == "review" else (t.caption or t.name) if kind == "contest" else t.title_en if kind == "notice" else t.title) if t else "(deleted)"
        out.append({"kind": kind, "id": tid, "reports": n, "last_at": last, "reasons": sorted(set(reasons)),
                    "details": [d for d in details if d], "title": title,
                    "status": None if not t else ("published" if _on_site(kind, t) else "hidden") if kind in ("review", "member") else t.status})
    return out


@router.post("/admin/reports/{kind}/{tid}/resolve", dependencies=[Depends(require_editor)])
def resolve_reports(kind: str, tid: int, db: Session = Depends(get_db)):
    for r in db.scalars(select(ContentReport).where(ContentReport.target_kind == kind, ContentReport.target_id == tid)).all():
        r.resolved = True
    db.commit()
    return {"ok": True}


@router.post("/admin/reports/{kind}/{tid}/{action}", dependencies=[Depends(require_editor)])
def act_on_reported(kind: str, tid: int, action: Literal["publish", "remove"], db: Session = Depends(get_db)):
    """Put a reported post back, or take it down. What is taken down is deleted for good later (retention_people.py)."""
    target = db.get(_TARGETS[kind], tid) if kind in _TARGETS else None
    if not target:
        raise HTTPException(404, "That post is no longer here.")
    _put(kind, target, action == "publish", "archived")
    db.commit()
    return resolve_reports(kind, tid, db)


# ---------- browser errors ----------

class ClientError(BaseModel):
    message: str = Field(max_length=500)
    path: str = Field(max_length=200)
    stack: str | None = Field(default=None, max_length=2000)


@router.post("/client-errors", status_code=204, dependencies=[Depends(limit("client-errors", 20, 3600))])
def client_error(data: ClientError, request: Request):
    """JavaScript errors from visitors' phones, so problems are noticed. Logged; sent to Sentry if set up."""
    ua = re.sub(r"[^\w./;() -]", "", request.headers.get("user-agent", ""))[:160]
    log.warning("browser error on %s: %s | %s", data.path[:200], data.message[:300], ua)
    try:
        import sentry_sdk
        if sentry_sdk.get_client().is_active():
            sentry_sdk.capture_message(f"Browser: {data.message[:200]}", level="warning")
    except Exception:  # noqa: BLE001
        pass


# ---------- editors' "Today" checklist ----------

def _channel_posted_today(db: Session) -> bool:
    from .. import morning

    return morning.posted_on(db) == svc.local_today().isoformat()


def _data_requests(db: Session) -> int:
    from .data_requests import waiting

    return waiting(db)


@router.get("/admin/today", dependencies=[Depends(require_editor)])
def today(db: Session = Depends(get_db)):
    """What needs doing today, and this week's numbers."""
    t, now = svc.local_today(), svc.local_now()
    c = lambda q: db.scalar(q) or 0  # noqa: E731
    last_price = db.scalar(select(func.max(MarketPrice.price_date)).where(MarketPrice.market == locations.here().mandi_market))
    weather = db.get(SiteSetting, weather_key())
    last_news = db.scalar(select(func.max(NewsItem.fetched_at)))
    tasks = [
        {"key": "price", "label_en": "Enter today's market prices", "label_te": "నేటి మార్కెట్ ధరలు నమోదు చేయండి",
         "done": last_price == t, "detail": str(last_price) if last_price else None, "tab": "Prices"},
        {"key": "inbox", "label_en": "Answer new messages", "label_te": "కొత్త సందేశాలకు జవాబివ్వండి",
         "count": c(select(func.count()).select_from(Submission).where(Submission.status == "new")), "tab": "Inbox"},
        {"key": "data-requests", "label_en": "Delete someone's data: call the number, then delete", "label_te": "ఒకరి వివరాలు తొలగించండి: ఫోన్ చేసి, ఆపై తొలగించండి",
         "count": _data_requests(db), "tab": "Delete requests"},
        {"key": "board", "label_en": "Approve community board posts", "label_te": "బోర్డు పోస్టులు ఆమోదించండి",
         "count": c(select(func.count()).select_from(Classified).where(Classified.status == "draft", Classified.published_at.is_(None))), "tab": "Board"},
        {"key": "photos", "label_en": "Approve photo contest photos", "label_te": "ఫోటో పోటీ ఫోటోలు ఆమోదించండి",
         "count": c(select(func.count()).select_from(ContestEntry).where(ContestEntry.status == "pending", ContestEntry.week >= t - timedelta(days=t.weekday() + 7))),
         "tab": "Photo contest"},
        {"key": "issues", "label_en": "Check local issues sent by residents", "label_te": "ప్రజలు తెలిపిన స్థానిక సమస్యలు పరిశీలించండి",
         "count": civic_waiting(db), "tab": "Local issues"},
        {"key": "timings", "label_en": "Call temples and clinics that sent their timings", "label_te": "సమయాలు పంపిన గుడులు, క్లినిక్‌లకు ఫోన్ చేయండి",
         "tab": "Timings", "count": timings_waiting(db)},
        {"key": "bus-tips", "label_en": "Check bus times sent by residents", "label_te": "ప్రజలు పంపిన బస్సు సమయాలు పరిశీలించండి",
         "tab": "Bus routes", "count": len(waiting_tips(db))},
        {"key": "reports", "label_en": "Check reported posts", "label_te": "ఫిర్యాదు వచ్చిన పోస్టులు చూడండి",
         "count": c(select(func.count()).select_from(
             select(ContentReport.target_kind, ContentReport.target_id).where(ContentReport.resolved.is_(False)).distinct().subquery())),
         "tab": "Board"},
        {"key": "wishes", "label_en": "Approve wishes and condolences", "label_te": "శుభాకాంక్షలు, శ్రద్ధాంజలి ఆమోదించండి",
         "count": _wish_pending(db), "tab": "Wishes"},
        {"key": "news", "label_en": "Check local news from residents", "label_te": "ప్రజలు పంపిన వార్తలు పరిశీలించండి",
         "count": c(select(func.count()).select_from(LocalNews).where(LocalNews.status == "draft")), "tab": "Local news"},
        {"key": "offers", "label_en": "Check shop offers (and their payment)", "label_te": "దుకాణ ఆఫర్లు (చెల్లింపు) పరిశీలించండి",
         "count": _offers_waiting(db), "tab": "Offers"},
        {"key": "enquiries", "label_en": "Pass on wedding enquiries (businesses without a private link)", "label_te": "పెళ్లి సేవల ఎంక్వైరీలను వ్యాపారులకు పంపండి",
         "count": _enquiries_to_forward(db), "tab": "Enquiries"},
        {"key": "ask", "label_en": "Check questions and answers from residents", "label_te": "ప్రజల ప్రశ్నలు, జవాబులు పరిశీలించండి",
         "count": _ask_waiting(db)["questions"] + _ask_waiting(db)["answers"], "tab": "Ask the town"},
        {"key": "missing", "label_en": "Missing person/animal: call the family, then publish (sends phone alerts)", "label_te": "తప్పిపోయిన వ్యక్తి/పశువు: కుటుంబానికి ఫోన్ చేసి ప్రచురించండి",
         "count": _ask_waiting(db)["missing"], "tab": "Missing"},
        {"key": "plan_asks", "label_en": "Call shop owners who asked for a plan, or to stop one", "label_te": "ప్లాన్ కావాలన్న, ఆపమన్న దుకాణదారులకు ఫోన్ చేయండి",
         "count": _plan_asks(db), "tab": "Income"},
        {"key": "highlights", "label_en": "Confirm paid highlights (check the UPI payment)", "label_te": "హైలైట్ చెల్లింపులు నిర్ధారించండి",
         "count": _highlight_requests(db), "tab": "Income"},
        {"key": "card", "label_en": "Post today's update to the WhatsApp channel (ready-written, one tap)", "label_te": "నేటి అప్‌డేట్‌ను వాట్సాప్ ఛానెల్‌లో పెట్టండి (సిద్ధంగా ఉంది)",
         "done": _channel_posted_today(db), "tab": "Alerts"},
        {"key": "jobs", "label_en": "Approve job posts", "label_te": "ఉద్యోగ పోస్టులు ఆమోదించండి",
         "count": c(select(func.count()).select_from(Job).where(Job.status == "draft", Job.published_at.is_(None))), "tab": "Jobs"},
        {"key": "blood", "label_en": "Help blood requests", "label_te": "రక్త అభ్యర్థనలకు సహాయం చేయండి",
         "count": c(select(func.count()).select_from(BloodRequest).where(BloodRequest.status.in_(("new", "helping")))), "tab": "Blood"},
        {"key": "drafts", "label_en": "Check draft listings (call the number, then publish)", "label_te": "డ్రాఫ్ట్ జాబితాలు సరిచూడండి (ఫోన్ చేసి ప్రచురించండి)",
         "count": c(select(func.count()).select_from(Place).where(Place.status == "draft")), "tab": "Listings"},
        {"key": "missed", "label_en": "Searches that found nothing this week: add what people looked for", "label_te": "ఈ వారం ఫలితం రాని శోధనలు: ప్రజలు వెతికినవి చేర్చండి",
         "count": c(select(func.count()).select_from(select(SearchStat.query).where(SearchStat.day > t - timedelta(days=7))
                    .group_by(SearchStat.query).having(func.max(SearchStat.results) == 0).subquery())), "tab": "Stats"},
        {"key": "owners", "label_en": "Review shop owners' changes", "label_te": "దుకాణ యజమానుల మార్పులు పరిశీలించండి",
         "count": owners_waiting(db), "tab": "Shop owners"},
        {"key": "claims", "label_en": "Call people who say a shop is theirs", "label_te": "దుకాణం తమదని చెప్పిన వారికి ఫోన్ చేయండి",
         "count": c(select(func.count()).select_from(PlaceClaim).where(PlaceClaim.status == "pending")), "tab": "Pilot"},
    ]
    week_ago = t - timedelta(days=7)
    vis = db.execute(select(func.coalesce(func.sum(VisitStat.visitors), 0), func.coalesce(func.sum(VisitStat.returning), 0))
                     .where(VisitStat.day > week_ago)).one()
    stats = {
        "visitors": int(vis[0]),
        "returning": int(vis[1]),
        "views": c(select(func.coalesce(func.sum(PageStat.views), 0)).where(PageStat.day > week_ago)),
        "searches": c(select(func.coalesce(func.sum(SearchStat.searches), 0)).where(SearchStat.day > week_ago)),
        "alert_phones": c(select(func.count()).select_from(PushSubscription)),
        "board_posts": c(select(func.count()).select_from(Classified).where(Classified.created_at >= now - timedelta(days=7))),
        "messages": c(select(func.count()).select_from(Submission).where(Submission.created_at >= now - timedelta(days=7))),
    }
    health = {
        "database": True,
        "news_fetched_at": last_news,
        "weather_fetched_at": (weather.value or {}).get("fetched_at") if weather else None,
        "last_price_date": last_price,
    }
    return {"tasks": tasks, "week": stats, "health": health}


# ---------- weekly numbers ----------

@router.get("/admin/weekly", dependencies=[Depends(require_editor)])
def weekly(weeks: int = 8, db: Session = Depends(get_db)):
    """The last N weeks (7-day blocks ending today), newest first."""
    weeks = max(1, min(weeks, 26))
    t = svc.local_today()
    tz = svc.local_now().tzinfo
    out = []
    for i in range(weeks):
        end = t - timedelta(days=7 * i)  # inclusive
        start = end - timedelta(days=6)
        t0 = datetime.combine(start, time.min, tz)
        t1 = datetime.combine(end + timedelta(days=1), time.min, tz)
        c = lambda q: db.scalar(q) or 0  # noqa: E731
        v, r = db.execute(select(func.coalesce(func.sum(VisitStat.visitors), 0), func.coalesce(func.sum(VisitStat.returning), 0))
                          .where(VisitStat.day.between(start, end))).one()
        out.append({
            "start": start, "end": end,
            "visitors": int(v), "returning": int(r), "new": int(v) - int(r),
            "views": c(select(func.coalesce(func.sum(PageStat.views), 0)).where(PageStat.day.between(start, end))),
            "searches": c(select(func.coalesce(func.sum(SearchStat.searches), 0)).where(SearchStat.day.between(start, end))),
            "alert_phones": c(select(func.count()).select_from(PushSubscription).where(PushSubscription.created_at < t1)),
            "new_alert_phones": c(select(func.count()).select_from(PushSubscription).where(PushSubscription.created_at >= t0, PushSubscription.created_at < t1)),
            "messages": c(select(func.count()).select_from(Submission).where(Submission.created_at >= t0, Submission.created_at < t1)),
            "reported_posts": c(select(func.count()).select_from(ContentReport).where(ContentReport.created_at >= t0, ContentReport.created_at < t1)),
            "board_posts": c(select(func.count()).select_from(Classified).where(Classified.created_at >= t0, Classified.created_at < t1)),
            "blood_requests": c(select(func.count()).select_from(BloodRequest).where(BloodRequest.created_at >= t0, BloodRequest.created_at < t1)),
        })
    return {"weeks": out}


def _wish_count(db: Session, today) -> int:
    return db.scalar(select(func.count()).select_from(Greeting).where(Greeting.status == "published", Greeting.expires_on >= today)) or 0


def _enquiries_to_forward(db: Session) -> int:
    from .m4 import count_unforwarded
    return count_unforwarded(db)


def _highlight_requests(db: Session) -> int:
    from .growth import count_highlight_requests
    return count_highlight_requests(db)


def _plan_asks(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(ShopPlanAsk)) or 0


def _ask_waiting(db: Session) -> dict:
    from .ask import waiting
    return waiting(db)


def _banks(db: Session) -> int:
    from .banks import count_published
    return count_published(db)


def _weddings(db: Session) -> int:
    from ..models import WEDDING_CATEGORIES
    return db.scalar(select(func.count()).select_from(svc.public_places_query().where(Category.slug.in_(WEDDING_CATEGORIES)).subquery())) or 0


def _offers_live(db: Session) -> int:
    from .income import count_live_offers
    return count_live_offers(db)


def _offers_waiting(db: Session) -> int:
    from .income import count_waiting_offers
    return count_waiting_offers(db)


def _wish_pending(db: Session) -> int:
    from .wishes import count_pending
    return count_pending(db)


@router.get("/site/popular-pages")
def popular_pages(response: Response, db: Session = Depends(get_db)):
    """This town's sections by visits in the last 30 days (counts only, as in the Stats tab), for the
    footer's quick tiles and the order of the home page's sections; and the quiet sections of the last
    60 days, which the home page moves behind "All sections" (see app/usage.py)."""
    response.headers["Cache-Control"] = "public, max-age=3600"
    totals = usage.section_views(db, 30)
    top = sorted(totals.items(), key=lambda kv: (-kv[1], kv[0]))[:60]
    return {"pages": [{"path": p, "views": v} for p, v in top], "total": sum(totals.values()),
            "quiet": usage.report(db, 60)["quiet"]}
