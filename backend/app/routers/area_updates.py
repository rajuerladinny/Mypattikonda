"""Area updates: outages, road changes, notices, clinic tokens, events and residents' posts in one feed.

Everything here was already published on its own page after an editor's check, by an approved residents'
association, or by the clinic itself. Each item says where it came from and when it expires. Expired items,
and items for another area of the city, are left out.
"""

from __future__ import annotations

from datetime import datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from .. import area_updates as rules
from .. import locations
from .. import services as svc
from ..db import get_db
from ..models import Classified, Doctor, Event, Notice, OutageAnswer, Place, Town
from ..ratelimit import limit
from ..towns import town_ref
from .autofill import DEVICE, _net, _voter
from .community import expand_events, token_today

router = APIRouter(prefix="/api", tags=["area updates"])

GROUPS = ("outage", "road", "notice", "clinic", "event", "post")
GROUP_OF = {"power": "outage", "water": "outage", "road": "road", "health": "notice", "general": "notice"}
POST_KINDS = ("lost", "found", "notice")  # buying, selling and renting stay on the board
AHEAD = timedelta(days=7)
MAX_ITEMS = 60


def _day_end(day) -> datetime:
    return datetime.combine(day + timedelta(days=1), time.min, tzinfo=svc.local_now().tzinfo)


def _item(group: str, id_: str, kind: str, area: Town | None, *, title_en: str, title_te: str | None, at: datetime,
          expires_at: datetime, source_kind: str, url: str, **more) -> dict:
    return {"id": id_, "group": group, "kind": kind, "area": town_ref(area), "title_en": title_en, "title_te": title_te,
            "body_en": None, "body_te": None, "place": None, "at": at, "expires_at": expires_at, "expiry_given": True,
            "upcoming": False, "source_kind": source_kind, "source": None, "url": url, "token": None, "report_id": None,
            "outage": None, **more}


def _outage(o: rules.Outage) -> dict:
    return {"out": o.out, "back": o.back, "back_at": o.back_at}


def _notices(db: Session, now: datetime) -> list[dict]:
    areas = rules.city_areas(db)
    rows = db.scalars(select(Notice).where(Notice.status == "published", Notice.kind.in_(GROUP_OF),
                                           Notice.starts_at <= now + AHEAD)).all()
    rows = [n for n in rows if rules.expiry(n)[0] > now]
    said = rules.outages(db, rows, areas)
    over = {n.id: said[n.id].back_at for n in rows if n.id in said and said[n.id].back_at}
    ended = [n for n in rows if n.id in over]
    # Another notice of the same cut is over too; one that starts later is a new cut.
    going = [n for n in rows if n.id not in over and not any(n.starts_at < over[e.id] and rules.same_update(n, e, areas) for e in ended)]
    ended = [n for n in rules.without_repeats(ended, areas) if over[n.id] + rules.BACK_SHOWN > now]
    out = []
    for n in rules.without_repeats(going, areas) + ended:
        until, given = rules.expiry(n)
        if n.id in over:
            until = min(until, over[n.id] + rules.BACK_SHOWN)
        who = "association" if n.society_id else "resident" if n.source == rules.RESIDENT_REPORT else "editor"
        out.append(_item(GROUP_OF[n.kind], f"n{n.id}", n.kind, rules.area_of(n, areas), title_en=n.title_en, title_te=n.title_te,
                         body_en=n.body_en, body_te=n.body_te, place=n.area, at=n.starts_at, expires_at=until, expiry_given=given,
                         upcoming=n.starts_at > now, source_kind=who,
                         source=n.society.name if n.society else n.source if who == "editor" else None,
                         url="/notices", report_id=n.id, outage=_outage(said[n.id]) if n.id in said and n.starts_at <= now else None))
    return out


def _clinics(db: Session, now: datetime) -> list[dict]:
    rows = db.scalars(select(Doctor).where(Doctor.status == "published", Doctor.token_day == now.date(),
                                           Doctor.token_state.in_(("running", "paused")))
                      .options(selectinload(Doctor.place))).all()
    out = []
    for d in rows:
        clinic = d.place if d.place is not None and d.place.status == "published" else None
        out.append(_item("clinic", f"c{d.id}", "token", d.place.town if d.place else None, title_en=d.name, title_te=d.name_te,
                         place=clinic.name_en if clinic else d.clinic_text, at=d.token_at or now, expires_at=_day_end(d.token_day),
                         source_kind="clinic", token=token_today(d), url="/doctors"))
    return out


def _events(db: Session, now: datetime) -> list[dict]:
    rows = list(db.scalars(select(Event).where(Event.status == "published")
                           .options(selectinload(Event.place).selectinload(Place.category))).all())
    by_id = {e.id: e for e in rows}
    out, seen = [], set()
    for o in expand_events(rows, now, AHEAD.days):
        if o.id in seen:  # a weekly event: only its next date
            continue
        seen.add(o.id)
        e = by_id[o.id]
        ends = o.ends_at or (_day_end(o.starts_at.astimezone(now.tzinfo).date()) if o.all_day else o.starts_at + timedelta(hours=3))
        if ends <= now:
            continue
        out.append(_item("event", f"e{o.id}", o.kind, e.town or (e.place.town if e.place else None), title_en=o.title_en,
                         title_te=o.title_te, body_en=o.description_en, body_te=o.description_te, place=o.venue,
                         at=o.starts_at, expires_at=ends, expiry_given=o.ends_at is not None or o.all_day,
                         upcoming=o.starts_at > now, source_kind="editor", source=e.source, url="/events"))
    return out


def _posts(db: Session, now: datetime) -> list[dict]:
    rows = db.scalars(select(Classified).where(
        Classified.status == "published", Classified.kind.in_(POST_KINDS), Classified.resolved_at.is_(None),
        Classified.expires_on >= now.date()).order_by(Classified.published_at.desc()).limit(MAX_ITEMS)).all()
    return [_item("post", f"b{c.id}", c.kind, c.town, title_en=c.title, title_te=None, body_en=c.description, place=c.area,
                  at=c.published_at or c.created_at, expires_at=_day_end(c.expires_on), source_kind="post",
                  url=f"/board?kind={c.kind}") for c in rows]


@router.get("/area-updates")
def area_updates(response: Response, area: str | None = Query(default=None, max_length=80, pattern=r"^[a-z0-9-]+$"),
                 db: Session = Depends(get_db)):
    """``area``: a city area or village. Keeps its own updates and the ones for the whole town. A clinic whose
    area isn't recorded is left out then, because its area can't be confirmed."""
    if area and not db.scalar(select(Town.id).where(Town.slug == area, Town.status == "published")):
        raise HTTPException(404, "No such area in this town.")
    now = svc.local_now()
    items = _notices(db, now) + _clinics(db, now) + _events(db, now) + _posts(db, now)
    if area:
        items = [i for i in items if (i["area"]["slug"] == area if i["area"] else i["group"] != "clinic")]
    # Outages and road changes happening now, then everything else current (newest first), then what's coming.
    current = [i for i in items if not i["upcoming"]]
    current.sort(key=lambda i: (i["group"] not in ("outage", "road") or bool(i["outage"] and i["outage"]["back_at"]), -i["at"].timestamp()))
    coming = sorted((i for i in items if i["upcoming"]), key=lambda i: i["at"])
    response.headers["Cache-Control"] = "public, max-age=30"
    return {"updated_at": now, "area": area, "town": locations.here().slug,
            "counts": {g: sum(i["group"] == g for i in items) for g in GROUPS}, "items": (current + coming)[:MAX_ITEMS]}


class OutageIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    answer: Literal["out", "back"] | None  # None takes the answer back


@router.post("/area-updates/outage/{nid}", dependencies=[Depends(limit("outage-answer", 30, 3600))])
def answer_outage(nid: int, data: OutageIn, request: Request, db: Session = Depends(get_db)):
    """"Is it just me?": this phone's power or water is out too, or is back. One answer per phone; the latest counts."""
    now = svc.local_now()
    n = db.scalar(select(Notice).where(Notice.id == nid, Notice.status == "published", Notice.kind.in_(rules.OUTAGE_KINDS),
                                       Notice.starts_at <= now))
    if n is None or rules.expiry(n)[0] <= now:
        raise HTTPException(404, "This outage is no longer listed.")
    voter = _voter(data.device)
    if data.answer is None:
        db.execute(delete(OutageAnswer).where(OutageAnswer.notice_id == nid, OutageAnswer.voter_hash == voter))
    else:
        add = insert(OutageAnswer).values(notice_id=nid, answer=data.answer, voter_hash=voter, ip_hash=_net(request), at=now,
                                          location_id=n.location_id)
        # "Still out" said again counts as new. "Back" said again doesn't: it would push back the time it was over.
        db.execute(add.on_conflict_do_update(
            constraint="uq_outage_answers_voter", set_={"answer": data.answer, "at": now, "ip_hash": add.excluded.ip_hash},
            where=(OutageAnswer.answer != "back") | (add.excluded.answer != "back")))
    db.commit()
    return {**_outage(rules.outages(db, [n], rules.city_areas(db))[nid]), "at": svc.local_now()}
