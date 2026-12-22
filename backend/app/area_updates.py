"""Rules shared by the area updates feed and notice alerts: when an update expires, which area it is for,
and when two updates are the same thing reported twice."""

from __future__ import annotations

import re
import unicodedata
from datetime import datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from . import locations
from . import services as svc
from .models import Notice, Town

# A notice with no end time leaves the feed after this many days (it stays on the Notices page).
OPEN_DAYS = {"power": 2, "water": 2, "road": 14, "health": 14, "general": 14, "exam": 30}
RESIDENT_REPORT = "Resident report"
ALERT_REPEAT = timedelta(hours=24)  # the same notice posted again within a day sends no second alert


def expiry(n: Notice) -> tuple[datetime, bool]:
    """When a notice stops being current, and whether the poster gave that time (False = our default)."""
    if n.ends_at is not None:
        return n.ends_at, True
    return n.starts_at + timedelta(days=OPEN_DAYS.get(n.kind, 14)), False


def norm(text: str | None) -> str:
    """Lower case, letters and digits only (any script), so "Power cut: Hoodi!" equals "power cut hoodi"."""
    text = unicodedata.normalize("NFKC", text or "").casefold()
    return " ".join(re.sub(r"[^\w\u0C00-\u0CFF]+", " ", text).split())


def city_areas(db: Session) -> list[Town]:
    if locations.here().kind != "city":
        return []
    return list(db.scalars(select(Town).where(Town.kind == "area", Town.status == "published")).all())


def area_of(n: Notice, areas: list[Town]) -> Town | None:
    """The area chosen for the notice; or, when only its Area text was filled in, the city area with exactly that
    name. Longer text ("Whitefield and Hoodi") stays city-wide: a guess could hide it from people it concerns."""
    if n.town is not None:
        return n.town
    text = norm(n.area)
    hits = [a for a in areas if text and text in (norm(a.name_en), norm(a.name_te))]
    return hits[0] if len(hits) == 1 else None


def same_update(a: Notice, b: Notice, areas: list[Town]) -> bool:
    """Same kind, title and area, at overlapping times. Different titles are never merged."""
    x, y = area_of(a, areas), area_of(b, areas)
    return (a.kind == b.kind and norm(a.title_en) == norm(b.title_en) and (x.id if x else None) == (y.id if y else None)
            and norm(a.area) == norm(b.area) and a.starts_at < expiry(b)[0] and b.starts_at < expiry(a)[0])


def without_repeats(rows: list[Notice], areas: list[Town]) -> list[Notice]:
    """One notice per update. A notice an editor or association wrote is kept over a resident's report of it,
    then the newest."""
    kept: list[Notice] = []
    for n in sorted(rows, key=lambda n: (n.source == RESIDENT_REPORT, -n.starts_at.timestamp(), -n.id)):
        if not any(same_update(n, k, areas) for k in kept):
            kept.append(n)
    return kept


def claim_alert(db: Session, n: Notice) -> bool:
    """True once per notice, when its phone alert should go out. Never for a notice that has ended, was
    alerted before (unpublished and published again), or repeats one alerted in the last day."""
    now = svc.local_now()
    if expiry(n)[0] <= now or n.alerted_at is not None:
        return False
    areas = city_areas(db)
    recent = db.scalars(select(Notice).where(Notice.id != n.id, Notice.kind == n.kind, Notice.status == "published",
                                             Notice.alerted_at >= now - ALERT_REPEAT)).all()
    if any(same_update(n, r, areas) for r in recent):
        return False
    # Two taps on Publish at once: only the one that changes the row sends.
    won = db.execute(update(Notice).where(Notice.id == n.id, Notice.alerted_at.is_(None)).values(alerted_at=now)
                     .execution_options(synchronize_session=False)).rowcount == 1
    db.commit()
    db.refresh(n)
    return won
