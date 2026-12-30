"""Mana Ooru: the list of towns, the town this request is for, and (admins) adding and managing towns.

The web app reads /api/location once at start-up (with the X-Location header it will send on every call)
to show the town's name, and /api/locations for the town picker.
"""

from __future__ import annotations

import re
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import area_places, city_check, locations, logos, mandi, town_checklist
from .. import services as svc
from ..auth import require_admin, require_editor
from ..db import Here, get_db
from ..models import AdminUser, AreaName, BusRoute, Category, EssentialNumber, Location, MarketPrice, Payment, Place, SiteSetting

router = APIRouter(prefix="/api", tags=["towns"])


def _public(h: Here) -> dict:
    # name_te / district_te are in the town's own language (second_lang): Telugu, or Kannada for Bengaluru.
    # Centres are public town coordinates, used on the phone to suggest the nearest town.
    return {"slug": h.slug, "name_en": h.name_en, "name_te": h.name_te, "district": h.district,
            "district_te": h.district_te, "state": h.state, "kind": h.kind, "second_lang": h.second_lang,
            "latitude": h.latitude, "longitude": h.longitude, "logo_v": logos.version(h.slug, h.logo, h.name_en)}


@router.get("/locations")
def list_locations(response: Response):
    """Live towns, for the town picker. Draft towns (being prepared) are not listed."""
    response.headers["Cache-Control"] = "public, max-age=300"
    return [_public(h) for h in locations.published()]


@router.get("/location")
def this_location(response: Response):
    """The town of this request (the X-Location header, or the default town)."""
    response.headers["Cache-Control"] = "public, max-age=300"
    return details(locations.here())


def details(h: Here) -> dict:
    """What the app needs to know about its town. Also written into every page (pages.py)."""
    city = area_places.city_of(h.slug)
    return {**_public(h), "status": h.status, "is_default": h.slug == locations.DEFAULT_SLUG,
            "latitude": h.latitude, "longitude": h.longitude, "mandi_market": h.mandi_market,
            "city_list": city is not None,  # it has a list of all its places
            "centre": {k: city["anchor"][k] for k in ("lat", "lon")} if city else None,  # what that list is measured from
            "metro": h.slug in locations.METRO}


# ======================= admin: add and manage towns (phase 3) =======================

admin = [Depends(require_admin)]
_SLUG = re.compile(r"^[a-z][a-z0-9-]{1,39}$")


class LocationIn(BaseModel):
    name_en: str = Field(min_length=2, max_length=80)
    name_te: str = Field(min_length=1, max_length=80)
    district: str = Field(min_length=2, max_length=80)
    district_te: str | None = Field(default=None, max_length=80)
    state: str = Field(default="Andhra Pradesh", min_length=2, max_length=80)
    # Town centre, for the weather forecast and "km from town". India only.
    latitude: float = Field(ge=6, le=37.5)
    longitude: float = Field(ge=68, le=97.5)
    mandi_market: str = Field(min_length=2, max_length=80)
    mandi_district: str | None = Field(default=None, max_length=80)  # Agmarknet district, for automatic prices
    kind: str = Field(default="town", pattern="^(town|city)$")
    second_lang: str = Field(default="te", pattern="^(te|kn|hi)$")
    sort_order: int = Field(default=0, ge=0, le=1000)


class LocationNew(LocationIn):
    slug: str

    @field_validator("slug")
    @classmethod
    def _slug(cls, v: str) -> str:
        v = v.strip().lower()
        if not _SLUG.fullmatch(v):
            raise ValueError("Use 2-40 small letters, numbers and dashes, starting with a letter (e.g. adoni).")
        if v in locations.RESERVED:
            raise ValueError("That address is used by a page of the site. Choose another.")
        return v


def _admin_out(row: Location) -> dict:
    return {"slug": row.slug, "name_en": row.name_en, "name_te": row.name_te, "district": row.district,
            "district_te": row.district_te, "state": row.state, "latitude": row.latitude, "longitude": row.longitude,
            "mandi_market": row.mandi_market, "mandi_district": row.mandi_district, "kind": row.kind,
            "second_lang": row.second_lang, "status": row.status, "sort_order": row.sort_order,
            "is_default": row.slug == locations.DEFAULT_SLUG, "known_market": row.mandi_market in mandi.MARKETS,
            "address": locations.path("/", locations.get(row.slug)),
            "city_list": row.kind == "city" and area_places.city_of(row.slug) is not None, "logo": _logo(row)}


def _logo(row: Location) -> dict:
    motif, colour = logos.choice(row.slug, (row.logo["motif"], row.logo["colour"]) if row.logo else None)
    return {"motif": motif, "colour": colour, "custom": row.logo is not None,
            "v": logos.version(row.slug, (motif, colour) if row.logo else None, row.name_en)}


def _readiness(db: Session, row: Location) -> list[dict]:
    """What a town needs before people are told about it. Advice for the admin; publishing isn't blocked."""
    from .directory import facts

    town = locations.get(row.slug)
    with locations.using(town):
        # Shops and services only: places to visit (temples on the circuits, forts) are seeded from public sources.
        listing_query = select(func.count()).select_from(Place).join(Category, Place.category_id == Category.id).where(
            Place.status == "published", Category.group_key != "visit", Place.is_fictional.is_(False))
        if town.slug == "bengaluru":
            listing_query = listing_query.where(Category.group_key == "shops")
        today = svc.local_today()
        published = db.scalar(listing_query) or 0
        places = db.scalar(listing_query.where(Place.verified_at <= today)) or 0
        numbers = db.scalar(select(func.count(func.distinct(EssentialNumber.number))).where(
            EssentialNumber.status == "published", EssentialNumber.scope == "local", EssentialNumber.checked_on <= today)) or 0  # every town has the national ones
        routes = db.scalar(select(func.count()).select_from(BusRoute).where(BusRoute.status == "published")) or 0
        keys = {f["key"] for f in facts(db)}
        wa = db.get(SiteSetting, locations.key("whatsapp_links"))
        channel = bool(wa and (wa.value or {}).get("channel_url"))
    editors = db.scalar(select(func.count()).select_from(AdminUser)
                        .where(AdminUser.location_id == row.id, AdminUser.is_active.is_(True))) or 0
    week = svc.local_today() - timedelta(days=7)
    prices = db.scalar(select(func.count()).select_from(MarketPrice)
                       .where(MarketPrice.market == row.mandi_market, MarketPrice.price_date >= week)) or 0
    # "tab": the editor tab where the item is filled in (the admin screen links straight to it).
    tabs = {"editors": "Users", "numbers": "Numbers", "places": "Listings", "published_places": "Listings", "buses": "Bus routes", "pin": "Directory", "prices": "Prices", "channel": "WhatsApp"}
    check = lambda key, ok, en, te, have: {"key": key, "ok": ok, "label_en": en, "label_te": te, "have": have, "tab": tabs[key]}  # noqa: E731
    checks = [
        check("editors", editors >= 1, "At least one local editor", "కనీసం ఒక స్థానిక ఎడిటర్", editors),
        check("numbers", numbers >= 3, "Checked local phone numbers (3 or more)", "పరిశీలించిన స్థానిక ఫోన్ నంబర్లు (3 లేదా ఎక్కువ)", numbers),
        check("published_places", True, "Published shops and services", "ప్రచురించిన దుకాణాలు, సేవలు", published),
        check("places", places >= 10, "Checked shops and services (10 or more)", "పరిశీలించిన దుకాణాలు, సేవలు (10 లేదా ఎక్కువ)", places),
        check("buses", routes >= 1, "Bus routes from the town's bus station", "ఊరి బస్ స్టేషన్ నుండి బస్సు మార్గాలు", routes),
        check("pin", {"pin", "std"} <= keys, "PIN and STD codes, with a source", "పిన్, STD కోడ్‌లు (ఆధారంతో)", len({"pin", "std"} & keys)),
        check("prices", prices >= 1, "Market prices from the last week", "గత వారం మార్కెట్ ధరలు", prices),
        check("channel", channel, "The town's WhatsApp channel link", "ఊరి వాట్సాప్ ఛానల్ లింక్", int(channel)),
    ]

    if town.slug == "bengaluru":
        from ..models import Town
        from .metro import state
        with locations.using(town):
            areas = db.scalars(select(Town).where(Town.kind == "area", Town.status == "published")).all()
            mapped = sum(a.latitude is not None and a.longitude is not None for a in areas)
            checked = state(db)["on"]
        checks.extend([
            {"key": "areas", "ok": bool(areas) and mapped == len(areas), "label_en": "Mapped neighbourhoods",
             "label_te": "ನಕ್ಷೆಯಲ್ಲಿರುವ ಪ್ರದೇಶಗಳು", "have": mapped, "tab": "Towns"},
            {"key": "metro", "ok": checked, "label_en": "Metro network reviewed and enabled",
             "label_te": "ಮೆಟ್ರೋ ಜಾಲದ ಪರಿಶೀಲನೆ", "have": int(checked), "tab": "Metro"},
        ])
    with locations.using(town):
        more = town_checklist.lines(db, row)
    return [{**c, "group": town_checklist.GROUPS[c["key"]], "must": c["key"] in town_checklist.MUST} for c in checks] + more


def health(db: Session, town: Here) -> dict:
    """One town's last 7 days at a glance, for the owner: who comes back, and where editors should act."""
    from ..models import PushSubscription, SearchStat, VisitStat

    today = svc.local_today()
    week = today - timedelta(days=7)
    stale_before = today - timedelta(days=365)
    with locations.using(town):
        v, r = db.execute(select(func.coalesce(func.sum(VisitStat.visitors), 0), func.coalesce(func.sum(VisitStat.returning), 0))
                          .where(VisitStat.day > week)).one()
        drafts = db.scalar(select(func.count()).select_from(Place).where(Place.status == "draft")) or 0
        stale = db.scalar(select(func.count()).select_from(Place).where(
            Place.status == "published", (Place.verified_at.is_(None)) | (Place.verified_at < stale_before))) or 0
        phones = db.scalar(select(func.count()).select_from(PushSubscription)) or 0
        from .earnings import month_income
        from .growth import shares

        income = month_income(db)

        shared = shares(db, week + timedelta(days=1))
        missed = db.execute(select(SearchStat.query, func.sum(SearchStat.searches).label("n")).where(SearchStat.day > week)
                            .group_by(SearchStat.query).having(func.max(SearchStat.results) == 0)
                            .order_by(func.sum(SearchStat.searches).desc()).limit(5)).all()
    v, r = int(v), int(r)
    return {"visitors": v, "returning_pct": round(100 * r / v) if v else None, "alert_phones": phones,
            "drafts": drafts, "stale": stale, "income_month": income, "shares": sum(v for k, v in shared.items() if k not in ("channel", "instagram")), "channel_taps": shared.pop("channel", 0), "instagram_taps": shared.pop("instagram", 0), "shares_by_card": shared, "missed_searches": [{"query": q, "searches": int(n)} for q, n in missed]}


@router.get("/admin/locations", dependencies=admin)
def admin_locations(db: Session = Depends(get_db)):
    rows = db.scalars(select(Location).order_by(Location.sort_order, Location.name_en)).all()
    return [{**_admin_out(r), "readiness": _readiness(db, r), "health": health(db, locations.get(r.slug))} for r in rows]


@router.post("/admin/locations", status_code=201, dependencies=admin)
def add_location(data: LocationNew, db: Session = Depends(get_db)):
    """Add a town. It starts as a draft: reachable for editors at /<slug>/, hidden from visitors' town list
    and from search engines until published."""
    if db.scalar(select(Location.id).where(Location.slug == data.slug)):
        raise HTTPException(409, "A town with that address already exists.")
    row = Location(**data.model_dump(), status="draft")
    db.add(row)
    db.commit()
    locations.refresh(db)
    from ..temple_circuits import seed as seed_circuits
    from ..town_data import seed_emergency

    seed_emergency(db)  # 112, 108, 100 and 101 from its first minute
    db.commit()
    seed_circuits(db)  # a new town gets its nearby temple circuits straight away
    return {**_admin_out(row), "readiness": _readiness(db, row)}


def _row(db: Session, slug: str) -> Location:
    row = db.scalar(select(Location).where(Location.slug == slug))
    if not row:
        raise HTTPException(404, "Unknown town.")
    return row


@router.put("/admin/locations/{slug}", dependencies=admin)
def edit_location(slug: str, data: LocationIn, db: Session = Depends(get_db)):
    """Change a town's details. The address (slug) never changes, so links people shared keep working."""
    row = _row(db, slug)
    for k, v in data.model_dump().items():
        setattr(row, k, v)
    # A moved town centre needs a fresh forecast.
    cache = db.get(SiteSetting, f"weather_cache@{row.slug}")
    if cache is not None:
        db.delete(cache)
    db.commit()
    locations.refresh(db)
    return {**_admin_out(row), "readiness": _readiness(db, row)}


@router.post("/admin/locations/{slug}/status/{value}", dependencies=admin)
def set_location_status(slug: str, value: str, anyway: bool = False, db: Session = Depends(get_db)):
    """Publish a town or hide it. A city with a place list must pass its check first (``anyway`` after the admin said so)."""
    if value not in ("draft", "published"):
        raise HTTPException(422, "Unknown status.")
    row = _row(db, slug)
    if row.slug == locations.DEFAULT_SLUG and value != "published":
        raise HTTPException(409, f"{row.name_en} is the main town and is always live.")
    if value == "published" and row.status != "published" and not anyway:
        with locations.using(locations.get(slug)):
            found = city_check.check(db)
        if found and not found["ok"]:
            raise HTTPException(409, "The city check isn't finished: " + "; ".join(x["label"] for x in found["lines"] if not x["ok"]) + ".")
    row.status = value
    db.commit()
    locations.refresh(db)
    return {**_admin_out(row), "readiness": _readiness(db, row)}


@router.get("/admin/locations/{slug}/check", dependencies=admin)
def city_ready(slug: str, db: Session = Depends(get_db)):
    """Data, coverage, storage and language checks of a city with a place list (app.city_check)."""
    row = _row(db, slug)
    with locations.using(locations.get(row.slug)):
        found = city_check.check(db)
        if found:
            found["review"] = city_check.review_queue(db)
    if found is None:
        raise HTTPException(404, "This town has no city place list.")
    return found


class AreaNameIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    name_local: str = Field(min_length=1, max_length=120)


@router.get("/admin/area-names", dependencies=[Depends(require_editor)])
def area_names(db: Session = Depends(get_db)):
    """The city's area names in its own language, for a native speaker to check."""
    return city_check.names(db)


@router.put("/admin/area-names")
def save_area_name(data: AreaNameIn, user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    """The name is right as it is, or here is the right one. Shown on the site at once."""
    here = locations.here()
    if not any(x["name"] == data.name for x in (area_places.city_of(here.slug) or {}).get("localities", [])):
        raise HTTPException(404, "That area isn't in this city's list.")
    try:
        local = city_check.clean_name(data.name_local, here.second_lang)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    values = {"name_local": local, "checked_by_id": user.id, "checked_on": svc.local_today()}
    db.execute(insert(AreaName).values(name=data.name, location_id=here.id, **values)
               .on_conflict_do_update(constraint="uq_area_names_name", set_=values))
    db.commit()
    area_places.load_names(db)
    return {"name": data.name, "name_local": local, "checked_on": values["checked_on"].isoformat()}


@router.delete("/admin/area-names", dependencies=[Depends(require_editor)])
def undo_area_name(name: str = Query(max_length=200), db: Session = Depends(get_db)):
    """Back to the name from the map data, waiting for a check again."""
    row = db.scalar(select(AreaName).where(AreaName.name == name))
    if row is None:
        raise HTTPException(404, "Nobody has checked this name.")
    db.delete(row)
    db.commit()
    area_places.load_names(db)
    return {"name": name}


@router.get("/admin/locations/income", dependencies=admin)
def income_by_town(db: Session = Depends(get_db)):
    """Money received per town, this month and last month (each town's Income tab has the details)."""
    today = svc.local_today()
    this_month = today.replace(day=1)
    last_month = (this_month - timedelta(days=1)).replace(day=1)

    def totals(start, end) -> dict[int, int]:
        q = (select(Payment.location_id, func.sum(Payment.amount_rupees))
             .where(Payment.received_on >= start, Payment.received_on < end).group_by(Payment.location_id))
        return {k: int(v or 0) for k, v in db.execute(q.execution_options(all_locations=True)).all()}

    now, before = totals(this_month, today + timedelta(days=1)), totals(last_month, this_month)
    rows = db.scalars(select(Location).order_by(Location.sort_order, Location.name_en)).all()
    out = [{"slug": r.slug, "name_en": r.name_en, "name_te": r.name_te, "status": r.status,
            "this_month": now.get(r.id, 0), "last_month": before.get(r.id, 0)} for r in rows]
    return {"month": this_month.isoformat()[:7], "towns": out,
            "total_this_month": sum(t["this_month"] for t in out), "total_last_month": sum(t["last_month"] for t in out)}
