"""Visitor feedback. Anyone can send it in a few taps; only editors read it."""

from __future__ import annotations

import re
from collections import Counter

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import FEEDBACK_WANTS, Feedback
from ..ratelimit import limit
from ..security import INDIAN_MOBILE, normalise_phone

router = APIRouter(prefix="/api", tags=["feedback"])
editor = Depends(require_editor)
_LINK = re.compile(r"https?://|www\.", re.I)


class FeedbackIn(BaseModel):
    rating: int = Field(ge=1, le=4)
    wants: list[str] = Field(default_factory=list, max_length=len(FEEDBACK_WANTS))
    body: str | None = Field(default=None, max_length=800)
    page: str | None = Field(default=None, max_length=120)
    name: str | None = Field(default=None, max_length=80)
    contact_phone: str | None = Field(default=None, max_length=20)
    lang: str = "te"
    website: str | None = None  # honeypot


@router.post("/feedback", status_code=201, dependencies=[Depends(limit("feedback", 30, 3600))])
def send_feedback(data: FeedbackIn, db: Session = Depends(get_db)):
    if data.website:
        return {"ok": True}
    if any(w not in FEEDBACK_WANTS for w in data.wants):
        raise HTTPException(422, "Unknown choice.")
    body = (data.body or "").strip() or None
    if body and _LINK.search(body):
        raise HTTPException(422, "Links aren't allowed.")
    phone = None
    if data.contact_phone and data.contact_phone.strip():
        phone = normalise_phone(data.contact_phone)
        if not INDIAN_MOBILE.match(phone):
            raise HTTPException(422, "Enter a 10-digit mobile number, or leave it empty.")
    page = (data.page or "").strip() or None
    if page and not page.startswith("/"):
        page = None
    db.add(Feedback(rating=data.rating, wants=sorted(set(data.wants)), body=body, page=page,
                    name=(data.name or "").strip() or None, contact_phone=phone, lang="en" if data.lang == "en" else "te"))
    db.commit()
    return {"ok": True}


@router.get("/admin/feedback", dependencies=[editor])
def admin_feedback(db: Session = Depends(get_db)):
    rows = db.scalars(select(Feedback).order_by(Feedback.created_at.desc()).limit(500)).all()
    total, avg = db.execute(select(func.count(), func.avg(Feedback.rating)).select_from(Feedback)).one()
    wants = Counter(w for r in db.scalars(select(Feedback.wants)).all() for w in r)
    ratings = dict(db.execute(select(Feedback.rating, func.count()).group_by(Feedback.rating)).all())
    return {"total": total, "average": round(float(avg), 2) if avg else None, "ratings": ratings,
            "wants": dict(wants.most_common()),
            "items": [{"id": r.id, "rating": r.rating, "wants": r.wants, "body": r.body, "page": r.page, "name": r.name,
                       "contact_phone": r.contact_phone, "lang": r.lang, "done": r.done, "created_at": r.created_at} for r in rows]}


@router.post("/admin/feedback/{fid}/done", dependencies=[editor])
def feedback_done(fid: int, db: Session = Depends(get_db)):
    r = db.get(Feedback, fid)
    if not r:
        raise HTTPException(404, "Not found.")
    r.done = not r.done
    r.done_on = svc.local_today() if r.done else None
    db.commit()
    return {"done": r.done}


@router.delete("/admin/feedback/{fid}", status_code=204, dependencies=[editor])
def feedback_delete(fid: int, db: Session = Depends(get_db)):
    r = db.get(Feedback, fid)
    if r:
        db.delete(r)
        db.commit()
