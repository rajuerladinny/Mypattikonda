"""Live feed for the Home page: one time-ordered stream of what's happening in Pattikonda now.

Town items: current and upcoming notices, a rain alert, today's market prices, exam news, today's
and tomorrow's events, new community board posts and new jobs. News items: the latest cricket and
Telugu cinema headlines (links to the original publishers). Urgent items (current power/water/road
notices, rain alerts) are pinned to the top. Built only from the database and caches, so it is fast
and never waits on outside websites.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .. import mandi
from .. import services as svc
from ..db import get_db
from ..models import Classified, Event, Job, MarketPrice, NewsItem, Notice, SiteSetting

router = APIRouter(prefix="/api", tags=["live"])

URGENT_KINDS = ("power", "water", "road", "health")


def _item(id_: str, kind: str, at: datetime, title_en: str, title_te: str | None = None, *, body_en: str | None = None,
          body_te: str | None = None, url: str | None = None, external: bool = False, source: str | None = None,
          pinned: bool = False, upcoming: bool = False, tag: str | None = None, lang: str | None = None) -> dict:
    return {"id": id_, "kind": kind, "at": at, "title_en": title_en, "title_te": title_te, "body_en": body_en,
            "body_te": body_te, "url": url, "external": external, "source": source, "pinned": pinned,
            "upcoming": upcoming, "tag": tag, "lang": lang}


def _at_noon(d: date) -> datetime:
    return datetime.combine(d, time(12, 0), tzinfo=svc.local_now().tzinfo)


def _notices(db: Session, now: datetime) -> list[dict]:
    rows = db.scalars(select(Notice).where(Notice.status == "published", (Notice.ends_at.is_(None)) | (Notice.ends_at > now),
                                           Notice.starts_at <= now + timedelta(days=2))).all()
    out = []
    for n in rows:
        current = n.starts_at <= now
        exam = n.kind == "exam"
        if exam and n.starts_at < now - timedelta(days=7):
            continue
        out.append(_item(f"n{n.id}", "exam" if exam else "notice", n.starts_at if current else now - timedelta(minutes=1),
                         n.title_en, n.title_te, body_en=n.body_en or n.area, body_te=n.body_te or n.area,
                         url="/exams" if exam else "/notices", pinned=current and n.kind in URGENT_KINDS,
                         upcoming=not current, tag=n.kind))
    return out


def _rain(db: Session, now: datetime) -> list[dict]:
    row = db.get(SiteSetting, "weather_cache")
    alert = (row.value or {}).get("rain_alert") if row else None
    if not alert or alert < svc.local_today().isoformat():
        return []
    day = next((d for d in row.value.get("days", []) if d.get("date") == alert), {})
    mm, prob = day.get("rain_mm"), day.get("rain_prob")
    detail_en = f"{mm} mm expected" + (f", {prob}% chance" if prob is not None else "")
    detail_te = f"{mm} మి.మీ వర్షం అంచనా" + (f", {prob}% అవకాశం" if prob is not None else "")
    today = alert == svc.local_today().isoformat()
    return [_item(f"rain{alert}", "weather", now, "Rain expected today" if today else f"Rain expected on {alert}",
                  "ఈరోజు వర్షం పడే అవకాశం" if today else f"{alert} న వర్షం పడే అవకాశం", body_en=detail_en,
                  body_te=detail_te, url="/weather", pinned=True, tag="rain")]


def _prices(db: Session) -> list[dict]:
    from ..price_alerts import display, price_value

    since = svc.local_today() - timedelta(days=2)
    rows = db.scalars(select(MarketPrice).where(MarketPrice.market == "Pattikonda", MarketPrice.price_date >= since - timedelta(days=7))
                      .order_by(MarketPrice.price_date.desc())).all()
    by_crop: dict[str, list[MarketPrice]] = {}
    for r in rows:
        by_crop.setdefault(r.commodity, []).append(r)
    parts_en, parts_te, newest = [], [], None
    for slug, (en, te, _, _) in mandi.COMMODITIES.items():
        rs = by_crop.get(slug)
        if not rs or rs[0].price_date < since:
            continue
        v = price_value(rs[0])
        arrow = ""
        if len(rs) > 1 and price_value(rs[1]) != v:
            arrow = " ▲" if v > price_value(rs[1]) else " ▼"
        p_en, p_te = display(v, slug)
        parts_en.append(f"{en} {p_en}{arrow}")
        parts_te.append(f"{te} {p_te}{arrow}")
        newest = max(newest or rs[0].updated_at, rs[0].updated_at)
    if not parts_en:
        return []
    return [_item(f"price{newest:%Y%m%d%H%M}", "price", newest, "Today's market prices at Pattikonda",
                  "పత్తికొండ మార్కెట్ నేటి ధరలు", body_en=" · ".join(parts_en), body_te=" · ".join(parts_te),
                  url="/market-prices", tag="prices")]


def _events(db: Session, now: datetime) -> list[dict]:
    from .community import expand_events

    evs = db.scalars(select(Event).where(Event.status == "published").options(selectinload(Event.place))).all()
    out = []
    for o in expand_events(list(evs), now, 1):
        today = o.starts_at.astimezone(now.tzinfo).date() == now.date()
        out.append(_item(f"e{o.id}-{o.starts_at:%Y%m%d}", "event", o.starts_at if o.starts_at <= now else now - timedelta(minutes=2),
                         o.title_en, o.title_te, body_en=o.venue, body_te=o.venue, url="/events",
                         upcoming=o.starts_at > now, tag="today" if today else "tomorrow"))
    return out[:4]


def _community(db: Session, now: datetime) -> list[dict]:
    since = now - timedelta(days=3)
    out = []
    for c in db.scalars(select(Classified).where(Classified.status == "published", Classified.resolved_at.is_(None),
                                                 Classified.published_at >= since, Classified.expires_on >= svc.local_today())
                        .order_by(Classified.published_at.desc()).limit(5)).all():
        out.append(_item(f"b{c.id}", "board", c.published_at, c.title, None, body_en=c.area, body_te=c.area,
                         url=f"/board?kind={c.kind}", tag=c.kind))
    for j in db.scalars(select(Job).where(Job.status == "published", Job.published_at >= since,
                                          Job.expires_on >= svc.local_today()).order_by(Job.published_at.desc()).limit(3)).all():
        out.append(_item(f"j{j.id}", "job", j.published_at, f"{j.title} · {j.employer}", None, body_en=j.location,
                         body_te=j.location, url="/jobs", tag="job"))
    return out


def _greetings(db: Session, now: datetime) -> list[dict]:
    from ..models import Greeting

    rows = db.scalars(select(Greeting).where(Greeting.status == "published", Greeting.expires_on >= svc.local_today(),
                                             Greeting.published_at >= now - timedelta(days=3))
                      .order_by(Greeting.published_at.desc()).limit(6)).all()
    out = []
    for g in rows:
        sad = g.kind == "condolence"
        out.append(_item(f"g{g.id}", "condolence" if sad else "wish", g.published_at,
                         f"Rest in peace, {g.person_name}" if sad else _WISH_TITLE.get(g.kind, "Best wishes, {n}").format(n=g.person_name),
                         f"{g.person_name} గారికి శ్రద్ధాంజలి" if sad else _WISH_TITLE_TE.get(g.kind, "{n}కి శుభాకాంక్షలు").format(n=g.person_name),
                         body_en=g.from_text, body_te=g.from_text, url=f"/wishes/{g.id}", tag=g.kind))
    return out


_WISH_TITLE = {"birthday": "Happy birthday, {n}!", "wedding": "Happy married life, {n}!",
               "anniversary": "Happy anniversary, {n}!", "achievement": "Congratulations, {n}!"}
_WISH_TITLE_TE = {"birthday": "{n}కి పుట్టినరోజు శుభాకాంక్షలు!", "wedding": "{n}కి వివాహ శుభాకాంక్షలు!",
                  "anniversary": "{n}కి వివాహ వార్షికోత్సవ శుభాకాంక్షలు!", "achievement": "{n}కి అభినందనలు!"}


def _news(db: Session, now: datetime) -> list[dict]:
    out = []
    for section, n in (("cricket", 6), ("cinema", 6)):
        rows = db.scalars(select(NewsItem).where(NewsItem.section == section, NewsItem.hidden.is_(False),
                                                 NewsItem.published_at >= now - timedelta(days=2))
                          .order_by(NewsItem.published_at.desc()).limit(n)).all()
        out += [_item(f"x{r.id}", section, r.published_at, r.title, None, url=r.url, external=True,
                      source=r.source_name, lang=r.language) for r in rows]
    return out


@router.get("/live")
def live(response: Response, db: Session = Depends(get_db)):
    now = svc.local_now()
    items = (_notices(db, now) + _rain(db, now) + _prices(db) + _events(db, now) + _community(db, now) + _greetings(db, now) + _news(db, now))
    future = now + timedelta(minutes=5)
    for i in items:  # nothing shows as "in the future"
        if i["at"] > future:
            i["at"] = now
    items.sort(key=lambda i: (not i["pinned"], -i["at"].timestamp()))
    response.headers["Cache-Control"] = "public, max-age=30"
    return {"updated_at": datetime.now(timezone.utc), "items": items[:40]}
