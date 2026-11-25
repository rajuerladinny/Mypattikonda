"""Bus timetable from Pattikonda bus station.

Public: the departures board (every published route with its departures; the app works out "next
bus" on the phone so the countdown stays live) and a "report a timing" form that lands in the editor
inbox. Editors: read and replace a route's timetable as text (see app.buses for the format).
"""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .. import buses
from .. import schemas as s
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import BusDeparture, BusRoute
from ..ratelimit import limit

router = APIRouter(prefix="/api", tags=["buses"])
editor = Depends(require_editor)


def _route_summary(r: BusRoute) -> dict:
    return {"slug": r.slug, "origin": r.origin, "origin_te": r.origin_te, "destination": r.destination,
            "destination_te": r.destination_te, "boarding_point": r.boarding_point, "operator": r.operator,
            "last_checked": r.last_checked, "departures": [buses.departure_out(d) for d in r.departures]}


@router.get("/buses/board")
def board(response: Response, db: Session = Depends(get_db)):
    """All published routes and their timetables, plus the current India time."""
    rows = db.scalars(select(BusRoute).where(BusRoute.status == "published").options(selectinload(BusRoute.departures))
                      .order_by(BusRoute.destination)).all()
    response.headers["Cache-Control"] = "public, max-age=300"
    now = svc.local_now()
    return {"now": now.isoformat(), "weekday": now.weekday(), "routes": [_route_summary(r) for r in rows],
            "types": {k: {"en": v[0], "te": v[1], "women_free": v[2]} for k, v in buses.TYPES.items()}}


class ReportIn(BaseModel):
    time: str | None = Field(default=None, max_length=20)
    message: str = Field(min_length=5, max_length=600)
    contact: str | None = Field(default=None, max_length=120)
    website: str | None = None  # honeypot


@router.post("/buses/{slug}/report", status_code=201, dependencies=[Depends(limit("bus-report", 6, 3600))])
def report_timing(slug: str, data: ReportIn, db: Session = Depends(get_db)):
    """A resident tells us about a bus time (new, changed or cancelled). Goes to the editor inbox."""
    r = db.scalar(select(BusRoute).where(BusRoute.slug == slug, BusRoute.status == "published"))
    if not r:
        raise HTTPException(404, "Route not found.")
    if data.website:
        return {"reference": "PTK-BUS"}
    when = f" at {data.time.strip()}" if data.time and data.time.strip() else ""
    sub = svc.create_submission(db, s.SubmissionIn(
        kind="correction", reply_contact=data.contact,
        message=f"Bus timing report: {r.origin} → {r.destination}{when}\n{data.message.strip()}\n"
                f"(Update it in Editor → Bus routes → Timetable.)"), None)
    return {"reference": sub.reference}


# ---------- editors ----------

class TimetableIn(BaseModel):
    text: str = Field(max_length=20_000)
    dry_run: bool = False


def _route(db: Session, slug: str) -> BusRoute:
    r = db.scalar(select(BusRoute).where(BusRoute.slug == slug).options(selectinload(BusRoute.departures)))
    if not r:
        raise HTTPException(404, "Route not found.")
    return r


@router.get("/admin/bus-routes/{slug}/timetable", dependencies=[editor])
def get_timetable(slug: str, db: Session = Depends(get_db)):
    r = _route(db, slug)
    return {"text": "\n".join(buses.to_line(d) for d in r.departures),
            "departures": [buses.departure_out(d) for d in r.departures], "last_checked": r.last_checked}


@router.put("/admin/bus-routes/{slug}/timetable", dependencies=[editor])
def put_timetable(slug: str, data: TimetableIn, db: Session = Depends(get_db)):
    """Replace the route's timetable. With dry_run, only check the text and show what would be saved."""
    r = _route(db, slug)
    try:
        rows = buses.parse(data.text)
    except buses.TimetableError as exc:
        raise HTTPException(422, str(exc)) from exc
    preview = [buses.departure_out(BusDeparture(departs=x.departs, bus_type=x.bus_type, via=x.via,
                                                service_no=x.service_no, days=x.days, note=x.note)) for x in rows]
    if data.dry_run:
        return {"departures": preview, "saved": False}
    r.departures.clear()
    db.flush()
    for x in rows:
        r.departures.append(BusDeparture(departs=x.departs, bus_type=x.bus_type, via=x.via, service_no=x.service_no,
                                         days=x.days, note=x.note))
    r.confirmed_departures = sorted({x.departs.strftime("%H:%M") for x in rows})
    r.last_checked = svc.local_today()
    db.commit()
    return {"departures": preview, "saved": True, "saved_at": datetime.now(timezone.utc)}
