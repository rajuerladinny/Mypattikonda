"""Push notification sign-up (public) and sending (editors)."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import area_updates, exam_timetables, locations, push
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from .. import mandi, price_alerts
from ..models import PUSH_TOPICS, CivicAlert, PriceAlert, PushSubscription, StockAlert, Town
from ..ratelimit import limit
from ..staff_phones import TOPICS as STAFF_TOPICS

router = APIRouter(prefix="/api", tags=["push"])


class Keys(BaseModel):
    p256dh: str = Field(min_length=20, max_length=200)
    auth: str = Field(min_length=8, max_length=100)


OPT_IN = ("week", "event_eve", "rentals")  # only for phones that chose them by name


class SubscribeIn(BaseModel):
    endpoint: str = Field(max_length=1000)
    keys: Keys
    topics: list[str] = Field(default_factory=lambda: [t for t in PUSH_TOPICS if t not in OPT_IN], max_length=50)
    lang: str = Field(default="en", max_length=10)
    area: str | None = Field(default=None, max_length=80)  # a city area's slug; empty = the whole city


mine = Depends(limit("push-mine", 120, 3600))  # generous: turning alerts off must always work


class EndpointIn(BaseModel):
    endpoint: str = Field(max_length=1000)


class SendIn(BaseModel):
    topic: str
    title_en: str = Field(min_length=1, max_length=120)
    title_te: str | None = Field(default=None, max_length=120)
    body_en: str = Field(default="", max_length=300)
    body_te: str | None = Field(default=None, max_length=300)
    url: str = Field(default="/", max_length=300)
    area: str | None = Field(default=None, max_length=80)  # a city's area: send only to phones there


@router.get("/push/config")
def push_config(db: Session = Depends(get_db)):
    from .panchang import state

    # Ekadashi/Purnima/Amavasya alerts are offered only once the panchangam has been checked and switched on
    from .games import state as games_state
    from .quiz import state as quiz_state

    games_on = games_state(db)["on"] or quiz_state(db)["on"]
    shown = [t for t in PUSH_TOPICS if (t != "rentals" or locations.here().kind == "city")
             and (t != "tithi" or state(db)["on"]) and (t != "games" or games_on)]
    return {
        "public_key": push.public_key(db),
        "topics": [{"slug": t, "name_en": push.TOPIC_LABELS[t][0], "name_te": push.TOPIC_LABELS[t][1]} for t in shown]
        + [dict(zip(("slug", "name_en", "name_te"), (b["id"], *exam_timetables.label(b)))) for b in exam_timetables.reminders(svc.local_today())],
    }


@router.post("/push/subscribe", status_code=204, dependencies=[Depends(limit("push", 20, 3600))])
def subscribe(data: SubscribeIn, db: Session = Depends(get_db)):
    if not push.allowed_endpoint(data.endpoint):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "This browser's push service isn't supported.")
    topics = sorted({t for t in data.topics if t in PUSH_TOPICS or t in exam_timetables.topics()})
    lang = data.lang if data.lang in ("en", "te", "kn") else "en"  # kn: Kannada (Bengaluru)
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    area_id = _area_id(db, data.area)
    if "rentals" in topics and (area_id is None or db.get(Town, area_id).status != "published"):
        raise HTTPException(422, "Choose an area for rental alerts.")
    kept = [t for t in sub.topics if t in STAFF_TOPICS] if sub else []  # an admin's own messages aren't among these choices
    if not topics:
        if sub:
            if kept:
                sub.topics = kept
            else:
                db.delete(sub)
            db.commit()
        return
    if not sub:
        sub = PushSubscription(endpoint=data.endpoint)
        db.add(sub)
    sub.p256dh, sub.auth, sub.topics, sub.lang = data.keys.p256dh, data.keys.auth, topics + kept, lang
    sub.area_id = area_id
    db.commit()


def _area_id(db: Session, slug: str | None) -> int | None:
    """Only a city's areas count; an unknown or stale area just means "the whole city"."""
    if not slug or locations.here().kind != "city":
        return None
    return db.scalar(select(Town.id).where(Town.slug == slug.strip(), Town.kind == "area"))


@router.post("/push/status", dependencies=[mine])
def subscription_status(data: EndpointIn, db: Session = Depends(get_db)):
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    area = db.get(Town, sub.area_id) if sub and sub.area_id else None
    topics = [t for t in sub.topics if t in PUSH_TOPICS or t in exam_timetables.topics()] if sub else []
    return {"subscribed": bool(topics), "topics": topics, "lang": sub.lang if sub else None,
            "area": area.slug if area else None}


@router.post("/push/unsubscribe", status_code=204, dependencies=[mine])
def unsubscribe(data: EndpointIn, db: Session = Depends(get_db)):
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    if sub:
        db.delete(sub)
        db.commit()


class RenewIn(BaseModel):
    old_endpoint: str = Field(max_length=1000)
    endpoint: str = Field(max_length=1000)
    keys: Keys


@router.post("/push/renew", status_code=204, dependencies=[Depends(limit("push", 20, 3600))])
def renew(data: RenewIn, db: Session = Depends(get_db)):
    """The browser gave this phone a new alert address: every alert it asked for, in any town, moves to it. Knowing
    the old address is the proof, as it is for stopping alerts; nothing says whether that address was known."""
    if not push.allowed_endpoint(data.endpoint):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "This browser's push service isn't supported.")
    if data.endpoint == data.old_endpoint:
        return
    with locations.all_towns():
        taken = set(db.scalars(select(PushSubscription.location_id).where(PushSubscription.endpoint == data.endpoint)))
        for model in (PushSubscription, StockAlert, CivicAlert):
            for row in db.scalars(select(model).where(model.endpoint == data.old_endpoint)).all():
                if model is PushSubscription and row.location_id in taken:
                    continue  # already signed up again there; the old address ends by itself
                row.endpoint, row.p256dh, row.auth = data.endpoint, data.keys.p256dh, data.keys.auth
        db.commit()


@router.get("/admin/push", dependencies=[Depends(require_editor)])
def push_stats(db: Session = Depends(get_db)):
    total = db.scalar(select(func.count()).select_from(PushSubscription)) or 0
    by_topic = {t: db.scalar(select(func.count()).select_from(PushSubscription).where(PushSubscription.topics.contains([t]))) or 0
                for t in (*PUSH_TOPICS, *(b["id"] for b in exam_timetables.reminders(svc.local_today())))}
    by_area = dict(db.execute(select(Town.slug, func.count()).join(PushSubscription, PushSubscription.area_id == Town.id)
                              .group_by(Town.slug)).all())
    return {"subscribers": total, "by_topic": by_topic, "by_area": by_area}


@router.post("/admin/push/send", dependencies=[Depends(require_editor), Depends(limit("push-send", 20, 3600))])
def push_send(data: SendIn, db: Session = Depends(get_db)):
    if data.topic not in PUSH_TOPICS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown topic.")
    if not data.url.startswith("/"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "The link must be a page on this site, starting with /.")
    area_id = _area_id(db, data.area)
    if data.area and area_id is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "No such area in this city.")
    return push.send_topic(db, data.topic, {"en": data.title_en, "te": data.title_te},
                           {"en": data.body_en, "te": data.body_te}, data.url, area_id=area_id)


def notify_notice(db: Session, background: BackgroundTasks, notice) -> None:
    """Called when a notice is published. Alerts once, and only phones in its area (see area_updates.claim_alert)."""
    if not area_updates.claim_alert(db, notice):
        return
    area = area_updates.area_of(notice, area_updates.city_areas(db))
    left = int((area_updates.expiry(notice)[0] - svc.local_now()).total_seconds())
    exam = notice.kind == "exam"
    background.add_task(push.send_in_background, "exams" if exam else "notices",
                        {"en": notice.title_en, "te": notice.title_te},
                        {"en": (notice.body_en or notice.area or "")[:300], "te": (notice.body_te or notice.area or "")[:300] or None},
                        "/exams" if exam else "/notices", f"notice-{notice.id}", area_id=area.id if area else None, ttl=left)


# ---------- price alerts ----------

class PriceAlertIn(BaseModel):
    endpoint: str = Field(max_length=1000)
    commodity: str = Field(max_length=40)
    market: str | None = Field(default=None, max_length=80)  # empty = the town's own market
    direction: str
    once_available: bool = False
    amount: float | None = Field(default=None, gt=0, le=100_000)  # rupees, in the crop's own unit (per kg or per quintal)


def _sub_for(db: Session, endpoint: str) -> PushSubscription:
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == endpoint))
    if not sub:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Turn on alerts on this phone first.")
    return sub


def _alert_out(a: PriceAlert) -> dict:
    en, te = price_alerts.display(a.threshold_paise, a.commodity)
    crop = mandi.COMMODITIES.get(a.commodity, (a.commodity, None, "kg", ()))
    return {"id": a.id, "commodity": a.commodity, "crop_en": crop[0], "crop_te": crop[1], "unit": crop[2],
            "market": a.market, "market_te": mandi.MARKETS.get(a.market, (a.market, a.market))[1],
            "once_available": a.once_available, "direction": a.direction, "threshold_en": en, "threshold_te": te}


@router.post("/push/price-alerts/list", dependencies=[mine])
def list_price_alerts(data: EndpointIn, db: Session = Depends(get_db)):
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    if not sub:
        return []
    return [_alert_out(a) for a in db.scalars(select(PriceAlert).where(PriceAlert.subscription_id == sub.id)
                                               .order_by(PriceAlert.id)).all()]


@router.post("/push/price-alerts", status_code=201, dependencies=[Depends(limit("price-alert", 30, 3600))])
def add_price_alert(data: PriceAlertIn, db: Session = Depends(get_db)):
    from .. import locations

    data.market = data.market or locations.here().mandi_market
    sub = _sub_for(db, data.endpoint)
    if data.commodity not in mandi.COMMODITIES or data.market not in mandi.MARKETS or data.direction not in ("above", "below"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose a crop, market and above or below.")
    if price_alerts.count_for(db, sub.id) >= price_alerts.MAX_PER_PHONE:
        raise HTTPException(status.HTTP_409_CONFLICT, f"You can have up to {price_alerts.MAX_PER_PHONE} price alerts. Remove one first.")
    unit = mandi.COMMODITIES[data.commodity][2]
    if data.once_available:
        existing = db.scalar(select(PriceAlert).where(PriceAlert.subscription_id == sub.id,
            PriceAlert.commodity == data.commodity, PriceAlert.market == data.market, PriceAlert.once_available))
        if existing:
            return _alert_out(existing)
        paise = 0
    elif data.amount is None:
        raise HTTPException(422, "Enter the threshold.")
    else:
        paise = round(data.amount) if unit == "quintal" else round(data.amount * 100)
    a = PriceAlert(subscription_id=sub.id, commodity=data.commodity, market=data.market, direction=data.direction,
                   threshold_paise=paise, once_available=data.once_available)
    db.add(a)
    db.commit()
    return _alert_out(a)


@router.post("/push/price-alerts/{alert_id}/delete", status_code=204, dependencies=[mine])
def delete_price_alert(alert_id: int, data: EndpointIn, db: Session = Depends(get_db)):
    sub = _sub_for(db, data.endpoint)
    a = db.get(PriceAlert, alert_id)
    if not a or a.subscription_id != sub.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alert not found.")
    db.delete(a)
    db.commit()
