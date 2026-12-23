"""Neighbourhood pilot (Kodigehalli, docs/KODIGEHALLI_PILOT.md):

- M1–M8 progress: a coverage report for editors that counts only reviewed, published records.
- M7 owners claim their listing: "Is this your business?" goes to editors; approving makes the private
  owner link (see owner.py), shown once. The phone is sealed and shown only to editors.
- M9 ask the directory: plain questions in English, Kannada, Telugu or Hindi, answered from listings only.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import locations, map_claims
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..directory_ask import MAX_KM, parse
from ..hours import parse_spec
from ..models import CLAIM_ROLES, AreaPlace, Category, Place, PlaceClaim, Property, Town
from ..pilot import PILOT, coverage
from ..ratelimit import limit
from .growth import bump
from ..security import INDIAN_MOBILE, key_hash, lookup_hash, new_key, normalise_phone, seal, unseal

router = APIRouter(prefix="/api", tags=["pilot"])
editor = Depends(require_editor)

MAX_OPEN_CLAIMS = 3  # per phone at a time


# ---------- M1–M8: coverage report ----------

@router.get("/admin/pilot/coverage", dependencies=[editor])
def pilot_coverage(db: Session = Depends(get_db)):
    return coverage(db)


# ---------- M7: owners claim a listing ----------

class ClaimIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    role: Literal[CLAIM_ROLES] = "owner"  # type: ignore[valid-type]
    phone: str = Field(max_length=20)
    note: str | None = Field(default=None, max_length=500)
    website: str | None = None  # honeypot

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        v = normalise_phone(v)
        if not INDIAN_MOBILE.match(v):
            raise ValueError("Enter a 10-digit mobile number.")
        return v


PUBLIC_OFFICES = frozenset({"government-offices", "police", "post-offices", "sachivalayam"})
WORSHIP = frozenset({svc.TOWN_TEMPLES, "places-of-worship"})


@router.post("/places/{slug}/claim", status_code=201, dependencies=[Depends(limit("place-claim", 5, 3600))])
def claim_place(slug: str, data: ClaimIn, db: Session = Depends(get_db)):
    if data.website:  # bots fill every field
        return {"ok": True}
    p = db.scalar(svc.public_places_query().where(Place.slug == slug))
    if not p:
        raise HTTPException(404, "Listing not found.")
    if p.category.slug in PUBLIC_OFFICES:
        raise HTTPException(422, "This is a public office, so nobody can claim it. Use Report a change instead.")
    if p.category.slug in WORSHIP:
        raise HTTPException(422, "Nobody can claim a place of worship. Those who run it can send its timings.")
    return _claim(db, data, place_id=p.id)


def _claim(db: Session, data: ClaimIn, place_id: int | None = None, ref_id: str | None = None) -> dict:
    phash = lookup_hash(data.phone)
    open_claims = db.scalars(select(PlaceClaim).where(PlaceClaim.phone_hash == phash, PlaceClaim.status == "pending")).all()
    if any(c.place_id == place_id and c.ref_id == ref_id for c in open_claims):
        return {"ok": True}  # already asked; editors will call
    if len(open_claims) >= MAX_OPEN_CLAIMS:
        raise HTTPException(429, "You already have requests waiting. An editor will call you soon.")
    db.add(PlaceClaim(place_id=place_id, ref_id=ref_id, name=data.name.strip(), role=data.role, phone_sealed=seal(data.phone),
                      phone_hash=phash, note=(data.note or "").strip() or None))
    db.commit()
    return {"ok": True}


# A place on the open map list has no listing yet: the claim points at the list's own id.

def _map_place(db: Session, ref_id: str) -> AreaPlace:
    r = map_claims.on_list(db, ref_id)
    if r is None:
        raise HTTPException(404, "This place isn't on the list.")
    return r


@router.get("/map-places/{ref_id}")
def map_place(ref_id: str = Path(max_length=64), db: Session = Depends(get_db)):
    """One place of the map list, for the "Is this your shop?" page."""
    r = _map_place(db, ref_id)
    p = map_claims.listing(db, ref_id)
    return {"id": r.ref_id, "name": r.name, "category": r.category, "locality": r.locality, "claimable": map_claims.claimable(r),
            "slug": p.slug if p and p.status == "published" else None}


@router.post("/map-places/{ref_id}/claim", status_code=201, dependencies=[Depends(limit("place-claim", 5, 3600))])
def claim_map_place(data: ClaimIn, ref_id: str = Path(max_length=64), db: Session = Depends(get_db)):
    if data.website:
        return {"ok": True}
    r = _map_place(db, ref_id)
    if not map_claims.claimable(r):
        raise HTTPException(422, "This is a public place or a bank, so nobody can claim it. Use Report a correction instead.")
    return _claim(db, data, ref_id=ref_id)


def _claim_out(c: PlaceClaim, spots: dict[str, AreaPlace]) -> dict:
    spot = spots.get(c.ref_id or "")
    return {"id": c.id,
            "place": {"slug": c.place.slug, "name_en": c.place.name_en, "name_te": c.place.name_te, "status": c.place.status,
                      "has_owner_link": bool(c.place.owner_key_hash)} if c.place else
                     {"slug": None, "name_en": spot.name if spot else c.ref_id, "name_te": None, "status": None, "has_owner_link": False},
            "on_map": {"category": spot.category, "locality": spot.locality, "lat": spot.lat, "lon": spot.lon} if spot else None,
            "name": c.name, "role": c.role, "phone": unseal(c.phone_sealed) if c.phone_sealed else "", "note": c.note, "status": c.status,
            "editor_note": c.editor_note, "created_at": c.created_at, "decided_at": c.decided_at}


@router.get("/admin/claims", dependencies=[editor])
def list_claims(status: Literal["pending", "approved", "rejected"] = "pending", db: Session = Depends(get_db)):
    rows = db.scalars(select(PlaceClaim).where(PlaceClaim.status == status).order_by(PlaceClaim.created_at.desc())
                      .limit(200)).all()
    refs = {c.ref_id for c in rows if c.ref_id}
    spots = {r.ref_id: r for r in db.scalars(select(AreaPlace).where(AreaPlace.ref_id.in_(refs)))} if refs else {}
    return [_claim_out(c, spots) for c in rows]


@router.get("/admin/owner-invites", dependencies=[editor])
def owner_invites(area: str | None = Query(default=None, max_length=120), category: str | None = Query(default=None, max_length=60),
                  show: Literal["new", "invited", "refused", "closed"] = "new", db: Session = Depends(get_db)):
    """Places of the town's map list whose owners can be invited to "Is this your shop?" (a message or a printed card)."""
    out = map_claims.invites(db, area, category, show)
    if out is None:
        raise HTTPException(404, "This town has no list of its own to invite from.")
    return out


@router.get("/admin/owner-progress", dependencies=[editor])
def owner_progress(db: Session = Depends(get_db)):
    """Each shop with an owner, or one waiting for a call: how far it is and what to do next."""
    return map_claims.progress(db)


class InviteMarkIn(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=80)
    mark: Literal["invited", "refused", "closed"] | None

    @field_validator("ids")
    @classmethod
    def _ids(cls, v):
        if any(not 1 <= len(i) <= 64 for i in v):
            raise ValueError("Not a place of the list.")
        return v


@router.post("/admin/owner-invites", dependencies=[editor])
def mark_owner_invites(data: InviteMarkIn, db: Session = Depends(get_db)):
    """Note places as invited, not interested or closed (closed ones leave the site), or take the note away."""
    if data.mark == "closed" and len(data.ids) > 1:
        raise HTTPException(422, "Mark closed places one at a time.")
    return {"marked": map_claims.mark_invites(db, data.ids, data.mark)}


class InviteSeenIn(BaseModel):
    how: Literal["card", "whatsapp"]


@router.post("/map-places/{ref_id}/invited", status_code=204, dependencies=[Depends(limit("invite-seen", 20, 3600))])
def invite_seen(data: InviteSeenIn, ref_id: str = Path(max_length=64), db: Session = Depends(get_db)):
    """Someone opened this place's page from an invitation. A total per day for the town: not which place, nor who."""
    _map_place(db, ref_id)
    bump(db, "invite", [map_claims.INVITE_FROM[data.how]], "clicks")


class DecisionIn(BaseModel):
    approve: bool
    note: str | None = Field(default=None, max_length=300)
    # What the owner told the editor on the call, for customers to see. With either, a hidden page goes on the site.
    phone: str | None = Field(default=None, max_length=20, pattern=r"^[0-9+\- ]{6,20}$")
    opening_hours: str | None = Field(default=None, max_length=200)

    @field_validator("opening_hours")
    @classmethod
    def _hours(cls, v):
        parse_spec(v)
        return v


@router.post("/admin/claims/{cid}", dependencies=[editor])
def decide_claim(cid: int, data: DecisionIn, db: Session = Depends(get_db)):
    """Approve after calling the person: makes a new owner link (older links stop working), shown once. A place from the
    map list goes on the site at once when the editor writes down the phone number or the hours the owner gave."""
    c = db.get(PlaceClaim, cid)
    if not c:
        raise HTTPException(404, "Claim not found.")
    if c.status != "pending":
        raise HTTPException(409, "This claim was already decided.")
    if data.approve and c.place is None:
        c.place = map_claims.make_listing(db, _map_place(db, c.ref_id or ""))
        db.flush()
    c.status = "approved" if data.approve else "rejected"
    c.editor_note = data.note
    c.decided_at = datetime.now(timezone.utc)
    out: dict = {"status": c.status}
    if data.approve:
        key = new_key()
        c.place.owner_key_hash = key_hash(key)
        c.place.owner_approved_at = c.decided_at
        out["owner_url"] = locations.link("/owner", key)
        told = False
        if data.phone:
            c.place.phone, told = data.phone.strip(), True
        if rules := parse_spec(data.opening_hours):
            c.place.opening_hours, c.place.hours, told = rules, [], True
        if told and c.place.status == "draft" and map_claims.from_map(c.place):
            c.place.status = "published"
        out["live"] = c.place.status == "published"
        # Other people's open claims for the same listing are closed: the listing now has an owner.
        same = PlaceClaim.place_id == c.place_id
        if c.ref_id:
            same = same | (PlaceClaim.ref_id == c.ref_id)
        for other in db.scalars(select(PlaceClaim).where(same, PlaceClaim.id != c.id,
                                                         PlaceClaim.status == "pending")):
            other.status, other.decided_at = "rejected", c.decided_at
            other.editor_note = "Another claim for this listing was approved."
    db.commit()
    return out


# ---------- M9: ask the directory ----------

def _point(db: Session, lat: float | None, lng: float | None, area: str | None) -> tuple[float, float, str] | None:
    """Where "near" means: the reader's own point (their location or apartment pin), else their area."""
    if lat is not None and lng is not None:
        return lat, lng, "point"
    if area == PILOT["area"]:
        return PILOT["lat"], PILOT["lng"], "pilot"
    if area:
        t = db.scalar(select(Town).where(Town.slug == area, Town.status == "published"))
        if t and t.latitude is not None and t.longitude is not None:
            return t.latitude, t.longitude, "area"
    return None


@router.get("/ask-directory", dependencies=[Depends(limit("ask-directory", 120, 3600))])
def ask_directory(q: str = Query(min_length=2, max_length=200),
                  lat: float | None = Query(default=None, ge=-90, le=90),
                  lng: float | None = Query(default=None, ge=-180, le=180),
                  area: str | None = Query(default=None, max_length=80, pattern=r"^[a-z0-9-]+$"),
                  db: Session = Depends(get_db)):
    """Answer from reviewed listings only. `understood` is false when no kind of place was recognised."""
    p = parse(q)
    point = _point(db, lat, lng, area)
    notes: list[str] = ["approximate_category"] if p.suggested else []
    if p.radius_km is not None and point is None:
        notes.append("no_point")  # "near" without a place to measure from: ask for location or an area
    out: dict = {"filters": p.filters(), "understood": bool(p.categories or p.rent), "notes": notes,
                 "point": {"lat": point[0], "lng": point[1], "from": point[2]} if point else None}
    if p.rent:
        return {**out, **_rentals(db, p, area)}
    if not p.categories:
        return {**out, "items": [], "total": 0, "unknown_hours": []}

    query = svc.public_places_query().where(Category.slug.in_(p.categories), Place.verified_at.is_not(None),
                                            Place.is_fictional.is_(False))
    if p.delivers:
        if area:
            query = query.where(Place.delivery_areas.any(Town.slug == area))
        else:
            notes.append("delivers_needs_area")
    cards = [svc.place_card(x) for x in db.scalars(query.order_by(Place.name_en)).all()]
    if point is not None:
        rows = sorted(((svc.haversine_km(point[0], point[1], c.latitude, c.longitude), c) for c in cards
                       if c.latitude is not None and c.longitude is not None), key=lambda r: r[0])
        cards = []
        for km, c in rows:
            if p.radius_km is not None and km > p.radius_km:
                break
            c.distance_km = round(km, 2)
            cards.append(c)
    unknown: list = []
    if p.open_now:
        unknown = [c for c in cards if not c.open_status]  # no hours given: shown apart, never as open
        cards = [c for c in cards if c.open_status and c.open_status.is_open]
    wider = None
    if not cards and (p.radius_km or p.open_now):
        wider = {"radius_km": min(MAX_KM, (p.radius_km or 0) * 2) if p.radius_km and p.radius_km < MAX_KM else None,
                 "drop_open_now": p.open_now}
    return {**out, "items": cards[:20], "total": len(cards), "unknown_hours": unknown[:10], "wider": wider}


def _rentals(db: Session, p, area: str | None) -> dict:
    from .property import _live

    q = _live(select(Property)).where(Property.deal == "rent", Property.resolved_at.is_(None))
    if p.bedrooms:
        q = q.where(Property.bedrooms == p.bedrooms)
    if area:
        q = q.join(Town, Property.town_id == Town.id).where(Town.slug == area)
    rows = db.scalars(q.order_by(Property.published_at.desc().nulls_last()).limit(20)).all()
    total = db.scalar(select(func.count()).select_from(q.with_only_columns(Property.id).subquery())) or 0
    items = [{"id": r.id, "title": r.title, "kind": r.kind, "bedrooms": r.bedrooms, "price_rupees": r.price_rupees,
              "locality": r.locality, "area": r.town.name_en if r.town else None,
              "updated": (r.published_at or r.created_at).date().isoformat() if (r.published_at or r.created_at) else None}
             for r in rows]
    return {"kind": "rentals", "items": items, "total": total, "unknown_hours": []}
