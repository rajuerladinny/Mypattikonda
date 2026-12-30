"""How often people tap our own links to the family trips and the festival page (Admin -> Stats).

One number per town, day and link, kept beside the arrivals under the source "tap". Nothing about who tapped.
Only the links named here are counted, so nobody can fill the table with made-up names.
"""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import found
from . import services as svc
from .models import Arrival, PageStat

# link -> the page it is on (a slash at the end: every page under it)
LINKS = {
    "home-sim": "/", "home-sankranti": "/", "home-shivaratri": "/", "home-ugadi": "/", "home-trips": "/",
    "holidays-sankranti": "/holidays", "holidays-shivaratri": "/holidays", "holidays-ugadi": "/holidays", "holidays-trips": "/holidays",
    "events-sankranti": "/events", "events-shivaratri": "/events", "events-ugadi": "/events",
    "buses-trips": "/buses", "trains-trips": "/trains", "temples-trips": "/temples",
    "place-add-trip": "/visit/",
    "trip-route": "/visit/trips/", "trip-share": "/visit/trips/",
    "visit-route": "/visit/", "listing-route": "listing", "listing-share": "listing",
    "listing-call": "listing", "listing-save": "listing", "listing-correction": "listing",
    "market-open": "/market-prices",
    "market-missing": "/market-prices",
    "market-nearby": "/market-prices",
    "market-pdf": "/market-prices",
    "market-calc": "/market-prices",
    "market-alert": "/market-prices",
    "rentals-empty": "/rentals",
}


def tapped(db: Session, link: str) -> None:
    found.arrived(db, "tap", link)


def _views(db: Session, page: str, since) -> int:
    where = PageStat.path == page
    if page == "/market-prices":
        where = or_(where, PageStat.path.startswith("/market-prices/"))
    elif page == "listing":
        where = PageStat.path.op("~")("^/(places|shops|education|cinemas|temples)/[a-z0-9-]+$")
    elif page == "/visit/trips/":
        where = PageStat.path.startswith(page, autoescape=True)
    elif page == "/visit/":  # exclude the ready trips
        where = PageStat.path.startswith(page, autoescape=True) & ~or_(PageStat.path == page + "trips", PageStat.path.startswith(page + "trips/", autoescape=True))
    return int(db.scalar(select(func.sum(PageStat.views)).where(PageStat.day >= since, where)) or 0)


def report(db: Session, days: int) -> dict:
    """Taps on each link, beside how often its page was opened on the days since taps were first counted."""
    since = svc.local_today() - timedelta(days=days - 1)
    first = db.scalar(select(func.min(Arrival.day)).where(Arrival.source == "tap"))
    if first is None:
        return {"days": days, "since": None, "links": []}
    start = max(since, first)
    taps = dict(db.execute(select(Arrival.path, func.sum(Arrival.people)).where(Arrival.source == "tap", Arrival.day >= start)
                           .group_by(Arrival.path)).all())
    views = {page: _views(db, page, start) for page in set(LINKS.values())}
    rows = [{"link": link, "taps": int(taps.get(link, 0)), "views": views[page]} for link, page in LINKS.items()]
    return {"days": days, "since": start, "links": sorted(rows, key=lambda r: -r["taps"])}
