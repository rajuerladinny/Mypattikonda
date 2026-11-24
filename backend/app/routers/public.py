from __future__ import annotations

import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .. import schemas as s
from .. import services as svc
from ..config import get_settings
from ..db import get_db
from ..models import BusRoute, Category, HistoryEntry, Merchant, Photo, Place, Screening, Slide

router = APIRouter(prefix="/api", tags=["public"])


@router.get("/slides", response_model=list[s.SlideOut])
def list_slides(db: Session = Depends(get_db)):
    slides = db.scalars(
        select(Slide)
        .where(Slide.status == "published")
        .options(selectinload(Slide.photo), selectinload(Slide.place).selectinload(Place.category))
        .order_by(Slide.sort_order, Slide.id)
    ).all()
    # Only published photos with recorded permission, on publicly visible places.
    visible_ids = set(db.scalars(select(Place.id).join(Place.category).where(svc.public_place_filter())))
    return [
        svc.slide_out(sl)
        for sl in slides
        if sl.photo.status == "published" and sl.photo.permission_recorded and sl.place_id in visible_ids
    ]


@router.get("/categories", response_model=list[s.CategoryOut])
def list_categories(group: s.Group | None = None, db: Session = Depends(get_db)):
    counts = (
        select(Place.category_id, func.count(Place.id).label("n"))
        .join(Place.category)
        .where(svc.public_place_filter())
        .group_by(Place.category_id)
        .subquery()
    )
    q = (
        select(Category, func.coalesce(counts.c.n, 0))
        .outerjoin(counts, counts.c.category_id == Category.id)
        .where(Category.status == "published")
        .order_by(Category.sort_order, Category.name_en)
    )
    if group:
        q = q.where(Category.group_key == group)
    return [
        s.CategoryOut(**svc.category_ref(c).model_dump(), place_count=n) for c, n in db.execute(q).all()
    ]


@router.get("/places", response_model=s.PlaceList)
def list_places(
    q: str | None = Query(default=None, max_length=120),
    category: list[str] | None = Query(default=None),
    group: s.Group | None = None,
    sort: Literal["name", "recent"] = "name",
    limit: int = Query(default=24, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = svc.public_places_query()
    if q and (cond := svc.search_condition(q)) is not None:
        query = query.where(cond)
    if category:
        query = query.where(Category.slug.in_(category))
    if group:
        query = query.where(Category.group_key == group)
    total = db.scalar(select(func.count()).select_from(query.with_only_columns(Place.id).subquery()))
    order = [Place.verified_at.desc().nulls_last(), Place.name_en] if sort == "recent" else [Place.name_en]
    places = db.scalars(query.order_by(*order).limit(limit).offset(offset)).all()
    return s.PlaceList(items=[svc.place_card(p) for p in places], total=total or 0)


@router.get("/places/{slug}", response_model=s.PlaceDetail)
def get_place(slug: str, db: Session = Depends(get_db)):
    place = db.scalar(
        svc.public_places_query()
        .where(Place.slug == slug)
        .options(selectinload(Place.screenings).selectinload(Screening.theatre))
    )
    if not place:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found.")
    return svc.place_detail(place)


@router.get("/screenings", response_model=list[s.ScreeningOut])
def list_screenings(theatre: str | None = None, db: Session = Depends(get_db)):
    """Upcoming shows only. Past shows drop out automatically (Asia/Kolkata)."""
    q = (
        select(Screening)
        .join(Screening.theatre)
        .join(Place.category)
        .where(Screening.starts_at > svc.local_now(), svc.public_place_filter())
        .options(selectinload(Screening.theatre))
        .order_by(Screening.starts_at)
    )
    if theatre:
        q = q.where(Place.slug == theatre)
    return [svc.screening_out(sc) for sc in db.scalars(q).all()]


@router.get("/bus-routes", response_model=list[s.BusRouteOut])
def list_bus_routes(q: str | None = Query(default=None, max_length=120), db: Session = Depends(get_db)):
    query = select(BusRoute).where(BusRoute.status == "published").order_by(BusRoute.destination)
    if q:
        like = f"%{q.strip()}%"
        query = query.where(
            BusRoute.destination.ilike(like)
            | BusRoute.destination_te.ilike(like)
            | BusRoute.boarding_point.ilike(like)
        )
    return [svc.bus_route_out(r) for r in db.scalars(query).all()]


@router.get("/bus-routes/{slug}", response_model=s.BusRouteOut)
def get_bus_route(slug: str, db: Session = Depends(get_db)):
    r = db.scalar(select(BusRoute).where(BusRoute.slug == slug, BusRoute.status == "published"))
    if not r:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Route not found.")
    return svc.bus_route_out(r)


@router.post("/submissions", response_model=s.SubmissionReceipt, status_code=201)
def create_submission(data: s.SubmissionIn, db: Session = Depends(get_db)):
    if data.website:  # honeypot filled in — pretend success, store nothing
        return s.SubmissionReceipt(reference="PTK-" + secrets.token_hex(3).upper())
    place = None
    if data.place_slug:
        place = db.scalar(select(Place).where(Place.slug == data.place_slug))
    sub = svc.create_submission(db, data, place)
    return s.SubmissionReceipt(reference=sub.reference)


# ---------- merchant self-service ----------


def _draft(db: Session, token: str) -> Place:
    place = db.scalar(
        select(Place)
        .where(Place.preview_token == token)
        .options(
            selectinload(Place.category),
            selectinload(Place.photos),
            selectinload(Place.terms),
            selectinload(Place.screenings),
        )
    )
    if not place or len(token) < 20:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Draft not found.")
    return place


def _draft_out(place: Place) -> s.MerchantDraftOut:
    settings = get_settings()
    return s.MerchantDraftOut(
        preview_token=place.preview_token or "",
        status=place.status,
        owner_approved=place.owner_approved_at is not None,
        contact_verified=place.contact_verified_at is not None,
        images_verified=place.images_verified_at is not None,
        price_paise=settings.pilot_price_paise,
        currency=settings.pilot_currency,
        term_months=settings.pilot_term_months,
        place=svc.place_detail(place, include_drafts=True),
    )


@router.post("/merchant/applications", response_model=s.MerchantDraftOut, status_code=201)
def create_application(data: s.MerchantApplicationIn, db: Session = Depends(get_db)):
    if data.website:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Could not save the application.")
    category = db.scalar(
        select(Category).where(
            Category.slug == data.category_slug, Category.group_key == "shops", Category.status == "published"
        )
    )
    if not category:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose a shop category.")
    owner = Merchant(name=data.owner_name, phone=data.owner_phone, email=data.owner_email)
    base = svc.slugify(data.shop_name_en)
    slug = base
    n = 2
    while db.scalar(select(Place.id).where(Place.slug == slug)):
        slug = f"{base}-{n}"
        n += 1
    place = Place(
        slug=slug,
        category=category,
        name_en=data.shop_name_en,
        name_te=data.shop_name_te,
        summary=data.summary,
        landmark=data.landmark,
        address=data.address,
        phone=data.phone,
        whatsapp=data.whatsapp,
        hours=[h.model_dump() for h in data.hours],
        offerings=[o.model_dump() for o in data.offerings],
        source="Owner application",
        status="draft",
        owner=owner,
        preview_token=secrets.token_urlsafe(24),
    )
    db.add(place)
    db.commit()
    return _draft_out(_draft(db, place.preview_token))


@router.get("/merchant/drafts/{token}", response_model=s.MerchantDraftOut)
def get_draft(token: str, db: Session = Depends(get_db)):
    return _draft_out(_draft(db, token))


@router.post("/merchant/drafts/{token}/approve", response_model=s.MerchantDraftOut)
def approve_draft(token: str, db: Session = Depends(get_db)):
    place = _draft(db, token)
    if place.owner_approved_at is None:
        place.owner_approved_at = svc.local_now()
        db.commit()
    return _draft_out(place)


@router.get("/history", response_model=s.HistoryOut)
def get_history(db: Session = Depends(get_db)):
    """Published, sourced history entries plus archive photographs with recorded permission."""
    entries = db.scalars(
        select(HistoryEntry)
        .where(HistoryEntry.status == "published")
        .options(selectinload(HistoryEntry.photo))
        .order_by(HistoryEntry.sort_order, HistoryEntry.id)
    ).all()
    photos = db.scalars(
        select(Photo)
        .where(Photo.kind == "archive", Photo.status == "published", Photo.permission_recorded.is_(True))
        .order_by(Photo.sort_order, Photo.id)
    ).all()
    out = [svc.history_entry_out(e) for e in entries]
    return s.HistoryOut(
        name=[e for e in out if e.section == "name"],
        timeline=[e for e in out if e.section == "timeline"],
        archive_photos=[svc.photo_out(p) for p in photos],
    )
