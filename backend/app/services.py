"""Query helpers, serialisers and the merchant publication workflow."""

from __future__ import annotations

import secrets
import string
from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import Select, and_, exists, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from . import schemas as s
from . import hours as hrs
from . import locations, place_aliases, visit_page
from .listing_evidence import public_checks
from .config import get_settings
from .models import (
    ENQUIRY_SERVICES,
    WEDDING_CATEGORIES,
    BusRoute,
    Category,
    ListingTerm,
    Photo,
    Place,
    Screening,
    Slide,
    Submission,
)
from .storage import get_storage, og_key


def local_now() -> datetime:
    return datetime.now(ZoneInfo(get_settings().timezone))


def local_today() -> date:
    return local_now().date()


def add_months(d: date, months: int) -> date:
    month = d.month - 1 + months
    year = d.year + month // 12
    month = month % 12 + 1
    days = [31, 29 if year % 4 == 0 and (year % 100 or year % 400 == 0) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    return date(year, month, min(d.day, days[month - 1]))


# ---------- visibility ----------


def public_place_filter(today: date | None = None):
    """Published places in published categories. Merchant-owned pages also need an
    active listing term — when it expires the page drops out of the directory."""
    today = today or local_today()
    active_term = exists().where(
        and_(
            ListingTerm.place_id == Place.id,
            ListingTerm.starts_on <= today,
            ListingTerm.expires_on > today,
        )
    )
    return and_(
        Place.status == "published",
        Category.status == "published",
        or_(Place.owner_id.is_(None), active_term),
    )


def public_places_query() -> Select:
    return (
        select(Place)
        .join(Place.category)
        .where(public_place_filter())
        .options(selectinload(Place.category), selectinload(Place.photos))
    )


def search_condition(q: str):
    """Match English/Telugu names, alternate spellings, landmark, locality and address.

    Spaces and punctuation are ignored so "Ambedkar Circle", "ambedkarcircle" and
    "Ambedkar-Circle" all match."""
    term = q.strip()
    if not term:
        return None
    squashed = "".join(ch for ch in term.lower() if ch.isalnum())
    like = f"%{term}%"

    def norm(col):
        return func.regexp_replace(func.lower(func.coalesce(col, "")), r"[^[:alnum:]]", "", "g")

    alt = func.array_to_string(Place.alt_names, " ")
    fields = [Place.name_en, Place.name_te, alt, Place.landmark, Place.locality, Place.address, Place.summary]
    conds = [f.ilike(like) for f in fields]
    if squashed:
        conds += [norm(f).contains(squashed) for f in fields]
    aliases = place_aliases.names(locations.here().slug, term)
    if aliases:
        conds.append(func.lower(Place.name_en).in_(aliases))
    conds.append(Category.name_en.ilike(like))
    return or_(*conds)


# ---------- serialisers ----------


def photo_url(photo: Photo, key: str) -> str:
    """Repository photos are served with the website; uploads come from photo storage."""
    return "/" + key.lstrip("/") if photo.is_static else get_storage().url(key)


def photo_out(photo: Photo) -> s.PhotoOut:
    variants = [s.PhotoVariant(width=v["width"], height=v["height"], url=photo_url(photo, v["key"])) for v in photo.variants]
    # Repository photos keep the original as their key; pages use the largest web-sized copy.
    src = variants[-1].url if photo.is_static and variants else photo_url(photo, photo.storage_key)
    return s.PhotoOut(
        id=photo.id,
        kind=photo.kind,
        src=src,
        variants=variants,
        width=photo.width,
        height=photo.height,
        alt=photo.alt_text,
        caption=photo.caption,
        credit=photo.credit,
        focal_x=photo.focal_x,
        focal_y=photo.focal_y,
        taken_label=photo.taken_label,
        source_url=photo.source_url,
    )


def public_photos(place: Place, *, include_drafts: bool = False) -> list[Photo]:
    return [
        p
        for p in place.photos
        if include_drafts or (p.status == "published" and p.permission_recorded)
    ]


def category_ref(c: Category) -> s.CategoryRef:
    return s.CategoryRef(slug=c.slug, group=c.group_key, name_en=c.name_en, name_te=c.name_te)


def is_verified(place: Place) -> bool:
    # Editor verification only. Payment never sets verified_at.
    return (place.verified_at is not None and not place.is_fictional and
            not any(c["state"] != "checked" for c in public_checks(place, local_today())))


def place_card(place: Place, *, include_drafts: bool = False) -> s.PlaceCard:
    photos = public_photos(place, include_drafts=include_drafts)
    cover = next((p for p in photos if p.kind in ("storefront", "landmark")), photos[0] if photos else None)
    hours_ok = all(c["state"] == "checked" for c in public_checks(place, local_today()) if c["field"] == "hours")
    return s.PlaceCard(
        slug=place.slug,
        name_en=place.name_en,
        name_te=place.name_te,
        category=category_ref(place.category),
        landmark=place.landmark,
        locality=place.locality,
        summary=place.summary,
        summary_te=visit_page.summary_te(place),
        cover=photo_out(cover) if cover else None,
        is_fictional=place.is_fictional,
        verified=is_verified(place),
        open_status=hrs.open_status(place.opening_hours or [], local_now()) if hours_ok and (place.category.group_key != "visit" or visit_page.sure(place)) else None,
        latitude=place.latitude,
        longitude=place.longitude,
        town_km=town_km(place),
        road_km=visit_page.road_km(place) if place.category.group_key == "visit" else None,
        featured=bool(place.featured_until and place.featured_until >= local_today()),
        id=place.id,
        area={"slug": place.town.slug, "name_en": place.town.name_en, "name_te": place.town.name_te}
        if place.town is not None and place.town.status == "published" else None,
        delivers_to=[{"slug": t.slug, "name_en": t.name_en, "name_te": t.name_te}
                     for t in place.delivery_areas if t.status == "published" and t.id != place.town_id],
    )


def screening_out(sc: Screening) -> s.ScreeningOut:
    return s.ScreeningOut(
        id=sc.id,
        film_title=sc.film_title,
        language=sc.language,
        starts_at=sc.starts_at,
        theatre_slug=sc.theatre.slug,
        theatre_name_en=sc.theatre.name_en,
        theatre_name_te=sc.theatre.name_te,
    )


def _upi_link(place: Place) -> str | None:
    from .routers.owner import upi_link
    return upi_link(place)


def place_detail(place: Place, *, include_drafts: bool = False) -> s.PlaceDetail:
    card = place_card(place, include_drafts=include_drafts)
    now = local_now()
    from .sample_shop import telugu

    return s.PlaceDetail(
        **card.model_dump(),
        in_telugu=telugu(place),
        field_checks=public_checks(place, now.date()),
        alt_names=place.alt_names or [],
        upi_id=place.upi_id,
        stock_pilot=place.stock_pilot,
        takes_enquiries=takes_enquiries(place),
        upi_link=_upi_link(place),
        description=place.description,
        address=place.address,
        directions_url=directions_url(place),
        phone=place.phone,
        whatsapp=place.whatsapp,
        website=place.website,
        hours=place.hours or hrs.display_rows(place.opening_hours or []),
        opening_hours_spec=hrs.to_spec(place.opening_hours or []) or None,
        travel=s.TravelInfo(**place.travel) if place.travel else None,
        offerings=place.offerings or [],
        photos=[photo_out(p) for p in public_photos(place, include_drafts=include_drafts)],
        source=place.source,
        last_checked=place.verified_at,
        upcoming_screenings=[screening_out(sc) for sc in place.screenings if sc.starts_at > now],
        amenities=list(place.amenities or []),
    )


def directions_url(place: Place) -> str | None:
    if place.directions_url:
        return place.directions_url
    if place.latitude is not None and place.longitude is not None:
        return f"https://www.google.com/maps/dir/?api=1&destination={place.latitude},{place.longitude}"
    return None


def slide_out(slide: Slide) -> s.SlideOut:
    return s.SlideOut(
        id=slide.id,
        title_en=slide.title_en,
        title_te=slide.title_te,
        locality=slide.place.locality,
        caption=slide.caption,
        action_label=slide.action_label,
        place_slug=slide.place.slug,
        place_path=place_path(slide.place),
        photo=photo_out(slide.photo),
    )


TOWN_TEMPLES = "pattikonda-temples"


def always_takes_enquiries(place: Place) -> bool:
    """Halls and wedding services: editors pass the enquiry on where the business has no private page."""
    return place.category.slug in WEDDING_CATEGORIES


def may_take_enquiries(place: Place) -> bool:
    return always_takes_enquiries(place) or place.category.group_key == "shops" or place.category.slug in ENQUIRY_SERVICES


def takes_enquiries(place: Place) -> bool:
    """Any other shop only when its owner switched it on, and still has a private page to read them on."""
    return always_takes_enquiries(place) or (place.enquiries_on and bool(place.owner_key_hash) and may_take_enquiries(place))


def place_path(place: Place) -> str:
    if place.category.slug == TOWN_TEMPLES:
        return f"/temples/{place.slug}"
    group = place.category.group_key
    prefix = {"shops": "shops", "education": "education", "movies": "cinemas", "visit": "visit"}.get(group, "places")
    return f"/{prefix}/{place.slug}"


def bus_route_out(r: BusRoute) -> s.BusRouteOut:
    return s.BusRouteOut(
        slug=r.slug,
        origin=r.origin,
        origin_te=r.origin_te,
        destination=r.destination,
        destination_te=r.destination_te,
        boarding_point=r.boarding_point,
        boarding_notes=r.boarding_notes,
        operator=r.operator,
        booking_url=r.booking_url,
        confirmed_departures=r.confirmed_departures or [],
        last_checked=r.last_checked,
        times_source=r.times_source,
        travel_minutes=r.travel_minutes,
        departures=[_dep(d) for d in r.departures],
    )


def _dep(d) -> dict:
    from .buses import departure_out
    return departure_out(d)


# ---------- submissions ----------

_REF_ALPHABET = "".join(c for c in string.ascii_uppercase + string.digits if c not in "0O1IL")


def create_submission(db: Session, data: s.SubmissionIn, place: Place | None, photo_id: int | None = None) -> Submission:
    for _ in range(5):
        ref = "PTK-" + "".join(secrets.choice(_REF_ALPHABET) for _ in range(6))
        sub = Submission(
            reference=ref,
            kind=data.kind,
            place_id=place.id if place else None,
            message=data.message.strip(),
            reply_contact=(data.reply_contact or "").strip() or None,
            photo_id=photo_id,
        )
        db.add(sub)
        try:
            db.commit()
            return sub
        except IntegrityError:
            db.rollback()
    raise RuntimeError("Could not allocate a submission reference.")


# ---------- merchant listing terms ----------


class PaymentError(ValueError):
    pass


def ready_to_publish(place: Place) -> list[str]:
    missing = []
    if not place.contact_verified_at:
        missing.append("business contact not verified")
    if place.photos and not place.images_verified_at:
        missing.append("image permissions not verified")
    if not place.owner_approved_at:
        missing.append("owner has not approved the draft")
    return missing


def confirm_payment(
    db: Session, place: Place, data: s.PaymentIn, recorded_by_id: int | None
) -> tuple[ListingTerm, bool]:
    """Record a payment and publish. Idempotent per payment reference: confirming the
    same reference again returns the existing term instead of creating another."""
    ref = data.payment_reference.strip()
    existing = db.scalar(select(ListingTerm).where(ListingTerm.payment_reference == ref))
    if existing:
        if existing.place_id != place.id:
            raise PaymentError("That payment reference is already recorded for another listing.")
        return existing, False

    if place.owner_id is None:
        raise PaymentError("Only merchant-owned listings take payments.")
    missing = ready_to_publish(place)
    if missing:
        raise PaymentError("Cannot publish yet: " + "; ".join(missing) + ".")

    settings = get_settings()
    today = local_today()
    current = max((t.expires_on for t in place.terms if t.expires_on > today), default=None)
    starts = current or today  # a renewal starts when the current term ends
    term = ListingTerm(
        place_id=place.id,
        price_paise=data.price_paise if data.price_paise is not None else settings.pilot_price_paise,
        currency=data.currency.upper(),
        payment_reference=ref,
        recorded_by_id=recorded_by_id,
        starts_on=starts,
        expires_on=add_months(starts, settings.pilot_term_months),
    )
    db.add(term)
    if term.price_paise and term.price_paise >= 100 and term.currency == "INR":
        # Listing fees go into the income ledger too (and earn the local editor's share, if any).
        from .models import Payment
        db.add(Payment(kind="listing", amount_rupees=term.price_paise // 100, payer=place.name_en[:160], reference=ref[:60],
                       note=f"Listing until {term.expires_on}", received_on=today, recorded_by_id=recorded_by_id))
    place.status = "published"
    try:
        db.commit()
    except IntegrityError:
        # A concurrent confirmation of the same reference won the race.
        db.rollback()
        existing = db.scalar(select(ListingTerm).where(ListingTerm.payment_reference == ref))
        if existing is None or existing.place_id != place.id:
            raise
        return existing, False
    db.refresh(place)
    return term, True


def slugify(text: str) -> str:
    out, dash = [], False
    for ch in text.lower():
        if ch.isascii() and ch.isalnum():
            out.append(ch)
            dash = False
        elif not dash and out:
            out.append("-")
            dash = True
    slug = "".join(out).strip("-")
    return slug[:80].strip("-") or "shop-" + secrets.token_hex(3)


def delete_photo(db: Session, photo: Photo) -> None:
    """Remove a photo and its files."""
    storage = get_storage()
    keys = {v["key"] for v in photo.variants} | {photo.storage_key, og_key(photo.storage_key)}
    db.delete(photo)
    db.commit()
    for k in keys:
        storage.delete(k)


def photo_is_public(photo: Photo | None) -> bool:
    return bool(photo and photo.status == "published" and photo.permission_recorded)


def history_entry_out(e, *, include_drafts: bool = False) -> s.HistoryEntryOut:
    photo = e.photo if (include_drafts or photo_is_public(e.photo)) else None
    return s.HistoryEntryOut(
        id=e.id, section=e.section, period_label=e.period_label, title_en=e.title_en, title_te=e.title_te,
        body_en=e.body_en, body_te=e.body_te, confidence=e.confidence,
        sources=[s.HistorySource(**src) for src in e.sources or []],
        photo=photo_out(photo) if photo else None,
    )


def price_out(p) -> s.MarketPriceOut:
    return s.MarketPriceOut(
        price_date=p.price_date, min_rupees=p.min_paise / 100, max_rupees=p.max_paise / 100,
        modal_rupees=p.modal_paise / 100 if p.modal_paise is not None else None, note=p.note, source=p.source,
    )


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    from math import asin, cos, radians, sin, sqrt

    dlat, dlng = radians(lat2 - lat1), radians(lng2 - lng1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlng / 2) ** 2
    return 2 * 6371 * asin(sqrt(a))


def town_km(place) -> float | None:
    if place.latitude is None or place.longitude is None:
        return None
    h = locations.here()
    return round(haversine_km(h.latitude, h.longitude, place.latitude, place.longitude), 1)


def maps_point(place) -> str:
    """Coordinates when known, otherwise a name Google Maps can look up."""
    if place.latitude is not None and place.longitude is not None:
        return f"{place.latitude:.5f},{place.longitude:.5f}"
    parts = [place.name_en, place.locality, (place.travel or {}).get("district"), "Andhra Pradesh"]
    return ", ".join(dict.fromkeys(p for p in parts if p))


def google_maps_route(points: list[str], origin: str | None = None) -> str | None:
    """Google Maps directions URL from the town through the given stops."""
    from urllib.parse import urlencode

    if not points:
        return None
    if origin is None:
        h = locations.here()
        origin = f"{h.name_en}, {h.state}"
    params = {"api": "1", "origin": origin, "destination": points[-1], "travelmode": "driving"}
    if len(points) > 1:
        params["waypoints"] = "|".join(points[:-1])
    return "https://www.google.com/maps/dir/?" + urlencode(params)


BUS_NEAR_KM = 25  # a bus that ends this close to a temple still gets you there (then an auto or a local bus)


def _bus_ends(db) -> list[tuple]:
    """This town's published bus routes with where they end, when that place is known: a town on the site,
    a nearby town with a location, or (for a route straight to a temple town) matched by name later."""
    from .models import BusRoute, Location, Town

    known: dict[str, tuple[float, float]] = {}
    for name, lat, lng in db.execute(select(Location.name_en, Location.latitude, Location.longitude)).all():
        if lat is not None and lng is not None:
            known[name.strip().lower()] = (lat, lng)
    for name, lat, lng in db.execute(select(Town.name_en, Town.latitude, Town.longitude).where(Town.latitude.is_not(None))).all():
        known.setdefault(name.strip().lower(), (lat, lng))
    rows = db.scalars(select(BusRoute).where(BusRoute.status == "published").order_by(BusRoute.destination)).all()
    return [(r, known.get(r.destination.strip().lower())) for r in rows]


def buses_to(place, ends: list[tuple]) -> list[s.TripBus]:
    """Routes that go to the stop's own town (named in the stop's name) or end within BUS_NEAR_KM of it."""
    name = f"{place.name_en} {place.slug.replace('-', ' ')}".lower()
    out = []
    for r, at in ends:
        dest = r.destination.strip().lower()
        if dest and dest in name:
            km = None
        elif at and place.latitude is not None and place.longitude is not None:
            km = round(haversine_km(at[0], at[1], place.latitude, place.longitude), 1)
            if km > BUS_NEAR_KM:
                continue
        else:
            continue
        out.append(s.TripBus(slug=r.slug, destination=r.destination, destination_te=r.destination_te, km_to_stop=km))
    return sorted(out, key=lambda b: b.km_to_stop or 0)[:2]


def trip_out(db, trip) -> s.TripOut:
    from . import city_days, trip_roads

    places = {p.slug: p for p in db.scalars(public_places_query().where(Place.slug.in_(trip.stops))).all()}
    centre = locations.here()
    legs, points = [], []
    prev: tuple[float, float] | None = (centre.latitude, centre.longitude)
    total, complete = 0.0, True
    ends = _bus_ends(db)
    for slug in trip.stops:
        p = places.get(slug)
        if p is None:
            continue  # unpublished stops are skipped
        points.append(maps_point(p))
        here = (p.latitude, p.longitude) if p.latitude is not None and p.longitude is not None else None
        # A leg's distance is shown only when both ends have a known location.
        km = round(haversine_km(prev[0], prev[1], here[0], here[1]), 1) if prev and here else None
        if km is None:
            complete = False
        else:
            total += km
        prev = here
        road = trip_roads.leg(legs[-1].place.slug if legs else centre.slug, p.slug)
        legs.append(s.TripLeg(place=place_card(p), km_from_previous=km, road_km=road, buses=buses_to(p, ends)))
    if prev and complete:
        total += haversine_km(prev[0], prev[1], centre.latitude, centre.longitude)
    out = s.TripOut(slug=trip.slug, title_en=trip_roads.name(trip.title_en, trip.days, "en"),
                    title_te=trip.title_te and trip_roads.name(trip.title_te, trip.days, "te"), summary_en=trip.summary_en,
                    summary_te=trip.summary_te, days=trip.days, notes_en=trip.notes_en, notes_te=trip.notes_te,
                    stops=legs, total_km=round(total) if legs and complete else None, maps_url=google_maps_route(points))
    trip_roads.add(out)
    city_days.add(out)
    return out
