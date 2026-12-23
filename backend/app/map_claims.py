"""Places on the open map list that their owner takes over ("Is this your shop?").

The map list (area_places) holds only a name, a kind and a position. When an editor approves the owner's claim, the
place gets a listing of its own, kept as a draft. The owner fills it in from their private link (routers/owner.py);
the listing goes on the site when an editor approves what they sent."""
from __future__ import annotations

import re
from collections import Counter
from datetime import date

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import area_places, locations
from . import services as svc
from .models import (INVITE_MARKS, AreaPlace, Category, OwnerInvite, Photo, Place, PlaceClaim, PromoStat, ShopPosition, ShopPriceAnswer,
                     StockAlert)
from .security import key_hash

SOURCE = "Name and position: OpenStreetMap and Overture. Details: the owner."
OWNER_PHOTO = "Sent by the owner from their private page, who confirmed they may share it."  # Photo.permission_note
PREFIX = "map:"  # Place.import_key of a listing made from the map list
# Nobody's own business: police, post offices, banks and ATMs, places of worship, parks, stops, and homes.
NOT_CLAIMED = frozenset({"banks-atms", "places-of-worship", "parks", "transport-stops", "apartments", "police", "post-offices"})
# Government schools and hospitals (also checked in frontend/src/components/cityText.ts).
PUBLIC_NAME = re.compile(r"\b(gov(t|ernment)?|z\.?p\.?h\.?s?|zpp|mpp|mpps|mpups|mandal parishad|zilla parishad|municipal|"
                         r"kgbv|kendriya vidyalaya|navodaya|phc|chc|uphc|primary health|area hospital|anganwadi)\b", re.I)


def claimable(r: AreaPlace) -> bool:
    return r.category not in NOT_CLAIMED and not PUBLIC_NAME.search(r.name)


INVITE_LIMIT = 200
INVITE_FROM = {"card": 1, "whatsapp": 2}  # how a visitor reached the page: promo_stats target


def invites(db: Session, area: str | None = None, category: str | None = None, show: str = "new") -> dict | None:
    """The town's places whose owner can still be asked to take them over, for the invitation messages and cards:
    nearest to the town's centre first, or to the middle of the chosen area. ``show``: "new", or the places an editor
    marked "invited", "refused" or "closed". None where the town has no map list."""
    where = area_places._town_rows(tuple(c for cats in area_places.TOWN_SECTIONS.values() for c in cats))
    if where is None:
        return None
    marks = {m.ref_id: m for m in db.scalars(select(OwnerInvite))}
    asked = set(db.scalars(select(PlaceClaim.ref_id).where(PlaceClaim.ref_id.is_not(None), PlaceClaim.status.in_(("pending", "approved")))))
    if show == "new":
        # A place that already has a page of its own, whoever made it, is not asked again under its map entry.
        own = {area_places._norm(n) for n in db.scalars(select(Place.name_en).where(Place.status == "published"))}
        rows = [r for r in db.scalars(select(AreaPlace).where(*where, AreaPlace.lat.is_not(None)))
                if claimable(r) and r.ref_id not in asked and r.ref_id not in marks and area_places._norm(r.name) not in own]
    else:  # closed places are off the list, so they are looked up by their mark
        refs = [k for k, m in marks.items() if m.mark == show]
        rows = list(db.scalars(select(AreaPlace).where(where[0], AreaPlace.ref_id.in_(refs), AreaPlace.lat.is_not(None))))
    areas = Counter(r.locality for r in rows if r.locality)
    if area:
        rows = [r for r in rows if r.locality == area]
    kinds = Counter(r.category for r in rows)
    if category:
        rows = [r for r in rows if r.category == category]
    anchor = area_places.city_of(locations.here().slug)["anchor"]
    lat, lon = (sum(r.lat for r in rows) / len(rows), sum(r.lon for r in rows) / len(rows)) if area and rows else (anchor["lat"], anchor["lon"])
    near = sorted((area_places._metres(lat, lon, r.lat, r.lon), r.name, r.ref_id, r) for r in rows)
    label = area_places.category_label
    opened = dict(db.execute(select(PromoStat.target_id, func.sum(PromoStat.clicks)).where(PromoStat.kind == "invite")
                             .group_by(PromoStat.target_id)).all())
    tally = Counter(m.mark for m in marks.values())
    return {"total": len(rows), "marks": {k: tally[k] for k in INVITE_MARKS},
            "opened": {how: int(opened.get(n) or 0) for how, n in INVITE_FROM.items()}, "asked": len(asked),
            "areas": [{"name": n, "count": c} for n, c in sorted(areas.items(), key=lambda a: (-a[1], a[0]))],
            "kinds": [{"slug": k, "en": label(k), "te": label(k, "te"), "count": c} for k, c in kinds.most_common()],
            "items": [{"id": r.ref_id, "name": r.name, "area": r.locality, "en": label(r.category), "te": label(r.category, "te"),
                       "lat": r.lat, "lon": r.lon, "url": locations.link(f"/your-shop/{r.ref_id}"),
                       "asked": r.ref_id in asked, "marked_on": marks[r.ref_id].marked_on if r.ref_id in marks else None} for *_, r in near[:INVITE_LIMIT]]}


def mark_invites(db: Session, refs: list[str], mark: str | None) -> int:
    """Note the places as invited, not interested or closed; None takes the note away. A closed place leaves the site,
    and comes back when its note changes or goes (unless residents, not an editor, had it hidden)."""
    today = svc.local_today()
    done = 0
    for ref in dict.fromkeys(refs):
        rows = list(db.scalars(select(AreaPlace).where(AreaPlace.ref_id == ref, AreaPlace.active.is_(True))))
        old = db.scalar(select(OwnerInvite).where(OwnerInvite.ref_id == ref))
        if not rows or not claimable(rows[0]) or (old is None and mark is None):
            continue
        if mark == "closed" or (old is not None and old.mark == "closed"):
            for r in rows:
                if mark == "closed" and r.gone_on is None:
                    r.gone_on, r.gone_by = today, "editor"
                elif mark != "closed" and r.gone_by == "editor":
                    r.gone_on = r.gone_by = None
        if mark is None:
            db.delete(old)
        elif old is None:
            db.add(OwnerInvite(ref_id=ref, mark=mark, marked_on=today))
        elif old.mark != mark:
            old.mark, old.marked_on = mark, today
        done += 1
    db.commit()
    return done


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


def _on(c: PlaceClaim) -> date:
    return c.created_at.astimezone(svc.local_now().tzinfo).date()


def progress(db: Session) -> dict:
    """Where each shop stands, for the editor: from the owner asking for the page to the first enquiry, and what to do
    next. The price question is a total only, as its form promises the owner."""
    today_ok = (Place.status != "archived", Place.is_fictional.is_(False))
    approved = {c.place_id: c for c in db.scalars(select(PlaceClaim).where(PlaceClaim.status == "approved", PlaceClaim.place_id.is_not(None))
                                                  .order_by(PlaceClaim.created_at.desc()))}
    places = list(db.scalars(select(Place).where(*today_ok, or_(Place.owner_key_hash.is_not(None), Place.id.in_(approved)))))
    alerts = set(db.scalars(select(StockAlert.place_id).join(Place, Place.id == StockAlert.place_id)
                            .where(StockAlert.kind == "shop", StockAlert.owner_key_hash == Place.owner_key_hash)))
    photos = set(db.scalars(select(Photo.place_id).where(Photo.status == "published", Photo.place_id.is_not(None))))
    sent = set(db.scalars(select(Photo.place_id).where(Photo.status == "draft", Photo.permission_note == OWNER_PHOTO)))
    rows = []
    for p in places:
        live, takes = p.status == "published", svc.takes_enquiries(p)
        ask = live and svc.may_take_enquiries(p) and not takes and p.enquiries_asked_on is None
        missing = [k for k, there in (("phone", p.phone), ("hours", p.hours or p.opening_hours), ("photo", p.id in photos)) if not there]
        todo = ("link" if not p.owner_key_hash else "check" if p.owner_pending_at or p.id in sent else "details" if not live
                else "missing" if missing else "enquiries" if ask else "alerts" if takes and p.id not in alerts else "done")
        c = approved.get(p.id)
        rows.append({"slug": p.slug, "name": p.name_en, "asked_on": _on(c) if c else None, "live": live, "missing": missing,
                     "enquiries": takes, "alerts": p.id in alerts, "first_enquiry_on": p.first_enquiry_on, "next": todo})
    waiting = db.scalars(select(PlaceClaim).where(PlaceClaim.status == "pending").order_by(PlaceClaim.created_at)).all()
    spots = {r.ref_id: r.name for r in db.scalars(select(AreaPlace).where(AreaPlace.ref_id.in_({c.ref_id for c in waiting if c.ref_id})))}
    calls, seen = [], {p.id for p in places}
    for c in waiting:
        if c.place_id is None or c.place_id not in seen:
            calls.append({"slug": c.place.slug if c.place else None, "name": c.place.name_en if c.place else spots.get(c.ref_id or "", c.ref_id),
                          "asked_on": _on(c), "live": bool(c.place and c.place.status == "published"), "missing": [],
                          "enquiries": False, "alerts": False, "first_enquiry_on": None, "next": "call"})
    order = ("call", "check", "link", "details", "missing", "enquiries", "alerts", "done")
    rows.sort(key=lambda r: (order.index(r["next"]), r["name"].lower()))
    answers = db.scalar(select(func.count()).select_from(ShopPriceAnswer).join(Place, Place.id == ShopPriceAnswer.place_id).where(*today_ok)) or 0
    invited = db.scalar(select(func.count()).select_from(OwnerInvite).where(OwnerInvite.mark == "invited")) or 0
    return {"totals": {"invited": invited, "asked": len(rows) + len(calls), "live": sum(r["live"] for r in rows),
                       "enquiry": sum(r["first_enquiry_on"] is not None for r in rows), "price": answers},
            "shops": calls + rows}
