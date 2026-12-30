"""Wishes and condolences, and the "Good morning Pattikonda" daily card.

Wishes (birthday, wedding, anniversary, achievement) and condolences (శ్రద్ధాంజలి) are posted by
families and friends with an optional photo. Every post needs an editor's approval and the
poster's promise that the family agrees. The poster's phone is never shown. Posts drop off after
their end date. An editor can feature (highlight) a post, e.g. after a UPI payment.

The daily card endpoint gathers today's weather, prices, notices, events, buses and wishes for the
shareable morning image (drawn on the phone, see TodayCard.tsx).
"""

from __future__ import annotations

import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import Query, APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..weather import cache_key as weather_key
from ..auth import require_admin, require_editor
from ..db import get_db
from ..models import GREETING_KINDS, Greeting, SiteSetting
from ..ratelimit import limit
from ..security import INDIAN_MOBILE, author_tag, key_hash, new_key, normalise_phone
from ..storage import MAX_UPLOAD_BYTES, get_storage, og_key, process_photo

router = APIRouter(prefix="/api", tags=["wishes"])
editor = Depends(require_editor)

WISH_KINDS = ("birthday", "wedding", "anniversary", "achievement", "wish")
DEFAULT_DAYS = {"condolence": 30, "wedding": 10}  # others: 7


def _photo(g: Greeting) -> dict | None:
    if not g.photo_key:
        return None
    st = get_storage()
    return {"src": st.url(g.photo_key), "width": g.photo_width, "height": g.photo_height,
            "variants": [{"width": v["width"], "height": v["height"], "url": st.url(v["key"])} for v in g.photo_variants or []]}


def greeting_out(g: Greeting) -> dict:
    return {"id": g.id, "kind": g.kind, "person_name": g.person_name, "message": g.message, "from_text": g.from_text,
            "author": author_tag("wish", g.id, g.contact_phone if g.from_text else None),
            "event_date": g.event_date, "age": g.age, "place": g.place, "details": g.details, "photo": _photo(g),
            "lang": g.lang, "featured": g.featured, "published_at": g.published_at, "expires_on": g.expires_on}


def _public(db: Session):
    return select(Greeting).where(Greeting.status == "published", Greeting.expires_on >= svc.local_today())


@router.get("/wishes")
def list_wishes(kind: str | None = None, db: Session = Depends(get_db)):
    """Published wishes and condolences. kind: "wishes" (all happy kinds), "condolence", or one kind."""
    q = _public(db)
    if kind == "wishes":
        q = q.where(Greeting.kind.in_(WISH_KINDS))
    elif kind:
        if kind not in GREETING_KINDS:
            raise HTTPException(422, "Unknown kind.")
        q = q.where(Greeting.kind == kind)
    rows = db.scalars(q.order_by(Greeting.featured.desc(), Greeting.published_at.desc()).limit(120)).all()
    return [greeting_out(g) for g in rows]


@router.get("/wishes/{gid}")
def get_wish(gid: int, db: Session = Depends(get_db)):
    g = db.scalar(_public(db).where(Greeting.id == gid))
    if not g:
        raise HTTPException(404, "This post isn't on the site any more.")
    return greeting_out(g)


@router.post("/wishes", status_code=201, dependencies=[Depends(limit("wishes", 5, 3600))])
async def post_wish(
    kind: str = Form(...),
    person_name: str = Form(..., min_length=2, max_length=120),
    message: str = Form(..., min_length=5, max_length=600),
    from_text: str | None = Form(None, max_length=200),
    event_date: date | None = Form(None),
    age: int | None = Form(None, ge=0, le=120),
    place: str | None = Form(None, max_length=120),
    details: str | None = Form(None, max_length=600),
    contact_phone: str = Form(..., max_length=20),
    lang: str = Form("te"),
    days_open: int | None = Form(None, ge=1, le=30),
    payment_ref: str | None = Form(None, max_length=60),
    consent: bool = Form(False),
    website: str | None = Form(None),  # honeypot
    photo: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    """Families post a wish or condolence. An editor checks it before it appears."""
    ref, key = "WSH-" + secrets.token_hex(3).upper(), new_key()
    if website:
        return {"reference": ref, "manage_key": key}
    if kind not in GREETING_KINDS:
        raise HTTPException(422, "Choose what kind of post this is.")
    if not consent:
        raise HTTPException(422, "Please confirm that the family agrees to this post and photo.")
    phone = normalise_phone(contact_phone)
    if not INDIAN_MOBILE.match(phone):
        raise HTTPException(422, "Enter a 10-digit mobile number. It is only for our editors, never shown.")
    for text in (person_name, message, from_text or "", details or ""):
        if "http://" in text.lower() or "https://" in text.lower() or "www." in text.lower():
            raise HTTPException(422, "Links aren't allowed in posts.")
    g = Greeting(kind=kind, person_name=person_name.strip(), message=message.strip(),
                 from_text=(from_text or "").strip() or None, event_date=event_date,
                 age=age if kind == "condolence" else None, place=(place or "").strip() or None,
                 details=(details or "").strip() or None, contact_phone=phone, lang="en" if lang == "en" else "te",
                 reference=ref, manage_hash=key_hash(key), payment_ref=(payment_ref or "").strip() or None,
                 expires_on=svc.local_today() + timedelta(days=days_open or DEFAULT_DAYS.get(kind, 7)), status="draft")
    if photo is not None and photo.filename:
        data = await photo.read(MAX_UPLOAD_BYTES + 1)
        try:
            img = await process_photo(data)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        g.photo_key, g.photo_variants, g.photo_width, g.photo_height = img.storage_key, img.variants, img.width, img.height
    db.add(g)
    db.commit()
    return {"reference": ref, "manage_key": key}


class ManageIn(BaseModel):
    reference: str = Field(max_length=20)
    key: str = Field(max_length=100)


@router.post("/wishes/remove", dependencies=[Depends(limit("wishes-manage", 20, 3600))])
def remove_wish(data: ManageIn, db: Session = Depends(get_db)):
    """The poster takes their post down with the private code they were given."""
    g = db.scalar(select(Greeting).where(Greeting.reference == data.reference.strip().upper()))
    if not g or not secrets.compare_digest(g.manage_hash, key_hash(data.key.strip())):
        raise HTTPException(404, "No post matches that reference and code.")
    g.status = "archived"
    db.commit()
    return {"ok": True}


# ---------- paid highlight settings ----------

PAY_KEY = "wish_payments"


class PaymentsIn(BaseModel):
    upi_id: str | None = Field(default=None, max_length=100, pattern=r"^$|^[a-zA-Z0-9.\-_]{2,100}@[a-zA-Z][a-zA-Z0-9]{1,63}$")
    payee: str | None = Field(default=None, max_length=80)
    price_rupees: int = Field(default=99, ge=0, le=10_000)


def town_or_shared(db: Session, key: str) -> tuple[dict, bool]:
    """A setting that each town may override: the shared value, with the current town's own fields on top.
    Returns (value, whether this town has its own)."""
    from .. import locations

    shared = db.get(SiteSetting, key)
    own = db.get(SiteSetting, locations.key(key))
    mine = {k: v for k, v in ((own.value if own else {}) or {}).items() if v not in (None, "")}
    return {**((shared.value if shared else {}) or {}), **mine}, own is not None


def save_town_or_shared(db: Session, key: str, value: dict, scope: str) -> None:
    from .. import locations

    db.merge(SiteSetting(key=locations.key(key) if scope == "town" else key, value=value))
    db.commit()


@router.get("/site/payments")
def site_payments(db: Session = Depends(get_db)):
    """The UPI account people pay into. A town can have its own; otherwise the shared one is used."""
    v, own = town_or_shared(db, PAY_KEY)
    return {"upi_id": v.get("upi_id") or None, "payee": v.get("payee") or None, "price_rupees": v.get("price_rupees", 99),
            "town_own": own}


@router.put("/admin/site/payments", dependencies=[Depends(require_admin)])
def set_site_payments(data: PaymentsIn, scope: str = Query("all", pattern="^(all|town)$"), db: Session = Depends(get_db)):
    """scope=all: the shared account (every town without its own); scope=town: this town only."""
    save_town_or_shared(db, PAY_KEY, data.model_dump(), scope)
    return site_payments(db)


@router.delete("/admin/site/payments/town", dependencies=[Depends(require_admin)])
def reset_town_payments(db: Session = Depends(get_db)):
    """This town goes back to the shared account."""
    from .. import locations

    row = db.get(SiteSetting, locations.key(PAY_KEY))
    if row is not None:
        db.delete(row)
        db.commit()
    return site_payments(db)


# ---------- editors ----------

@router.get("/admin/wishes", dependencies=[editor])
def admin_wishes(status_filter: str | None = None, db: Session = Depends(get_db)):
    q = select(Greeting)
    if status_filter:
        q = q.where(Greeting.status == status_filter)
    return [{**greeting_out(g), "status": g.status, "reference": g.reference, "contact_phone": g.contact_phone,
             "payment_ref": g.payment_ref, "created_at": g.created_at}
            for g in db.scalars(q.order_by(Greeting.created_at.desc()).limit(300)).all()]


def _get(db: Session, gid: int) -> Greeting:
    g = db.get(Greeting, gid)
    if not g:
        raise HTTPException(404, "Post not found.")
    return g


@router.post("/admin/wishes/{gid}/status/{value}", dependencies=[editor])
def wish_status(gid: int, value: str, db: Session = Depends(get_db)):
    g = _get(db, gid)
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    g.status = value
    if value == "published" and not g.published_at:
        g.published_at = datetime.now(timezone.utc)
    db.commit()
    return {"status": g.status}


class FeatureIn(BaseModel):
    featured: bool


@router.post("/admin/wishes/{gid}/featured", dependencies=[editor])
def wish_featured(gid: int, data: FeatureIn, db: Session = Depends(get_db)):
    g = _get(db, gid)
    g.featured = data.featured
    db.commit()
    return {"featured": g.featured}


@router.delete("/admin/wishes/{gid}", status_code=204, dependencies=[editor])
def wish_delete(gid: int, db: Session = Depends(get_db)):
    g = db.get(Greeting, gid)
    if not g:
        return
    if g.photo_key:
        st = get_storage()
        for k in {v["key"] for v in g.photo_variants or []} | {g.photo_key, og_key(g.photo_key)}:
            try:
                st.delete(k)
            except Exception:  # noqa: BLE001 - a missing file shouldn't block the delete
                pass
    db.delete(g)
    db.commit()


def count_pending(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(Greeting).where(Greeting.status == "draft", Greeting.published_at.is_(None))) or 0


# ---------- the daily card ----------

@router.get("/today")
def today_card(db: Session = Depends(get_db)):
    """Everything for the "Good morning <town>" card: weather, prices, notices, events, buses, wishes."""
    from .. import mandi
    from ..models import BusRoute, Notice
    from ..price_alerts import display, price_value
    from .community import expand_events
    from .income import sponsor_today
    from .local import price_summary

    market = locations.here().mandi_market

    now, today = svc.local_now(), svc.local_today()
    w = db.get(SiteSetting, weather_key())
    weather = None
    if w and w.value:
        day = next((d for d in w.value.get("days", []) if d.get("date") == today.isoformat()), None)
        cur = w.value.get("current") or {}
        span = day if day and not day.get("rest") else {}  # late in the day without today's high: the card says the temperature now
        weather = {"temp_c": cur.get("temp_c"), "symbol": cur.get("symbol"),
                   "min_c": span.get("min_c"), "max_c": span.get("max_c"),
                   "rain_mm": day and day.get("rain_mm"), "rain_prob": day and day.get("rain_prob"),
                   "rain_alert": w.value.get("rain_alert") == today.isoformat()}

    prices = []
    for it in price_summary(market, db)["items"][:5]:
        paise = int(round(it["price"] * 100)) if it["unit"] == "kg" else int(it["price"])
        en, te = display(paise, it["slug"])
        prev = it["previous"]
        prices.append({"name_en": it["name_en"], "name_te": it["name_te"], "en": en, "te": te,
                       "trend": None if prev is None or prev == it["price"] else ("up" if it["price"] > prev else "down")})

    notice_rows = db.scalars(select(Notice).where(Notice.status == "published", Notice.kind != "exam",
                                                  (Notice.ends_at.is_(None)) | (Notice.ends_at > now),
                                                  Notice.starts_at <= now + timedelta(hours=18))
                             .order_by(Notice.starts_at).limit(4)).all()
    notices = [{"kind": n.kind, "title_en": n.title_en, "title_te": n.title_te, "area": n.area,
                "starts_at": n.starts_at, "ends_at": n.ends_at} for n in notice_rows]

    from ..models import Event
    evs = expand_events(list(db.scalars(select(Event).where(Event.status == "published")).all()),
                        now.replace(hour=0, minute=0, second=0, microsecond=0), 1)
    events = [{"title_en": e.title_en, "title_te": e.title_te, "venue": e.venue, "starts_at": e.starts_at, "all_day": e.all_day}
              for e in evs if e.starts_at.astimezone(now.tzinfo).date() == today][:3]

    wd = today.weekday()
    buses = []
    for r in db.scalars(select(BusRoute).where(BusRoute.status == "published").order_by(BusRoute.destination)).all():
        times = [d.departs.strftime("%H:%M") for d in r.departures if not d.days or wd in d.days]
        if times:
            buses.append({"destination": r.destination, "destination_te": r.destination_te, "count": len(times),
                          "first": times[0], "times": times[:6]})
    buses.sort(key=lambda b: -b["count"])

    exams = db.scalars(select(Notice).where(Notice.status == "published", Notice.kind == "exam",
                                            Notice.starts_at >= now - timedelta(days=2), Notice.starts_at <= now + timedelta(hours=18))
                       .order_by(Notice.starts_at.desc()).limit(2)).all()
    wishes = dict(db.execute(select(Greeting.kind, func.count()).where(
        Greeting.status == "published", Greeting.expires_on >= today,
        Greeting.published_at >= datetime.combine(today - timedelta(days=1), datetime.min.time(), now.tzinfo))
        .group_by(Greeting.kind)).all())
    from .. import suntimes
    from .deadlines import soon as deadlines_soon
    from .holidays import next_holiday

    h = locations.here()
    sun = suntimes.for_day(today, h.latitude, h.longitude)
    timings = {k: sun[k] for k in ("sunrise", "sunset", "rahu")} if sun else None
    return {"date": today, "weekday": wd, "weather": weather, "prices": prices, "notices": notices, "events": events,
            "timings": timings, "holiday": next_holiday(db),
            "last_dates": [{"title_en": x["title_en"], "title_te": x["title_te"], "days_left": x["days_left"]} for x in deadlines_soon(db, within=3, limit=2)],
            "buses": buses[:3], "exams": [{"title_en": n.title_en, "title_te": n.title_te} for n in exams],
            "wishes": {"wishes": sum(v for k, v in wishes.items() if k != "condolence"), "condolences": wishes.get("condolence", 0)},
            "mandi_market": mandi.MARKETS.get(market, (market, market)), "sponsor": _sponsor_seen(db)}


def _sponsor_seen(db: Session) -> dict | None:
    """Today's sponsor, counted as one view of the morning card for the sponsor's report."""
    from .growth import bump
    from .income import sponsor_today

    s = sponsor_today(db)
    if s:
        bump(db, "sponsor", [s["id"]])
    return s


# ---------- QR codes for printed posters ----------

import re as _re  # noqa: E402

from fastapi import Response  # noqa: E402

_SAFE_PATH = _re.compile(r"^/[A-Za-z0-9/_\-?=&.#]{0,200}$")


@router.get("/qr.svg")
def qr_svg(path: str = "/"):
    """QR code for a page on this site (only this site's pages, never outside addresses)."""
    import io

    import segno

    from .. import locations

    if not _SAFE_PATH.match(path) or "//" in path:
        raise HTTPException(422, "Only pages on this site can have a QR code.")
    url = locations.link(path)  # this town's page (/adoni/... for towns other than the default)
    buf = io.BytesIO()
    segno.make(url, error="q").save(buf, kind="svg", scale=10, border=2, dark="#111", light="#fff", xmldecl=False)
    return Response(buf.getvalue(), media_type="image/svg+xml", headers={"Cache-Control": "public, max-age=86400"})
