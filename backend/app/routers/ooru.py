"""Mana Ooru: the list of towns, and the town this request is for.

The web app reads /api/location once at start-up (with the X-Location header it will send on every call)
to show the town's name, and /api/locations for the town picker.
"""

from __future__ import annotations

from fastapi import APIRouter, Response

from .. import locations
from ..db import Here

router = APIRouter(prefix="/api", tags=["towns"])


def _public(h: Here) -> dict:
    return {"slug": h.slug, "name_en": h.name_en, "name_te": h.name_te, "district": h.district,
            "district_te": h.district_te, "state": h.state}


@router.get("/locations")
def list_locations(response: Response):
    """Live towns, for the town picker. Draft towns (being prepared) are not listed."""
    response.headers["Cache-Control"] = "public, max-age=300"
    return [_public(h) for h in locations.published()]


@router.get("/location")
def this_location(response: Response):
    """The town of this request (the X-Location header, or the default town)."""
    h = locations.here()
    response.headers["Cache-Control"] = "public, max-age=300"
    return {**_public(h), "status": h.status, "is_default": h.slug == locations.DEFAULT_SLUG,
            "latitude": h.latitude, "longitude": h.longitude, "mandi_market": h.mandi_market}
