"""What a town's "Places to visit" page is made of: its places, nearest first, with the road distance where it has been
measured, the one to start with, a photo for as many as possible, and the ready-made trips in short.

Nothing has to be written for a town. The first place is the town's own choice: the first of its slides that shows a place
to visit, unless BEST_KNOWN names a better known one. Without either, the nearest place with a photo comes first and the
page doesn't call it the best known. A temple that several towns list takes its photo from the town that has one (the credit goes with it)."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from . import locations, trip_roads
from . import services as svc
from .models import Category, Photo, Place, Slide, TripPlan
from .titles import ROOM, width

BEST_KNOWN = {"vijayawada": "kanaka-durga-vijayawada", "visakhapatnam": "simhachalam", "bengaluru": "bengaluru-palace"}
SMALL = 640  # px: a card is half a phone wide
SAME_KM = 1.0  # two towns' entries are the same place when they share their address and stand this close


def shared_photos(db: Session, places: list[Place]) -> dict[str, Photo]:
    """Photos of the same places in other published towns, for those that have none of their own here."""
    bare = {p.slug: p for p in places if p.latitude is not None and p.longitude is not None and not svc.public_photos(p)}
    if not bare:
        return {}
    towns = [t.id for t in locations.published()]
    with locations.all_towns():
        rows = db.execute(
            select(Photo, Place.slug, Place.latitude, Place.longitude).join(Place, Photo.place_id == Place.id).join(Category, Place.category_id == Category.id)
            .where(Place.slug.in_(bare), Place.status == "published", Place.location_id.in_(towns), Category.group_key == "visit",
                   Photo.status == "published", Photo.permission_recorded.is_(True), Photo.kind == "landmark")
            .order_by(Photo.sort_order, Photo.id)).all()
    out: dict[str, Photo] = {}
    for photo, slug, lat, lon in rows:
        p = bare[slug]
        if slug not in out and lat is not None and lon is not None and svc.haversine_km(p.latitude, p.longitude, lat, lon) <= SAME_KM:
            out[slug] = photo
    return out


def _places(db: Session) -> list[Place]:
    return list(db.scalars(svc.public_places_query().where(Category.group_key == "visit").order_by(Place.name_en)))


def far(card) -> float | None:
    return card.road_km or card.town_km


def cards(db: Session) -> list:
    """Nearest first; places without a location last."""
    places = _places(db)
    shared = shared_photos(db, places)
    out = [svc.place_card(p) for p in places]
    for c in out:
        if c.cover is None and c.slug in shared:
            c.cover = svc.photo_out(shared[c.slug])
    return sorted(out, key=lambda c: (far(c) is None, far(c) or 0))


def first(db: Session, found: list) -> str | None:
    """The place on the town's first slide that shows one of these; None when no slide does."""
    with_photo = {c.slug for c in found if c.cover}
    if (known := BEST_KNOWN.get(locations.here().slug)) in with_photo:
        return known
    slides = db.scalars(select(Slide).join(Slide.photo).where(Slide.status == "published", Photo.status == "published", Photo.permission_recorded.is_(True))
                        .options(selectinload(Slide.place)).order_by(Slide.sort_order, Slide.id))
    return next((s.place.slug for s in slides if s.place is not None and s.place.slug in with_photo), None)


def trips(db: Session, found: list) -> list[dict]:
    """Each trip in short: its days, stops and how far it is in all."""
    names = {c.slug: c for c in found}
    out = []
    for t in db.scalars(select(TripPlan).where(TripPlan.status == "published").order_by(TripPlan.sort_order, TripPlan.id)):
        stops = [names[s] for s in t.stops if s in names]
        if stops:
            en, te = trip_roads.name(t.title_en, t.days, "en"), t.title_te and trip_roads.name(t.title_te, t.days, "te")
            out.append({"slug": t.slug, "title_en": en, "title_te": te, "days": t.days,
                        "stops": [{"name_en": s.name_en, "name_te": s.name_te} for s in stops], "km": trip_roads.total([s.slug for s in stops])})
    return out


def small_photo(c, large: bool = False) -> dict | None:
    """What a picture on the page needs. The small cards get the small copies only."""
    if c.cover is None:
        return None
    p = c.cover.model_dump(mode="json")
    copies = p["variants"] if large else ([v for v in p["variants"] if v["width"] <= SMALL] or p["variants"][:1])
    return {"src": copies[-1]["url"] if copies else p["src"], "variants": copies, "width": p["width"], "height": p["height"],
            "focal_x": p["focal_x"], "focal_y": p["focal_y"], "credit": p["credit"]}


def data(db: Session) -> dict:
    """Only what the page shows, so that it can travel inside the page (page_data.py)."""
    found = cards(db)
    best = first(db, found)
    lead = best or next((c.slug for c in found if c.cover), None)
    places = []
    for c in found:
        row = {"slug": c.slug, "name_en": c.name_en, "name_te": c.name_te, "kind": c.category.slug, "km": c.town_km, "road_km": c.road_km,
               "lat": c.latitude, "lon": c.longitude, "photo": small_photo(c, c.slug == lead)}
        if c.slug == lead:
            row |= {"summary": c.summary, "summary_te": c.summary_te}
        if c.open_status is not None:
            row["open"] = c.open_status.model_dump(mode="json")
        places.append(row)
    return {"places": places, "lead": lead, "best": best is not None, "trips": trips(db, found)}


def _bare(name: str) -> str:
    return name.split(" (")[0].split(",")[0]


def words(d: dict, lang: str, plain: str) -> tuple[str, str] | None:
    """The page's title and description with the town's real places: as many as fit, the first one first, then the
    nearest. ``plain`` is the title without them. None for a town with fewer than three places."""
    if len(d["places"]) < 3:
        return None
    own = lang != "en"
    order = sorted(d["places"], key=lambda p: p["slug"] != d["lead"])
    name = lambda p: _bare((p["name_te"] if own else None) or p["name_en"])  # noqa: E731
    names = list(dict.fromkeys(name(p) for p in order))
    title = plain
    for n in range(1, 5):
        if width(longer := f"{plain}: {', '.join(names[:n])}") <= ROOM:
            title = longer
    km = {"te": "కి.మీ.", "kn": "ಕಿ.ಮೀ."}.get(lang, "km")
    told = ", ".join(name(p) + (f" ({p['road_km']:g} {km})" if p["road_km"] else "") for p in order[:6])
    more = len(order) - 6
    if lang == "te":
        text = f"{told}" + (f", మరో {more} ప్రదేశాలు" if more > 0 else "") + ". రోడ్డు దూరాలు, ఫోటోలు" + (", సిద్ధంగా ఉన్న యాత్రలు." if d["trips"] else ".")
    elif lang == "kn":
        text = f"{told}" + (f", ಇನ್ನೂ {more} ಸ್ಥಳಗಳು" if more > 0 else "") + ". ರಸ್ತೆ ದೂರ, ಫೋಟೋಗಳು" + (", ಸಿದ್ಧ ಪ್ರವಾಸಗಳು." if d["trips"] else ".")
    else:
        text = f"{told}" + (f" and {more} more" if more > 0 else "") + ". Distances by road, photos" + (" and ready-made trips." if d["trips"] else ".")
    return title, text
