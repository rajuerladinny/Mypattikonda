"""Positions for the Kodigehalli local lists, from people standing at the place ("I'm at this shop").

The local lists (frontend/src/components/local*.ts) name places but most have no position, so distances
from a chosen apartment can't be worked out for them. Positions are never copied from Google: a person at
the shop taps "I'm here" and the phone's own GPS fix is sent.

* An editor's fix is saved at once, from the phone's GPS or from the GPS a photo of the shop board recorded
  (read on the editor's phone; the photo itself is never uploaded).
* A resident's fix counts when two different phones, on two different connections, put the place within
  AGREE metres of each other inside WINDOW_DAYS. The saved position is their average.
* Fixes worse than MAX_ACCURACY metres, or further than MAX_KM from Sowmya Sankalp, are refused.
* Apartments the map data files under another category are listed "check" (scripts/area_import.py --rescue):
  three phones from two connections answering "yes, an apartment, here" confirm one; an editor decides at once.
* A shop owner opens a one-time pin link an editor sent them (WhatsApp) at the shop; one tap saves its position.
Editors see every saved position under "What residents changed" and can remove one.
Only keyed hashes of the phone's random id and of the connection are kept. Residents' readings are stored rounded to
about 11 m and deleted once used, or after WINDOW_DAYS (app/retention.py).
"""

from __future__ import annotations

from typing import Literal

import math
import re
from datetime import timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import area_answers, area_places, locations, retention, shop_page
from .. import services as svc
from ..auth import require_editor, user_for
from ..db import get_db
from ..models import AdminUser, AreaPlace, AreaPlaceCheck, AreaPlaceGone, AreaRequest, PinLink, Place, ShopPosition, ShopPositionTip
from ..security import key_hash, new_key
from ..ratelimit import limit
from .autofill import DEVICE, NEEDED, _net, _voter

router = APIRouter(prefix="/api", tags=["positions"])
ANCHOR = (13.004874, 77.730565)  # Sowmya Sankalp, the Kodigehalli pilot's pin
CITY_REACH_M = 30000  # /api/nearby answers within this distance of the city centre (the import covers ~28 km to the corners)
TOWNS = {"bengaluru"}
MAX_KM = 6.0
MAX_ACCURACY = 50
AGREE = 40
WINDOW_DAYS = 30  # app/retention.py deletes readings older than this
TIP_DECIMALS = 4  # resident readings are stored rounded to about 11 m
REF = re.compile(r"^[A-Za-z0-9_-]{4,64}$")


def metres(a: tuple[float, float], b: tuple[float, float]) -> float:
    p = math.radians
    h = math.sin(p(b[0] - a[0]) / 2) ** 2 + math.cos(p(a[0])) * math.cos(p(b[0])) * math.sin(p(b[1] - a[1]) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def _town_ok() -> None:
    if locations.here().slug not in TOWNS:
        raise HTTPException(404, "Place positions are only collected for Kodigehalli.")


def _editor(request: Request, db: Session) -> AdminUser | None:
    auth = request.headers.get("authorization", "")
    if not auth.lower().startswith("bearer "):
        return None
    user = user_for(db, auth[7:].strip())
    if user is None or (user.location_id is not None and user.location_id != locations.here().id):
        return None
    return user


@router.get("/local-positions")
def positions(db: Session = Depends(get_db)) -> dict[str, list[float]]:
    if locations.here().slug not in TOWNS:
        return {}
    return {p.ref_id: [round(p.lat, 5), round(p.lon, 5)] for p in db.scalars(select(ShopPosition)).all()}


@router.get("/area-places")
def area_positions(area: str = "kodigehalli", db: Session = Depends(get_db)) -> dict:
    """Best known position of every placed spot in an area list, with where it came from and its accuracy in metres.
    The site bundles the list itself (data/places/<area>.json); this adds saved positions without a redeploy."""
    if locations.here().slug not in TOWNS:
        return {"area": area, "positions": {}}
    places = area_places.resolved(db, area)
    confirmed = db.scalars(select(AreaPlace.ref_id).where(AreaPlace.area == area, AreaPlace.active.is_(True),
                                                          AreaPlace.check.is_(True), AreaPlace.decided == "confirmed")).all()
    # Apartments residents added on the site aren't in the bundled file, so confirmed ones come with their details.
    added = [{"id": r.ref_id, "name": r.name, "category": r.category, "type": r.type, "list": r.list, "area": r.locality,
              "band": r.band, "lat": r.lat, "lon": r.lon, "pos": "residents", "acc": r.pos_accuracy}
             for r in db.scalars(select(AreaPlace).where(AreaPlace.area == area, AreaPlace.active.is_(True),
                                                         AreaPlace.ref_id.startswith(area_places.ADDED),
                                                         AreaPlace.decided == "confirmed").order_by(AreaPlace.band, AreaPlace.name))]
    gone = db.scalars(select(AreaPlace.ref_id).where(AreaPlace.area == area, AreaPlace.gone_on.is_not(None))).all()
    return {"area": area, "positions": {p["id"]: [p["lat"], p["lon"], p["pos"], p["acc"]] for p in places if p["pos"]},
            "confirmed": sorted(confirmed), "added": added, "gone": sorted(gone)}


# ---------- any point in the city ----------
# The whole-city list (data/places/city, scripts/city_import.py) plus the area lists, around wherever the person is:
# their phone's position or a locality they chose. Positions only; distances are straight-line.

@router.get("/nearby", dependencies=[Depends(limit("nearby", 120, 60))])
def nearby_places(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180),
                  radius: int = Query(default=2000, ge=100, le=area_places.TOWN_MAX_M),
                  category: str | None = Query(default=None, max_length=600, pattern=r"^[a-z-]+(,[a-z-]+)*$"),
                  limit_: int = Query(default=300, ge=1, le=1000, alias="limit"), db: Session = Depends(get_db)) -> dict:
    """Places within ``radius`` metres of a point, nearest first, with the distance from that point.
    ``category`` may list several, comma-separated."""
    if not _city_covers(lat, lon):
        return {"places": [], "covered": False}
    cats, radius = category.split(",") if category else None, area_places.reach(radius)
    return {"places": area_places.nearby(db, lat, lon, radius, cats, limit_), "covered": True, "radius": radius,
            "credit": CITY_CREDIT}


@router.get("/nearby/summary", dependencies=[Depends(limit("nearby", 120, 60))])
def nearby_summary(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180),
                   radius: int = Query(default=2000, ge=100, le=area_places.TOWN_MAX_M), db: Session = Depends(get_db)) -> dict:
    """Per category: how many places are within ``radius`` metres of a point, and the nearest one."""
    if not _city_covers(lat, lon):
        return {"counts": {}, "nearest": {}, "total": 0, "covered": False}
    radius = area_places.reach(radius)
    return {**area_places.nearby_summary(db, lat, lon, radius), "covered": True, "radius": radius, "credit": CITY_CREDIT}


@router.get("/nearby/close", dependencies=[Depends(limit("nearby", 120, 60))])
def close_places(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180), db: Session = Depends(get_db)) -> dict:
    """A hospital, medical shop, bank and the bus station near a point, by name (a town's home page)."""
    places = area_places.close_by(db, lat, lon, area_places.reach(area_places.TOWN_MAX_M)) if _city_covers(lat, lon) else []
    return {"places": places, "credit": CITY_CREDIT}


@router.get("/nearby/shops", dependencies=[Depends(limit("nearby", 120, 60))])
def shops_near(lat: float | None = Query(default=None, ge=-90, le=90), lon: float | None = Query(default=None, ge=-180, le=180),
               db: Session = Depends(get_db)) -> dict:
    """The top of a town's Shops page: kinds with their number and the nearest few, from a point or the town's centre."""
    if lat is not None and lon is not None and not _city_covers(lat, lon):
        lat = lon = None
    return {**shop_page.data(db, lat, lon), "credit": CITY_CREDIT}


CITY_CREDIT = "Overture Maps Places (CDLA-Permissive-2.0); © OpenStreetMap contributors (ODbL)"


def _city_covers(lat: float, lon: float) -> bool:
    city = area_places.city_of(locations.here().slug)
    if city is None:
        return False
    c = city["anchor"]
    return area_places._metres(lat, lon, c["lat"], c["lon"]) <= CITY_REACH_M


@router.get("/localities")
def city_localities(db: Session = Depends(get_db)) -> dict:
    """The city's neighbourhoods, suburbs and villages (name, name in the city's language, centre), for "choose your
    area", and the well-known ones to offer first."""
    city = area_places.city_of(locations.here().slug)
    return {"popular": area_places.popular_areas(db, city["town"]) if city else [],
            "localities": city["localities"] if city else [], "anchor": city["anchor"] if city else None}


@router.get("/near")
def near_areas(db: Session = Depends(get_db)) -> dict:
    """Every area page, A to Z (the "All areas" page)."""
    groups = area_places.near_index(db)
    have = {a["name"].casefold() for _, areas in groups for a in areas}
    return {"groups": [{"letter": k, "areas": v} for k, v in groups],
            "popular": [n for n in area_places.popular_areas(db, locations.here().slug) if n.casefold() in have] if groups else []}


@router.get("/near-top")
def near_top_areas(db: Session = Depends(get_db)) -> dict:
    """The best-known areas with a page, for the home page."""
    return {"areas": area_places.near_top(db)}


@router.get("/near-kinds/{category}")
def near_kind(category: str, db: Session = Depends(get_db)) -> dict:
    """The best-known areas with a page for one kind of place ("Hospitals by area"); the first few with their exact number."""
    if category not in area_places.NEAR_CATEGORIES:
        raise HTTPException(404, "No area pages for this kind of place.")
    areas = area_places.near_top(db, 24, category)
    for a in areas[:6]:
        if page := area_places.near_page(db, a["slug"]):
            a["count"] = area_places.near_detail(db, page)["summary"]["counts"].get(category, 0)
    return {"areas": areas, "radius": area_places.NEAR_RADIUS_M}


@router.get("/near-place/{slug}")
def near_place(slug: str, db: Session = Depends(get_db)) -> dict:
    """The area pages closest to a place to visit, a shop or an office; none when it isn't on the map or is far from them."""
    place = db.scalar(svc.public_places_query().where(Place.slug == slug))
    if place is None or place.is_fictional or place.latitude is None or place.longitude is None:
        return {"areas": [], "temple": False}
    return {"areas": area_places.near_point(db, place.latitude, place.longitude), "temple": place.category.slug == "temples"}


@router.get("/near/{slug}")
def near_area(slug: str, db: Session = Depends(get_db)) -> dict:
    """An area page (B3): the neighbourhood, how many places of each everyday category are around it, nearby areas."""
    ok = re.fullmatch(r"[a-z0-9-]{1,80}", slug)
    page = area_places.near_page(db, area_places.near_alias(db, slug) or slug) if ok else None
    if page is None:
        raise HTTPException(404, "No page for this area.")
    detail = area_places.near_detail(db, page)
    exact = detail["summary"]["counts"]
    return {**page, "counts": {c: exact.get(c, 0) for c in page["counts"]}, "radius": area_places.NEAR_RADIUS_M,
            "answers": [{k: p[k] for k in ("category", "name", "area", "dist")} for p in detail["answers"]],
            "travel": area_answers.travel(page["lat"], page["lon"]),
            "neighbours": [{"slug": p["slug"], "name": p["name"], "name_local": p["name_local"], "lat": p["lat"], "lon": p["lon"],
                            "kinds": list(p["counts"]),
                            "dist": int(area_places._metres(page["lat"], page["lon"], p["lat"], p["lon"]))}
                           for p in area_places.near_neighbours(db, page)]}


@router.get("/near/{slug}/{category}")
def near_kind_list(slug: str, category: str, db: Session = Depends(get_db)) -> dict:
    """One kind of place around an area ("Hospitals near X"): the closest one, the first of each group and a small map."""
    ok = re.fullmatch(r"[a-z0-9-]{1,80}", slug)
    page = area_places.near_page(db, area_places.near_alias(db, slug) or slug) if ok else None
    if page is None or category not in page["counts"]:
        raise HTTPException(404, "No page for this area.")
    found = area_places.near_category(db, page, category)
    return {**{k: v for k, v in found.items() if k not in ("list", "sure")}, "radius": area_places.NEAR_RADIUS_M, "credit": CITY_CREDIT}


# ---------- apartments waiting for a check ----------
# The map data files many apartment blocks as a "historic site" or a "real estate" business; scripts/area_import.py
# --rescue finds them by name and marks them "check". Residents answer "is this an apartment, here?": three phones
# from two connections agreeing confirm it (it joins the lists and My apartment) or hide it. An editor decides at once.

def _waiting(area: str):
    return select(AreaPlace).where(AreaPlace.area == area, AreaPlace.active.is_(True), AreaPlace.check.is_(True),
                                   AreaPlace.decided.is_(None))


def _check_tally(db: Session, place_id: int) -> dict[str, tuple[int, int]]:
    rows = db.execute(select(AreaPlaceCheck.answer, func.count(func.distinct(AreaPlaceCheck.voter_hash)),
                             func.count(func.distinct(AreaPlaceCheck.ip_hash)))
                      .where(AreaPlaceCheck.area_place_id == place_id).group_by(AreaPlaceCheck.answer)).all()
    out = {"yes": (0, 0), "no": (0, 0)}
    out.update({a: (n, nets) for a, n, nets in rows})
    return out


@router.get("/area-checks")
def area_checks(device: str = Query(min_length=8, max_length=64, pattern=DEVICE), area: str = "kodigehalli",
                db: Session = Depends(get_db)) -> dict:
    """Apartments waiting for a check that this phone hasn't answered, nearest to the area's anchor first."""
    if locations.here().slug not in TOWNS:
        return {"area": area, "places": [], "waiting": 0, "needed": NEEDED}
    answered = select(AreaPlaceCheck.area_place_id).where(AreaPlaceCheck.voter_hash == _voter(device))
    rows = db.scalars(_waiting(area).where(AreaPlace.id.not_in(answered)).order_by(AreaPlace.band, AreaPlace.name)).all()
    waiting = db.scalar(select(func.count()).select_from(_waiting(area).subquery())) or 0
    out = []
    for r in rows:
        t = _check_tally(db, r.id)
        out.append({"id": r.ref_id, "name": r.name, "locality": r.locality, "band": r.band, "lat": r.lat, "lon": r.lon,
                    "map_url": f"https://www.openstreetmap.org/?mlat={r.lat}&mlon={r.lon}#map=19/{r.lat}/{r.lon}"
                    if r.lat is not None and r.lon is not None else None,
                    "yes": t["yes"][0], "no": t["no"][0], "added": r.ref_id.startswith(area_places.ADDED), "category": r.category})
    return {"area": area, "places": out, "waiting": waiting, "needed": NEEDED,
            "credit": "Overture Maps Places (CDLA-Permissive-2.0); map © OpenStreetMap contributors"}


class AreaCheckIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    answer: Literal["yes", "no"]
    area: str = Field(default="kodigehalli", max_length=64)


@router.post("/area-checks/{ref_id}", dependencies=[Depends(limit("area-check", 60, 3600))])
def answer_area_check(ref_id: str, data: AreaCheckIn, request: Request, db: Session = Depends(get_db)) -> dict:
    _town_ok()
    place = db.scalars(_waiting(data.area).where(AreaPlace.ref_id == ref_id).limit(1)).first()
    if place is None:
        raise HTTPException(404, "This apartment has already been checked.")
    today = svc.local_today()
    editor = _editor(request, db)
    if editor is not None:  # an editor decides at once
        place.decided, place.decided_on = ("confirmed" if data.answer == "yes" else "hidden"), today
        db.commit()
        return {"result": place.decided, "by": "editor"}
    db.execute(insert(AreaPlaceCheck).values(area_place_id=place.id, answer=data.answer, voter_hash=_voter(data.device),
                                             ip_hash=_net(request), day=today, location_id=place.location_id)
               .on_conflict_do_update(constraint="uq_area_place_checks_voter", set_={"answer": data.answer, "day": today}))
    db.flush()
    t = _check_tally(db, place.id)
    (yes, yes_nets), (no, no_nets) = t["yes"], t["no"]
    result = None
    if yes >= NEEDED and yes_nets >= 2 and yes > no:
        result = "confirmed"
    elif no >= NEEDED and no_nets >= 2 and no > yes:
        result = "hidden"
    if result:
        place.decided, place.decided_on = result, today
    db.commit()
    return {"result": result, "yes": yes, "no": no, "needed": NEEDED}


# ---------- "Not here / closed" ----------
# Any card in a Kodigehalli list can be reported closed for good, or not at the spot shown. Three phones from at
# least two connections hide it (kept, not deleted); an editor hides at once and can restore it under
# "Changed without an editor". A phone can take its report back.

def _listed(db: Session, area: str, ref_id: str) -> AreaPlace:
    place = db.scalars(select(AreaPlace).where(AreaPlace.area == area, AreaPlace.ref_id == ref_id,
                                               AreaPlace.active.is_(True)).limit(1)).first()
    if place is None:
        raise HTTPException(404, "This place isn't on the list.")
    return place


def _gone_tally(db: Session, place_id: int) -> tuple[int, int]:
    n, nets = db.execute(select(func.count(func.distinct(AreaPlaceGone.voter_hash)), func.count(func.distinct(AreaPlaceGone.ip_hash)))
                         .where(AreaPlaceGone.area_place_id == place_id)).one()
    return n or 0, nets or 0


class AreaGoneIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    reason: Literal["closed", "moved"]
    area: str = Field(default="kodigehalli", max_length=64)


@router.post("/area-gone/{ref_id}", dependencies=[Depends(limit("area-gone", 30, 3600))])
def report_gone(ref_id: str, data: AreaGoneIn, request: Request, db: Session = Depends(get_db)) -> dict:
    _town_ok()
    place = _listed(db, data.area, ref_id)
    today = svc.local_today()
    if place.gone_on is not None:
        return {"hidden": True, "reports": NEEDED, "needed": NEEDED}
    if _editor(request, db) is not None:  # an editor hides at once
        place.gone_on, place.gone_by = today, "editor"
        db.commit()
        return {"hidden": True, "by": "editor", "reports": NEEDED, "needed": NEEDED}
    db.execute(insert(AreaPlaceGone).values(area_place_id=place.id, reason=data.reason, voter_hash=_voter(data.device),
                                            ip_hash=_net(request), day=today, location_id=place.location_id)
               .on_conflict_do_update(constraint="uq_area_place_gone_voter", set_={"reason": data.reason, "day": today}))
    db.flush()
    n, nets = _gone_tally(db, place.id)
    hidden = n >= NEEDED and nets >= 2
    if hidden:
        place.gone_on, place.gone_by = today, "residents"
    db.commit()
    return {"hidden": hidden, "reports": n, "needed": NEEDED}


@router.delete("/area-gone/{ref_id}", dependencies=[Depends(limit("area-gone", 30, 3600))])
def withdraw_gone(ref_id: str, device: str = Query(min_length=8, max_length=64, pattern=DEVICE), area: str = "kodigehalli",
                  db: Session = Depends(get_db)) -> dict:
    """A phone takes back its own report (only while the place is still shown)."""
    _town_ok()
    place = _listed(db, area, ref_id)
    if place.gone_on is None:
        db.execute(AreaPlaceGone.__table__.delete().where(AreaPlaceGone.area_place_id == place.id,
                                                          AreaPlaceGone.voter_hash == _voter(device)))
        db.commit()
    return {"hidden": place.gone_on is not None, "reports": _gone_tally(db, place.id)[0], "needed": NEEDED}


@router.post("/admin/area-gone/{ref_id}/restore", dependencies=[Depends(require_editor)])
def restore_gone(ref_id: str, area: str = "kodigehalli", db: Session = Depends(get_db)) -> dict:
    place = _listed(db, area, ref_id)
    place.gone_on = place.gone_by = None
    db.execute(AreaPlaceGone.__table__.delete().where(AreaPlaceGone.area_place_id == place.id))
    db.commit()
    return {"restored": ref_id}


# ---------- "Can't find your apartment? Add it." ----------

ADD_MAX_M = 5000  # the area lists reach 5 km from the anchor
ADD_MAX_ACCURACY = 150  # metres: a phone that can't do better than this isn't standing at the apartment
ADD_MAX_WAITING = 3  # apartments one phone has added that are still waiting
_FILLER = re.compile(r"\b(the|apartments?|apts?|flats?|residency|residences?|enclave|homes?|block|phase|tower|towers)\b")
_LINKY = re.compile(r"https?:|www\.|\.com\b|@|\d{6,}")


def _key(name: str) -> str:
    """A name reduced for spotting the same apartment written another way ("Sri Sai Residency" ~ "sri sai")."""
    k = _FILLER.sub(" ", name.lower())
    return re.sub(r"[\W_]+", "", k)  # keeps Kannada and Telugu letters


def _metres(a: tuple[float, float], b: tuple[float, float]) -> float:
    r = math.pi / 180
    h = (math.sin((b[0] - a[0]) * r / 2) ** 2
         + math.cos(a[0] * r) * math.cos(b[0] * r) * math.sin((b[1] - a[1]) * r / 2) ** 2)
    return 2 * 6371000 * math.asin(math.sqrt(h))


def _band(m: float) -> int:  # scripts/area_import.band: within 100 m, then 250 m steps
    return 100 if m <= 100 else int(math.ceil(m / 250) * 250)


class AreaAddIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    area: str = Field(default="kodigehalli", max_length=64)
    name: str = Field(min_length=3, max_length=80)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    accuracy: float = Field(ge=0, le=10000)


# Shops residents (or owners) can add: the everyday categories of the area's shop list, each with its usual type.
SHOP_TYPES = {"kirana": "grocery", "bakeries": "bakery", "fruit-veg-flowers": "produce", "pharmacies": "pharmacy",
              "restaurants": "restaurant", "cafes-juice": "cafe", "salons": "salon", "auto-repair": "mechanic",
              "stationery-gifts": "gift", "gyms-yoga": "gym", "home-hardware": "hardware",
              "repairs-services": "repair"}
# Tailors, laundry & repairs hold several kinds of shop: the name tells which, or it stays a plain "repair".
REPAIR_TYPES = [(re.compile(r"mobile|phone|cell|smart ?phone|screen", re.I), "mobile"),
                (re.compile(r"laundr|iron|press\b|dry ?clean|wash", re.I), "laundry"),
                (re.compile(r"\bkeys?\b|cobbler|shoe|chappal|footwear repair", re.I), "keys"),
                (re.compile(r"electric", re.I), "electrician"), (re.compile(r"plumb", re.I), "plumber"),
                (re.compile(r"tailor|stitch|alteration|boutique|blouse", re.I), "tailor")]


def shop_type(category: str, name: str) -> str:
    if category == "repairs-services":
        return next((t for rx, t in REPAIR_TYPES if rx.search(name)), "repair")
    return SHOP_TYPES[category]
SAME_SHOP_M = 300  # the same name further apart than this is another branch
_SHOP_FILLER = re.compile(r"\b(the|shop|shops|store|stores|mart|centre|center|enterprises?|traders?|and|n)\b")


def _shop_key(name: str) -> str:
    return re.sub(r"[\W_]+", "", _SHOP_FILLER.sub(" ", name.lower()))


class AreaShopIn(AreaAddIn):
    category: str = Field(max_length=40)


@router.post("/area-apartments", dependencies=[Depends(limit("area-add", 10, 86400))])
def add_apartment(data: AreaAddIn, request: Request, db: Session = Depends(get_db)) -> dict:
    """A resident standing at (or near) an apartment the lists miss adds it. Their answer counts as the first "yes";
    it joins the lists when residents agree like any other apartment waiting for a check (an editor's adds at once).
    Only the apartment's position is kept (rounded to about 11 m), never who added it."""
    return _add(data, request, db, category="apartments", type_="apartment", list_="places", noun="apartment")


@router.post("/area-shops", dependencies=[Depends(limit("area-add", 10, 86400))])
def add_shop(data: AreaShopIn, request: Request, db: Session = Depends(get_db)) -> dict:
    """The same for a shop the lists miss, added by a resident or its owner standing at it. A shop with the same name
    more than 300 m away is another branch."""
    if data.category not in SHOP_TYPES:
        raise HTTPException(422, "Pick what kind of shop it is.")
    return _add(data, request, db, category=data.category, type_=shop_type(data.category, data.name), list_="retail", noun="shop")


def _add(data: AreaAddIn, request: Request, db: Session, *, category: str, type_: str, list_: str, noun: str) -> dict:
    _town_ok()
    town = locations.here()
    file = area_places.files().get(data.area)
    if file is None or file.get("town") != town.slug:
        raise HTTPException(404, "No list for this area.")
    name = re.sub(r"\s+", " ", data.name).strip()
    if len(name) < 3 or _LINKY.search(name) or not re.search(r"[^\W\d_]", name):
        raise HTTPException(422, f"Please type just the {noun}'s name.")
    keyer = _key if noun == "apartment" else _shop_key
    key = keyer(name)
    if len(key) < 3:
        raise HTTPException(422, f"Please type the {noun}'s own name, not only \"{noun}\".")
    if data.accuracy > ADD_MAX_ACCURACY:
        raise HTTPException(422, "Your phone's location is too rough. Step outside or turn on GPS, then try again.")
    anchor = (file["anchor"]["lat"], file["anchor"]["lon"])
    metres = _metres(anchor, (data.lat, data.lon))
    if metres > ADD_MAX_M:
        raise HTTPException(422, f"That's more than {ADD_MAX_M // 1000} km from {file['anchor']['name']}, outside this list.")
    band = _band(metres)

    def same_place(r: AreaPlace) -> bool:
        if keyer(r.name) != key:
            return False
        if noun == "apartment":
            return True
        if r.lat is not None and r.lon is not None:  # a chain's other branch is not the same shop
            return _metres((r.lat, r.lon), (data.lat, data.lon)) <= SAME_SHOP_M
        return abs(r.band - band) <= 500

    editor = _editor(request, db)
    voter = _voter(data.device)
    same = next((r for r in db.scalars(select(AreaPlace).where(AreaPlace.area == data.area, AreaPlace.active.is_(True),
                                                               AreaPlace.category == category)) if same_place(r)), None)
    if same is not None and area_places.shown(same):
        return {"result": "listed", "id": same.ref_id, "name": same.name}
    if same is not None and same.decided == "hidden" and editor is None:
        raise HTTPException(409, f"Residents said \"{same.name}\" isn't here. An editor can still add it.")
    if same is None and editor is None:
        mine = db.scalar(select(func.count()).select_from(AreaPlaceCheck).join(AreaPlace, AreaPlace.id == AreaPlaceCheck.area_place_id)
                         .where(AreaPlaceCheck.voter_hash == voter, AreaPlace.decided.is_(None),
                                AreaPlace.ref_id.startswith(area_places.ADDED))) or 0
        if mine >= ADD_MAX_WAITING:
            raise HTTPException(429, "You've added a few places that are still waiting. Ask neighbours to confirm them first.")

    today = svc.local_today()
    place = same
    if place is None:
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:40] or noun
        place = AreaPlace(ref_id=f"{area_places.ADDED}{slug}-{key_hash(f'{category}:{key}:{band}')[:6]}", area=data.area,
                          list=list_, name=name, category=category, type=type_, locality="", band=band,
                          lat=round(data.lat, TIP_DECIMALS), lon=round(data.lon, TIP_DECIMALS), pos_source="residents",
                          pos_accuracy=max(30, round(data.accuracy)), active=True, check=True, location_id=town.id)
        db.add(place)
        db.flush()
    if editor is not None:
        place.decided, place.decided_on = "confirmed", today
        db.commit()
        return {"result": "confirmed", "id": place.ref_id, "name": place.name, "by": "editor"}
    db.execute(insert(AreaPlaceCheck).values(area_place_id=place.id, answer="yes", voter_hash=voter, ip_hash=_net(request),
                                             day=today, location_id=place.location_id)
               .on_conflict_do_update(constraint="uq_area_place_checks_voter", set_={"answer": "yes", "day": today}))
    db.flush()
    t = _check_tally(db, place.id)
    (yes, yes_nets), (no, _) = t["yes"], t["no"]
    if yes >= NEEDED and yes_nets >= 2 and yes > no:
        place.decided, place.decided_on = "confirmed", today
    db.commit()
    return {"result": place.decided or "waiting", "id": place.ref_id, "name": place.name, "yes": yes, "needed": NEEDED,
            "existing": same is not None}


@router.get("/admin/area-places/coverage", dependencies=[Depends(require_editor)])
def area_coverage(area: str = "kodigehalli", db: Session = Depends(get_db)) -> dict:
    """Per category: places with an exact position, a rough estimate or none; then the ones to visit, nearest first."""
    _town_ok()
    places = area_places.resolved(db, area)
    if not places:
        raise HTTPException(404, "No reference list for this area.")
    waiting = db.scalar(select(func.count()).select_from(_waiting(area).subquery())) or 0
    return {"area": area, **area_places.coverage(places), "waiting": waiting}


@router.get("/area-coverage")
def public_coverage(area: str = "kodigehalli", db: Session = Depends(get_db)) -> dict:
    """How complete each category of an area list is, for everyone: places with an exact position (within 50 m), a
    rough one, none yet, and how many wait for residents to check them. Counts only; the site shows them so nobody
    mistakes the list for complete."""
    if locations.here().slug not in TOWNS:
        return {"area": area, "categories": {}}
    places = area_places.resolved(db, area)
    if not places:
        raise HTTPException(404, "No reference list for this area.")
    cats = area_places.coverage(places)["categories"]
    waiting: dict[str, int] = {}
    for category, n in db.execute(select(AreaPlace.category, func.count()).where(
            AreaPlace.area == area, AreaPlace.active.is_(True), AreaPlace.check.is_(True), AreaPlace.decided.is_(None))
            .group_by(AreaPlace.category)).all():
        waiting[category] = n
    since = svc.local_today() - timedelta(days=30)
    added = dict(db.execute(select(AreaPlace.category, func.count()).where(
        AreaPlace.area == area, AreaPlace.active.is_(True), AreaPlace.decided == "confirmed", AreaPlace.decided_on >= since)
        .group_by(AreaPlace.category)).all())
    # Places residents added themselves ("Shop missing? Add it"), waiting or confirmed: the lists credit neighbours.
    by_residents = dict(db.execute(select(AreaPlace.category, func.count()).where(
        AreaPlace.area == area, AreaPlace.active.is_(True), AreaPlace.ref_id.startswith(area_places.ADDED),
        or_(AreaPlace.decided.is_(None), AreaPlace.decided == "confirmed")).group_by(AreaPlace.category)).all())
    out = {}
    for category in sorted(set(cats) | set(waiting) | set(by_residents)):
        c = cats.get(category, {"exact": 0, "estimate": 0, "none": 0})
        out[category] = {**c, "listed": c["exact"] + c["estimate"] + c["none"], "waiting": waiting.get(category, 0),
                         "confirmed_30d": added.get(category, 0), "added_by_residents": by_residents.get(category, 0)}
    return {"area": area, "categories": out, "exact_within_m": area_places.EXACT}


# ---------- "Bring Mana Ooru to my area" ----------

def _area_key(name: str) -> str:
    k = re.sub(r"\b(layout|nagar|nagara|extension|stage|phase|sector|block|main|road|bengaluru|bangalore)\b", " ", name.lower())
    return re.sub(r"[\W_]+", "", k) or re.sub(r"[\W_]+", "", name.lower())


def _top_requests(db: Session, limit: int = 8) -> list[dict]:
    rows = db.execute(select(AreaRequest.area_key, func.count(), func.min(AreaRequest.area_name))
                      .group_by(AreaRequest.area_key).order_by(func.count().desc(), func.min(AreaRequest.area_name))
                      .limit(limit)).all()
    return [{"name": name, "count": n} for _, n, name in rows]


@router.get("/area-requests")
def area_requests(db: Session = Depends(get_db)) -> dict:
    """The areas residents ask for most (names and counts only), so the next area to cover is chosen by demand."""
    if locations.here().slug not in TOWNS:
        return {"areas": []}
    return {"areas": _top_requests(db), "kept_days": retention.REQUEST_DAYS}


class AreaRequestIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    name: str = Field(min_length=2, max_length=60)


@router.post("/area-requests", dependencies=[Depends(limit("area-request", 10, 86400))])
def ask_for_area(data: AreaRequestIn, db: Session = Depends(get_db)) -> dict:
    """A resident outside the covered areas names theirs. One phone counts once per area; no position is sent."""
    _town_ok()
    name = re.sub(r"\s+", " ", data.name).strip()
    if len(name) < 2 or _LINKY.search(name) or not re.search(r"[^\W\d_]", name):
        raise HTTPException(422, "Please type just your area's name.")
    key = _area_key(name)[:80]
    if len(key) < 2:
        raise HTTPException(422, "Please type your area's name.")
    known = db.scalar(select(func.min(AreaRequest.area_name)).where(AreaRequest.area_key == key))
    db.execute(insert(AreaRequest).values(area_key=key, area_name=known or name[:80], voter_hash=_voter(data.device),
                                          day=svc.local_today(), location_id=locations.here().id)
               .on_conflict_do_nothing(constraint="uq_area_requests_voter"))
    db.commit()
    count = db.scalar(select(func.count()).select_from(AreaRequest).where(AreaRequest.area_key == key)) or 0
    return {"name": known or name, "count": count, "areas": _top_requests(db)}


class PositionIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    accuracy: float = Field(ge=0, le=10000)
    via: Literal["gps", "photo"] = "gps"


def _save(db: Session, ref_id: str, lat: float, lon: float, source: str, by: int | None) -> None:
    today = svc.local_today()
    db.execute(insert(ShopPosition).values(ref_id=ref_id, lat=lat, lon=lon, source=source, saved_on=today, saved_by=by,
                                           location_id=locations.here().id)
               .on_conflict_do_update(constraint="uq_shop_positions_ref",
                                      set_={"lat": lat, "lon": lon, "source": source, "saved_on": today, "saved_by": by}))


@router.post("/local-positions/{ref_id}", dependencies=[Depends(limit("position-tip", 30, 3600))])
def report(ref_id: str, data: PositionIn, request: Request, db: Session = Depends(get_db)):
    _town_ok()
    if not REF.match(ref_id):
        raise HTTPException(404, "Unknown place.")
    if data.accuracy > MAX_ACCURACY:
        raise HTTPException(422, f"The phone's location is only accurate to {round(data.accuracy)} m. "
                                 f"Step outside, wait a few seconds and try again (needs {MAX_ACCURACY} m or better).")
    if metres(ANCHOR, (data.lat, data.lon)) > MAX_KM * 1000:
        raise HTTPException(422, "You seem to be far from Kodigehalli. Tap this when you are standing at the shop.")
    ed = _editor(request, db)
    if data.via == "photo" and ed is None:
        raise HTTPException(403, "Positions from photos are saved by editors. Tap I'm here at the shop instead.")
    if ed is not None:
        _save(db, ref_id, data.lat, data.lon, "photo" if data.via == "photo" else "editor", ed.id)
        db.commit()
        return {"saved": True, "by": "editor", "needed": 0}
    today = svc.local_today()
    # Keep no more than needed: about 11 m is plenty to tell whether two phones stood at the same shop (AGREE).
    lat, lon = round(data.lat, TIP_DECIMALS), round(data.lon, TIP_DECIMALS)
    db.execute(insert(ShopPositionTip).values(ref_id=ref_id, lat=lat, lon=lon, accuracy=round(data.accuracy),
                                              voter_hash=_voter(data.device), ip_hash=_net(request), day=today,
                                              location_id=locations.here().id)
               .on_conflict_do_update(constraint="uq_shop_position_tips_voter",
                                      set_={"lat": lat, "lon": lon, "accuracy": round(data.accuracy),
                                            "day": today, "used_on": None}))
    db.flush()
    tips = db.scalars(select(ShopPositionTip).where(ShopPositionTip.ref_id == ref_id, ShopPositionTip.used_on.is_(None),
                                                    ShopPositionTip.day >= today - timedelta(days=WINDOW_DAYS))).all()
    mine = next(t for t in tips if t.voter_hash == _voter(data.device))
    near = [t for t in tips if metres((mine.lat, mine.lon), (t.lat, t.lon)) <= AGREE]
    saved = len({t.voter_hash for t in near}) >= 2 and len({t.ip_hash for t in near}) >= 2
    if saved and db.scalar(select(ShopPosition.source).where(ShopPosition.ref_id == ref_id)) in ("owner", "editor", "photo"):
        for t in near:  # an editor stood there already, so residents don't move it; the readings aren't needed
            db.delete(t)
        db.commit()
        return {"saved": True, "by": "editor", "needed": 0}
    if saved:
        _save(db, ref_id, sum(t.lat for t in near) / len(near), sum(t.lon for t in near) / len(near), "residents", None)
        for t in near:  # used: deleted at once (app/retention.py)
            db.delete(t)
    db.commit()
    return {"saved": saved, "by": "residents" if saved else None, "needed": 0 if saved else 1}


@router.delete("/admin/local-positions/{ref_id}", dependencies=[Depends(require_editor)])
def remove(ref_id: str, db: Session = Depends(get_db)):
    pos = db.scalar(select(ShopPosition).where(ShopPosition.ref_id == ref_id))
    if pos is None:
        raise HTTPException(404, "No saved position for this place.")
    db.delete(pos)
    db.commit()
    return {"removed": ref_id}


# ---------- owner pin links ----------

PIN_DAYS = 14


class PinLinkIn(BaseModel):
    ref_id: str = Field(pattern=REF.pattern)


@router.post("/admin/pin-links", dependencies=[Depends(require_editor)])
def make_pin_link(data: PinLinkIn, request: Request, db: Session = Depends(get_db)):
    """A one-time link for the owner of a list place. Shown once; any older unused link for the place stops working."""
    _town_ok()
    place = db.scalar(select(AreaPlace).where(AreaPlace.ref_id == data.ref_id, AreaPlace.active.is_(True)).limit(1))  # the same place can be in two areas
    if place is None:
        raise HTTPException(404, "This place isn't in the area list.")
    for old in db.scalars(select(PinLink).where(PinLink.ref_id == data.ref_id, PinLink.used_on.is_(None))):
        db.delete(old)
    key, today = new_key(), svc.local_today()
    ed = _editor(request, db)
    db.add(PinLink(key_hash=key_hash(key), ref_id=data.ref_id, created_by=ed.id if ed else None, created_on=today,
                   expires_on=today + timedelta(days=PIN_DAYS), location_id=locations.here().id))
    db.commit()
    return {"url": locations.link("/pin", key), "name": place.name, "expires_on": (today + timedelta(days=PIN_DAYS)).isoformat()}


def _pin(db: Session, key: str) -> tuple[PinLink, AreaPlace]:
    link = db.scalar(select(PinLink).where(PinLink.key_hash == key_hash(key))) if key else None
    if link is None or link.used_on is not None or link.expires_on < svc.local_today():
        raise HTTPException(404, "This link has expired or was already used. Ask the editor for a new one.")
    place = db.scalar(select(AreaPlace).where(AreaPlace.ref_id == link.ref_id).limit(1))
    if place is None:
        raise HTTPException(404, "This place is no longer listed.")
    return link, place


@router.get("/pin-link")
def pin_link(x_pin_key: str = Header(default=""), db: Session = Depends(get_db)):
    _town_ok()
    _, place = _pin(db, x_pin_key)
    return {"name": place.name, "locality": place.locality}


class PinIn(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    accuracy: float = Field(ge=0, le=10000)


@router.post("/pin-link", dependencies=[Depends(limit("pin-link", 10, 3600))])
def use_pin_link(data: PinIn, x_pin_key: str = Header(default=""), db: Session = Depends(get_db)):
    _town_ok()
    link, place = _pin(db, x_pin_key)
    if data.accuracy > MAX_ACCURACY:
        raise HTTPException(422, f"The phone's location is only accurate to {round(data.accuracy)} m. "
                                 f"Step outside the shop, wait a few seconds and try again (needs {MAX_ACCURACY} m or better).")
    if metres(ANCHOR, (data.lat, data.lon)) > MAX_KM * 1000:
        raise HTTPException(422, "You seem to be far from Kodigehalli. Open this link when you are at your shop.")
    _save(db, link.ref_id, data.lat, data.lon, "owner", None)
    link.used_on = svc.local_today()
    db.commit()
    return {"saved": True, "name": place.name}


# ---------- the city of lights (home page of a city, frontend/src/components/CityLights.tsx) ----------

LIGHT_KINDS = {"restaurants": "food", "bakeries": "food", "cafes-juice": "food", "kirana": "groceries", "supermarkets": "groceries",
               "pharmacies": "pharmacies", "hospitals": "hospitals", "clinics": "hospitals", "banks-atms": "banks", "schools": "schools",
               "tuition-preschools": "schools", "colleges": "schools", "places-of-worship": "worship"}
LIGHT_STEP = 1e4  # degrees are sent as whole ten-thousandths: about 11 m
_lights_kept: dict[str, tuple[float, dict]] = {}


@router.get("/city-lights", dependencies=[Depends(limit("nearby", 120, 60))])
def city_lights(response: Response, db: Session = Depends(get_db)) -> dict:
    """Every place of the city list as a point, by kind and with no names, to draw the whole city at once. Each kind is one
    list of numbers: latitude, longitude, latitude, longitude..., from the city's south-west corner in ten-thousandths of a
    degree, sorted by latitude, which is sent as the step from the point before (small numbers pack well)."""
    import time

    town = locations.here().slug
    city = area_places.city_of(town)
    if city is None:
        raise HTTPException(404, "This town has no list of all its places.")
    response.headers["Cache-Control"] = "public, max-age=3600"
    hit = _lights_kept.get(town)
    if hit and time.monotonic() - hit[0] < area_places.NEAR_CACHE_S:
        return hit[1]
    rows = db.execute(select(AreaPlace.lat, AreaPlace.lon, AreaPlace.category).where(
        AreaPlace.area == city["area"], AreaPlace.active.is_(True), AreaPlace.gone_on.is_(None), AreaPlace.lat.is_not(None),
        AreaPlace.lon.is_not(None), or_(AreaPlace.check.is_(False), AreaPlace.decided == "confirmed"))).all()
    if not rows:
        raise HTTPException(404, "This town's places are not loaded yet.")
    south, west = min(r[0] for r in rows), min(r[1] for r in rows)
    points: dict[str, list[tuple[int, int]]] = {}
    for lat, lon, category in rows:
        points.setdefault(LIGHT_KINDS.get(category, "other"), []).append((round((lat - south) * LIGHT_STEP), round((lon - west) * LIGHT_STEP)))
    lights = {}
    for kind, spots in points.items():
        spots.sort()
        flat, before = [], 0
        for a, b in spots:
            flat += [a - before, b]
            before = a
        lights[kind] = flat
    out = {"south": south, "west": west, "step": LIGHT_STEP, "total": len(rows), "lights": lights,
           "edge": area_places.border(town), "credit": CITY_CREDIT}
    _lights_kept[town] = (time.monotonic(), out)
    return out
