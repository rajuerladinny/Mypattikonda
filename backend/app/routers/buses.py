"""Bus timetable from Pattikonda bus station.

Public: the departures board (every published route with its departures; the app works out "next
bus" on the phone so the countdown stays live) and a "report a timing" form that lands in the editor
inbox. Editors: read and replace a route's timetable as text (see app.buses for the format).
"""

from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from .. import bus_board, bus_page, buses, locations
from .. import schemas as s
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import BUS_SOURCES, BusDeparture, BusReport, BusRoute
from ..ratelimit import client_ip, limit
from ..security import lookup_hash

router = APIRouter(prefix="/api", tags=["buses"])
editor = Depends(require_editor)


def _route_summary(r: BusRoute) -> dict:
    return {"slug": r.slug, "origin": r.origin, "origin_te": r.origin_te, "destination": r.destination,
            "destination_te": r.destination_te, "boarding_point": r.boarding_point, "operator": r.operator,
            "last_checked": r.last_checked, "times_source": r.times_source, "travel_minutes": r.travel_minutes,
            "departures": [buses.departure_out(d) for d in r.departures]}


@router.get("/buses/board")
def board(response: Response, db: Session = Depends(get_db)):
    """All published routes and their timetables, plus the current India time."""
    rows = db.scalars(select(BusRoute).where(BusRoute.status == "published").options(selectinload(BusRoute.departures))
                      .order_by(BusRoute.destination)).all()
    response.headers["Cache-Control"] = "public, max-age=300"
    now = svc.local_now()
    from .confirm import confirmed_flags, due

    flags = confirmed_flags(db, "bus", list(rows))
    routes = [_route_summary(r) | {"confirmed_by_residents": flags[r.id], "ask_confirm": due("bus", r.last_checked, now.date())}
              for r in rows]
    return {"now": now.isoformat(), "weekday": now.weekday(), "routes": routes,
            "types": {k: {"en": v[0], "te": v[1], "women_free": v[2]} for k, v in buses.regional_types().items()}}


@router.get("/buses/page")
def page(response: Response, db: Session = Depends(get_db)):
    """The town's bus stand, the roads from it and the railway station to use (also written into the page itself)."""
    response.headers["Cache-Control"] = "public, max-age=3600"
    return bus_page.data(db)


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


# ---------- "Where is my bus": passenger reports ----------

class StatusIn(BaseModel):
    departure_id: int
    status: str = Field(pattern=r"^(left|late|cancelled|crowded)$")
    late_minutes: int | None = Field(default=None, ge=5, le=180)


@router.post("/buses/status", status_code=201, dependencies=[Depends(limit("bus-status", 30, 3600))])
def report_status(data: StatusIn, request: Request, db: Session = Depends(get_db)):
    """One tap from someone at the stop or on the bus. Counted once per person per bus per day."""
    dep = db.get(BusDeparture, data.departure_id)
    if not dep or dep.route.status != "published":
        raise HTTPException(404, "Bus not found.")
    now = svc.local_now()
    if dep.days and now.weekday() not in dep.days:
        raise HTTPException(422, "This bus doesn't run today.")
    minutes = now.hour * 60 + now.minute - (dep.departs.hour * 60 + dep.departs.minute)
    if minutes < -45 or minutes > 6 * 60:
        raise HTTPException(422, "You can report a bus from 45 minutes before it leaves until 6 hours after.")
    who = lookup_hash(f"bus:{client_ip(request)}")
    stmt = insert(BusReport).values(departure_id=dep.id, day=now.date(), status=data.status, reporter_hash=who,
                                    late_minutes=data.late_minutes if data.status == "late" else None)
    db.execute(stmt.on_conflict_do_update(constraint="uq_bus_report",
                                          set_={"status": stmt.excluded.status, "late_minutes": stmt.excluded.late_minutes,
                                                "created_at": func.now()}))
    db.commit()
    return status_today(db)


def status_today(db: Session) -> dict:
    """Today's reports per bus: how many said left / late / cancelled / crowded, and the usual delay."""
    rows = db.execute(select(BusReport.departure_id, BusReport.status, BusReport.late_minutes, BusReport.created_at)
                      .where(BusReport.day == svc.local_today())).all()
    out: dict[int, dict] = {}
    for dep_id, st, late, at in rows:
        s = out.setdefault(dep_id, {"left": 0, "late": 0, "cancelled": 0, "crowded": 0, "late_minutes": None, "last_at": at, "_lates": []})
        s[st] += 1
        if st == "late" and late:
            s["_lates"].append(late)
        if at > s["last_at"]:
            s["last_at"] = at
    for s in out.values():
        lates = sorted(s.pop("_lates"))
        s["late_minutes"] = lates[len(lates) // 2] if lates else None
        s["reports"] = s["left"] + s["late"] + s["cancelled"] + s["crowded"]
    return {str(k): v for k, v in out.items()}


@router.get("/buses/status")
def get_status(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    return status_today(db)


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
    r.last_checked, r.times_source = svc.local_today(), None  # edited by hand: no longer what the board said
    db.commit()
    return {"departures": preview, "saved": True, "saved_at": datetime.now(timezone.utc)}


# ---------- the whole board of a bus stand at once ----------


@router.get("/admin/bus-board", dependencies=[editor])
def read_bus_board(db: Session = Depends(get_db)):
    """The town's published times as one text, to correct and publish again."""
    here = locations.here()
    routes = bus_board.town_routes(db)
    timed = [r for r in routes if r.departures and r.status == "published"]
    known = next((r for r in timed if r.times_source), None)
    return {"town": here.name_en, "town_te": here.name_te, "text": bus_board.to_text(timed), "today": svc.local_today(),
            "source": known.times_source if known else "board", "boarding_point": known.boarding_point if known else f"{here.name_en} bus station",
            "operator": known.operator if known else "",
            "places": sorted({p["name_en"] for p in bus_board.places(db).values()})}


class BoardIn(BaseModel):
    text: str = Field(min_length=1, max_length=20000)
    source: str = Field(pattern=f"^({'|'.join(BUS_SOURCES)})$")
    checked_on: date
    boarding_point: str = Field(min_length=3, max_length=200)
    operator: str = Field(min_length=2, max_length=120)
    dry_run: bool = True


@router.post("/admin/bus-board", dependencies=[editor])
def save_bus_board(data: BoardIn, db: Session = Depends(get_db)):
    """Check the times read from a bus stand's board, or publish them: each destination named gets exactly these times,
    and destinations not named stay as they are."""
    today = svc.local_today()
    if data.checked_on > today:
        raise HTTPException(422, "The day the board was read can't be in the future.")
    if (today - data.checked_on).days > 180:
        raise HTTPException(422, "The board was read more than six months ago. Read it again before publishing.")
    try:
        groups = bus_board.read(db, data.text)
    except buses.TimetableError as exc:
        raise HTTPException(422, str(exc)) from exc
    if not data.dry_run:
        bus_board.publish(db, groups, data.source, data.checked_on, data.boarding_point.strip(), data.operator.strip())
        db.commit()
    return {"saved": not data.dry_run, "routes": [g.out() for g in groups]}
