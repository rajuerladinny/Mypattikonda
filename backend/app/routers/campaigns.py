"""Advertise in several towns (admins only).

A campaign is one advertiser's banner ad or morning-card sponsorship running in more than one town:
for example a jeweller with branches in Adoni and Kurnool. Each town keeps its own copy (its own row,
counts and status), so every town still shows only its own content; the copies share a ``campaign`` key
so an admin can see and switch them together. Banner copies share the uploaded image files.

The payment is recorded once, in the town the campaign was copied from.
"""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import locations
from ..auth import require_admin
from ..db import get_db
from ..models import Ad, AdminUser, AdStat, Sponsorship
from .income import record_payment

router = APIRouter(prefix="/api/admin/campaigns", tags=["campaigns"])

Kind = Literal["ad", "sponsor"]
MODELS = {"ad": Ad, "sponsor": Sponsorship}
AD_FIELDS = ("advertiser", "title", "alt_text", "link_url", "placements", "storage_key", "variants", "width", "height",
             "starts_on", "ends_on", "price_note")
SPONSOR_FIELDS = ("sponsor_name", "sponsor_name_te", "tagline", "tagline_te", "starts_on", "ends_on")


class CopyIn(BaseModel):
    kind: Kind
    id: int
    towns: list[str] = Field(min_length=1, max_length=50)
    amount_rupees: int | None = Field(default=None, ge=0, le=1_000_000)
    reference: str | None = Field(default=None, max_length=60)


def _name(row) -> str:
    return row.advertiser if isinstance(row, Ad) else row.sponsor_name


def _sponsor_clash(db: Session, s: Sponsorship) -> Sponsorship | None:
    """The morning card has one sponsor per day in each town."""
    return db.scalar(select(Sponsorship).where(Sponsorship.status == "published", Sponsorship.id != s.id,
                                               Sponsorship.starts_on <= s.ends_on, Sponsorship.ends_on >= s.starts_on))


@router.post("", status_code=201)
def copy_to_towns(data: CopyIn, user: AdminUser = Depends(require_admin), db: Session = Depends(get_db)):
    model = MODELS[data.kind]
    src = db.get(model, data.id)  # only found in the current town
    if not src:
        raise HTTPException(404, "Not found in this town.")
    home = locations.here()
    targets = []
    for slug in dict.fromkeys(s.strip().lower() for s in data.towns):
        town = locations.get(slug)
        if town is None:
            raise HTTPException(422, f"Unknown town: {slug}")
        if town.slug != home.slug:
            targets.append(town)
    if not targets:
        raise HTTPException(422, "Choose at least one other town.")
    src.campaign = src.campaign or uuid.uuid4().hex
    campaign = src.campaign
    added, skipped = [], []
    for town in targets:
        with locations.using(town):
            if db.scalar(select(model.id).where(model.campaign == campaign)):
                skipped.append({"town": town.slug, "reason": "Already runs there."})
                continue
            fields = AD_FIELDS if data.kind == "ad" else SPONSOR_FIELDS
            # The sponsor's own listing belongs to its town, so the copy has no shop link.
            copy = model(**{f: getattr(src, f) for f in fields}, campaign=campaign, status=src.status)
            if data.kind == "sponsor" and copy.status == "published":
                clash = _sponsor_clash(db, copy)
                if clash:
                    copy.status = "draft"
                    skipped.append({"town": town.slug, "reason": f"Added as a draft: {clash.sponsor_name} already sponsors "
                                                                 f"the card from {clash.starts_on} to {clash.ends_on}."})
            db.add(copy)
            db.flush()
            added.append({"town": town.slug, "id": copy.id, "status": copy.status})
    names = ", ".join(t.name_en for t in targets)
    what = "Banner ad" if data.kind == "ad" else "Morning card"
    record_payment(db, user, "ad" if data.kind == "ad" else "sponsor", data.amount_rupees, _name(src), data.reference,
                   f"{what} in {home.name_en} and {names}, {src.starts_on} to {src.ends_on}"[:300])
    db.commit()
    return {"campaign": campaign, "added": added, "skipped": skipped}


def _rows(db: Session, model, campaign: str | None = None):
    q = select(model).where(model.campaign.is_not(None) if campaign is None else model.campaign == campaign)
    return db.scalars(q.execution_options(all_locations=True).order_by(model.id)).all()


@router.get("", dependencies=[Depends(require_admin)])
def list_campaigns(db: Session = Depends(get_db)):
    stats = {ad_id: (v, c) for ad_id, v, c in db.execute(
        select(AdStat.ad_id, func.sum(AdStat.views), func.sum(AdStat.clicks)).group_by(AdStat.ad_id)
        .execution_options(all_locations=True)).all()}
    groups: dict[str, dict] = {}
    for kind, model in MODELS.items():
        for row in _rows(db, model):
            town = locations.by_id(row.location_id)
            g = groups.setdefault(row.campaign, {"campaign": row.campaign, "kind": kind, "name": _name(row),
                                                 "starts_on": row.starts_on, "ends_on": row.ends_on,
                                                 "views": 0, "clicks": 0, "towns": []})
            views, clicks = stats.get(row.id, (0, 0)) if kind == "ad" else (0, 0)
            g["views"] += views or 0
            g["clicks"] += clicks or 0
            g["towns"].append({"slug": town.slug if town else None, "name_en": town.name_en if town else "?",
                               "town_status": town.status if town else None, "id": row.id, "status": row.status,
                               "views": views or 0, "clicks": clicks or 0})
    return sorted(groups.values(), key=lambda g: (g["ends_on"], g["campaign"]), reverse=True)


@router.post("/{campaign}/status/{value}", dependencies=[Depends(require_admin)])
def campaign_status(campaign: str, value: Literal["draft", "published", "archived"], db: Session = Depends(get_db)):
    """Start, pause or stop a campaign in every town at once."""
    changed, skipped = [], []
    for kind, model in MODELS.items():
        for row in _rows(db, model, campaign):
            town = locations.by_id(row.location_id)
            with locations.using(town):
                if kind == "sponsor" and value == "published" and (clash := _sponsor_clash(db, row)):
                    skipped.append({"town": town.slug, "reason": f"{clash.sponsor_name} already sponsors the card "
                                                                 f"from {clash.starts_on} to {clash.ends_on}."})
                    continue
                row.status = value
                changed.append(town.slug)
    if not changed and not skipped:
        raise HTTPException(404, "No such campaign.")
    db.commit()
    return {"changed": changed, "skipped": skipped}
