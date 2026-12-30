"""What a temple's or sight's page says about the way there and what to see next: how far it is by road from each of our
towns, the closest places to it, and the ready-made trips that stop there. The page (PlacePage.tsx) and the text for
search engines (visit_page.py) both take it from here, for every place of every town: nothing is written by hand.
Roads are the measured ones only (data/distances.json, data/trip-roads.json)."""

from __future__ import annotations

from urllib.parse import urlencode

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import distances, locations, trip_roads, visit_list, visit_page
from . import services as svc
from .models import Category, Place, TripPlan

TOWNS = 6
NEXT = 3
ASKED = NEXT + 1  # by road the third and the fourth can change places (scripts/trip_roads.py measures as many)


def _pages(slug: str) -> dict[frozenset[str], str]:
    """The place's own distance pages, by what is at the two ends."""
    found = {}
    for p in distances.touching([slug], locations.here().slug):
        if not distances.is_station(p):
            found[frozenset(distances.place(p[x]).get("visit") or p[x] for x in "ab")] = distances.slug(p)
    return found


def towns(place: Place) -> list[dict]:
    """How far the place is by road: the town being looked at first, then the other published ones, nearest first."""
    here, pages, out = locations.here(), _pages(place.slug), []
    for t in [here, *(t for t in locations.published() if t.slug != here.slug)]:
        km = visit_page.road_km(place) if t.slug == here.slug else trip_roads.leg(t.slug, place.slug)
        start = distances.town_place(t.slug)
        if not km:
            continue
        row = {"slug": t.slug, "name_en": t.name_en, "name_te": distances.local_name(t.slug) if start else t.name_te, "km": km}
        if page := pages.get(frozenset((t.slug, place.slug))):
            row["page"] = page
        elif start and place.latitude is not None:
            row["route"] = "https://www.google.com/maps/dir/?" + urlencode({"api": 1, "travelmode": "driving",
                "origin": ",".join(map(str, start["point"])), "destination": f"{place.latitude},{place.longitude}"}, safe=",")
        out.append(row)
    return sorted(out, key=lambda r: (r["slug"] != here.slug, r["km"]))[:TOWNS]


def closest(db: Session, place: Place) -> list[tuple[float, float | None, Place]]:
    """(kilometres, by road or None for a straight line, place): the closest places to visit in this town's list."""
    if place.latitude is None or place.longitude is None:
        return []
    near = [(svc.haversine_km(place.latitude, place.longitude, p.latitude, p.longitude), p) for p in db.scalars(
        svc.public_places_query().where(Category.group_key == "visit", Place.slug != place.slug, Place.latitude.is_not(None), Place.longitude.is_not(None)))]
    near = sorted(near, key=lambda x: (x[0], x[1].slug))[:ASKED]
    roads = [(trip_roads.leg(place.slug, p.slug), km, p) for km, p in near]
    return sorted(((road or km, road, p) for road, km, p in roads), key=lambda x: (x[0], x[2].slug))[:NEXT]


def trips(db: Session, place: Place) -> list[dict]:
    plans = db.scalars(select(TripPlan).where(TripPlan.status == "published", TripPlan.stops.any(place.slug))).all()
    stops = {s for t in plans for s in t.stops}
    found = visit_list.trips(db, list(db.scalars(svc.public_places_query().where(Place.slug.in_(stops))))) if stops else []
    mine = {t.slug for t in plans}
    return [t for t in found if t["slug"] in mine]


def data(db: Session, place: Place) -> dict:
    near, home = closest(db, place), towns(place)
    shown = {t.get("page") for t in home}
    shared = visit_list.shared_photos(db, [p for _, _, p in near])
    rows = []
    for km, road, p in near:
        card = svc.place_card(p)
        if card.cover is None and p.slug in shared:
            card.cover = svc.photo_out(shared[p.slug])
        rows.append({"slug": p.slug, "name_en": p.name_en, "name_te": p.name_te, "kind": p.category.slug, "km": km, "road_km": road,
                     "photo": visit_list.small_photo(card)})
    own = distances.local_name
    roads = [{"page": distances.slug(p), "a": distances.place(p["a"])["name"][0], "b": distances.place(p["b"])["name"][0],
              "a_local": own(p["a"]), "b_local": own(p["b"]), "km": p["km"]}
             for p in distances.touching([place.slug], locations.here().slug) if not distances.is_station(p) and distances.slug(p) not in shown]
    return {"towns": home, "roads": roads, "near": rows, "trips": trips(db, place)}
