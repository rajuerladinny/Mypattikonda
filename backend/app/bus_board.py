"""A bus stand's whole timetable board, typed in one go: the places as headings, their times below.

    Adoni
    05:30 PV via Tuggali
    6.15 am Express

    Gooty: 05:45, 7.10, 5.30 pm
    Yemmiganur | ఎమ్మిగనూరు
    08:00 PV

A line that starts with a time is one bus, in the format of app.buses. Any other line names the place the next times are
for; "Place: time, time" gives plain times on one line, and "| తెలుగు" the Telugu name of a place that is new here.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date
from difflib import get_close_matches

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from . import buses, locations
from . import services as svc
from .buses import Row, TimetableError
from .models import BusDeparture, BusRoute


@dataclass
class Group:
    name: str
    name_te: str | None = None
    rows: list[Row] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    route: BusRoute | None = None

    def out(self) -> dict:
        r = self.route
        return {"destination": self.name, "destination_te": self.name_te, "new": r is None or r.status != "published",
                "had": len(r.departures) if r else 0, "warnings": self.warnings,
                "departures": [buses.departure_out(_departure(x)) for x in self.rows]}


def key(name: str) -> str:
    return " ".join(name.lower().split())


def town_routes(db: Session) -> list[BusRoute]:
    return list(db.scalars(select(BusRoute).options(selectinload(BusRoute.departures)).order_by(BusRoute.destination, BusRoute.id)).all())


def places(db: Session) -> dict[str, dict]:
    from .routers.autofill import tip_options  # the places a resident can report a bus to

    return tip_options(db)


def _departure(x: Row) -> BusDeparture:
    return BusDeparture(departs=x.departs, bus_type=x.bus_type, via=x.via, service_no=x.service_no, days=x.days, note=x.note)


def parse(text: str) -> list[Group]:
    groups: dict[str, Group] = {}
    now: Group | None = None
    errors: list[str] = []
    for n, raw in enumerate(text.splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("//"):
            continue
        try:
            if line[0].isdigit():
                if now is None:
                    raise TimetableError("Write the place first, on its own line, then its times.")
                parts = [x.strip() for x in line.split(",") if x.strip()]
                several = len(parts) > 1 and all(buses.TIME_RE.match(x) for x in parts)  # "05:30, 6.15 am, 07:00"
                now.rows += [buses.parse_line(x) for x in (parts if several else [line])]
                continue
            head, _, times = line.partition(":")
            name, _, te = (x.strip() for x in head.partition("|"))
            if not re.search(r"[A-Za-z]{2}", name) or len(name) > 120 or len(te) > 120 or re.search(r"\d", name):
                raise TimetableError("Start with a time, like 05:30, or with the name of a place in English.")
            now = groups.setdefault(key(name), Group(" ".join(name.split())))
            now.name_te = te or now.name_te
            for t in filter(None, (x.strip() for x in times.split(","))):
                now.rows.append(buses.parse_line(t))
        except TimetableError as exc:
            errors.append(f"Line {n} ({line[:40]}): {exc}")
    errors += [f"{g.name}: no times below it." for g in groups.values() if not g.rows and not errors]
    errors += [f"{g.name}: more than 200 buses." for g in groups.values() if len(g.rows) > 200]
    if not groups and not errors:
        errors.append("Nothing to read yet.")
    if len(groups) > 100:
        errors.append("That's more than 100 places.")
    if errors:
        raise TimetableError("\n".join(errors))
    return list(groups.values())


def _tidy(g: Group) -> None:
    """Sort the times, drop a bus written twice, and point out what is often misread on a board."""
    for a, b in zip(g.rows, g.rows[1:]):
        if b.departs < a.departs:
            g.warnings.append(f"{b.departs:%H:%M} comes after {a.departs:%H:%M}. Is it in the evening? Write pm after it.")
    for x in g.rows:
        if x.extra:
            g.warnings.append(f'{x.departs:%H:%M}: "{x.extra}" was not understood and is left out.')
    seen, rows = set(), []
    for x in sorted(g.rows, key=lambda r: r.departs):
        same = (x.departs, x.bus_type, x.via, x.service_no, tuple(x.days))
        if same in seen:
            g.warnings.append(f"{x.departs:%H:%M} was written twice. It is kept once.")
            continue
        seen.add(same)
        rows.append(x)
    g.rows = rows


def read(db: Session, text: str) -> list[Group]:
    """The board as places with their times, matched to the town's routes and the places the site knows."""
    groups, known, here = parse(text), places(db), locations.here()
    routes: dict[str, BusRoute] = {}
    for r in town_routes(db):
        old = routes.get(key(r.destination))
        if old is None or (old.status != "published" and r.status == "published"):
            routes[key(r.destination)] = r
    if any(key(g.name) == key(here.name_en) for g in groups):
        raise TimetableError(f"{here.name_en} is this town. Name the places its buses go to.")
    for g in groups:
        k = key(g.name)
        g.route = routes.get(k)
        opt = known.get(k)
        if g.route:
            g.name, g.name_te = g.route.destination, g.name_te or g.route.destination_te
        elif opt:
            g.name, g.name_te = opt["name_en"], g.name_te or opt["name_te"]
        else:
            near = get_close_matches(k, list({**known, **routes}), n=1, cutoff=0.75)
            g.warnings.append("New place. Check the spelling." if not near else
                              f"New place. Did you mean {known[near[0]]['name_en'] if near[0] in known else routes[near[0]].destination}?")
        if not g.name_te:
            g.warnings.append("No Telugu name. Write it after the place, like: Gooty | గుత్తి")
        _tidy(g)
    return groups


def publish(db: Session, groups: list[Group], source: str, checked_on: date, boarding_point: str, operator: str) -> None:
    here = locations.here()
    taken = set(db.scalars(select(BusRoute.slug)).all())
    for g in groups:
        r = g.route
        if r is None:
            base = svc.slugify(f"{here.slug}-to-{g.name}") or "bus-route"
            slug, i = base, 2
            while slug in taken:
                slug, i = f"{base}-{i}", i + 1
            taken.add(slug)
            r = BusRoute(slug=slug, origin=here.name_en, origin_te=here.name_te, destination=g.name)
            db.add(r)
        r.destination_te, r.boarding_point, r.operator = g.name_te, boarding_point, operator
        r.status, r.times_source, r.last_checked = "published", source, checked_on
        r.departures.clear()
        db.flush()
        r.departures.extend(_departure(x) for x in g.rows)
        r.confirmed_departures = sorted({x.departs.strftime("%H:%M") for x in g.rows})


def to_text(routes: list[BusRoute]) -> str:
    return "\n\n".join("\n".join([r.destination + (f" | {r.destination_te}" if r.destination_te else "")] + [buses.to_line(d) for d in r.departures])
                       for r in routes)
