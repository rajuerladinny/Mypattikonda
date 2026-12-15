"""Positions for the Kodigehalli local lists, from people standing at the place ("I'm at this shop").

The local lists (frontend/src/components/local*.ts) name places but most have no position, so distances
from a chosen apartment can't be worked out for them. Positions are never copied from Google: a person at
the shop taps "I'm here" and the phone's own GPS fix is sent.

* An editor's fix is saved at once, from the phone's GPS or from the GPS a photo of the shop board recorded
  (read on the editor's phone; the photo itself is never uploaded).
* A resident's fix counts when two different phones, on two different connections, put the place within
  AGREE metres of each other inside WINDOW_DAYS. The saved position is their average.
* Fixes worse than MAX_ACCURACY metres, or further than MAX_KM from Sowmya Sankalp, are refused.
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

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import area_places, locations
from .. import services as svc
from ..auth import require_editor, user_for
from ..db import get_db
from ..models import AdminUser, AreaPlace, PinLink, ShopPosition, ShopPositionTip
from ..security import key_hash, new_key
from ..ratelimit import limit
from .autofill import DEVICE, _net, _voter

router = APIRouter(prefix="/api", tags=["positions"])
ANCHOR = (13.004874, 77.730565)  # Sowmya Sankalp, the Kodigehalli pilot's pin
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
    return {"area": area, "positions": {p["id"]: [p["lat"], p["lon"], p["pos"], p["acc"]] for p in places if p["pos"]}}


@router.get("/admin/area-places/coverage", dependencies=[Depends(require_editor)])
def area_coverage(area: str = "kodigehalli", db: Session = Depends(get_db)) -> dict:
    """Per category: places with an exact position, a rough estimate or none; then the ones to visit, nearest first."""
    _town_ok()
    places = area_places.resolved(db, area)
    if not places:
        raise HTTPException(404, "No reference list for this area.")
    return {"area": area, **area_places.coverage(places)}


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
