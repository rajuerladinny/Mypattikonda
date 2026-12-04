"""Namma Metro journey planner (Bengaluru).

The planning itself runs in the visitor's browser: a small Rust program compiled to WebAssembly
(wasm/metro, served as /wasm/metro.wasm). This router only holds the admin switch. The page stays hidden
until an admin has compared the station list with BMRCL's own network map and switched it on, naming
what they compared with, and it is switched off again while a new section opens and the list is updated.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import require_admin, require_editor
from ..db import get_db
from ..models import SiteSetting

router = APIRouter(prefix="/api", tags=["metro"])
KEY = "metro_on"
TOWNS = {"bengaluru"}  # towns whose metro network is in wasm/metro/src/data.rs
OFFICIAL = "https://english.bmrc.co.in/"


def available() -> bool:
    return locations.here().slug in TOWNS


def state(db: Session) -> dict:
    row = db.get(SiteSetting, locations.key(KEY))
    v = (row.value if row else None) or {}
    on = available() and bool(v.get("on"))
    return {"available": available(), "on": on, "compared_with": v.get("compared_with"), "on_since": v.get("on_since"),
            "official": OFFICIAL}


@router.get("/metro")
def public_metro(db: Session = Depends(get_db)):
    st = state(db)
    return {"available": st["available"], "enabled": st["on"], "on_since": st["on_since"], "official": OFFICIAL}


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
             "on_since": svc.local_today().isoformat() if data.on else None}
    key = locations.key(KEY)
    db.execute(insert(SiteSetting).values(key=key, value=value).on_conflict_do_update(index_elements=["key"], set_={"value": value}))
    db.commit()
    return state(db)
