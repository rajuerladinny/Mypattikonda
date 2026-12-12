"""WhatsApp bot webhook, plus the public WhatsApp channel/bot links editors set."""

from __future__ import annotations

import json
import re

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from .. import whatsapp
from ..auth import require_admin
from ..config import get_settings
from .. import locations
from ..db import SessionLocal, get_db
from ..models import SiteSetting
from ..ratelimit import limit

router = APIRouter(prefix="/api", tags=["whatsapp"])
KEY = "whatsapp_links"


@router.get("/whatsapp/webhook")
def verify(mode: str = Query("", alias="hub.mode"), token: str = Query("", alias="hub.verify_token"),
           challenge: str = Query("", alias="hub.challenge")):
    """Meta calls this once when you save the webhook address."""
    expected = get_settings().whatsapp_verify_token
    if mode == "subscribe" and expected and token == expected and re.fullmatch(r"[0-9A-Za-z_-]{1,100}", challenge):
        return Response(challenge, media_type="text/plain")
    raise HTTPException(403, "Verification failed.")


def _answer(messages: list[tuple[str, str]]) -> None:
    with SessionLocal() as db:
        for sender, text in messages:
            whatsapp.send_text(sender, whatsapp.reply_for(db, text))


@router.post("/whatsapp/webhook", dependencies=[Depends(limit("whatsapp", 600, 60))])
async def receive(request: Request, background: BackgroundTasks):
    if not whatsapp.enabled():
        raise HTTPException(404, "The WhatsApp bot is switched off.")
    body = await request.body()
    if not whatsapp.valid_signature(body, request.headers.get("x-hub-signature-256")):
        raise HTTPException(401, "Bad signature.")
    try:
        payload = json.loads(body)
    except ValueError:
        return {"ok": True}
    msgs = whatsapp.incoming_messages(payload)
    if msgs:
        background.add_task(_answer, msgs)
    return {"ok": True}  # answer Meta quickly; replies go out in the background


class LinksIn(BaseModel):
    channel_url: str | None = Field(default=None, max_length=300)
    bot_number: str | None = Field(default=None, max_length=20)
    instagram: str | None = Field(default=None, max_length=120)
    facebook: str | None = Field(default=None, max_length=200)

    @field_validator("channel_url")
    @classmethod
    def _channel(cls, v):
        if v and not re.match(r"^https://(www\.)?whatsapp\.com/channel/[A-Za-z0-9]+/?$", v.strip()):
            raise ValueError("Paste the channel link, like https://whatsapp.com/channel/0029Va...")
        return v.strip() if v else None

    @field_validator("instagram")
    @classmethod
    def _insta(cls, v):
        """The town's Instagram account: '@name', 'name' or its instagram.com link, kept as the bare name."""
        if not v or not v.strip():
            return None
        m = re.fullmatch(r"(?:https?://(?:www\.)?instagram\.com/)?@?([A-Za-z0-9._]{1,30})/?(?:\?.*)?", v.strip())
        if not m:
            raise ValueError("Enter the Instagram account name, like @manaooru_pattikonda, or its instagram.com link.")
        return m.group(1)

    @field_validator("facebook")
    @classmethod
    def _fb(cls, v):
        """The town's Facebook page: its facebook.com link or page name, kept as the page path."""
        if not v or not v.strip():
            return None
        m = re.fullmatch(r"(?:(?:https?://)?(?:www\.|m\.|web\.)?(?:facebook|fb)\.com/)?((?:profile\.php\?id=\d{5,20})|(?:people/[^/?#]{1,80}/\d{5,20})|[A-Za-z0-9.\-]{5,80})/?(?:[?#].*)?",
                         v.strip())
        if not m or m.group(1).lower() in {"profile.php", "groups", "pages", "share", "sharer"}:
            raise ValueError("Paste the Facebook page link, like https://www.facebook.com/manaooru.pattikonda")
        return m.group(1)

    @field_validator("bot_number")
    @classmethod
    def _num(cls, v):
        if v:
            digits = re.sub(r"\D", "", v)
            if not re.fullmatch(r"\d{10,15}", digits):
                raise ValueError("Enter the full number with country code, like 919876543210.")
            return digits
        return None


@router.get("/whatsapp/links")
def links(db: Session = Depends(get_db)):
    row = db.get(SiteSetting, locations.key(KEY))  # each town has its own channel and number
    v = row.value if row else {}
    return {"channel_url": v.get("channel_url"), "bot_number": v.get("bot_number"), "bot_on": whatsapp.enabled(),
            "instagram": v.get("instagram"), "facebook": v.get("facebook")}


@router.put("/admin/whatsapp/links", dependencies=[Depends(require_admin)])
def set_links(data: LinksIn, db: Session = Depends(get_db)):
    db.merge(SiteSetting(key=locations.key(KEY), value=data.model_dump()))
    db.commit()
    return links(db)
