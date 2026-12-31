from __future__ import annotations

from datetime import date as _date
from datetime import timedelta

import re
import secrets
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, selectinload

from .. import schemas as s
from .. import locations, news_page, police, seo, trip_roads, visit_list, visit_near
from .. import services as svc
from .. import mandi
from .. import big_story
from ..config import get_settings
from ..ratelimit import limit
from ..db import get_db
from ..models import TripPlan, Article, BusRoute, Category, HistoryEntry, MarketPrice, Merchant, NewsFeed, NewsItem, Photo, Place, Screening, Slide, Submission, Town
from ..storage import process_photo
from .directory import SOUTH_OFFICES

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
    # Counted once, on its own. Joined to the categories, the database repeated the count for every category and read
    # every imported draft thousands of times: 28 seconds for Bengaluru.
    counts: dict[int, int] = dict(db.execute(
        select(Place.category_id, func.count(Place.id))
        .join(Place.category)
        .where(svc.public_place_filter())
        .group_by(Place.category_id)
    ).all())
    q = select(Category).where(Category.status == "published").order_by(Category.sort_order, Category.name_en)
    if seo.far():
        q = q.where(Category.slug.not_in(SOUTH_OFFICES))
    if group:
        q = q.where(Category.group_key == group)
    return [s.CategoryOut(**svc.category_ref(c).model_dump(), place_count=counts.get(c.id, 0)) for c in db.scalars(q)]


@router.get("/places", response_model=s.PlaceList, dependencies=[Depends(limit("directory-read", 120, 60))])
def list_places(
    q: str | None = Query(default=None, max_length=120),
    category: list[str] | None = Query(default=None),
    group: s.Group | None = None,
    sort: Literal["name", "recent", "distance"] = "name",
    open_now: bool = False,
    verified: bool = False,
    near_lat: float | None = Query(default=None, ge=-90, le=90),
    near_lng: float | None = Query(default=None, ge=-180, le=180),
    mapped: bool = False,
    radius_km: float | None = Query(default=None, gt=0, le=50),
    area: str | None = Query(default=None, max_length=80, pattern=r"^[a-z0-9-]+$"),
    limit: int = Query(default=24, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    if radius_km is not None and (near_lat is None or near_lng is None):
        raise HTTPException(422, "Radius requires both centre coordinates.")
    query = svc.public_places_query()
    if q and (cond := svc.search_condition(q)) is not None:
        query = query.where(cond)
    if category:
        query = query.where(Category.slug.in_(category))
    if group:
        query = query.where(Category.group_key == group)
    if verified:
        query = query.where(Place.verified_at.is_not(None), Place.is_fictional.is_(False))
    if area:  # a village or city area (Whitefield…): the listings there, and shops that deliver there
        query = query.where(Place.town.has(Town.slug == area) | Place.delivery_areas.any(Town.slug == area))
    # Paid featured listings come first, then the chosen order.
    featured_first = func.coalesce(Place.featured_until >= svc.local_today(), False).desc()
    order = [featured_first, Place.verified_at.desc().nulls_last(), Place.name_en] if sort == "recent" else [featured_first, Place.name_en]
    if mapped or near_lat is not None:
        query = query.where(Place.latitude.is_not(None), Place.longitude.is_not(None))
    if sort == "distance" and near_lat is None:
        # Nearest to the town centre first; places without a location go last.
        cards = sorted((svc.place_card(p) for p in db.scalars(query.order_by(Place.name_en)).all()),
                       key=lambda c: (c.town_km is None, c.town_km or 0))
        if open_now:
            cards = [c for c in cards if c.open_status and c.open_status.is_open]
        result = s.PlaceList(items=cards[offset:offset + limit], total=len(cards))
    elif open_now or (near_lat is not None and near_lng is not None):
        # Opening hours and distance are computed in Python; the directory is small enough to do this in memory.
        cards = [svc.place_card(p) for p in db.scalars(query.order_by(*order)).all()]
        if open_now:
            cards = [c for c in cards if c.open_status and c.open_status.is_open]
        if near_lat is not None and near_lng is not None:
            # Filter and order by full precision before rounding for display or paginating.
            distances = [(svc.haversine_km(near_lat, near_lng, c.latitude, c.longitude), c) for c in cards]
            cards = []
            for distance, card in sorted(distances, key=lambda row: row[0]):
                if radius_km is not None and distance > radius_km:
                    break
                card.distance_km = round(distance, 2)
                cards.append(card)
        result = s.PlaceList(items=cards[offset:offset + limit], total=len(cards))
    else:
        total = db.scalar(select(func.count()).select_from(query.with_only_columns(Place.id).subquery()))
        places = db.scalars(query.order_by(*order).limit(limit).offset(offset)).all()
        result = s.PlaceList(items=[svc.place_card(p) for p in places], total=total or 0)
    if offset == 0:
        from .growth import bump
        feats = [c for c in result.items if c.featured]
        if feats:
            ids = db.scalars(select(Place.id).where(Place.slug.in_([c.slug for c in feats]))).all()
            bump(db, "featured", ids)
    if q and offset == 0 and not open_now:  # "Open now" asks again every minute: the same search, not a new one
        from .community import record_search

        record_search(db, q, result.total)
    return result


@router.get("/visit/page")
def visit_page_data(db: Session = Depends(get_db)) -> dict:
    """A town's "Places to visit" page: its places nearest first, the one to start with, and the trips in short."""
    return visit_list.data(db)


@router.get("/visit/places/{slug}")
def visit_place_data(slug: str, db: Session = Depends(get_db)) -> dict:
    """The way to one place to visit from each town, the closest other places and the trips that stop there."""
    place = db.scalar(svc.public_places_query().where(Place.slug == slug, Category.group_key == "visit"))
    if not place:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Place not found.")
    return visit_near.data(db, place)


@router.get("/places/{slug}", response_model=s.PlaceDetail)
def get_place(slug: str, db: Session = Depends(get_db)):
    place = db.scalar(
        svc.public_places_query()
        .where(Place.slug == slug)
        .options(selectinload(Place.screenings).selectinload(Screening.theatre))
    )
    if not place:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found.")
    from .confirm import confirmed_by_residents

    out = svc.place_detail(place)
    if not out.photos and place.category.group_key == "visit" and (photo := visit_list.shared_photos(db, [place]).get(slug)):
        out.cover = svc.photo_out(photo)
        out.photos = [out.cover]
    out.confirmed_by_residents = confirmed_by_residents(db, place)
    from .autofill import phone_fixable

    out.residents_fix_phone = phone_fixable(place)
    if police.is_station(place):
        found = None if place.phone else police.number(db, place)
        if found:
            out.phone, out.phone_checked_on = found.number, found.checked_on
        out.directions_url = police.route_url(place)
        out.other_stations = [s.NearStation(slug=p.slug, name_en=p.name_en, name_te=p.name_te) for p in police.others(db, place)]
    return out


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
    rows = db.scalars(query).all()
    if q and rows:
        from .community import record_search
        record_search(db, q, len(rows), count=0)  # the search itself was counted by /places
    return [svc.bus_route_out(r) for r in rows]


@router.get("/bus-routes/{slug}", response_model=s.BusRouteOut)
def get_bus_route(slug: str, db: Session = Depends(get_db)):
    r = db.scalar(select(BusRoute).where(BusRoute.slug == slug, BusRoute.status == "published"))
    if not r:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Route not found.")
    from .confirm import confirmed_flags, due

    out = svc.bus_route_out(r)
    out.confirmed_by_residents = confirmed_flags(db, "bus", [r])[r.id]
    out.ask_confirm = due("bus", r.last_checked, svc.local_today())
    return out


@router.post("/submissions", response_model=s.SubmissionReceipt, status_code=201,
             dependencies=[Depends(limit("submissions", 10, 3600))])
def create_submission(data: s.SubmissionIn, db: Session = Depends(get_db)):
    if data.website:  # honeypot filled in — pretend success, store nothing
        return s.SubmissionReceipt(reference="PTK-" + secrets.token_hex(3).upper())
    place = None
    if data.place_slug:
        place = db.scalar(select(Place).where(Place.slug == data.place_slug))
    sub = svc.create_submission(db, data, place)
    return s.SubmissionReceipt(reference=sub.reference)


@router.get("/submissions/{reference}", dependencies=[Depends(limit("submission-status", 30, 3600))])
def submission_status(reference: str, db: Session = Depends(get_db)):
    """What happened to a report someone sent: its status, dates and the editor's public reply. Never the
    message itself or the sender's contact, so a guessed reference reveals nothing private."""
    ref = reference.strip().upper()
    sub = db.scalar(select(Submission).where(Submission.reference == ref)) if re.fullmatch(r"PTK-[A-Z0-9]{6}", ref) else None
    if not sub:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No report with that reference.")
    place = sub.place if sub.place is not None and sub.place.status == "published" else None
    return {"reference": sub.reference, "kind": sub.kind, "status": sub.status,
            "received_on": sub.created_at.astimezone(svc.local_now().tzinfo).date(),
            "closed_on": sub.reviewed_at.astimezone(svc.local_now().tzinfo).date() if sub.reviewed_at else None,
            "reply": sub.public_reply, "place": {"name_en": place.name_en, "name_te": place.name_te,
                                                  "path": svc.place_path(place)} if place else None}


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


@router.post("/merchant/applications", response_model=s.MerchantDraftOut, status_code=201,
             dependencies=[Depends(limit("applications", 5, 3600))])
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


@router.post("/merchant/drafts/{token}/approve", response_model=s.MerchantDraftOut, dependencies=[Depends(limit("draft-approve", 20, 3600))])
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
        .options(selectinload(Photo.now_photo))
        .order_by(Photo.sort_order, Photo.id)
    ).all()
    shown = lambda p: p is not None and p.status == "published" and p.permission_recorded  # noqa: E731
    pairs = [p for p in photos if shown(p.now_photo)]
    now_ids = {p.now_photo_id for p in pairs}
    out = [svc.history_entry_out(e) for e in entries]
    return s.HistoryOut(
        name=[e for e in out if e.section == "name"],
        timeline=[e for e in out if e.section == "timeline"],
        stories=[e for e in out if e.section == "story"],
        archive_photos=[svc.photo_out(p) for p in photos if p not in pairs and p.id not in now_ids],
        then_now=[s.ThenNowOut(then=svc.photo_out(p), now=svc.photo_out(p.now_photo)) for p in pairs],
    )


@router.get("/market-prices", response_model=s.MarketPricesOut, dependencies=[Depends(limit("market-read", 120, 60))])
def market_prices(
    commodity: str = "tomato", market: str | None = None, days: int = Query(default=30, ge=1, le=366),
    db: Session = Depends(get_db),
):
    market = market or locations.here().mandi_market
    since = svc.local_today().toordinal() - days + 1
    rows = db.scalars(
        select(MarketPrice)
        .where(MarketPrice.commodity == commodity, MarketPrice.market == market,
               MarketPrice.price_date >= _date.fromordinal(since), MarketPrice.price_date <= svc.local_today())
        .order_by(MarketPrice.price_date)
    ).all()
    latest = db.scalar(
        select(MarketPrice).where(MarketPrice.commodity == commodity, MarketPrice.market == market,
                                  MarketPrice.price_date <= svc.local_today())
        .order_by(MarketPrice.price_date.desc()).limit(1)
    )
    previous = None
    if latest:
        previous = db.scalar(
            select(MarketPrice).where(MarketPrice.commodity == commodity, MarketPrice.market == market,
                                      MarketPrice.price_date < latest.price_date)
            .order_by(MarketPrice.price_date.desc()).limit(1)
        )
    return s.MarketPricesOut(
        market=market, commodity=commodity,
        unit=mandi.COMMODITIES.get(commodity, ("", "", "kg", ()))[2],
        latest=svc.price_out(latest) if latest else None,
        previous=svc.price_out(previous) if previous else None,
        history=[svc.price_out(r) for r in rows],
    )


@router.post("/photo-contributions", response_model=s.PhotoContributionReceipt, status_code=201,
             dependencies=[Depends(limit("photos", 10, 3600))])
async def contribute_photo(
    file: UploadFile = File(...),
    contributor_name: str = Form(..., min_length=2, max_length=120),
    consent: bool = Form(...),
    description: str = Form(..., min_length=5, max_length=1000),
    taken_label: str | None = Form(None, max_length=60),
    place_text: str | None = Form(None, max_length=200),
    reply_contact: str | None = Form(None, max_length=255),
    website: str | None = Form(None),
    db: Session = Depends(get_db),
):
    """Old-photo collection drive. Saves a private draft archive photo plus an inbox item.
    Nothing is published until an editor confirms the permission and publishes it."""
    if website:  # honeypot
        return s.PhotoContributionReceipt(reference="PTK-" + secrets.token_hex(3).upper())
    if not consent:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Please confirm you can share this photo.")
    try:
        processed = await process_photo(await file.read())
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    today = svc.local_today().isoformat()
    caption = " · ".join(x for x in (description.strip(), place_text and place_text.strip()) if x)
    photo = Photo(
        kind="archive", storage_key=processed.storage_key, variants=processed.variants,
        width=processed.width, height=processed.height, alt_text=description.strip()[:300],
        caption=caption, credit=contributor_name.strip(), taken_label=(taken_label or "").strip() or None,
        permission_note=f"Contributor consent via website form on {today} ({contributor_name.strip()}). Editor to confirm.",
        permission_recorded=False, status="draft", sort_order=1000,
    )
    db.add(photo)
    db.flush()
    data = s.SubmissionIn(
        kind="photo",
        message=f"Old photo contribution: {description.strip()}"
        + (f"\nPlace: {place_text.strip()}" if place_text else "")
        + (f"\nWhen: {taken_label.strip()}" if taken_label else "")
        + f"\nCredit as: {contributor_name.strip()}",
        reply_contact=reply_contact,
    )
    sub = svc.create_submission(db, data, None, photo_id=photo.id)
    return s.PhotoContributionReceipt(reference=sub.reference)


# ---------- news headlines & learn ----------


@router.get("/news", response_model=s.NewsOut)
def news(
    section: s.NewsSection,
    lang: Literal["en", "te"] | None = None,
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """Headlines that link to the original publisher. Hidden items and disabled feeds are excluded."""
    q = (select(NewsItem).join(NewsItem.feed)
         .where(NewsItem.section == section, NewsItem.hidden.is_(False), NewsFeed.enabled.is_(True)).limit(limit * 2))
    if section == "trending":
        # Google's own order of importance: what is in the feeds right now, top places first (the feeds take turns),
        # then older headlines newest first. Sorting only by time let small new stories bury big ones.
        current = NewsItem.seen_at >= NewsFeed.last_fetched_at - timedelta(minutes=10)
        q = q.order_by(case((current, 0), else_=1), NewsItem.rank.asc().nulls_last(), NewsItem.published_at.desc())
    else:
        q = q.order_by(NewsItem.published_at.desc())
    if lang:
        q = q.where(NewsItem.language == lang)
    items = news_page.once(db.scalars(q))[:limit]
    updated = db.scalar(select(func.max(NewsFeed.last_fetched_at)).where(NewsFeed.section == section, NewsFeed.enabled))
    big = None
    if section == "trending" and (found := big_story.find(db)):
        big = s.BigStory(label=found["label"], sources=found["sources"], items=[s.NewsItemOut.model_validate(i) for i in found["items"]])
    return s.NewsOut(section=section, items=[s.NewsItemOut.model_validate(i) for i in items], updated_at=updated, big_story=big,
                     town_items=[s.NewsItemOut.model_validate(i) for i in news_page.of_town(db, lang)])


def _article_card(a: Article) -> s.ArticleCard:
    return s.ArticleCard(slug=a.slug, topic=a.topic, title_en=a.title_en, title_te=a.title_te, summary_en=a.summary_en,
                         summary_te=a.summary_te, reading_minutes=a.reading_minutes, published_at=a.published_at)


@router.get("/articles", response_model=list[s.ArticleCard])
def articles(section: Literal["learn"] = "learn", db: Session = Depends(get_db)):
    rows = db.scalars(select(Article).where(Article.section == section, Article.status == "published")
                      .order_by(Article.sort_order, Article.published_at.desc())).all()
    return [_article_card(a) for a in rows]


@router.get("/articles/{slug}", response_model=s.ArticleOut)
def article(slug: str, db: Session = Depends(get_db)):
    a = db.scalar(select(Article).where(Article.slug == slug, Article.status == "published"))
    if not a:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Article not found.")
    return s.ArticleOut(**_article_card(a).model_dump(), body_en=a.body_en, body_te=a.body_te,
                        sources=[s.HistorySource(**x) for x in a.sources or []])


# ---------- trips ----------


@router.get("/trips", response_model=list[s.TripOut])
def trips(db: Session = Depends(get_db)):
    rows = db.scalars(select(TripPlan).where(TripPlan.status == "published").order_by(TripPlan.sort_order, TripPlan.id)).all()
    return [t for t in (svc.trip_out(db, r) for r in rows) if t.stops]


@router.get("/trips/{slug}", response_model=s.TripOut)
def trip(slug: str, db: Session = Depends(get_db)):
    r = db.scalar(select(TripPlan).where(TripPlan.slug == slug, TripPlan.status == "published"))
    if not r:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trip not found.")
    out = svc.trip_out(db, r)
    out.other_towns = trip_roads.elsewhere(db, slug)
    return out


@router.get("/trips/{slug}/weather")
def trip_weather(slug: str, response: Response, db: Session = Depends(get_db)):
    """MET Norway's forecast at each stop of the trip for the next 3 days, with heat and heavy-rain warnings."""
    from .. import weather

    r = db.scalar(select(TripPlan).where(TripPlan.slug == slug, TripPlan.status == "published"))
    if not r:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trip not found.")
    today = svc.local_today().isoformat()
    places = {p.slug: p for p in db.scalars(svc.public_places_query().where(Place.slug.in_(r.stops))).all()}
    stops, stale = [], False
    for slug_ in r.stops:
        p = places.get(slug_)
        if p is None or p.latitude is None or p.longitude is None:
            continue
        f = weather.point_forecast(db, p.latitude, p.longitude)
        if not f:
            continue
        stale = stale or bool(f.get("stale"))
        days = [d for d in f.get("days", []) if d["date"] >= today][:3]
        stops.append({"slug": p.slug, "name_en": p.name_en, "name_te": p.name_te, "days": days,
                      "warnings": weather.warnings(f, today)})
    response.headers["Cache-Control"] = "public, max-age=900"
    return {"stops": stops, "stale": stale, "attribution": weather.ATTRIBUTION}


@router.get("/markets")
def markets(db: Session = Depends(get_db)):
    """Markets with at least one price (this town's own market first)."""
    have = dict(db.execute(select(MarketPrice.market, func.max(MarketPrice.price_date)).group_by(MarketPrice.market)).all())
    home = locations.here().mandi_market
    order = sorted(mandi.MARKETS.items(), key=lambda kv: kv[0] != home)
    return [{"name": m, "name_en": en, "name_te": te, "latest": have[m].isoformat()}
            for m, (en, te) in order if m in have]


@router.get("/commodities")
def commodities(market: str | None = None, db: Session = Depends(get_db)):
    """Crops with at least one price at this market, the date of their latest price, and which one the page opens on."""
    today = svc.local_today()
    latest = mandi.newest_dates(db, market or locations.here().mandi_market, today)
    opens = mandi.opening_crop(latest, today)
    return [{"slug": slug, "name_en": en, "name_te": te, "unit": unit, "latest": latest[slug].isoformat(), "opens": slug == opens}
            for slug, (en, te, unit, _) in mandi.COMMODITIES.items() if slug in latest]


@router.get("/privacy/retention")
def privacy_retention() -> dict:
    """What the site keeps about people for a while, why, and when it is deleted (app/retention.py). The Privacy page
    shows this list, so the page always matches what the code does."""
    from .. import retention
    return {"rules": retention.describe(), "runs_every_hours": retention.EVERY_HOURS}
