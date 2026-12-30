"""Namma Metro journey planner (Bengaluru).

The planning itself runs in the visitor's browser: a small Rust program compiled to WebAssembly
(wasm/metro, served as /wasm/metro.wasm). This router only holds the admin switch. The page stays hidden
until an admin has compared the station list with BMRCL's own network map and switched it on, naming
what they compared with. When a new section opens, the list in wasm/metro/src/data.rs is updated together
with NETWORK below; the planner then hides itself until an admin compares the new list and switches it on
again, so a list nobody has checked is never shown.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import area_places, locations, metro_map, metro_stations
from .. import services as svc
from ..auth import require_admin, require_editor
from ..db import get_db
from ..models import SiteSetting

router = APIRouter(prefix="/api", tags=["metro"])
KEY = "metro_on"
TOWNS = {"bengaluru"}  # towns whose metro network is in wasm/metro/src/data.rs
OFFICIAL = "https://english.bmrc.co.in/"
# The station list's version: VERSION in wasm/metro/src/data.rs (tests/test_metro.py checks they agree).
NETWORK = "2026-11-14"


def available() -> bool:
    return locations.here().slug in TOWNS


def state(db: Session) -> dict:
    row = db.get(SiteSetting, locations.key(KEY))
    v = (row.value if row else None) or {}
    switched_on = available() and bool(v.get("on"))
    checked = v.get("network") == NETWORK
    mapped = metro_map.of(locations.here().slug) is not None  # a map of the stations, checked when it was made: no switch
    return {"available": available(), "on": mapped or (switched_on and checked), "compared_with": v.get("compared_with"),
            "on_since": v.get("on_since"), "official": OFFICIAL, "network": NETWORK,
            # switched on for an older station list: hidden until the new list is compared
            "needs_recheck": switched_on and not checked, "checked_network": v.get("network")}


@router.get("/metro")
def public_metro(db: Session = Depends(get_db)):
    st = state(db)
    return {"available": st["available"], "enabled": st["on"], "on_since": st["on_since"], "official": OFFICIAL}


@router.get("/metro/stations")
def stations():
    """Every station by line, for the list on the metro page. Empty in towns without station pages."""
    if not metro_stations.here():
        return {"lines": [], "stations": []}
    d = metro_stations.data()
    return {"lines": d["lines"], "stations": [{k: s[k] for k in ("slug", "name", "name_local")} for s in d["stations"]]}


@router.get("/metro/stations/{slug}")
def station(slug: str, db: Session = Depends(get_db)):
    """A station's page: its lines, the stations before and after, what is within a short walk, and the areas around it."""
    s = metro_stations.get(slug)
    if s is None:
        raise HTTPException(404, "No such metro station.")
    found = metro_stations.around(db, s)
    keep = ("name", "area", "dist", "lat", "lon")
    points = {p["slug"]: p for p in area_places.near_pages(db)}
    return {**{k: s[k] for k in ("slug", "name", "name_local", "lat", "lon", "fare")}, "lines": metro_stations.lines_of(slug),
            "answers": [{"category": p["category"], **{k: p[k] for k in keep}} for p in found["answers"]],
            "kinds": [{"category": k["category"], "n": k["n"], "label": area_places.category_label(k["category"]),
                       "label_local": area_places.category_label(k["category"], "kn"), "places": [{f: p[f] for f in keep} for p in k["places"]]}
                      for k in found["kinds"]],
            "areas": [{**a, "lat": points[a["slug"]]["lat"], "lon": points[a["slug"]]["lon"]}
                      for a in area_places.near_point(db, s["lat"], s["lon"], 6) if a["slug"] in points]}


@router.get("/admin/metro", dependencies=[Depends(require_editor)])
def admin_metro(db: Session = Depends(get_db)):
    return state(db)


class SwitchIn(BaseModel):
    on: bool
    compared_with: str | None = Field(default=None, max_length=200)  # "BMRCL network map, 4 Dec 2026"


@router.put("/admin/metro", dependencies=[Depends(require_admin)])
def switch(data: SwitchIn, db: Session = Depends(get_db)):
    if not available():
        raise HTTPException(404, "This town has no metro in the planner.")
    if data.on and not (data.compared_with or "").strip():
        raise HTTPException(422, "Name what you compared the station list with (e.g. BMRCL network map and the date) before switching it on.")
    value = {"on": data.on, "compared_with": (data.compared_with or "").strip() or None,
             "on_since": svc.local_today().isoformat() if data.on else None, "network": NETWORK if data.on else None}
    key = locations.key(KEY)
    db.execute(insert(SiteSetting).values(key=key, value=value).on_conflict_do_update(index_elements=["key"], set_={"value": value}))
    db.commit()
    return state(db)
