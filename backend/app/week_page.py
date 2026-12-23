"""The "This week in <town>" page that writes itself.

Every Monday from 5 am (or on Sunday evening, when the weekly alert that leads to it goes out) each published town gets a page built by routers/digest.build from what the site already
has. Until Sunday it is built again every hour, so a notice taken down leaves it and the forecast stays fresh.
The site writes only its own pages: a week an editor saved, or hid, is left as they left it. A week with nothing
but the scam alert to show gets no page.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import date, datetime, timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import locations
from . import services as svc
from .db import SessionLocal
from .models import WeeklyDigest

log = logging.getLogger(__name__)
FROM_HOUR = 5  # on Mondays


def write(db: Session, now: datetime | None = None, monday: date | None = None) -> str | None:
    """Make or refresh the current town's page for this week, or for the week of `monday`. "new", "refreshed" or None when there was nothing to do."""
    from .routers.digest import build, is_quiet

    now = now or svc.local_now()
    if monday is None and now.weekday() == 0 and now.hour < FROM_HOUR:
        return None
    monday = monday or now.date() - timedelta(days=now.weekday())
    page = db.scalar(select(WeeklyDigest).where(WeeklyDigest.week_start == monday))
    if page and not (page.by_site and page.status == "published"):
        return None
    texts = build(db, monday)
    if page:
        still_ours = (WeeklyDigest.id == page.id, WeeklyDigest.by_site, WeeklyDigest.status == "published")
        if is_quiet(texts):  # the one thing it had was taken down
            db.execute(delete(WeeklyDigest).where(*still_ours))
            db.commit()
            return None
        if (page.text_en, page.text_te) == (texts["en"], texts["te"]):
            return None
        # Checked again in the same step: an editor may have saved or hidden it meanwhile.
        done = db.execute(update(WeeklyDigest).where(*still_ours).values(text_en=texts["en"], text_te=texts["te"])).rowcount
        db.commit()
        return "refreshed" if done else None
    if is_quiet(texts):
        return None
    db.add(WeeklyDigest(week_start=monday, text_en=texts["en"], text_te=texts["te"], status="published", published_at=now, by_site=True))
    try:
        db.commit()
    except IntegrityError:  # another process, or an editor, was first
        db.rollback()
        return None
    return "new"


def run_all_towns() -> None:
    """One pass over every published town; one town failing never stops the others."""
    for town in locations.published():
        try:
            with locations.using(town), SessionLocal() as db:
                done = write(db)
                if done:
                    log.info("this week's page for %s: %s", town.slug, done)
        except Exception:  # noqa: BLE001
            log.exception("this week's page failed for %s", town.slug)


async def loop(every_seconds: int = 3600) -> None:
    await asyncio.sleep(120)  # after a start, visitors first
    while True:
        await asyncio.to_thread(run_all_towns)
        await asyncio.sleep(every_seconds)
