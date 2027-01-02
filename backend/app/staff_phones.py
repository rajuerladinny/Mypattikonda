"""Messages only an admin's phone can ask for (photos waiting, somebody wrote). They are kept beside the alerts that
phone chose on the Alerts page, which neither shows nor changes them."""

from __future__ import annotations

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import locations, push
from .contest_alerts import CHECKERS
from .message_alerts import READERS
from .models import PushSubscription

TOPICS = frozenset({CHECKERS, READERS})


class PhoneIn(BaseModel):
    endpoint: str = Field(max_length=1000)
    p256dh: str = Field(min_length=20, max_length=200)
    auth: str = Field(min_length=8, max_length=100)
    lang: str = Field(default="en", max_length=10)
    on: bool | None = None  # empty: only say whether it is on


def switch(db: Session, data: PhoneIn, topic: str) -> tuple[bool, PushSubscription | None]:
    """(is it on, the phone if it was added just now). One phone counts once, whichever town it was added in."""
    if not push.allowed_endpoint(data.endpoint):
        raise HTTPException(422, "This browser's push service isn't supported.")
    with locations.all_towns():
        rows = db.scalars(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint)).all()
        on = any(topic in s.topics for s in rows)
        if data.on is False:
            for s in rows:
                s.topics = [t for t in s.topics if t != topic]
                if not s.topics:
                    db.delete(s)
            db.commit()
            return False, None
    if on or not data.on:
        return on, None
    s = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
    if not s:
        s = PushSubscription(endpoint=data.endpoint, topics=[], lang=data.lang if data.lang in ("en", "te", "kn") else "en")
        db.add(s)
    s.p256dh, s.auth, s.topics = data.p256dh, data.auth, [*s.topics, topic]
    db.commit()
    return True, s
