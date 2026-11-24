"""Push notification sign-up (public) and sending (editors)."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import push
from ..auth import require_editor
from ..db import get_db
from ..models import PUSH_TOPICS, PushSubscription
from ..ratelimit import limit

router = APIRouter(prefix="/api", tags=["push"])


class Keys(BaseModel):
    p256dh: str = Field(min_length=20, max_length=200)
    auth: str = Field(min_length=8, max_length=100)


class SubscribeIn(BaseModel):
    endpoint: str = Field(max_length=1000)
    keys: Keys
    topics: list[str] = Field(default_factory=lambda: list(PUSH_TOPICS))
    lang: str = "en"


class EndpointIn(BaseModel):
    endpoint: str = Field(max_length=1000)


class SendIn(BaseModel):
    topic: str
    title_en: str = Field(min_length=1, max_length=120)
    title_te: str | None = Field(default=None, max_length=120)
    body_en: str = Field(default="", max_length=300)
    body_te: str | None = Field(default=None, max_length=300)
    url: str = Field(default="/", max_length=300)


@router.get("/push/config")
def push_config(db: Session = Depends(get_db)):
    return {
        "public_key": push.public_key(db),
        "topics": [{"slug": t, "name_en": push.TOPIC_LABELS[t][0], "name_te": push.TOPIC_LABELS[t][1]} for t in PUSH_TOPICS],
    }


@router.post("/push/subscribe", status_code=204, dependencies=[Depends(limit("push", 20, 3600))])
def subscribe(data: SubscribeIn, db: Session = Depends(get_db)):
    if not push.allowed_endpoint(data.endpoint):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "This browser's push service isn't supported.")
    topics = sorted({t for t in data.topics if t in PUSH_TOPICS})
    lang = data.lang if data.lang in ("en", "te") else "en"
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    if not topics:
        if sub:
            db.delete(sub)
            db.commit()
        return
    if not sub:
        sub = PushSubscription(endpoint=data.endpoint)
        db.add(sub)
    sub.p256dh, sub.auth, sub.topics, sub.lang = data.keys.p256dh, data.keys.auth, topics, lang
    db.commit()


@router.post("/push/status")
def subscription_status(data: EndpointIn, db: Session = Depends(get_db)):
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    return {"subscribed": bool(sub), "topics": sub.topics if sub else [], "lang": sub.lang if sub else None}


@router.post("/push/unsubscribe", status_code=204)
def unsubscribe(data: EndpointIn, db: Session = Depends(get_db)):
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    if sub:
        db.delete(sub)
        db.commit()


@router.get("/admin/push", dependencies=[Depends(require_editor)])
def push_stats(db: Session = Depends(get_db)):
    total = db.scalar(select(func.count()).select_from(PushSubscription)) or 0
    by_topic = {t: db.scalar(select(func.count()).select_from(PushSubscription).where(PushSubscription.topics.contains([t]))) or 0
                for t in PUSH_TOPICS}
    return {"subscribers": total, "by_topic": by_topic}


@router.post("/admin/push/send", dependencies=[Depends(require_editor), Depends(limit("push-send", 20, 3600))])
def push_send(data: SendIn, db: Session = Depends(get_db)):
    if data.topic not in PUSH_TOPICS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown topic.")
    if not data.url.startswith("/"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "The link must be a page on this site, starting with /.")
    return push.send_topic(db, data.topic, {"en": data.title_en, "te": data.title_te},
                           {"en": data.body_en, "te": data.body_te}, data.url)


def notify_notice(background: BackgroundTasks, notice) -> None:
    """Called when a notice is first published."""
    background.add_task(push.send_in_background, "notices",
                        {"en": notice.title_en, "te": notice.title_te},
                        {"en": (notice.body_en or notice.area or "")[:300], "te": (notice.body_te or notice.area or "")[:300] or None},
                        "/notices", f"notice-{notice.id}")
