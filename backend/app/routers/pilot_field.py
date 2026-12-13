"""Pilot fieldwork tools for editors (docs/KODIGEHALLI_PILOT.md, sections 1, 3 and 10):

- Research leads: upload the review sheet (CSV, KRP-001…), record what the reviewer found on the ground
  (entrance pin, address, PIN), then add a checked lead as a draft listing. A map reference is a lead only:
  nothing becomes a listing until a reviewer has visited and an editor adds it, and it still starts as a draft.
- Street survey: which streets have been walked, by whom, and what is left.
- Apartment overview: the places, rentals and residents' space near an apartment, for its public page.

Leads and streets are never public.
"""
from __future__ import annotations

import csv
import hashlib
from collections import Counter
import io
import re
from datetime import date
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from sqlalchemy.dialects.postgresql import insert

from .. import locations, services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import (LEAD_STATUSES, STREET_STATUSES, STREET_ZONES, Category, FieldLead, Place, Property, Society,
                      SurveyStreet, Town)
from ..osm_import import SAME_PLACE_METRES, _metres, _norm
from ..pilot import GROUP_OF, PILOT, _km
from ..ratelimit import limit

router = APIRouter(prefix="/api", tags=["pilot-field"])
def _pilot_editor(user=Depends(require_editor)):
    if locations.here().slug != "bengaluru":
        raise HTTPException(403, "Switch to Bengaluru for Kodigehalli fieldwork.")
    return user


editor = Depends(_pilot_editor)

COLUMNS = ["ID", "Category", "Candidate", "Survey area hint", "PIN lead only", "Source", "Additional source",
           "Research date", "Review status", "Latitude", "Longitude", "Confirmed address", "Confirmed PIN",
           "Reviewer", "Checked on", "Review notes"]
# Sheet categories → directory categories (app/seed.py). Unknown ones stay unmapped for the editor to choose.
CATEGORY_OF = {
    "apartment": "apartments", "apartments": "apartments", "pg": "pg-stays", "salon": "salons",
    "mechanic": "auto-repair", "juice & refreshments": "cafes-juice", "cafe": "cafes-juice", "tea": "cafes-juice",
    "vegetables & fruit": "fruit-veg-flowers", "flowers": "fruit-veg-flowers", "gifts": "stationery-gifts",
    "stationery": "stationery-gifts", "temple": "places-of-worship", "church": "places-of-worship",
    "mosque": "places-of-worship", "college": "colleges", "school": "schools", "preschool": "tuition-preschools",
    "tuition": "tuition-preschools", "mall or shopping complex": "malls-entertainment", "mall": "malls-entertainment",
    "hotel": "hotels-lodges", "restaurant": "restaurants", "bakery": "bakeries", "supermarket": "kirana",
    "grocery": "kirana", "kirana": "kirana", "pharmacy": "pharmacies", "hospital": "hospitals", "clinic": "hospitals",
    "diagnostic lab": "diagnostic-labs", "bank": "banks-atms", "atm": "banks-atms", "gym": "gyms-yoga",
    "yoga": "gyms-yoga", "pet care": "pet-care", "veterinary": "veterinary", "park": "parks",
    "clothing": "clothing", "footwear": "footwear", "bus stop": "transport-stops",
}
STATUS_OF = {"needs review": "needs_review", "confirmed": "confirmed", "rejected": "rejected", "added": "added"}
PIN = re.compile(r"^\d{6}$")
MAX_ROWS = 2000


def _pin(v: str | None) -> str | None:
    v = (v or "").strip()
    return v if PIN.match(v) else None


def _date(v: str | None) -> date | None:
    try:
        return date.fromisoformat((v or "").strip())
    except ValueError:
        return None


def _float(v: str | None, lo: float, hi: float) -> float | None:
    try:
        f = float((v or "").strip())
    except ValueError:
        return None
    return f if lo <= f <= hi else None


def _url(v: str | None) -> str | None:
    v = (v or "").strip()
    return v if re.match(r"^https?://", v, re.I) else None


def _text(v: str | None, n: int) -> str | None:
    v = (v or "").strip()
    return v[:n] or None


def _zone(lat: float | None, lng: float | None) -> tuple[float | None, str]:
    if lat is None or lng is None:
        return None, "unknown"
    km = _km(lat, lng)
    return round(km, 2), "core" if km <= PILOT["core_km"] else "extended" if km <= PILOT["max_km"] else "outside"


def _duplicates(lead: FieldLead, places: list[Place]) -> list[dict]:
    """Listings that may be the same place: same name within 150 m, or the same name anywhere when the lead
    has no pin yet. Branches with the same name further apart are kept separate."""
    key = _norm(lead.name)
    out = []
    for p in places:
        if _norm(p.name_en) != key:
            continue
        if None not in (lead.latitude, lead.longitude, p.latitude, p.longitude) and \
                _metres((lead.latitude, lead.longitude), (p.latitude, p.longitude)) >= SAME_PLACE_METRES:
            continue
        out.append({"slug": p.slug, "name_en": p.name_en, "status": p.status})
    return out


@lru_cache(maxsize=1)
def _survey_estimates() -> dict[tuple[str, str], int]:
    """Match the original feature and name, never parse free-form reviewer notes."""
    with (Path(__file__).parents[1] / "data" / "kodigehalli-osm.csv").open(encoding="utf8") as f:
        return {("https://www.openstreetmap.org/" + row["osm_ref"], row["name"]): int(row["approx_metres"])
                for row in csv.DictReader(f)}


def _lead_out(lead: FieldLead, places: list[Place]) -> dict:
    km, zone = _zone(lead.latitude, lead.longitude)
    estimate = _survey_estimates().get((lead.source_url, lead.name)) if km is None else None
    return {"id": lead.id, "ref": lead.ref, "estimate_metres": estimate, "category_hint": lead.category_hint,
            "category": lead.category.slug if lead.category else None, "name": lead.name, "area_hint": lead.area_hint,
            "pin_lead": lead.pin_lead, "source_url": lead.source_url, "extra_source": lead.extra_source,
            "research_date": lead.research_date, "status": lead.status, "latitude": lead.latitude,
            "longitude": lead.longitude, "address": lead.address, "pin": lead.pin, "reviewer": lead.reviewer,
            "checked_on": lead.checked_on, "notes": lead.notes, "distance_km": km, "zone": zone,
            "place": {"slug": lead.place.slug, "status": lead.place.status} if lead.place else None,
            "possible_duplicates": [] if lead.place_id else _duplicates(lead, places),
            "missing": _missing(lead)}


def _clean(v):
    if isinstance(v, str):
        return v.strip() or None
    return v


def _missing(lead: FieldLead) -> list[str]:
    """What the reviewer still has to record before the lead can become a draft listing."""
    need = []
    if lead.latitude is None or lead.longitude is None:
        need.append("pin")
    if not lead.address:
        need.append("address")
    if not lead.pin:
        need.append("pin_code")
    if not lead.reviewer:
        need.append("reviewer")
    if not lead.checked_on or lead.checked_on > svc.local_today():
        need.append("checked_on")
    if not lead.category_id:
        need.append("category")
    return need


class ApartmentRequest(BaseModel):
    name: str = Field(min_length=3, max_length=100)
    street: str = Field(min_length=3, max_length=100)
    website: str = Field(default="", max_length=200)

    @field_validator("name", "street")
    @classmethod
    def _public_text(cls, value: str) -> str:
        value = " ".join(value.split())
        if (len(_norm(value)) < 3 or value[0] in "=+-@" or not any(c.isalpha() for c in value)
                or re.search(r"www\.|https?:|@|\b(flat|unit|door|phone|mobile)\b|(?:\d[ -]*){8}", value, re.I)):
            raise ValueError("Use only the public building name or street, without contact or unit details.")
        return value


@router.post("/pilot/apartment-requests", status_code=202,
             dependencies=[Depends(limit("pilot-apartment-request", 8, 24 * 3600))])
def request_apartment(data: ApartmentRequest, db: Session = Depends(get_db)):
    """Route a resident suggestion to private field review. Do not reveal review status."""
    town = locations.here()
    if town.slug != "bengaluru":
        raise HTTPException(404, "Unavailable here.")
    result = {"received": True}
    if data.website:
        return result
    cat = db.scalar(select(Category).where(Category.slug == "apartments"))
    if not cat:
        raise HTTPException(503, "Please try again later.")
    name = _norm(data.name)
    existing = db.execute(select(FieldLead.name, FieldLead.area_hint).where(FieldLead.category_id == cat.id))
    for candidate, area in existing:
        if _norm(candidate) == name and (not area or _norm(area) == _norm(data.street)):
            return result
    # The same name on a different street may represent a different development.
    ref = "RES-" + hashlib.sha256((name + "|" + _norm(data.street)).encode()).hexdigest()[:16].upper()
    db.execute(insert(FieldLead.__table__).values(
        location_id=town.id, ref=ref, name=data.name, category_id=cat.id, category_hint="Apartment",
        area_hint=data.street, status="needs_review", research_date=svc.local_today(),
        notes="Resident request. Check existing leads and verify the public entrance before adding."
    ).on_conflict_do_nothing(index_elements=["location_id", "ref"]))
    db.commit()
    return result


# ---------- research leads ----------

class LeadImportIn(BaseModel):
    csv: str = Field(min_length=10, max_length=2_000_000)
    dry_run: bool = False


@router.post("/admin/pilot/leads/import", dependencies=[editor, Depends(limit("lead-import", 30, 3600))])
def import_leads(data: LeadImportIn, db: Session = Depends(get_db)):
    """Add new rows; for rows already here, take any review details the sheet now has (a re-uploaded sheet
    filled in the field). Never undoes a lead that was already added as a listing."""
    try:
        reader = csv.DictReader(io.StringIO(data.csv.lstrip("\ufeff")), strict=True)
        headings = reader.fieldnames or []
        if not {"ID", "Category", "Candidate"} <= set(headings) or len(headings) != len(set(headings)):
            raise HTTPException(422, "Use unique headings including ID, Category and Candidate.")
        rows = []
        for row in reader:
            if None in row or None in row.values() or any("\0" in v for v in row.values()):
                raise HTTPException(422, f"Check the CSV columns near line {reader.line_num}.")
            rows.append(row)
            if len(rows) > MAX_ROWS:
                raise HTTPException(422, f"Split the file into batches of {MAX_ROWS} rows or less.")
    except csv.Error as exc:
        raise HTTPException(422, "Check CSV quotes and field sizes.") from exc
    if not rows:
        raise HTTPException(422, "No leads in this sheet.")
    counts = Counter(row["ID"].strip().casefold() for row in rows)
    cats = {c.slug: c for c in db.scalars(select(Category)).all()}
    have = {lead.ref.casefold(): lead for lead in db.scalars(select(FieldLead).with_for_update(of=FieldLead))}
    unchanged = 0
    added = updated = 0
    skipped: list[str] = []
    for i, row in enumerate(rows, start=2):
        if any(len(row[key].strip()) > size for key, size in (("ID", 20), ("Candidate", 200), ("Category", 60))):
            skipped.append(f"Row {i}: ID, name or category too long.")
            continue
        if any(len(row[k].strip()) > n for k, n in (("ID", 20), ("Candidate", 200), ("Category", 60))):
            skipped.append(f"Row {i}: ID, Candidate or Category is too long.")
            continue
        ref, name, hint = _text(row.get("ID"), 20), _text(row.get("Candidate"), 200), _text(row.get("Category"), 60)
        if not ref or not name or not hint:
            skipped.append(f"Row {i}: ID, Category and Candidate are needed.")
            continue
        review = {"latitude": _float(row.get("Latitude"), -90, 90), "longitude": _float(row.get("Longitude"), -180, 180),
                  "address": _text(row.get("Confirmed address"), 500), "pin": _pin(row.get("Confirmed PIN")),
                  "reviewer": _text(row.get("Reviewer"), 80), "checked_on": _date(row.get("Checked on")),
                  "notes": _text(row.get("Review notes"), 2000)}
        status = STATUS_OF.get((row.get("Review status") or "").strip().lower())
        if counts[ref.casefold()] > 1:
            skipped.append(f"Row {i}: repeated ID {ref}.")
            continue
        lead = have.get(ref.casefold())
        if lead and (lead.name.casefold() != name.casefold() or lead.category_hint.casefold() != hint.casefold()):
            skipped.append(f"Row {i}: {ref} belongs to another name or category.")
            continue
        if lead and lead.status == "added":
            unchanged += 1
            continue
        checked = review["checked_on"]
        if (checked and checked > svc.local_today()) or any(
                (row.get(column) or "").strip() and review[key] is None
                for column, key in (("Checked on", "checked_on"), ("Confirmed PIN", "pin"),
                                    ("Latitude", "latitude"), ("Longitude", "longitude"))):
            skipped.append(f"Row {i}: invalid coordinates, PIN or check date.")
            continue
        if (review["latitude"] is None) != (review["longitude"] is None):
            skipped.append(f"Row {i}: supply both entrance coordinates.")
            continue
        if lead and lead.checked_on and (not checked or checked < lead.checked_on):
            skipped.append(f"Row {i}: keep the more recent field review for {ref}.")
            continue
        if lead is None:
            cat = cats.get(CATEGORY_OF.get(hint.lower(), ""))
            lead = FieldLead(ref=ref, name=name, category_hint=hint, category=cat,
                             area_hint=_text(row.get("Survey area hint"), 120), pin_lead=_pin(row.get("PIN lead only")),
                             source_url=_url(row.get("Source")), extra_source=_url(row.get("Additional source")),
                             research_date=_date(row.get("Research date")),
                             status=status if status in ("needs_review", "confirmed", "rejected") else "needs_review",
                             **review)
            if not data.dry_run:
                db.add(lead)
            added += 1
            continue
        changed = False
        for k, v in review.items():
            if v is not None and getattr(lead, k) != v:
                if not data.dry_run:
                    setattr(lead, k, v)
                changed = True
        if status in ("confirmed", "rejected") and lead.status == "needs_review":
            if not data.dry_run:
                lead.status = status
            changed = True
        updated += changed
        unchanged += not changed
    if not data.dry_run:
        db.commit()
    return {"added": added, "updated": updated, "unchanged": unchanged, "skipped": skipped[:50],
            "skipped_count": len(skipped), "total": len(rows)}


@router.get("/admin/pilot/leads", dependencies=[editor])
def list_leads(status: str | None = Query(default=None, pattern="^(needs_review|confirmed|rejected|added)$"),
               db: Session = Depends(get_db)):
    q = select(FieldLead).order_by(FieldLead.ref)
    if status:
        q = q.where(FieldLead.status == status)
    leads = db.scalars(q).all()
    places = db.scalars(select(Place)).all()
    counts = dict(db.execute(select(FieldLead.status, func.count()).group_by(FieldLead.status)).all())
    return {"items": [_lead_out(lead, places) for lead in leads],
            "counts": {s: counts.get(s, 0) for s in LEAD_STATUSES}}


class LeadIn(BaseModel):
    status: str | None = Field(default=None, pattern="^(needs_review|confirmed|rejected)$")
    category: str | None = Field(default=None, max_length=60)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    address: str | None = Field(default=None, max_length=500)
    pin: str | None = Field(default=None, max_length=6)
    reviewer: str | None = Field(default=None, max_length=80)
    checked_on: date | None = None
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("pin")
    @classmethod
    def _pin6(cls, v: str | None) -> str | None:
        if v and not PIN.match(v.strip()):
            raise ValueError("PIN code is 6 digits.")
        return v.strip() if v else None

    @field_validator("checked_on")
    @classmethod
    def _past(cls, v: date | None) -> date | None:
        if v and v > svc.local_today():
            raise ValueError("The check date can't be in the future.")
        return v


@router.patch("/admin/pilot/leads/{lid}", dependencies=[editor])
def update_lead(lid: int, data: LeadIn, db: Session = Depends(get_db)):
    lead = db.scalar(select(FieldLead).where(FieldLead.id == lid).with_for_update(of=FieldLead))
    if not lead:
        raise HTTPException(404, "Lead not found.")
    if lead.status == "added":
        raise HTTPException(409, "This lead is already a listing. Edit the listing instead.")
    for k in data.model_fields_set:
        v = getattr(data, k)
        if k == "category":
            cat = db.scalar(select(Category).where(Category.slug == v)) if v else None
            if v and not cat:
                raise HTTPException(422, "Unknown category.")
            lead.category = cat
        elif k == "status":
            if v:
                lead.status = v
        else:
            setattr(lead, k, _clean(v))
    db.commit()
    return _lead_out(lead, db.scalars(select(Place)).all())


@router.post("/admin/pilot/leads/{lid}/add", status_code=201, dependencies=[editor])
def add_lead(lid: int, db: Session = Depends(get_db)):
    """A confirmed, field-checked lead becomes a draft listing. Publishing stays a separate editor step."""
    lead = db.scalar(select(FieldLead).where(FieldLead.id == lid).with_for_update(of=FieldLead))
    if not lead:
        raise HTTPException(404, "Lead not found.")
    if lead.status == "added":
        raise HTTPException(409, "Already added.")
    if lead.status != "confirmed":
        raise HTTPException(422, "Mark the lead as confirmed after the field check first.")
    if missing := _missing(lead):
        raise HTTPException(422, "Still needed: " + ", ".join(missing).replace("_", " ") + ".")
    km, zone = _zone(lead.latitude, lead.longitude)
    if zone == "outside":
        raise HTTPException(422, f"This entrance is {km} km from Sowmya Sankalp, outside the {PILOT['max_km']} km pilot.")
    if dupes := _duplicates(lead, db.scalars(select(Place)).all()):
        raise HTTPException(409, f"Looks like an existing listing: {dupes[0]['name_en']} ({dupes[0]['slug']}).")
    taken = set(db.scalars(select(Place.slug)).all())
    slug, i = svc.slugify(lead.name), 2
    base = slug
    while slug in taken:
        slug, i = f"{base}-{i}", i + 1
    address = lead.address if lead.pin in (lead.address or "") else f"{lead.address}, {lead.pin}"
    place = Place(slug=slug, name_en=lead.name, category=lead.category, address=address,
                  locality=lead.area_hint, latitude=lead.latitude, longitude=lead.longitude, status="draft",
                  town_id=db.scalar(select(Town.id).where(Town.slug == PILOT["area"])),
                  source=f"Field check by {lead.reviewer} on {lead.checked_on.isoformat()} (Kodigehalli pilot, {lead.ref})")
    db.add(place)
    db.flush()
    lead.place_id, lead.status = place.id, "added"
    db.commit()
    return {"slug": place.slug, "zone": zone, "distance_km": km}


@router.get("/admin/pilot/leads.csv", dependencies=[editor])
def export_leads(ids: list[int] | None = Query(None, min_length=1, max_length=20), db: Session = Depends(get_db)):
    """The review sheet with what has been recorded here, in the same columns, for the field team."""
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(COLUMNS)
    label = {v: k.capitalize() for k, v in STATUS_OF.items()}
    if ids is None:
        rows = db.scalars(select(FieldLead).order_by(FieldLead.ref)).all()
    else:
        selected = {lead.id: lead for lead in db.scalars(select(FieldLead).where(FieldLead.id.in_(ids)))}
        if len(selected) != len(ids):
            raise HTTPException(422, "Visit list changed. Refresh and try again.")
        rows = [selected[i] for i in ids]
    for lead in rows:
        w.writerow([lead.ref, lead.category_hint, lead.name, lead.area_hint or "", lead.pin_lead or "",
                    lead.source_url or "", lead.extra_source or "", lead.research_date or "", label[lead.status],
                    lead.latitude if lead.latitude is not None else "", lead.longitude if lead.longitude is not None else "",
                    lead.address or "", lead.pin or "", lead.reviewer or "", lead.checked_on or "", lead.notes or ""])
    return Response(buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="kodigehalli-review.csv"'})


# ---------- street survey ----------

# The first streets to walk, from the pilot plan (section 1).
PLAN_STREETS = [
    ("Sadaramangala Lake entrance", "core"),
    ("Sadaramangala Main Road", "unknown"),
    ("Kodigehalli Main Road (toward Ayyappa Nagar)", "unknown"),
    ("Hoodi Main Road", "unknown"),
    ("Kaveri Layout", "unknown"),
]


def _street_out(s: SurveyStreet) -> dict:
    return {"id": s.id, "name": s.name, "zone": s.zone, "status": s.status, "reviewer": s.reviewer,
            "categories": s.categories, "surveyed_on": s.surveyed_on, "notes": s.notes}


@router.get("/admin/pilot/streets", dependencies=[editor])
def list_streets(db: Session = Depends(get_db)):
    rows = db.scalars(select(SurveyStreet).order_by(SurveyStreet.status.desc(), SurveyStreet.name)).all()
    return [_street_out(s) for s in rows]


class StreetIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    zone: str | None = None
    status: str | None = None
    reviewer: str | None = Field(default=None, max_length=80)
    categories: str | None = Field(default=None, max_length=300)
    surveyed_on: date | None = None
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("zone")
    @classmethod
    def _z(cls, v: str | None) -> str | None:
        if v is not None and v not in STREET_ZONES:
            raise ValueError("Unknown zone.")
        return v

    @field_validator("status")
    @classmethod
    def _s(cls, v: str | None) -> str | None:
        if v is not None and v not in STREET_STATUSES:
            raise ValueError("Unknown status.")
        return v


def _apply_street(s: SurveyStreet, data: StreetIn) -> None:
    for k in data.model_fields_set:
        v = getattr(data, k)
        if k in ("zone", "status", "name") and not v:
            continue
        setattr(s, k, _clean(v))
    if s.status == "done" and not s.surveyed_on:
        s.surveyed_on = svc.local_today()


@router.post("/admin/pilot/streets", status_code=201, dependencies=[editor])
def add_street(data: StreetIn, db: Session = Depends(get_db)):
    if not data.name:
        raise HTTPException(422, "Give the street a name.")
    if db.scalar(select(SurveyStreet.id).where(func.lower(SurveyStreet.name) == data.name.strip().lower())):
        raise HTTPException(409, "That street is already on the list.")
    s = SurveyStreet(name=data.name.strip(), zone="unknown", status="todo")
    _apply_street(s, data)
    db.add(s)
    db.commit()
    return _street_out(s)


@router.post("/admin/pilot/streets/plan", dependencies=[editor])
def add_plan_streets(db: Session = Depends(get_db)):
    have = {n.lower() for n in db.scalars(select(SurveyStreet.name))}
    n = 0
    for name, zone in PLAN_STREETS:
        if name.lower() not in have:
            db.add(SurveyStreet(name=name, zone=zone, status="todo"))
            n += 1
    db.commit()
    return {"added": n}


@router.patch("/admin/pilot/streets/{sid}", dependencies=[editor])
def update_street(sid: int, data: StreetIn, db: Session = Depends(get_db)):
    s = db.get(SurveyStreet, sid)
    if not s:
        raise HTTPException(404, "Street not found.")
    _apply_street(s, data)
    db.commit()
    return _street_out(s)


@router.delete("/admin/pilot/streets/{sid}", status_code=204, dependencies=[editor])
def delete_street(sid: int, db: Session = Depends(get_db)):
    s = db.get(SurveyStreet, sid)
    if s:
        db.delete(s)
        db.commit()


# ---------- apartment overview (public) ----------

NEARBY_GROUPS = ("groceries", "fresh-produce", "education", "healthcare", "transport", "food-stays")
NEARBY_KM = 2.0


@router.get("/places/{slug}/around", dependencies=[Depends(limit("place-around", 240, 3600))])
def place_around(slug: str, db: Session = Depends(get_db)):
    """For an apartment's public page: checked places nearby by group (straight-line distance from its pin),
    approved rentals that name it, and whether its association runs a residents' space. Members' posts,
    flat numbers and phone numbers are never part of this."""
    p = db.scalar(svc.public_places_query().where(Place.slug == slug))
    if not p:
        raise HTTPException(404, "Listing not found.")
    out: dict = {"radius_km": NEARBY_KM, "groups": [], "rentals": [], "residents_space": False}
    if p.latitude is not None and p.longitude is not None:
        rows = db.scalars(svc.public_places_query().where(Place.id != p.id, Place.verified_at.is_not(None),
                                                          Place.is_fictional.is_(False), Place.latitude.is_not(None))).all()
        by: dict[str, list] = {}
        for x in rows:
            g = GROUP_OF.get(x.category.slug)
            if g not in NEARBY_GROUPS:
                continue
            km = svc.haversine_km(p.latitude, p.longitude, x.latitude, x.longitude)
            if km <= NEARBY_KM:
                by.setdefault(g, []).append((km, x))
        for g in NEARBY_GROUPS:
            items = sorted(by.get(g, []), key=lambda r: r[0])[:4]
            if items:
                out["groups"].append({"key": g, "items": [
                    {"slug": x.slug, "name_en": x.name_en, "name_te": x.name_te, "category": x.category.slug,
                     "distance_km": round(km, 2)} for km, x in items]})
    if p.category.slug == "apartments":
        from .property import _live

        name = p.name_en.strip()
        q = _live(select(Property)).where(Property.resolved_at.is_(None),
                                          (Property.locality.ilike(f"%{name}%")) | (Property.title.ilike(f"%{name}%")))
        out["rentals"] = [{"id": r.id, "reference": r.reference, "deal": r.deal, "title": r.title,
                           "bedrooms": r.bedrooms, "price_rupees": r.price_rupees,
                           "updated": (r.published_at or r.created_at).date().isoformat() if (r.published_at or r.created_at) else None}
                          for r in db.scalars(q.order_by(Property.published_at.desc().nulls_last()).limit(6)).all()]
        out["residents_space"] = bool(db.scalar(select(Society.id).where(
            Society.status == "approved", Society.members_enabled.is_(True), func.lower(Society.name) == name.lower())))
    return out
