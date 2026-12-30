"""Live feed for the Home page: one time-ordered stream of what's happening in Pattikonda now.

Town items: current and upcoming notices, a rain alert, today's market prices, exam news, today's
and tomorrow's events, new community board posts and new jobs, and Tirumala booking openings due within two
weeks. While the town has fewer than three such items, a welcome note follows the pinned items so it is never empty. News items: the latest cricket and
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
from .. import locations
from .. import services as svc
from ..security import author_tag, public_phone_tag
from ..weather import cache_key as weather_key
from ..db import get_db
from ..models import (Category, Classified, Deadline, Doctor, Event, Holiday, Job, MarketPrice, NewsItem, Notice, Place, ShopOffer,
                      SiteSetting, TtdRelease)

router = APIRouter(prefix="/api", tags=["live"])

URGENT_KINDS = ("power", "water", "road", "health")


def _item(id_: str, kind: str, at: datetime, title_en: str, title_te: str | None = None, *, body_en: str | None = None,
          body_te: str | None = None, url: str | None = None, external: bool = False, source: str | None = None,
          pinned: bool = False, upcoming: bool = False, tag: str | None = None, lang: str | None = None, author: str | None = None) -> dict:
    return {"id": id_, "kind": kind, "at": at, "title_en": title_en, "title_te": title_te, "body_en": body_en,
            "body_te": body_te, "url": url, "external": external, "source": source, "pinned": pinned,
            "upcoming": upcoming, "tag": tag, "lang": lang, **({"author": author} if author else {})}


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
                         url="/exams" if exam else "/notices", pinned=current and n.kind in URGENT_KINDS and n.town_id is None and n.society_id is None,
                         upcoming=not current, tag=n.kind, source=n.town.name_en if n.town else None))
    return out


def _rain(db: Session, now: datetime) -> list[dict]:
    row = db.get(SiteSetting, weather_key())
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


def _price_rows(db: Session, market: str | None = None) -> list[tuple[str, str, str, str, datetime]]:
    """(name_en, name_te, price_en, price_te) with "▲12%" or "▼5%" against the previous market day, for each crop priced in the last 2 days."""
    from ..price_alerts import display, price_value

    since = svc.local_today() - timedelta(days=2)
    market = market or locations.here().mandi_market
    rows = db.scalars(select(MarketPrice).where(MarketPrice.market == market, MarketPrice.price_date >= since - timedelta(days=7))
                      .order_by(MarketPrice.price_date.desc())).all()
    by_crop: dict[str, list[MarketPrice]] = {}
    for r in rows:
        by_crop.setdefault(r.commodity, []).append(r)
    out = []
    for slug, (en, te, _, _) in mandi.COMMODITIES.items():
        rs = by_crop.get(slug)
        if not rs or rs[0].price_date < since:
            continue
        v = price_value(rs[0])
        arrow, was = "", price_value(rs[1]) if len(rs) > 1 else 0
        if was and (pct := round((v - was) / was * 100)):
            arrow = f" ▲{pct}%" if pct > 0 else f" ▼{-pct}%"
        p_en, p_te = display(v, slug)
        out.append((en, te, p_en + arrow, p_te + arrow, rs[0].updated_at))
    return out


def _prices(db: Session) -> list[dict]:
    rows = _price_rows(db)
    if not rows:
        return []
    market = locations.here().mandi_market
    newest = max(r[4] for r in rows)
    m_en, m_te = mandi.MARKETS.get(market, (market, market))
    return [_item(f"price{newest:%Y%m%d%H%M}", "price", newest, f"Today's market prices at {m_en}",
                  f"{m_te} మార్కెట్ నేటి ధరలు", body_en=" · ".join(f"{r[0]} {r[2]}" for r in rows),
                  body_te=" · ".join(f"{r[1]} {r[3]}" for r in rows), url="/market-prices", tag="prices")]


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
                         url=f"/board?kind={c.kind}", tag=c.kind, source=c.town.name_en if c.town else None,
                         author=public_phone_tag(c.contact_phone)))
    for j in db.scalars(select(Job).where(Job.status == "published", Job.published_at >= since,
                                          Job.expires_on >= svc.local_today()).order_by(Job.published_at.desc()).limit(3)).all():
        out.append(_item(f"j{j.id}", "job", j.published_at, f"{j.title} · {j.employer}", None, body_en=j.location,
                         body_te=j.location, url="/jobs", tag="job", author=public_phone_tag(j.contact_phone)))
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
                         body_en=g.from_text, body_te=g.from_text, url=f"/wishes/{g.id}", tag=g.kind,
                         author=author_tag("wish", g.id, g.contact_phone if g.from_text else None)))
    return out


_WISH_TITLE = {"birthday": "Happy birthday, {n}!", "wedding": "Happy married life, {n}!",
               "anniversary": "Happy anniversary, {n}!", "achievement": "Congratulations, {n}!"}
_WISH_TITLE_TE = {"birthday": "{n}కి పుట్టినరోజు శుభాకాంక్షలు!", "wedding": "{n}కి వివాహ శుభాకాంక్షలు!",
                  "anniversary": "{n}కి వివాహ వార్షికోత్సవ శుభాకాంక్షలు!", "achievement": "{n}కి అభినందనలు!"}


def _ask(db: Session, now: datetime) -> list[dict]:
    """Missing person/animal alerts (pinned while not found), newly answered questions and open polls."""
    from ..models import MissingAlert, Poll, Question
    from .ask import post_author
    from .ask import _public_missing

    out = []
    for m in db.scalars(_public_missing(db).order_by(MissingAlert.published_at.desc()).limit(3)).all():
        found = m.found_at is not None
        person = m.kind == "person"
        out.append(_item(f"mis{m.id}{'f' if found else ''}", "missing", m.found_at or m.published_at,
                         (f"Found: {m.name}" if found else f"Missing: {m.name}" + (f", {m.age}" if m.age else "")),
                         (f"దొరికారు: {m.name}" if person else f"దొరికింది: {m.name}") if found
                         else (f"తప్పిపోయారు: {m.name}" if person else f"తప్పిపోయింది: {m.name}"),
                         body_en=None if found else f"Last seen: {m.last_seen_place}. Call {m.contact_phone}",
                         body_te=None if found else f"చివరగా కనిపించింది: {m.last_seen_place}. ఫోన్ {m.contact_phone}",
                         url=f"/missing#m{m.id}", pinned=not found, tag="found" if found else m.kind))
    for q in db.scalars(select(Question).where(Question.status == "published", Question.answered_at >= now - timedelta(days=3))
                        .order_by(Question.answered_at.desc()).limit(3)).all():
        out.append(_item(f"q{q.id}", "question", q.answered_at, q.title, None, url=f"/ask/{q.id}", tag=q.topic, lang=q.lang,
                         author=post_author("question", q, q.asker_name)))
    for p in db.scalars(select(Poll).where(Poll.status == "published", Poll.closes_on >= svc.local_today())
                        .order_by(Poll.published_at.desc()).limit(1)).all():
        out.append(_item(f"poll{p.id}", "poll", p.published_at or now, p.question_en, p.question_te, url="/polls", tag="poll"))
    return out


def _offers(db: Session, now: datetime) -> list[dict]:
    from .income import _current_offers

    rows = db.scalars(_current_offers(db).order_by(ShopOffer.published_at.desc().nulls_last()).limit(3)).all()
    out = []
    for o in rows:
        p = o.place
        until_en, until_te = f"till {o.ends_on:%-d %b}", f"{o.ends_on:%-d/%-m} వరకు"
        out.append(_item(f"o{o.id}", "offer", o.published_at or now, f"{p.name_en}: {o.title}",
                         f"{p.name_te or p.name_en}: {o.title_te or o.title}",
                         body_en=" · ".join(x for x in (o.details, until_en) if x), body_te=" · ".join(x for x in (o.details, until_te) if x),
                         url="/offers", tag="sponsored"))
    return out


def _local_news(db: Session, now: datetime) -> list[dict]:
    from ..models import LocalNews

    rows = db.scalars(select(LocalNews).where(LocalNews.status == "published", LocalNews.published_at >= now - timedelta(days=3))
                      .order_by(LocalNews.published_at.desc()).limit(5)).all()
    return [_item(f"ln{n.id}", "localnews", n.published_at, n.title, None, body_en=n.place, body_te=n.place,
                  url=f"/local-news/{n.id}", tag=n.category, lang=n.lang, source=n.town.name_en if n.town else None,
                  author=author_tag("news", n.id, n.contact_phone if n.reporter_name else None)) for n in rows]


def _sports(db: Session, now: datetime) -> list[dict]:
    from ..models import Match, Tournament

    rows = db.execute(select(Match, Tournament).join(Tournament).where(
        Tournament.status == "published",
        (Match.status == "live") | ((Match.status == "finished") & (Match.updated_at >= now - timedelta(days=1))))
        .order_by(Match.updated_at.desc()).limit(5)).all()
    out = []
    for m, t in rows:
        live_ = m.status == "live"
        score = " · ".join(x for x in (f"{m.team_a} {m.score_a or ''}".strip(), f"{m.team_b} {m.score_b or ''}".strip()))
        out.append(_item(f"m{m.id}-{m.status}", "sport", m.updated_at, f"{m.team_a} vs {m.team_b}", f"{m.team_a} vs {m.team_b}",
                         body_en=m.result or score, body_te=m.result or score, url=f"/sports/{t.slug}",
                         pinned=False, tag="live" if live_ else t.sport, source=t.name))
    return out


def _bus_alerts(db: Session, now: datetime) -> list[dict]:
    """Buses that passengers say are cancelled or running late today (2+ reports, or 1 cancellation)."""
    from ..models import BusDeparture
    from .buses import status_today

    st = status_today(db)
    out = []
    for dep_id, s in st.items():
        cancelled, late = s["cancelled"] >= 1, s["late"] >= 2
        if not (cancelled or late):
            continue
        d = db.get(BusDeparture, int(dep_id))
        if not d or d.route.status != "published":
            continue
        r, hm = d.route, d.departs.strftime("%H:%M")
        if cancelled and s["cancelled"] >= s["left"]:
            en, te = f"{hm} bus to {r.destination} may be cancelled", f"{hm} {r.destination_te or r.destination} బస్సు రద్దు కావచ్చు"
        elif late:
            mins = s["late_minutes"]
            en = f"{hm} bus to {r.destination} running late" + (f" (~{mins} min)" if mins else "")
            te = f"{hm} {r.destination_te or r.destination} బస్సు ఆలస్యం" + (f" (~{mins} ని.)" if mins else "")
        else:
            continue
        out.append(_item(f"bus{dep_id}-{now:%Y%m%d}", "bus", s["last_at"], en, te,
                         body_en=f"{s['reports']} passenger report(s)", body_te=f"{s['reports']} ప్రయాణికుల సమాచారం",
                         url="/buses", tag="cancelled" if cancelled else "late"))
    return out


def _news(db: Session, now: datetime) -> list[dict]:
    out = []
    for section, n in (("cricket", 6), ("cinema", 6), ("tech", 6), ("jobs", 6)):
        rows = db.scalars(select(NewsItem).join(NewsItem.feed).where(NewsItem.section == section, NewsItem.hidden.is_(False),
                                                 NewsItem.published_at >= now - timedelta(days=2))
                          .order_by(NewsItem.published_at.desc()).limit(n)).all()
        out += [_item(f"x{r.id}", section, r.published_at, r.title, None, url=r.url, external=True,
                      source=r.source_name, lang=r.language) for r in rows]
    return out


TTD_AHEAD = timedelta(days=14)  # a booking opening shows from two weeks before
TTD_AFTER = timedelta(hours=12)  # and for half a day after it opens, like the Tirumala page
MONTHS_TE = ("జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జూలై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్")
WELCOME_BELOW = 3  # the welcome note joins while the town has fewer town items than this


def _when(at: datetime) -> tuple[str, str]:
    at = at.astimezone(svc.local_now().tzinfo)
    clock = at.strftime("%I:%M %p").lstrip("0")
    return f"{at.day} {at:%b}, {clock}", f"{at.day} {MONTHS_TE[at.month - 1]}, {clock}"


def _tirumala(db: Session, now: datetime) -> list[dict]:
    rows = db.scalars(select(TtdRelease).where(TtdRelease.status == "published", TtdRelease.opens_at > now - TTD_AFTER,
                                               TtdRelease.opens_at <= now + TTD_AHEAD)).all()
    out = []
    for r in rows:
        opened = r.opens_at <= now
        en, te = _when(r.opens_at)
        body_en = f"Booking opened {en}" if opened else f"Booking opens {en}"
        body_te = f"బుకింగ్ ప్రారంభమైంది: {te}" if opened else f"బుకింగ్ ప్రారంభం: {te}"
        out.append(_item(f"t{r.id}", "tirumala", r.opens_at if opened else now - timedelta(minutes=3), r.title_en, r.title_te,
                         body_en=body_en, body_te=body_te, url="/tirumala", upcoming=not opened, tag=r.kind))
    return out


INSTA_DAYS = 14


def _instagram(db: Session, now: datetime) -> list[dict]:
    from .instagram import recent

    out = []
    for p in recent(db, now - timedelta(days=INSTA_DAYS)):
        who_en, who_te = (f"@{p.handle} on Instagram", f"ఇన్‌స్టాగ్రామ్‌లో @{p.handle}") if p.handle else ("New on Instagram", "ఇన్‌స్టాగ్రామ్‌లో కొత్తది")
        out.append(_item(f"ig{p.id}", "instagram", p.published_at, who_en, who_te, body_en=p.note, body_te=p.note,
                         url="/instagram", tag="instagram"))
    return out


def _welcome(now: datetime) -> dict:
    """A standing note for a quiet feed, so a new visitor never meets an empty box."""
    return _item("welcome", "welcome", now, "Welcome to Mana Ooru 👋", "మన ఊరుకి స్వాగతం 👋",
                 body_en="Market prices, weather, buses, doctors and emergency numbers, in one place. "
                         "Have town news? Send it to us and we'll share it here.",
                 body_te="మార్కెట్ ధరలు, వాతావరణం, బస్సులు, డాక్టర్లు, అత్యవసర నంబర్లు అన్నీ ఒకే చోట. "
                         "ఊరి వార్త ఉందా? మాకు పంపండి, ఇక్కడ అందరికీ చూపిస్తాం.",
                 url="/local-news/post")


@router.get("/live")
def live(response: Response, db: Session = Depends(get_db)):
    now = svc.local_now()
    items = (_notices(db, now) + _rain(db, now) + _prices(db) + _events(db, now) + _community(db, now) + _greetings(db, now)
             + _local_news(db, now) + _ask(db, now) + _offers(db, now) + _sports(db, now) + _bus_alerts(db, now) + _tirumala(db, now) + _instagram(db, now) + _news(db, now))
    future = now + timedelta(minutes=5)
    for i in items:  # nothing shows as "in the future"
        if i["at"] > future:
            i["at"] = now
    items.sort(key=lambda i: (not i["pinned"], -i["at"].timestamp()))
    response.headers["Cache-Control"] = "public, max-age=30"
    quiet = sum(i["kind"] not in ("cricket", "cinema", "tech", "jobs") for i in items) < WELCOME_BELOW
    items = items[:40]
    if quiet:  # right after any urgent pinned items, so it's seen even when only the first few rows show
        at = sum(i["pinned"] for i in items)
        items = items[:at] + [_welcome(now)] + items[at:39]
    return {"updated_at": datetime.now(timezone.utc), "items": items}


# ---------- Town ticker: one short line per thing worth knowing today, each linking to its page ----------

NEW_SHOP_DAYS = 14
DEADLINE_DAYS = 7
DAYS_TE = ("సోమవారం", "మంగళవారం", "బుధవారం", "గురువారం", "శుక్రవారం", "శనివారం", "ఆదివారం")


def _tick(id_: str, icon: str, kind: str, en: str, te: str | None, url: str) -> dict:
    return {"id": id_, "icon": icon, "kind": kind, "text_en": en, "text_te": te or en, "url": url}


def _day_words(d: date, today: date) -> tuple[str, str]:
    n = (d - today).days
    if n == 0:
        return "today", "ఈరోజు"
    if n == 1:
        return "tomorrow", "రేపు"
    return f"{d:%a} {d.day} {d:%b}", f"{DAYS_TE[d.weekday()]} {d.day} {MONTHS_TE[d.month - 1]}"


def _tick_weather(db: Session, today: date) -> list[dict]:
    row = db.get(SiteSetting, weather_key())
    day = next((d for d in ((row.value or {}).get("days") or []) if d.get("date") == today.isoformat()), None) if row else None
    if not day:  # no fresh forecast: say nothing rather than something old
        return []
    en, te = f"Today {day['min_c']}–{day['max_c']}°C", f"ఈరోజు {day['min_c']}–{day['max_c']}°C"
    if day.get("rest"):  # today's high is no longer known
        now = (row.value.get("current") or {}).get("temp_c")
        if now is None:
            return []
        en, te = f"Now {round(now)}°C", f"ఇప్పుడు {round(now)}°C"
    prob = day.get("rain_prob")
    if (day.get("rain_mm") or 0) >= 1 or (prob or 0) >= 50:
        en += f", rain likely ({prob}%)" if prob is not None else ", rain likely"
        te += f", వర్షం అవకాశం ({prob}%)" if prob is not None else ", వర్షం అవకాశం"
    return [_tick("weather", "🌦️", "weather", en, te, "/weather")]


HEALTH_FRESH = timedelta(days=10)  # the Nipah alert shows while its feeds have news this recent, then goes away by itself


def health_alert_on(db: Session, now: datetime) -> bool:
    return db.scalar(select(NewsItem.id).join(NewsItem.feed).where(NewsItem.section == "health", NewsItem.hidden.is_(False),
                                                                   NewsItem.published_at >= now - HEALTH_FRESH).limit(1)) is not None


def _tick_health(db: Session, now: datetime) -> list[dict]:
    if not health_alert_on(db, now):
        return []
    return [_tick("health-nipah", "🩺", "alert", "Nipah alert: precautions to stay safe, symptoms to watch",
                  "నిపా హెచ్చరిక: సురక్షితంగా ఉండే జాగ్రత్తలు, గమనించాల్సిన లక్షణాలు", "/nipah")]


def _tick_big_story(db: Session, health: list[dict]) -> list[dict]:
    from .. import big_story

    found = big_story.find(db)
    if not found or (health and "nipah" in found["label"].lower()):  # the Nipah alert already says it
        return []
    label, n = found["label"], found["sources"]
    return [_tick("big-story", "🔥", "news", f"Big story: {label} ({n} publishers)", f"పెద్ద వార్త: {label} ({n} పత్రికలు)", "/news/trending")]


def _tick_notices(db: Session, now: datetime) -> list[dict]:
    rows = db.scalars(select(Notice).where(Notice.status == "published", Notice.kind != "exam", Notice.society_id.is_(None),
                                           (Notice.ends_at.is_(None)) | (Notice.ends_at > now), Notice.starts_at <= now + timedelta(days=1))
                      .order_by(Notice.starts_at).limit(3)).all()
    icons = {"power": "⚡", "water": "🚰", "road": "🚧", "health": "🩺"}
    out = []
    for n in rows:
        tomorrow = n.starts_at > now and n.starts_at.astimezone(now.tzinfo).date() > now.date()
        en, te = (f"Tomorrow: {n.title_en}", f"రేపు: {n.title_te or n.title_en}") if tomorrow else (n.title_en, n.title_te)
        out.append(_tick(f"n{n.id}", icons.get(n.kind, "📢"), "notice", en, te, "/notices"))
    return out


def _tick_holidays(db: Session, today: date) -> list[dict]:
    rows = db.scalars(select(Holiday).where(Holiday.status == "published", Holiday.day >= today, Holiday.day <= today + timedelta(days=2))
                      .order_by(Holiday.day).limit(2)).all()
    out = []
    for h in rows:
        w_en, w_te = _day_words(h.day, today)
        what_en, what_te = ("Festival", "పండుగ") if h.kind == "festival" else ("Holiday", "సెలవు")
        out.append(_tick(f"h{h.id}", "🎉" if h.kind == "festival" else "🏫", "holiday", f"{what_en} {w_en}: {h.name_en}",
                         f"{w_te} {what_te}: {h.name_te or h.name_en}", "/holidays"))
    return out


def _tick_deadlines(db: Session, today: date) -> list[dict]:
    from .deadlines import local_text

    rows = db.scalars(select(Deadline).where(Deadline.status == "published", Deadline.last_day >= today,
                                             Deadline.last_day <= today + timedelta(days=DEADLINE_DAYS)).order_by(Deadline.last_day).limit(2)).all()
    out = []
    for d in rows:
        w_en, w_te = _day_words(d.last_day, today)
        out.append(_tick(f"d{d.id}", "📝", "deadline", f"Last date {w_en}: {d.title_en}",
                         f"చివరి తేదీ {w_te}: {local_text(d)[0] or d.title_en}", "/deadlines"))
    return out


def _tick_new_shops(db: Session, now: datetime) -> list[dict]:
    rows = db.execute(select(Place.slug, Place.name_en, Place.name_te, Place.locality).join(Category, Category.id == Place.category_id)
                      .where(Place.status == "published", Place.is_fictional.is_(False), Category.group_key == "shops",
                             Place.created_at >= now - timedelta(days=NEW_SHOP_DAYS))
                      .order_by(Place.created_at.desc()).limit(3)).all()
    out = []
    for slug, en, te, area in rows:
        near = f" · {area}" if area else ""
        out.append(_tick(f"s{slug}", "🏪", "shop", f"New on Mana Ooru: {en}{near}", f"కొత్తగా చేరింది: {te or en}{near}", f"/shops/{slug}"))
    return out


def _tick_offers(db: Session) -> list[dict]:
    from .income import _current_offers

    rows = db.scalars(_current_offers(db).order_by(ShopOffer.published_at.desc().nulls_last()).limit(3)).all()
    return [_tick(f"o{o.id}", "🏷️", "offer", f"{o.place.name_en}: {o.title} till {o.ends_on.day} {o.ends_on:%b}",
                  f"{o.place.name_te or o.place.name_en}: {o.title_te or o.title} {o.ends_on.day} {MONTHS_TE[o.ends_on.month - 1]} వరకు",
                  "/offers") for o in rows]


def _tick_doctors(db: Session, today: date) -> list[dict]:
    wd = today.weekday()
    rules = db.scalars(select(Doctor.opd_hours).where(Doctor.status == "published", Doctor.is_fictional.is_(False))).all()
    n = sum(any(wd in (r.get("days") or []) for r in (rs or [])) for rs in rules)
    if not n:
        return []
    return [_tick("doctors", "🩺", "doctors", f"{n} doctor{'s' if n > 1 else ''} with OPD today",
                  f"ఈరోజు {n} మంది డాక్టర్ల OPD", "/doctors")]


def _tick_tirumala(db: Session, now: datetime) -> list[dict]:
    rows = db.scalars(select(TtdRelease).where(TtdRelease.status == "published", TtdRelease.opens_at > now,
                                               TtdRelease.opens_at <= now + TTD_AHEAD).order_by(TtdRelease.opens_at).limit(2)).all()
    out = []
    for r in rows:
        en, te = _when(r.opens_at)
        out.append(_tick(f"t{r.id}", "🛕", "tirumala", f"{r.title_en}: booking opens {en}", f"{r.title_te or r.title_en}: బుకింగ్ {te}",
                         "/tirumala"))
    return out


def _tick_always(db: Session, today: date) -> list[dict]:
    """Lines that are true every day, so the strip never shows just one thing: today's sun times and
    Rahu kalam (worked out, not typed in), today's games when they're on, and ways to take part."""
    from .. import suntimes
    from .games import state as games_state
    from .quiz import state as quiz_state

    def ampm(hm: str) -> str:  # "17:50" -> "5:50 pm", as on the home page
        hh, mm = map(int, hm.split(":"))
        return f"{(hh % 12) or 12}:{mm:02d} {'am' if hh < 12 else 'pm'}"

    out = []
    h = locations.here()
    if h.latitude is not None and h.longitude is not None and (tm := suntimes.for_day(today, h.latitude, h.longitude)):
        r = f"{ampm(tm['rahu']['start'])} – {ampm(tm['rahu']['end'])}"
        out.append(_tick("rahu", "🕉️", "timings", f"Rahu kalam today {r}", f"ఈరోజు రాహుకాలం {r}", "/today"))
        out.append(_tick("sun", "🌅", "timings", f"Sunrise {ampm(tm['sunrise'])} · Sunset {ampm(tm['sunset'])}",
                         f"సూర్యోదయం {ampm(tm['sunrise'])} · సూర్యాస్తమయం {ampm(tm['sunset'])}", "/today"))
    if games_state(db)["on"]:
        out.append(_tick("play", "🧩", "game", "Today's word game is ready: keep your streak", "నేటి పదం ఆట సిద్ధం: మీ వరుస కొనసాగించండి", "/play"))
    if quiz_state(db)["on"]:
        out.append(_tick("quiz", "❓", "game", "This week's town quiz: 5 questions", "ఈ వారం ఊరి క్విజ్: 5 ప్రశ్నలు", "/quiz"))
    out += [
        _tick("cta-shop", "🏪", "invite", f"Have a shop in {h.name_en}? Add it free", f"{h.name_te or h.name_en}లో దుకాణం ఉందా? ఉచితంగా చేర్చండి", "/list-your-shop"),
        _tick("cta-property", "🏡", "invite", "Selling a plot or house, or renting one out? Post free", "స్థలం, ఇల్లు అమ్మకం లేదా అద్దెకు? ఉచితంగా పెట్టండి", "/property/post"),
        _tick("cta-tech", "🤖", "invite", "Learn AI and coding free: courses, tools and job news", "ఏఐ, కోడింగ్ ఉచితంగా నేర్చుకోండి: కోర్సులు, టూల్స్, ఉద్యోగ వార్తలు", "/tech"),
        _tick("cta-90s", "📼", "invite", "Remember the 90s? Tap what you remember 🙋", "90లు గుర్తున్నాయా? మీకు గుర్తున్నవి నొక్కండి 🙋", "/90s"),
        _tick("cta-alerts", "🔔", "invite", "Power cuts and prices straight to your phone: get alerts", "కరెంట్ కోతలు, ధరలు నేరుగా మీ ఫోన్‌కు: అలర్ట్స్ పొందండి", "/alerts"),
        _tick("cta-report", "📣", "invite", "Power cut, no water, road blocked? Report it", "కరెంట్ లేదా? నీళ్లు రాలేదా? రోడ్డు మూసుకుపోయిందా? తెలియజేయండి", "/report"),
    ]
    return out


@router.get("/ticker")
def ticker(response: Response, db: Session = Depends(get_db)):
    """Short lines for the scrolling strip under the Home hero. Only real items: an empty list hides the strip."""
    now = svc.local_now()
    today = now.date()
    icons = {"tomato": "🍅", "onion": "🧅", "groundnut": "🥜", "chilli": "🌶️", "cotton": "☁️"}
    from .. import market_page
    market = market_page.shown(db)  # the market page's own choice: another market when the town's sends nothing, and then it is named
    m_en, m_te, _ = market_page._name(market)
    at_en, at_te = ("", "") if market == locations.here().mandi_market else (f" · {m_en}", f" · {m_te}")
    prices = [_tick(f"p{i}", next((v for k, v in icons.items() if k in en.lower()), "🌾"), "price", f"{en} {p_en}{at_en}", f"{te} {p_te}{at_te}", "/market-prices")
              for i, (en, te, p_en, p_te, _) in enumerate(_price_rows(db, market))]
    health = _tick_health(db, now)
    items = (health + _tick_big_story(db, health) + _tick_notices(db, now) + _tick_weather(db, today) + prices[:6] + _tick_holidays(db, today) + _tick_tirumala(db, now)
             + _tick_new_shops(db, now) + _tick_offers(db) + _tick_deadlines(db, today) + _tick_doctors(db, today))
    response.headers["Cache-Control"] = "public, max-age=60"
    # News first; the everyday lines fill the rest so the strip is never one item on repeat.
    return {"items": (items[:16] + _tick_always(db, today))[:22]}
