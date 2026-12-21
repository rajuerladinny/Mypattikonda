"""Bulk import for editors starting a town: paste or upload a spreadsheet (CSV) of shops and services, or
of emergency and helpline numbers, instead of typing them one by one.

Everything imported starts as a draft in the current town: editors check each item and publish it, as
for anything typed in. "Check first" (dry_run) shows what would be added and every problem, row by row,
without saving anything. Columns are matched by name (in any order, extra columns ignored), so a sheet
kept in Google Sheets or Excel can be exported as CSV and pasted as it is.
"""

from __future__ import annotations

import csv
import hashlib
import json
import io
import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import Category, EssentialNumber, Place, Town

router = APIRouter(prefix="/api/admin/import", tags=["import"], dependencies=[Depends(require_editor)])

MAX_ROWS = 500
PHONE = re.compile(r"^\+?[\d\s-]{3,20}$")

PLACE_COLUMNS = ("name_en", "name_te", "category", "area", "landmark", "locality", "address", "phone", "whatsapp",
                 "opening_hours", "latitude", "longitude", "summary", "source", "source_id")
NUMBER_COLUMNS = ("label_en", "label_te", "number", "note_en", "note_te", "scope", "is_emergency")


class ImportIn(BaseModel):
    csv: str = Field(min_length=1, max_length=500_000)
    dry_run: bool = True


def _rows(text: str, required: tuple[str, ...]) -> list[dict[str, str]]:
    reader = csv.DictReader(io.StringIO(text.lstrip("﻿")))
    if not reader.fieldnames:
        raise HTTPException(422, "The first line must be the column names.")
    names = {f: (f or "").strip().lower().replace(" ", "_") for f in reader.fieldnames}
    missing = [c for c in required if c not in names.values()]
    if missing:
        raise HTTPException(422, f"Missing column(s): {', '.join(missing)}.")
    rows = [{names[k]: (v or "").strip() for k, v in r.items() if k in names} for r in reader]
    if len(rows) > MAX_ROWS:
        raise HTTPException(422, f"At most {MAX_ROWS} rows at a time.")
    return rows


def _float(v: str, lo: float, hi: float) -> float | None:
    if not v:
        return None
    try:
        f = float(v)
    except ValueError as exc:
        raise ValueError(f"'{v}' is not a number") from exc
    if not lo <= f <= hi:
        raise ValueError(f"{f} is out of range")
    return f


@router.post("/places")
def import_places(data: ImportIn, db: Session = Depends(get_db)):
    """Columns: name_en and category (required); name_te, area (village or city area address), landmark,
    locality, address, phone, whatsapp, opening_hours (e.g. "Mon-Sat 09:00-21:00"), latitude, longitude,
    summary, source, source_id. Reuse a stable source and source_id for each branch."""
    from ..hours import HoursError, parse_spec

    rows = _rows(data.csv, ("name_en", "category"))
    cats = {c.slug: c for c in db.scalars(select(Category)).all()}
    areas = {t.slug: t.id for t in db.scalars(select(Town)).all()}
    existing = db.execute(select(Place.slug, Place.import_key)).all()
    taken = {slug for slug, _ in existing}
    identities = {key: slug for slug, key in existing if key}
    added, problems = [], []
    for n, r in enumerate(rows, start=2):  # line numbers as seen in the spreadsheet (line 1 = headings)
        try:
            name = r.get("name_en", "")
            if len(name) < 2:
                raise ValueError("name_en is empty")
            cat = cats.get(r.get("category", "").lower())
            if cat is None:
                raise ValueError(f"unknown category '{r.get('category')}'")
            area = r.get("area", "").lower()
            if area and area not in areas:
                raise ValueError(f"unknown area '{area}'")
            for k in ("phone", "whatsapp"):
                if r.get(k) and not PHONE.match(r[k]):
                    raise ValueError(f"{k} '{r[k]}' doesn't look like a phone number")
            lat, lng = _float(r.get("latitude", ""), -90, 90), _float(r.get("longitude", ""), -180, 180)
            if (lat is None) != (lng is None):
                raise ValueError("give both latitude and longitude, or neither")
            hours = parse_spec(r["opening_hours"]) if r.get("opening_hours") else []
        except (ValueError, HoursError) as exc:
            problems.append({"line": n, "name": r.get("name_en", ""), "problem": str(exc)})
            continue
        # A provider ID identifies one branch. Without it, recognise only an
        # exact repeat of this row. Never use the shop name alone as an ID.
        if r.get("source_id") and not r.get("source"):
            problems.append({"line": n, "name": name, "problem": "source is required with source_id"})
            continue
        identity = (["id", r["source"], r["source_id"]] if r.get("source_id") else
                    ["row", {k: r[k] for k in PLACE_COLUMNS if r.get(k)}])
        key = hashlib.sha256(json.dumps(identity, sort_keys=True).encode()).hexdigest()
        if key in identities:
            problems.append({"line": n, "name": name,
                             "problem": f"Already imported as {identities[key]}. Review that listing. No overwrite."})
            continue
        slug, i = svc.slugify(name) or "listing", 2
        base = slug
        while slug in taken:
            slug, i = f"{base}-{i}", i + 1
        taken.add(slug)
        identities[key] = slug
        added.append({"line": n, "name": name, "slug": slug, "category": cat.slug, "area": area or None})
        if not data.dry_run:
            db.add(Place(import_key=key, slug=slug, name_en=name, name_te=r.get("name_te") or None, category=cat, town_id=areas.get(area),
                         landmark=r.get("landmark") or None, locality=r.get("locality") or None,
                         address=r.get("address") or None, phone=r.get("phone") or None,
                         whatsapp=r.get("whatsapp") or None, summary=r.get("summary") or None,
                         latitude=lat, longitude=lng, opening_hours=hours, status="draft",
                         source=r.get("source") or "Bulk import by an editor"))
    if not data.dry_run and added:
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(409, "Import conflict. Check the rows again before retrying.") from exc
    return {"dry_run": data.dry_run, "added": added, "problems": problems}


@router.post("/numbers")
def import_numbers(data: ImportIn, db: Session = Depends(get_db)):
    """Columns: label_en and number (required); label_te, note_en, note_te, scope (local / state /
    national), is_emergency (yes/no). Rows become draft numbers; numbers already listed are skipped."""
    rows = _rows(data.csv, ("label_en", "number"))
    have = {re.sub(r"\D", "", n) for n in db.scalars(select(EssentialNumber.number)).all()}
    added, problems = [], []
    for n, r in enumerate(rows, start=2):
        label, number = r.get("label_en", ""), r.get("number", "")
        digits = re.sub(r"\D", "", number)
        scope = (r.get("scope") or "local").lower()
        problem = ("label_en is empty" if len(label) < 2 else
                   f"'{number}' doesn't look like a phone number" if not PHONE.match(number) else
                   f"unknown scope '{scope}' (use local, state or national)" if scope not in ("local", "state", "national") else
                   "already listed" if digits in have else None)
        if problem:
            problems.append({"line": n, "name": label, "problem": problem})
            continue
        have.add(digits)
        added.append({"line": n, "name": label, "number": number})
        if not data.dry_run:
            db.add(EssentialNumber(label_en=label, label_te=r.get("label_te") or None, number=number,
                                   note_en=r.get("note_en") or None, note_te=r.get("note_te") or None, scope=scope,
                                   is_emergency=(r.get("is_emergency") or "").lower() in ("yes", "y", "true", "1"),
                                   sort_order=100 + n, status="draft"))
    if not data.dry_run and added:
        db.commit()
    return {"dry_run": data.dry_run, "added": added, "problems": problems}


class OsmIn(BaseModel):
    radius_km: float | None = Field(default=None, ge=0.5, le=10)
    dry_run: bool = True
    # Neighbourhood pilot (Kodigehalli): centre on Sowmya Sankalp instead of the town centre.
    pilot: bool = False


@router.post("/osm")
def import_osm(data: OsmIn, db: Session = Depends(get_db)):
    """Town starter: named places from OpenStreetMap around the town centre, as drafts (see app/osm_import.py).
    "Check first" shows the counts by category and a sample; nothing is saved until dry_run is false."""
    import httpx

    from .. import locations, osm_import

    from ..pilot import PILOT

    here = locations.here()
    if data.pilot:
        if here.slug != "bengaluru":
            raise HTTPException(422, "The Kodigehalli pilot is in Bengaluru. Switch to Bengaluru first.")
        lat, lng, radius = PILOT["lat"], PILOT["lng"], data.radius_km or PILOT["max_km"]
        if radius > PILOT["max_km"]:
            raise HTTPException(422, "Pilot radius cannot exceed 5 km.")
    else:
        if here.latitude is None or here.longitude is None:
            raise HTTPException(422, "This town has no centre point yet; add its latitude and longitude first.")
        lat, lng, radius = here.latitude, here.longitude, data.radius_km or (6 if here.kind == "city" else 3)
    try:
        elements = osm_import.fetch(lat, lng, int(radius * 1000))
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(502, "OpenStreetMap didn't answer. Try again in a few minutes.") from exc
    p = osm_import.plan(db, elements, boundary=(lat, lng, radius) if data.pilot else None)
    added = 0 if data.dry_run else osm_import.save(db, p["add"])
    return {"radius_km": radius, "found": len(elements), "would_add": len(p["add"]), "added": added,
            "by_category": p["by_category"], "skipped": p["skipped"], "sample": p["add"][:40],
            "credit": "Map data © OpenStreetMap contributors (ODbL)"}
