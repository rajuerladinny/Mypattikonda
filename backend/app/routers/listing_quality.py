"""Editor review of evidence. No claim, report or check publishes a change."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, lazyload

from .. import services
from ..hours import to_spec
from ..listing_evidence import AGE_DAYS, FIELDS, digest, evidence
from ..auth import require_editor
from ..db import get_db
from ..models import AreaPlace, AreaPlaceGone, Category, Place, PlaceClaim, Submission

router = APIRouter(prefix="/api/admin/listing-quality", dependencies=[Depends(require_editor)])


@router.get("")
def queue(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    today = services.local_today()
    claims = dict(db.execute(select(PlaceClaim.place_id, func.count()).where(
        PlaceClaim.status == "pending").group_by(PlaceClaim.place_id)).all())
    reports = dict(db.execute(select(Submission.place_id, func.count()).where(
        Submission.kind == "correction", Submission.status.in_(["new", "in_review"])
    ).group_by(Submission.place_id)).all())
    rows = []
    query = (select(Place, Category.name_en).join(Place.category).options(lazyload("*"))
             .where(Place.status != "archived").order_by(Place.name_en, Place.id))
    for place, category in db.execute(query):
        fields = [evidence(place, key, today) for key in FIELDS]
        for info in fields:
            if info["field"] == "hours":
                parts = [to_spec(place.opening_hours or [])] + [
                    f"{item.get('label', '')} {item.get('value', '')}" for item in (place.hours or [])]
            else:
                parts = [getattr(place, k) for k in FIELDS[info["field"]]]
            info["value"] = " · ".join(str(v) for v in parts if v is not None and str(v).strip())
        states = {f["field"]: f["state"] for f in fields}
        flags = []
        if claims.get(place.id):
            flags.append("claim")
        if place.owner_pending_at:
            flags.append("owner")
        if reports.get(place.id):
            flags.append("report")
        if any(v in ("disputed", "changed") for v in states.values()):
            flags.append("conflict")
        if states["contact"] == "missing":
            flags.append("contact")
        if states["hours"] != "checked":
            flags.append("hours")
        if states["pin"] == "missing":
            flags.append("pin")
        rows.append({"slug": place.slug, "name": place.name_en, "category": category,
                     "area": place.locality or place.landmark, "status": place.status,
                     "flags": flags, "fields": fields, "claims": claims.get(place.id, 0),
                     "reports": reports.get(place.id, 0), "source": place.source})
    rows.sort(key=lambda r: (not bool(set(r["flags"]) & {"claim", "report", "conflict", "owner"}),
                             -len(r["flags"])))
    # Show aggregate reports only. Do not return resident IDs, contact details or private messages.
    closures = (select(AreaPlace.name, AreaPlace.area, AreaPlace.ref_id, AreaPlace.gone_on,
                       func.count(AreaPlaceGone.id).label("reports"))
                .outerjoin(AreaPlaceGone, AreaPlaceGone.area_place_id == AreaPlace.id)
                .where(AreaPlace.active.is_(True)).group_by(AreaPlace.id)
                .having((func.count(AreaPlaceGone.id) > 0) | AreaPlace.gone_on.is_not(None))
                .order_by(AreaPlace.name))
    return {"rows": rows, "age_days": AGE_DAYS, "closures": [dict(row) for row in db.execute(closures).mappings()]}


class Review(BaseModel):
    field: Literal["name", "contact", "hours", "pin"]
    decision: Literal["confirm", "dispute"]
    source: Literal["editor", "owner", "resident"]
    note: str = Field(min_length=3, max_length=180)
    version: str = Field(min_length=64, max_length=64)


@router.post("/{slug}")
def review_field(slug: str, data: Review, db: Session = Depends(get_db)):
    place = db.scalar(select(Place).options(lazyload("*")).where(
        Place.slug == slug, Place.status != "archived").with_for_update())
    if not place:
        raise HTTPException(404, "Listing not found.")
    today = services.local_today()
    field = evidence(place, data.field, today)
    if data.version != field["version"]:
        raise HTTPException(409, "This field changed. Refresh and check the new value.")
    if field["state"] == "missing" or len(data.note.strip()) < 3:
        raise HTTPException(422, "A value and review reason are required.")
    if data.source == "owner":
        approved = db.scalar(select(PlaceClaim.id).where(
            PlaceClaim.place_id == place.id, PlaceClaim.status == "approved").limit(1))
        if not approved and not (place.owner_id and place.owner_approved_at):
            raise HTTPException(409, "Review the ownership claim first.")
    record = {"source": data.source, "note": data.note.strip(), "decision": data.decision,
              "date": today.isoformat(),
              "signature": digest([getattr(place, col) for col in FIELDS[data.field]])}
    # Replace the JSON value so the existing activity log records a reversible change.
    place.field_reviews = {**(place.field_reviews or {}), data.field: record}
    db.commit()
    return evidence(place, data.field, today)
