"""Residents fill in their town: check places imported from OpenStreetMap, and report bus times.

Places: a draft that came from OpenStreetMap is shown on the Help check page. Three different phones
(from at least two connections) saying "yes, it's there" publish it, marked as confirmed by residents;
three saying "no" hide it for good. Editors' own drafts and paid listings never appear here.

Buses: a resident picks where the bus goes (a place the site knows) and the time. When three different
phones (two connections) report the same place and time (to 5 minutes) within 30 days, the departure is
added to the timetable with the note "Reported by residents". A route to a new place is created too.

Missing places: a resident adds a shop or service the site doesn't have (from a search that found nothing).
It becomes a draft on the Help check page, with the adder's own "yes"; the same three-phone agreement
publishes it. Hospitals, police, banks, government offices and the like stay with editors.

Only keyed hashes of the phone's random id and of the connection are kept.
"""

from __future__ import annotations

import re
from datetime import date, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from .. import locations, osm_import, villages
from .. import services as svc
from ..db import get_db
from ..auth import require_editor
from ..models import BusDeparture, Category, BusRoute, BusTimeTip, Location, PhoneTip, Place, PlaceCheck, PlaceConfirm, Town
from ..security import normalise_phone
from ..ratelimit import client_ip, limit
from ..security import lookup_hash

router = APIRouter(prefix="/api", tags=["residents"])
NEEDED = 3
WINDOW_DAYS = 30
RESIDENTS = "Reported by residents"
DEVICE = r"^[A-Za-z0-9_-]+$"


def _voter(device: str) -> str:
    # The same hash as "Still right?" so one phone counts once across both.
    return lookup_hash(f"confirm:{device}")


def _net(request: Request) -> str:
    return lookup_hash(f"confirm:{client_ip(request)}")


# ---------- places ----------

RESIDENT_SOURCE = "Added by a resident"


def _from_residents():
    return Place.source.like(f"{osm_import.SOURCE}%") | (Place.source == RESIDENT_SOURCE)


def _checkable():
    return select(Place).where(Place.status == "draft", _from_residents())


def _tally(db: Session, place_id: int) -> dict[str, tuple[int, int]]:
    rows = db.execute(select(PlaceCheck.answer, func.count(func.distinct(PlaceCheck.voter_hash)), func.count(func.distinct(PlaceCheck.ip_hash)))
                      .where(PlaceCheck.place_id == place_id).group_by(PlaceCheck.answer)).all()
    out = {"yes": (0, 0), "no": (0, 0)}
    out.update({a: (p, n) for a, p, n in rows})
    return out


def _decide(db: Session, place: Place, today: date) -> str | None:
    t = _tally(db, place.id)
    (yes, yes_nets), (no, no_nets) = t["yes"], t["no"]
    if yes >= NEEDED and yes_nets >= 2 and yes > no:
        place.status, place.verified_at = "published", today
        # The yes-voters also count as "Still right?" confirmations, so the page says "confirmed by residents".
        voters = db.execute(select(PlaceCheck.voter_hash, PlaceCheck.ip_hash).where(PlaceCheck.place_id == place.id, PlaceCheck.answer == "yes")).all()
        for v, ip in voters:
            db.execute(insert(PlaceConfirm).values(place_id=place.id, voter_hash=v, ip_hash=ip, day=today, location_id=place.location_id)
                       .on_conflict_do_update(constraint="uq_place_confirms_voter", set_={"day": today}))
        return "published"
    if no >= NEEDED and no_nets >= 2 and no > yes:
        place.status = "archived"  # stays in the database, so the weekly import never adds it again
        return "hidden"
    return None


def _card(p: Place, t: dict) -> dict:
    return {"id": p.id, "name_en": p.name_en, "name_te": p.name_te, "address": p.address, "locality": p.locality, "landmark": p.landmark,
            "category": {"slug": p.category.slug, "name_en": p.category.name_en, "name_te": p.category.name_te},
            "latitude": p.latitude, "longitude": p.longitude,
            "map_url": f"https://www.openstreetmap.org/?mlat={p.latitude}&mlon={p.longitude}#map=18/{p.latitude}/{p.longitude}"
            if p.latitude is not None and p.longitude is not None else None,
            "added_by_resident": p.source == RESIDENT_SOURCE, "yes": t["yes"][0], "no": t["no"][0]}


@router.get("/help-check")
def help_check(device: str = Query(min_length=8, max_length=64, pattern=DEVICE), db: Session = Depends(get_db)):
    """Up to five places this phone hasn't answered yet, the nearly-decided ones first."""
    voter = _voter(device)
    answered = select(PlaceCheck.place_id).where(PlaceCheck.voter_hash == voter)
    votes = (select(PlaceCheck.place_id, func.count().label("n")).group_by(PlaceCheck.place_id).subquery())
    rows = db.execute(_checkable().options(selectinload(Place.category)).add_columns(func.coalesce(votes.c.n, 0))
                      .outerjoin(votes, votes.c.place_id == Place.id).where(Place.id.not_in(answered))
                      .order_by(func.coalesce(votes.c.n, 0).desc(), Place.id).limit(5)).all()
    waiting = db.scalar(select(func.count()).select_from(_checkable().subquery())) or 0
    week = svc.local_today() - timedelta(days=7)
    published = db.scalar(select(func.count(func.distinct(PlaceConfirm.place_id))).join(Place, Place.id == PlaceConfirm.place_id)
                          .where(_from_residents(), Place.verified_at >= week,
                                 PlaceConfirm.day == Place.verified_at)) or 0
    return {"places": [_card(p, _tally(db, p.id)) for p, _n in rows], "waiting": waiting, "confirmed_this_week": published,
            "needed": NEEDED, "credit": "Map data © OpenStreetMap contributors (ODbL)"}


class CheckIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    answer: str = Field(pattern=r"^(yes|no)$")


@router.post("/help-check/{place_id}", dependencies=[Depends(limit("help-check", 60, 3600))])
def answer_check(place_id: int, data: CheckIn, request: Request, db: Session = Depends(get_db)):
    place = db.scalar(_checkable().where(Place.id == place_id))
    if not place:
        raise HTTPException(404, "This place has already been checked.")
    today = svc.local_today()
    _vote(db, place, request, data.device, data.answer)
    result = _decide(db, place, today)
    db.commit()
    return {"result": result, "slug": place.slug if result == "published" else None}


# ---------- places the site is missing ----------

# Like the phone fixes (below), without agriculture offices: those are government offices.
ADDABLE_SERVICES = {"band-dj", "beauty-mehendi", "caterers", "photographers", "purohits", "tent-houses", "petrol-bunks"}


def addable(cat: Category | None) -> bool:
    return cat is not None and (cat.group_key == "shops" or cat.slug in ADDABLE_SERVICES)


@router.get("/places/add/options")
def add_options(db: Session = Depends(get_db)):
    cats = db.scalars(select(Category).order_by((Category.group_key != "shops"), Category.sort_order, Category.name_en)).all()
    return {"categories": [{"slug": c.slug, "name_en": c.name_en, "name_te": c.name_te} for c in cats if addable(c)], "needed": NEEDED}


class AddPlaceIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    name: str = Field(min_length=3, max_length=120)
    category: str = Field(max_length=80)
    landmark: str | None = Field(default=None, max_length=200)  # "near the bus stand"
    phone: str | None = Field(default=None, max_length=20)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    town: str | None = Field(default=None, max_length=80)  # a village of this town (its slug)
    website: str | None = None  # a trap for bots: people never see this field


LINKISH = re.compile(r"https?:|www\.|\.(com|in|net|org)\b|@", re.I)


@router.post("/places/add", dependencies=[Depends(limit("add-place", 10, 24 * 3600))])
def add_place(data: AddPlaceIn, request: Request, db: Session = Depends(get_db)):
    if data.website:
        return {"result": "added", "slug": None}
    name = " ".join(data.name.split())
    landmark = " ".join((data.landmark or "").split()) or None
    if LINKISH.search(name) or (landmark and LINKISH.search(landmark)):
        raise HTTPException(422, "Please give the place's name and a landmark, without links.")
    cat = db.scalar(select(Category).where(Category.slug == data.category))
    if not addable(cat):
        raise HTTPException(422, "Residents can add shops and local services. For hospitals, offices and the like, use Report a problem.")
    phone = None
    if data.phone and data.phone.strip():
        digits = normalise_phone(data.phone)
        if len(digits) != 10 or digits[0] in "01":
            raise HTTPException(422, "Enter a 10-digit mobile number, or a landline with its STD code.")
        phone = _display(digits, data.phone)
    here = locations.here()
    village = db.scalar(select(Town).where(Town.slug == data.town, Town.kind != "area", Town.status == "published")) if data.town else None
    centre = (villages.spot(village) if village else None) or (here.latitude, here.longitude)
    if data.latitude is not None and data.longitude is not None and centre[0] is not None:
        # A location far from the town (or none) is dropped rather than shown on the wrong map.
        if abs(data.latitude - centre[0]) > 0.15 or abs(data.longitude - centre[1]) > 0.15:
            data.latitude = data.longitude = None
    key = osm_import._norm(name)
    for p in db.scalars(select(Place).where(Place.status.in_(("published", "draft")), *([Place.town_id == village.id] if village else []))).all():
        if osm_import._norm(p.name_en) == key and (p.category_id == cat.id or p.status == "published"):
            if p.status == "published":
                return {"result": "exists", "slug": p.slug}
            if p.source == RESIDENT_SOURCE or (p.source or "").startswith(osm_import.SOURCE):
                _vote(db, p, request, data.device, "yes")
                result = _decide(db, p, svc.local_today())
                db.commit()
                return {"result": result or "waiting", "slug": p.slug if result == "published" else None, "id": p.id}
            return {"result": "waiting", "slug": None, "id": p.id}  # an editor's draft: they'll publish it
    slug, i = svc.slugify(name) or "listing", 2
    base, taken = slug, set(db.scalars(select(Place.slug)).all())
    while slug in taken:
        slug, i = f"{base}-{i}", i + 1
    place = Place(slug=slug, name_en=name, category=cat, locality=village.name_en if village else here.name_en, town_id=village.id if village else None, landmark=landmark, phone=phone,
                  latitude=data.latitude if data.longitude is not None else None,
                  longitude=data.longitude if data.latitude is not None else None,
                  status="draft", source=RESIDENT_SOURCE)
    db.add(place)
    db.flush()
    _vote(db, place, request, data.device, "yes")  # the person adding it says it's there
    db.commit()
    return {"result": "waiting", "slug": None, "id": place.id}


def _vote(db: Session, place: Place, request: Request, device: str, answer: str) -> None:
    today = svc.local_today()
    db.execute(insert(PlaceCheck).values(place_id=place.id, answer=answer, voter_hash=_voter(device), ip_hash=_net(request),
                                         day=today, location_id=place.location_id)
               .on_conflict_do_update(constraint="uq_place_checks_voter", set_={"answer": answer, "day": today}))
    db.flush()


# ---------- bus times ----------

def _key(name: str) -> str:
    return " ".join(name.lower().split())


def tip_options(db: Session) -> dict[str, dict]:
    """Where a bus from here can be reported to: existing routes, the other towns on the site, nearby towns."""
    here = locations.here()
    out: dict[str, dict] = {}
    for r in db.scalars(select(BusRoute).where(BusRoute.status == "published")).all():
        out.setdefault(_key(r.destination), {"name_en": r.destination, "name_te": r.destination_te})
    for name, te, slug in db.execute(select(Location.name_en, Location.name_te, Location.slug)).all():
        if slug != here.slug:
            out.setdefault(_key(name), {"name_en": name, "name_te": te})
    for name, te in db.execute(select(Town.name_en, Town.name_te).where(Town.kind != "area", Town.status == "published")).all():
        out.setdefault(_key(name), {"name_en": name, "name_te": te})
    return out


@router.get("/buses/tips")
def bus_tip_options(db: Session = Depends(get_db)):
    opts = tip_options(db)
    return {"destinations": [{"key": k, **v} for k, v in sorted(opts.items(), key=lambda kv: kv[1]["name_en"])], "needed": NEEDED}


class TipIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    destination: str = Field(min_length=2, max_length=120)
    time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")


def _round5(hhmm: str) -> time:
    h, m = map(int, hhmm.split(":"))
    total = (h * 60 + int(5 * round(m / 5))) % (24 * 60)
    return time(total // 60, total % 60)


def _route_for(db: Session, key: str, opt: dict, today: date) -> BusRoute:
    route = db.scalar(select(BusRoute).where(func.lower(BusRoute.destination) == key, BusRoute.status == "published"))
    if route:
        return route
    here = locations.here()
    base = svc.slugify(f"{here.slug}-to-{opt['name_en']}") or "bus-route"
    slug, i = base, 2
    while db.scalar(select(BusRoute.id).where(BusRoute.slug == slug)):
        slug, i = f"{base}-{i}", i + 1
    route = BusRoute(slug=slug, origin=here.name_en, origin_te=here.name_te, destination=opt["name_en"], destination_te=opt["name_te"],
                     boarding_point="Not reported yet; ask at the bus stand", operator=RESIDENTS, status="published", last_checked=today)
    db.add(route)
    db.flush()
    return route


def _minutes(t: time) -> int:
    return t.hour * 60 + t.minute


def _near(departures, departs: time):
    """The bus already on the timetable that this time means (to 5 minutes)."""
    return next((d for d in departures if abs(_minutes(d.departs) - _minutes(departs)) <= 5), None)


def _tips_for(key: str, departs: time, today: date) -> tuple:
    return (BusTimeTip.destination_key == key, BusTimeTip.departs == departs, BusTimeTip.day >= today - timedelta(days=WINDOW_DAYS))


def _add_time(db: Session, key: str, opt: dict, departs: time, today: date) -> dict:
    """Put a time residents reported on the timetable, marked as theirs."""
    route = _route_for(db, key, opt, today)
    dep = _near(db.scalars(select(BusDeparture).where(BusDeparture.route_id == route.id)).all(), departs)
    new = dep is None
    if dep is None:
        dep = BusDeparture(route_id=route.id, departs=departs, bus_type="other", days=[], note=RESIDENTS)
        db.add(dep)
        db.flush()
    db.query(BusTimeTip).filter(*_tips_for(key, departs, today)).update({"added_departure_id": dep.id}, synchronize_session=False)
    return {"route": route.slug, "time": departs.strftime("%H:%M"), "new": new}


def waiting_tips(db: Session) -> list[dict]:
    """Bus times residents sent that too few phones have agreed on yet, without those already on the timetable."""
    today, opts = svc.local_today(), tip_options(db)
    rows = db.execute(select(BusTimeTip.destination_key, BusTimeTip.departs, func.count(func.distinct(BusTimeTip.voter_hash)), func.max(BusTimeTip.day))
                      .where(BusTimeTip.day >= today - timedelta(days=WINDOW_DAYS), BusTimeTip.added_departure_id.is_(None))
                      .group_by(BusTimeTip.destination_key, BusTimeTip.departs).order_by(BusTimeTip.destination_key, BusTimeTip.departs)).all()
    if not rows:
        return []
    timed: dict[str, list[BusDeparture]] = {}
    for d, name in db.execute(select(BusDeparture, BusRoute.destination).join(BusRoute, BusRoute.id == BusDeparture.route_id)
                              .where(BusRoute.status == "published")).all():
        timed.setdefault(_key(name), []).append(d)
    return [{"destination": k, "name_en": opts[k]["name_en"], "name_te": opts[k]["name_te"], "time": t.strftime("%H:%M"), "phones": n, "last": last}
            for k, t, n, last in rows if k in opts and _near(timed.get(k, ()), t) is None]


@router.get("/admin/bus-tips", dependencies=[Depends(require_editor)])
def read_waiting_tips(db: Session = Depends(get_db)):
    return {"needed": NEEDED, "days": WINDOW_DAYS, "items": waiting_tips(db)}


class TipDecision(BaseModel):
    destination: str = Field(min_length=2, max_length=120)
    time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    add: bool  # False: the time is wrong; forget the reports


@router.post("/admin/bus-tips", dependencies=[Depends(require_editor)])
def decide_tip(data: TipDecision, db: Session = Depends(get_db)):
    """An editor who checked a reported time adds it without waiting for more phones, or removes it."""
    key, today = _key(data.destination), svc.local_today()
    departs = time.fromisoformat(data.time)
    if not any(w["destination"] == key and w["time"] == data.time for w in waiting_tips(db)):
        raise HTTPException(404, "This report is no longer waiting.")
    added = None
    if data.add:
        added = _add_time(db, key, tip_options(db)[key], departs, today)
    else:
        db.query(BusTimeTip).filter(*_tips_for(key, departs, today), BusTimeTip.added_departure_id.is_(None)).delete(synchronize_session=False)
    db.commit()
    return {"added": added}


@router.post("/buses/tips", status_code=201, dependencies=[Depends(limit("bus-tip", 20, 3600))])
def add_bus_tip(data: TipIn, request: Request, db: Session = Depends(get_db)):
    opts = tip_options(db)
    key = _key(data.destination)
    if key not in opts:
        raise HTTPException(422, "Pick a place from the list.")
    departs, today = _round5(data.time), svc.local_today()
    db.execute(insert(BusTimeTip).values(destination_key=key, departs=departs, voter_hash=_voter(data.device), ip_hash=_net(request),
                                         day=today, location_id=locations.here().id)
               .on_conflict_do_update(constraint="uq_bus_time_tip", set_={"day": today}))
    db.flush()
    same = _tips_for(key, departs, today)
    phones, nets = db.execute(select(func.count(func.distinct(BusTimeTip.voter_hash)), func.count(func.distinct(BusTimeTip.ip_hash))).where(*same)).one()
    done = db.scalar(select(BusTimeTip.added_departure_id).where(BusTimeTip.destination_key == key, BusTimeTip.departs == departs,
                                                                 BusTimeTip.added_departure_id.is_not(None)).limit(1))
    added = None
    if done is None and phones >= NEEDED and nets >= 2:
        added = _add_time(db, key, opts[key], departs, today)
    db.commit()
    return {"reported": phones, "needed": max(0, NEEDED - phones), "added": added}


# ---------- shop phone numbers ----------

# Ordinary shops and services only. Hospitals, police, banks, government offices, gas agencies and the like
# stay with editors: a fake number there could cost someone money or a life.
PHONE_FIX_SERVICES = {"agri-services", "band-dj", "beauty-mehendi", "caterers", "photographers", "purohits", "tent-houses", "petrol-bunks"}
PHONE_WINDOW_DAYS = 60


def phone_fixable(place: Place) -> bool:
    cat = place.category
    return (place.status == "published" and place.owner_id is None and cat is not None
            and (cat.group_key == "shops" or cat.slug in PHONE_FIX_SERVICES))


def _display(digits: str, typed: str) -> str:
    """Landlines keep their 0 and STD code (08514 ... looks like a mobile number without it)."""
    raw = "".join(c for c in typed if c.isdigit())
    landline = raw.startswith("0") and len(raw) == 11
    return f"0{digits}" if landline or digits[0] not in "6789" else f"{digits[:5]} {digits[5:]}"


class PhoneIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    phone: str | None = Field(default=None, max_length=20)  # empty: "this number doesn't work"


@router.post("/places/{slug}/phone", dependencies=[Depends(limit("phone-tip", 10, 3600))])
def fix_phone(slug: str, data: PhoneIn, request: Request, db: Session = Depends(get_db)):
    place = db.scalar(svc.public_places_query().where(Place.slug == slug))
    if not place or not phone_fixable(place):
        raise HTTPException(404, "Residents can't change this listing's number; use Report a problem.")
    digits = None
    if data.phone and data.phone.strip():
        digits = normalise_phone(data.phone)
        if len(digits) != 10 or digits[0] in "01":
            raise HTTPException(422, "Enter a 10-digit mobile number, or a landline with its STD code.")
        if place.phone and normalise_phone(place.phone) == digits:
            raise HTTPException(422, "That's the number already shown.")
    today = svc.local_today()
    db.execute(insert(PhoneTip).values(place_id=place.id, phone=digits, voter_hash=_voter(data.device), ip_hash=_net(request),
                                       day=today, location_id=place.location_id)
               .on_conflict_do_update(constraint="uq_phone_tips_voter", set_={"phone": digits, "day": today, "applied_on": None}))
    db.flush()
    # Tips already used for a change are marked applied, so each change starts a fresh count.
    open_tips = (PhoneTip.place_id == place.id, PhoneTip.applied_on.is_(None), PhoneTip.day >= today - timedelta(days=PHONE_WINDOW_DAYS))
    same = (*open_tips, PhoneTip.phone.is_(None) if digits is None else PhoneTip.phone == digits)
    phones, nets = db.execute(select(func.count(func.distinct(PhoneTip.voter_hash)), func.count(func.distinct(PhoneTip.ip_hash))).where(*same)).one()
    changed = False
    if phones >= NEEDED and nets >= 2:
        previous = place.phone
        place.phone = _display(digits, data.phone or "") if digits else None
        place.verified_at = today
        db.query(PhoneTip).filter(*open_tips).update({"applied_on": today, "previous_phone": previous}, synchronize_session=False)
        changed = True
    db.commit()
    return {"changed": changed, "phone": place.phone, "needed": 0 if changed else max(0, NEEDED - phones)}


# ---------- what residents changed (for editors to look over, and undo if needed) ----------

@router.get("/admin/resident-changes", dependencies=[Depends(require_editor)])
def resident_changes(days: int = Query(default=30, ge=1, le=180), db: Session = Depends(get_db)):
    since = svc.local_today() - timedelta(days=days)
    out = []
    for p, previous, on in db.execute(select(Place, PhoneTip.previous_phone, PhoneTip.applied_on).join(PhoneTip, PhoneTip.place_id == Place.id)
                                      .where(PhoneTip.applied_on >= since).distinct(Place.id, PhoneTip.applied_on)
                                      .order_by(Place.id, PhoneTip.applied_on.desc())).all():
        out.append({"kind": "phone", "on": on, "slug": p.slug, "name": p.name_en, "before": previous, "after": p.phone})
    for p in db.scalars(select(Place).where(_from_residents(), Place.status.in_(("published", "archived")),
                                            Place.updated_at >= since)).all():
        if db.scalar(select(func.count()).select_from(PlaceCheck).where(PlaceCheck.place_id == p.id)):
            out.append({"kind": "published" if p.status == "published" else "hidden", "on": p.updated_at.date(), "slug": p.slug,
                        "name": p.name_en, "before": None, "after": None})
    for d, r in db.execute(select(BusDeparture, BusRoute).join(BusRoute, BusRoute.id == BusDeparture.route_id)
                           .where(BusDeparture.note == RESIDENTS)).all():
        on = db.scalar(select(func.max(BusTimeTip.day)).where(BusTimeTip.added_departure_id == d.id))
        if on and on >= since:
            out.append({"kind": "bus", "on": on, "slug": r.slug, "name": f"{r.origin} → {r.destination}", "before": None,
                        "after": d.departs.strftime("%H:%M")})
    from ..models import ShopPosition

    for pos in db.scalars(select(ShopPosition).where(ShopPosition.saved_on >= since)).all():
        out.append({"kind": "position", "on": pos.saved_on, "slug": pos.ref_id, "name": pos.ref_id, "before": None,
                    "after": f"{pos.lat:.5f}, {pos.lon:.5f} ({pos.source})"})
    from ..models import AreaPlace

    for ap in db.scalars(select(AreaPlace).where(AreaPlace.gone_on >= since)).all():
        out.append({"kind": "gone", "on": ap.gone_on, "slug": ap.ref_id, "name": ap.name,
                    "before": ap.locality, "after": ap.gone_by, "area": ap.area})
    from .. import commons_photos

    for ph in commons_photos.recent(db, since):
        if ph.place is not None:
            out.append({"kind": "photo", "on": ph.created_at.date(), "slug": ph.place.slug, "name": ph.place.name_en,
                        "before": None, "after": ph.credit, "photo_id": ph.id})
    return sorted(out, key=lambda x: str(x["on"]), reverse=True)
