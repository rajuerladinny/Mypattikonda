"""Towns that fill themselves in, without waiting for an editor.

Once a week, each town's named places from OpenStreetMap are added as drafts (app/osm_import.py; places
already listed, published, hidden or turned down are never added again). Residents then answer "Is it
there?" on the Help check page; three different phones from two connections agreeing publish the place,
or hide it (app/routers/autofill.py). Landmarks without a photo also get one from Wikimedia Commons (app/commons_photos.py).
Switched on with TOWN_AUTOFILL=true.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import date, timedelta

from . import locations, osm_import
from . import services as svc
from .db import SessionLocal
from .models import SiteSetting

log = logging.getLogger("pattikonda.autofill")
KEY = "autofill_osm_on"
EVERY_DAYS = 7


def radius_m(town) -> int:
    return 6000 if town.kind == "city" else 3000


def run_town(db, today: date | None = None, fetch=osm_import.fetch) -> int:
    """Import this town's OpenStreetMap places as drafts, at most once a week. Returns how many were added."""
    today = today or svc.local_today()
    here = locations.here()
    if here.latitude is None or here.longitude is None:
        return 0
    row = db.get(SiteSetting, locations.key(KEY))
    if row and row.value and date.fromisoformat(row.value) > today - timedelta(days=EVERY_DAYS):
        return 0
    elements = fetch(here.latitude, here.longitude, radius_m(here))
    added = osm_import.save(db, osm_import.plan(db, elements)["add"])
    db.merge(SiteSetting(key=locations.key(KEY), value=today.isoformat()))
    db.commit()
    return added


def run_all_towns() -> None:
    from . import commons_photos

    for town in locations.everywhere():
        for name, job in (("map places", run_town), ("Commons photos", commons_photos.run_town)):
            with locations.using(town), SessionLocal() as db:
                try:
                    n = job(db)
                    if n:
                        log.info("autofill: %s %s for %s", n, name, town.slug)
                except Exception as exc:  # noqa: BLE001 - Overpass or Commons busy or down: try again tomorrow
                    log.warning("autofill (%s) for %s failed: %s", name, town.slug, exc)


async def loop(every_seconds: int = 24 * 3600) -> None:
    while True:
        await asyncio.to_thread(run_all_towns)
        await asyncio.sleep(every_seconds)
