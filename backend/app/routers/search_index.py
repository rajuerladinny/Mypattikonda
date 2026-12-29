"""The town's search index, for the search that runs in the visitor's browser (wasm/search).

One small download per town: published shops and places, bus routes and doctors, each with the names and
keywords to match on and where it links, and the road distances from the town. The phone then answers every key press itself, forgiving spelling
and matching across Telugu, Kannada and English letters, and it still works with no signal.
Only what is already public is included; demo (fictional) entries are left out.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import services as svc
from ..db import get_db
from .. import city_search, distances, locations
from ..ratelimit import limit
from ..models import BusRoute, Doctor

router = APIRouter(prefix="/api", tags=["search"])


def _clean(xs) -> list[str]:
    seen, out = set(), []
    for x in xs:
        x = (x or "").strip()
        if x and x.lower() not in seen:
            seen.add(x.lower())
            out.append(x)
    return out


def build(db: Session) -> list[dict]:
    items: list[dict] = []
    for p in db.scalars(svc.public_places_query()).all():
        if p.is_fictional:
            continue
        c = p.category
        items.append({
            "url": svc.place_path(p), "kind": "place", "category": c.slug,  # the Android app leaves some out (inApp.ts)
            "name_en": p.name_en, "name_te": p.name_te,
            "sub_en": c.name_en, "sub_te": c.name_te,
            "names": _clean([p.name_en, p.name_te, *(p.alt_names or [])]),
            "keywords": _clean([c.name_en, c.name_te, p.locality, p.landmark]),
        })
    for r in db.scalars(select(BusRoute).where(BusRoute.status == "published").order_by(BusRoute.destination)).all():
        en = f"{r.origin} → {r.destination}"
        te = f"{r.origin_te or r.origin} → {r.destination_te or r.destination}"
        items.append({
            "url": f"/buses/{r.slug}", "kind": "bus", "name_en": en, "name_te": te, "sub_en": "Bus", "sub_te": "బస్సు",
            "names": _clean([r.destination, r.destination_te]),
            "keywords": _clean([r.origin, r.origin_te, r.boarding_point, "bus", "బస్సు"]),
        })
    for d in db.scalars(select(Doctor).where(Doctor.status == "published", Doctor.is_fictional.is_(False)).order_by(Doctor.name)).all():
        items.append({
            "url": "/doctors", "kind": "doctor", "name_en": d.name, "name_te": d.name_te,
            "sub_en": d.specialty, "sub_te": None,
            "names": _clean([d.name, d.name_te]),
            "keywords": _clean([d.specialty, d.clinic_text, "doctor", "వైద్యుడు"]),
        })
    here = locations.here().slug
    for d in distances.of_town(here):  # "Kurnool to Anantapur distance"
        a, b = (distances.place(d[x])["name"][0] for x in "ab")
        ta, tb = (distances.local_name(d[x]) for x in "ab")
        km = d.get("km") or d["walk_km"]
        far = [x for x in "ab" if d[x] != here] if not distances.is_station(d) else ["a"]
        items.append({
            "url": f"/distance/{distances.slug(d)}", "kind": "distance", "name_en": f"{a} – {b}", "name_te": f"{ta} – {tb}",
            "sub_en": f"{km} km by road" if d.get("km") else f"{km} km on foot", "sub_te": f"{km} కి.మీ.",
            "names": _clean([f"{a} to {b} distance", f"{b} to {a} distance", f"{ta} {tb} దూరం"]),
            "keywords": _clean([n for x in far for n in distances.place(d[x])["name"][:2]] + ["distance", "km", "దూరం"]),
        })
    return items


@router.get("/search-index")
def search_index(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "public, max-age=600"
    return {"items": build(db)}


@router.post("/city-search", dependencies=[Depends(limit("city-search", 60, 60))])
def city_results(query: city_search.CityQuery, response: Response, db: Session = Depends(get_db)):
    # Keep search terms and optional coordinates out of request URLs and shared caches.
    response.headers["Cache-Control"] = "private, no-store"
    items = city_search.search(db, query)
    from .community import record_search

    record_search(db, query.q, len(items), count=0)
    return {"items": items}
