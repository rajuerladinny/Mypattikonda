"""Become your town's editor: people offer to help, admins call them and add them as the town's editor.

The public form asks for a name, a mobile number (to call back), languages, hours a week and a few words
about why. Nothing is shown publicly. Admins see offers from every town (Mana Ooru towns tab) and mark each
contacted, accepted or declined; closed offers are deleted after 90 days, open ones after 180.
"""

from __future__ import annotations

import re
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import require_admin
from ..db import get_db
from ..models import AdminUser, VolunteerApplication
from ..ratelimit import limit
from ..security import INDIAN_MOBILE, normalise_phone

router = APIRouter(prefix="/api", tags=["volunteer"])
LANGS = {"te", "kn", "en", "hi", "ur"}
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class VolunteerIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(max_length=20)
    email: str | None = Field(default=None, max_length=255)
    languages: list[str] = Field(min_length=1, max_length=5)
    hours: Literal["1-2", "3-5", "6+"]
    about: str = Field(min_length=10, max_length=1500)
    consent: bool
    website: str | None = None  # bots' trap


@router.get("/volunteer")
def volunteer_info(db: Session = Depends(get_db)):
    """Whether this town already has its own editor (the page says "be the first" if not)."""
    here = locations.here()
    editors = db.scalar(select(func.count()).select_from(AdminUser).where(AdminUser.location_id == here.id, AdminUser.is_active.is_(True), AdminUser.role != "admin")) or 0
    return {"town": here.name_en, "town_te": here.name_te, "has_editor": editors > 0}


@router.post("/volunteer", status_code=201, dependencies=[Depends(limit("volunteer", 3, 24 * 3600))])
def volunteer(data: VolunteerIn, db: Session = Depends(get_db)):
    if data.website:
        return {"ok": True}
    if not data.consent:
        raise HTTPException(422, "Please agree that we may call you about this.")
    phone = normalise_phone(data.phone)
    if not INDIAN_MOBILE.match(phone):
        raise HTTPException(422, "Enter a 10-digit mobile number, so we can call you.")
    email = (data.email or "").strip().lower() or None
    if email and not EMAIL.match(email):
        raise HTTPException(422, "That email address doesn't look right (or leave it empty).")
    langs = [lang for lang in dict.fromkeys(data.languages) if lang in LANGS]
    if not langs:
        raise HTTPException(422, "Choose the languages you read and write.")
    # One open offer per number per town: a second one updates it.
    old = db.scalar(select(VolunteerApplication).where(VolunteerApplication.location_id == locations.here().id, VolunteerApplication.phone == phone, VolunteerApplication.status.in_(("new", "contacted"))))
    app = old or VolunteerApplication(phone=phone, status="new")
    app.name, app.email, app.languages, app.hours, app.about = " ".join(data.name.split()), email, ",".join(langs), data.hours, data.about.strip()
    db.add(app)
    db.commit()
    return {"ok": True}


def _cleanup(db: Session, town_id: int) -> None:
    today = svc.local_today()
    db.execute(delete(VolunteerApplication).where(VolunteerApplication.location_id == town_id, or_(
        VolunteerApplication.closed_on < today - timedelta(days=90),
        (VolunteerApplication.status.in_(("new", "contacted"))) & (func.date(VolunteerApplication.created_at) < today - timedelta(days=180)))))


@router.get("/admin/volunteers", dependencies=[Depends(require_admin)])
def list_volunteers(db: Session = Depends(get_db)):
    out = []
    for town in locations.everywhere():
        with locations.using(town):
            _cleanup(db, town.id)
            for a in db.scalars(select(VolunteerApplication).where(VolunteerApplication.location_id == town.id).order_by(VolunteerApplication.created_at.desc())).all():
                out.append({"id": a.id, "town": town.slug, "town_name": town.name_en, "address": locations.path("/", town),
                            "name": a.name, "phone": a.phone, "email": a.email, "languages": a.languages.split(","),
                            "hours": a.hours, "about": a.about, "status": a.status, "on": a.created_at.date().isoformat()})
    db.commit()
    order = {"new": 0, "contacted": 1, "accepted": 2, "declined": 3}
    return sorted(out, key=lambda x: (order[x["status"]], x["on"]), reverse=False)


class StatusIn(BaseModel):
    status: Literal["new", "contacted", "accepted", "declined"]


@router.post("/admin/volunteers/{town}/{app_id}", dependencies=[Depends(require_admin)])
def set_status(town: str, app_id: int, data: StatusIn, db: Session = Depends(get_db)):
    t = locations.get(town)
    if not t:
        raise HTTPException(404, "No such town.")
    with locations.using(t):
        a = db.scalar(select(VolunteerApplication).where(VolunteerApplication.id == app_id, VolunteerApplication.location_id == t.id))
        if not a:
            raise HTTPException(404, "That offer is gone.")
        a.status = data.status
        a.closed_on = svc.local_today() if data.status in ("accepted", "declined") else None
        db.commit()
    return {"ok": True}
