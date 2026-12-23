"""Places on the open map list that their owner takes over ("Is this your shop?").

The map list (area_places) holds only a name, a kind and a position. When an editor approves the owner's claim, the
place gets a listing of its own, kept as a draft. The owner fills it in from their private link (routers/owner.py);
the listing goes on the site when an editor approves what they sent."""
from __future__ import annotations

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import area_places, locations
from . import services as svc
from .models import AreaPlace, Category, Place, ShopPosition
from .security import key_hash

SOURCE = "Name and position: OpenStreetMap and Overture. Details: the owner."
PREFIX = "map:"  # Place.import_key of a listing made from the map list
# Nobody's own business: police, post offices, banks and ATMs, places of worship, parks, stops, and homes.
NOT_CLAIMED = frozenset({"banks-atms", "places-of-worship", "parks", "transport-stops", "apartments", "police", "post-offices"})
# Government schools and hospitals (also checked in frontend/src/components/cityText.ts).
PUBLIC_NAME = re.compile(r"\b(gov(t|ernment)?|z\.?p\.?h\.?s?|zpp|mpp|mpps|mpups|mandal parishad|zilla parishad|municipal|"
                         r"kgbv|kendriya vidyalaya|navodaya|phc|chc|uphc|primary health|area hospital|anganwadi)\b", re.I)


def claimable(r: AreaPlace) -> bool:
    return r.category not in NOT_CLAIMED and not PUBLIC_NAME.search(r.name)


def on_list(db: Session, ref_id: str) -> AreaPlace | None:
    """The place as the site shows it, or None when it is hidden or gone."""
    rows = db.scalars(select(AreaPlace).where(AreaPlace.ref_id == ref_id, AreaPlace.active.is_(True), AreaPlace.gone_on.is_(None))
                      .order_by(AreaPlace.id))
    return next((r for r in rows if area_places.shown(r)), None)


def _key(ref_id: str) -> str:
    return PREFIX + key_hash(ref_id)[:40]


def from_map(p: Place) -> bool:
    return bool(p.import_key and p.import_key.startswith(PREFIX))


def listing(db: Session, ref_id: str) -> Place | None:
    """The listing already made from this map place."""
    return db.scalar(select(Place).where(Place.import_key == _key(ref_id), Place.status != "archived"))


def make_listing(db: Session, r: AreaPlace) -> Place:
    """A draft listing for a map place, or the one it already has."""
    key = _key(r.ref_id)
    p = db.scalar(select(Place).where(Place.import_key == key))
    if p is not None:
        if p.status == "archived":
            p.status = "draft"
        return p
    base = svc.slugify(r.name) or "listing"
    slug, i, taken = base, 2, set(db.scalars(select(Place.slug)))
    while slug in taken:
        slug, i = f"{base}-{i}", i + 1
    lat, lon = (r.lat, r.lon) if r.pos_source != "estimate" else (None, None)
    if saved := db.scalar(select(ShopPosition).where(ShopPosition.ref_id == r.ref_id)):
        lat, lon = saved.lat, saved.lon
    p = Place(slug=slug, name_en=r.name, import_key=key, status="draft", source=SOURCE, latitude=lat, longitude=lon,
              category=db.scalar(select(Category).where(Category.slug == r.category)),
              locality=(r.locality or locations.here().name_en)[:120])
    db.add(p)
    db.flush()
    return p
