"""Instagram posts about the town.

Instagram does not allow copying posts or searching hashtags without Meta's review, so posts come in
two allowed ways: an editor pastes a post's link, or a resident suggests one and an editor approves it.
Only the post's short code is stored. The site shows a card with the creator's @name and our one-line
note; Instagram's own embed loads only when the visitor taps "Show post" (so Instagram sees nobody who
didn't ask), and a creator who turned embedding off still gets a plain link.
"""

from __future__ import annotations

import re
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import InstaPost
from ..ratelimit import limit

router = APIRouter(prefix="/api", tags=["instagram"])
editor = Depends(require_editor)

POST_RE = re.compile(r"^(?:https?://)?(?:www\.|m\.)?(?:instagram\.com|instagr\.am)/(?:[A-Za-z0-9_.]{1,30}/)?(p|reels?|tv)/([A-Za-z0-9_-]{5,40})/?(?:[?#].*)?$")
HANDLE_RE = re.compile(r"^@?([A-Za-z0-9_.]{1,30})$")


def parse_post(url: str) -> tuple[str, str]:
    """('p' | 'reel', shortcode) from any Instagram post or reel link, or ValueError."""
    m = POST_RE.match(url.strip())
    if not m:
        raise ValueError("Paste the link of one Instagram post or reel (instagram.com/p/… or /reel/…).")
    return ("p" if m.group(1) in ("p", "tv") else "reel"), m.group(2)


def _handle(v: str | None) -> str | None:
    if not v or not v.strip():
        return None
    m = HANDLE_RE.match(v.strip())
    if not m:
        raise ValueError("An Instagram name has only letters, numbers, dots and underscores.")
    return m.group(1).lower()


def post_url(p: InstaPost) -> str:
    return f"https://www.instagram.com/{p.kind}/{p.shortcode}/"


def out(p: InstaPost) -> dict:
    return {"id": p.id, "url": post_url(p), "embed_url": f"https://www.instagram.com/p/{p.shortcode}/embed/",
            "kind": p.kind, "handle": p.handle, "note": p.note, "published_at": p.published_at}


class PostIn(BaseModel):
    url: str = Field(max_length=300)
    handle: str | None = Field(default=None, max_length=31)
    note: str | None = Field(default=None, max_length=300)

    @field_validator("url")
    @classmethod
    def _url(cls, v: str) -> str:
        parse_post(v)
        return v.strip()

    @field_validator("handle")
    @classmethod
    def _h(cls, v: str | None) -> str | None:
        return _handle(v)

    @field_validator("note")
    @classmethod
    def _n(cls, v: str | None) -> str | None:
        return (v or "").strip() or None


class SuggestIn(PostIn):
    contact: str | None = Field(default=None, max_length=120)
    website: str | None = None  # honeypot: people never fill it


@router.get("/instagram")
def list_posts(limit_: int = Query(default=24, ge=1, le=60, alias="limit"), db: Session = Depends(get_db)):
    rows = db.scalars(select(InstaPost).where(InstaPost.status == "published")
                      .order_by(InstaPost.published_at.desc().nulls_last(), InstaPost.id.desc()).limit(limit_)).all()
    return {"items": [out(p) for p in rows]}


@router.post("/instagram/suggest", status_code=201, dependencies=[Depends(limit("insta-suggest", 5, 3600))])
def suggest(data: SuggestIn, db: Session = Depends(get_db)):
    """A resident sends a post's link. It waits as a draft until an editor looks at it."""
    if data.website:
        return {"ok": True}
    kind, code = parse_post(data.url)
    if db.scalar(select(InstaPost.id).where(InstaPost.shortcode == code)):
        return {"ok": True, "already": True}
    db.add(InstaPost(shortcode=code, kind=kind, handle=data.handle, note=data.note, source="resident",
                     submitter_contact=(data.contact or "").strip() or None, status="draft"))
    db.commit()
    return {"ok": True}


# ---------- editors ----------

@router.get("/admin/instagram", dependencies=[editor])
def admin_list(db: Session = Depends(get_db)):
    rows = db.scalars(select(InstaPost).order_by((InstaPost.status == "draft").desc(), InstaPost.created_at.desc()).limit(200)).all()
    return [out(p) | {"status": p.status, "source": p.source, "contact": p.submitter_contact, "created_at": p.created_at} for p in rows]


@router.post("/admin/instagram", status_code=201, dependencies=[editor])
def admin_add(data: PostIn, db: Session = Depends(get_db)):
    """An editor's own pick goes on the site at once."""
    kind, code = parse_post(data.url)
    p = db.scalar(select(InstaPost).where(InstaPost.shortcode == code))
    if p is None:
        p = InstaPost(shortcode=code, kind=kind, source="editor")
        db.add(p)
    p.handle, p.note = data.handle or p.handle, data.note or p.note
    p.status, p.published_at = "published", p.published_at or svc.local_now()
    db.commit()
    return out(p)


@router.post("/admin/instagram/{post_id}/status/{value}", dependencies=[editor])
def admin_status(post_id: int, value: Literal["published", "archived"], db: Session = Depends(get_db)):
    p = db.get(InstaPost, post_id)
    if p is None:
        raise HTTPException(404, "Post not found")
    p.status = value
    if value == "published" and p.published_at is None:
        p.published_at = svc.local_now()
    db.commit()
    return out(p) | {"status": p.status}


@router.delete("/admin/instagram/{post_id}", status_code=204, dependencies=[editor])
def admin_delete(post_id: int, db: Session = Depends(get_db)):
    p = db.get(InstaPost, post_id)
    if p is None:
        raise HTTPException(404, "Post not found")
    db.delete(p)
    db.commit()


def published_count(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(InstaPost).where(InstaPost.status == "published")) or 0


def recent(db: Session, since: datetime, n: int = 3) -> list[InstaPost]:
    return list(db.scalars(select(InstaPost).where(InstaPost.status == "published", InstaPost.published_at >= since)
                           .order_by(InstaPost.published_at.desc()).limit(n)).all())
