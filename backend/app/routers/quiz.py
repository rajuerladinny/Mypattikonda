"""The weekly town quiz: five multiple-choice questions, new every Monday, the same for the whole town.

Every question is made from information already published on the site and checked by editors: this
week's market prices, bus and train timings, holidays, history and the town's own places. Nothing is
invented: a question only exists when the site holds the answer, and the three wrong options are other
real values of the same kind (another bus time, another holiday's date). Each answer links to the page it
came from, so the quiz is also a tour of the site. The week's questions are fixed the first time anyone
opens the quiz, so later edits never change a week already started.

Results are anonymous (score and time only, in the same table as Padham) for "you beat 70% of the town".
An admin switches the quiz on per town after reading the preview in Admin → Games.
"""

from __future__ import annotations

import hashlib
import random
from datetime import date, time, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import locations, mandi, price_trends
from .. import services as svc
from ..auth import require_admin, require_editor
from ..db import get_db
from ..models import AdminUser, BusDeparture, BusRoute, GameResult, HistoryEntry, Holiday, SiteSetting, Train
from ..ratelimit import limit

router = APIRouter(prefix="/api", tags=["quiz"])

GAME = "quiz"
KEY = "game_quiz"
LAUNCH = date(2026, 11, 30)  # a Monday: quiz 1
QUESTIONS = 5
KEEP_DAYS = 180


def week_of(day: date) -> date:
    return day - timedelta(days=day.weekday())


def number(week: date) -> int:
    return (week - LAUNCH).days // 7 + 1


def _settings(db: Session) -> dict:
    row = db.get(SiteSetting, locations.key(KEY))
    return dict((row.value if row else None) or {})


def state(db: Session) -> dict:
    s = _settings(db)
    return {"on": bool(s.get("on")), "checked_by": s.get("checked_by"), "on_since": s.get("on_since")}


# ---------- making questions ----------

def _clock(t: time) -> str:
    h = t.hour % 12 or 12
    return f"{h}:{t.minute:02d} {'am' if t.hour < 12 else 'pm'}"


def _day(d: date) -> str:
    return f"{d.day} {d.strftime('%b')} ({d.strftime('%a')})"


def _q(kind: str, en: str, te: str, answer: dict, wrong: list[dict], link: str, rng: random.Random) -> dict | None:
    """A question with the answer and three different wrong options, shuffled."""
    seen, opts = {answer["en"]}, []
    for w in wrong:
        if w["en"] not in seen:
            seen.add(w["en"])
            opts.append(w)
        if len(opts) == 3:
            break
    if len(opts) < 3:
        return None
    options = [answer, *opts]
    rng.shuffle(options)
    return {"kind": kind, "en": en, "te": te, "options": options, "answer": options.index(answer), "link": link}


def _opt(en: str, te: str | None = None) -> dict:
    return {"en": en, "te": te or en}


def _prices(db: Session, today: date, rng: random.Random) -> list[dict]:
    here = locations.here()
    if here.mandi_market not in mandi.MARKETS:
        return []
    m_en, m_te = mandi.MARKETS[here.mandi_market]
    items = [dict(x, per_kg=x["average"] if x["unit"] == "kg" else x["average"] / 100)  # quintal prices are per 100 kg
             for x in price_trends.week(db, here.mandi_market, today) if x["days"] >= 2]
    out = []
    if len(items) >= 4:
        four = rng.sample(items, 4)
        if sorted(x["per_kg"] for x in four)[-1] == sorted(x["per_kg"] for x in four)[-2]:
            four = []  # a tie has no single right answer
    if len(items) >= 4 and four:
        top = max(four, key=lambda x: x["per_kg"])
        q = _q("price-high", f"Which of these cost the most per kg at {m_en} market this week?",
               f"ఈ వారం {m_te} మార్కెట్‌లో కిలోకు ఎక్కువ ధర దేనికి?",
               _opt(top["name_en"], top["name_te"]), [_opt(x["name_en"], x["name_te"]) for x in four if x is not top],
               "/market-prices", rng)
        out += [q] if q else []
    moved = [x for x in items if x["change_pct"] is not None]
    if len(moved) >= 4:
        four = rng.sample(moved, 4)
        up = max(four, key=lambda x: x["change_pct"])
        if up["change_pct"] > 0 and sum(x["change_pct"] == up["change_pct"] for x in four) == 1:
            q = _q("price-up", f"At {m_en} market, which price went up the most this week?",
                   f"{m_te} మార్కెట్‌లో ఈ వారం ఏ ధర ఎక్కువగా పెరిగింది?",
                   _opt(up["name_en"], up["name_te"]), [_opt(x["name_en"], x["name_te"]) for x in four if x is not up],
                   "/farmers", rng)
            out += [q] if q else []
    return out


def _buses(db: Session, rng: random.Random) -> list[dict]:
    here = locations.here()
    rows = db.execute(select(BusRoute, BusDeparture).join(BusDeparture).where(BusRoute.status == "published")
                      .order_by(BusRoute.id, BusDeparture.departs)).all()
    first: dict[int, tuple[BusRoute, time]] = {}
    times = sorted({d.departs for _, d in rows})
    for r, d in rows:
        if not d.days or len(set(d.days)) == 7:  # "first bus" only counts buses that run every day
            first.setdefault(r.id, (r, d.departs))
    out = []
    for r, t in rng.sample(list(first.values()), min(2, len(first))):
        wrong = [_opt(_clock(x)) for x in rng.sample(times, len(times)) if x != t]
        q = _q("bus-first", f"When does the first bus from {here.name_en} to {r.destination} leave?",
               f"{here.name_te} నుంచి {r.destination_te or r.destination}కు మొదటి బస్సు ఎన్నింటికి?",
               _opt(_clock(t)), wrong, f"/buses/{r.slug}", rng)
        out += [q] if q else []
    return out


def _trains(db: Session, rng: random.Random) -> list[dict]:
    rows = [t for t in db.scalars(select(Train).where(Train.status == "published")).all() if t.departs]
    if len(rows) < 4:
        return []
    t = rng.choice(rows)
    q = _q("train", f"What time does the {t.name} ({t.number}) leave our station?",
           f"{t.name_te or t.name} ({t.number}) మన స్టేషన్ నుంచి ఎన్నింటికి బయలుదేరుతుంది?",
           _opt(_clock(t.departs)), [_opt(_clock(x.departs)) for x in rng.sample(rows, len(rows)) if x.departs != t.departs],
           "/trains", rng)
    return [q] if q else []


def _holidays(db: Session, today: date, rng: random.Random) -> list[dict]:
    rows = db.scalars(select(Holiday).where(Holiday.status == "published", Holiday.day >= today,
                                            Holiday.day <= today + timedelta(days=180))).all()
    if len(rows) < 4:
        return []
    h = rng.choice(rows[: max(4, len(rows) // 2)])
    q = _q("holiday", f"When is {h.name_en}?", f"{h.name_te or h.name_en} ఎప్పుడు?",
           _opt(_day(h.day)), [_opt(_day(x.day)) for x in rng.sample(rows, len(rows)) if x.day != h.day], "/holidays", rng)
    return [q] if q else []


def _history(db: Session, rng: random.Random) -> list[dict]:
    rows = [h for h in db.scalars(select(HistoryEntry).where(HistoryEntry.status == "published")).all() if h.period_label]
    if len(rows) < 4:
        return []
    h = rng.choice(rows)
    q = _q("history", f"When was this? “{h.title_en}”", f"ఇది ఎప్పుడు? “{h.title_te or h.title_en}”",
           _opt(h.period_label), [_opt(x.period_label) for x in rng.sample(rows, len(rows))], "/stories", rng)
    return [q] if q else []


def _places(db: Session, rng: random.Random) -> list[dict]:
    places = [p for p in db.scalars(svc.public_places_query()).all() if not p.is_fictional]
    by_cat: dict[int, list] = {}
    for p in places:
        by_cat.setdefault(p.category_id, []).append(p)
    out = []
    cats = [ps for ps in by_cat.values() if len(places) - len(ps) >= 3]
    if cats:
        ps = rng.choice(cats)
        p = rng.choice(ps)
        c = p.category
        others = [x for x in rng.sample(places, len(places)) if x.category_id != c.id]
        q = _q("place-kind", f"Which of these is listed under “{c.name_en}”?", f"వీటిలో “{c.name_te or c.name_en}”లో ఉన్నది ఏది?",
               _opt(p.name_en, p.name_te), [_opt(x.name_en, x.name_te) for x in others], svc.place_path(p), rng)
        out += [q] if q else []
    named = [p for p in places if p.name_te]
    if len(named) >= 4:
        p = rng.choice(named)
        q = _q("place-name", f"How is “{p.name_en}” written in the local language?", f"“{p.name_en}” తెలుగులో ఎలా రాస్తారు?",
               _opt(p.name_te), [_opt(x.name_te) for x in rng.sample(named, len(named)) if x.name_te != p.name_te],
               svc.place_path(p), rng)
        out += [q] if q else []
    return out


COMMON = {"sri", "swamy", "swami", "temple", "devi", "and", "the", "shiva", "samadhi", "brindavana"}


def _gives_away(deity: str, name: str) -> bool:
    """True when two names share a real word, e.g. a place named after its deity, or two near-identical deities.
    Words count as shared when their first five letters match (Mahanandi / Mahanandeeswara)."""
    stems = lambda x: {w[:5] for w in ({w.strip("(),.").lower() for w in x.split()} - COMMON) if len(w) >= 4}
    return bool(stems(deity) & stems(name))


def _visit(db: Session, rng: random.Random) -> list[dict]:
    """Questions from the checked travel details on the places-to-visit pages: deity, district, distance."""
    places = [p for p in db.scalars(svc.public_places_query()).all() if not p.is_fictional]
    out = []
    gods = {}
    for p in places:
        t = p.travel or {}
        if t.get("deity_en"):
            gods.setdefault(t["deity_en"], (p, t))
    shown = {k: v for k, v in gods.items() if not _gives_away(k, v[0].name_en)}
    if len(gods) >= 4 and shown:
        p, t = shown[rng.choice(sorted(shown))]
        q = _q("visit-deity", f"Who is worshipped at {p.name_en}?", f"{p.name_te or p.name_en}లో కొలువైన దైవం ఎవరు?",
               _opt(t["deity_en"], t.get("deity_te")),
               [_opt(x["deity_en"], x.get("deity_te")) for _, x in (gods[k] for k in rng.sample(sorted(gods), len(gods)))
                if not _gives_away(x["deity_en"], t["deity_en"])],  # no near-copies of the answer
               svc.place_path(p), rng)
        out += [q] if q else []
    # (No festival question: a festival missing from our list may still be celebrated there.)
    districts = {}
    for p in places:
        t = p.travel or {}
        if t.get("district") and t.get("deity_en"):
            districts.setdefault(t["district"], []).append(p)
    if len(districts) >= 4:
        d = rng.choice(sorted(districts))
        p = rng.choice(districts[d])
        q = _q("visit-district", f"In which district is {p.name_en}?", f"{p.name_te or p.name_en} ఏ జిల్లాలో ఉంది?",
               _opt(d), [_opt(x) for x in rng.sample(sorted(districts), len(districts)) if x != d], svc.place_path(p), rng)
        out += [q] if q else []
    far = [(p, km) for p in places if (p.travel or {}) and (km := svc.town_km(p)) is not None and km >= 5]
    if len(far) >= 4:
        pick: list = []
        for p, km in rng.sample(far, len(far)):  # four places at clearly different distances
            if all(abs(km - k) >= 10 for _, k in pick):
                pick.append((p, km))
            if len(pick) == 4:
                break
        if len(pick) == 4:
            pick.sort(key=lambda x: -x[1])
            here = locations.here()
            q = _q("visit-far", f"Which of these is farthest from {here.name_en}?", f"వీటిలో {here.name_te or here.name_en}కు అత్యంత దూరంలో ఉన్నది ఏది?",
                   _opt(pick[0][0].name_en, pick[0][0].name_te), [_opt(x.name_en, x.name_te) for x, _ in pick[1:]], "/visit", rng)
            out += [q] if q else []
    return out


def candidates(db: Session, week: date) -> list[dict]:
    """Every question the site's checked data can make this week, mixed so no kind repeats early."""
    seed = int(hashlib.sha256(f"{locations.here().slug}:quiz:{week.isoformat()}".encode()).hexdigest(), 16)
    rng = random.Random(seed)
    today = svc.local_today()
    groups = [_prices(db, today, rng), _buses(db, rng), _trains(db, rng), _holidays(db, today, rng),
              _history(db, rng), _places(db, rng), _visit(db, rng)]
    rng.shuffle(groups)
    out = []
    while any(groups):  # one of each kind first, then seconds
        for g in groups:
            if g:
                out.append(g.pop(0))
    return out


def questions(db: Session, week: date) -> list[dict] | None:
    """The week's five questions, fixed (stored) the first time anyone opens the quiz that week."""
    key = locations.key(f"{KEY}:{week.isoformat()}")
    row = db.get(SiteSetting, key)
    if row is None:
        qs = candidates(db, week)[:QUESTIONS]
        if len(qs) < QUESTIONS:
            return None
        db.execute(insert(SiteSetting).values(key=key, value={"questions": qs}).on_conflict_do_nothing(index_elements=["key"]))
        db.commit()
        row = db.get(SiteSetting, key)
    return row.value["questions"]


def _stats(db: Session, week: date, score: int | None = None, seconds: int | None = None) -> dict:
    rows = db.execute(select(GameResult.hints, GameResult.seconds).where(GameResult.game == GAME, GameResult.day == week)).all()
    # hints holds the number of wrong answers: fewer is better, then faster
    out: dict = {"players": len(rows), "average": round(sum(QUESTIONS - w for w, _ in rows) / len(rows), 1) if rows else None}
    if score is not None and seconds is not None and len(rows) > 1:
        me = (QUESTIONS - score, seconds)
        beaten = sum(1 for r in rows if (r[0], r[1]) > me)
        out["better_than_pct"] = round(100 * beaten / (len(rows) - 1))
    return out


# ---------- public ----------


@router.get("/games/quiz")
def quiz(db: Session = Depends(get_db)):
    if not state(db)["on"]:
        return {"enabled": False}
    today = svc.local_today()
    week = week_of(today)
    qs = questions(db, week)
    if not qs:
        return {"enabled": False}
    return {"enabled": True, "week": week.isoformat(), "number": number(week),
            "next": (week + timedelta(days=7)).isoformat(), "questions": qs, "stats": _stats(db, week)}


class ResultIn(BaseModel):
    week: date
    score: int = Field(ge=0, le=QUESTIONS)
    seconds: int = Field(ge=1, le=24 * 3600)


@router.post("/games/quiz/result", dependencies=[Depends(limit("game-result", 30, 3600))])
def quiz_result(data: ResultIn, db: Session = Depends(get_db)):
    today = svc.local_today()
    week = week_of(today)
    if not state(db)["on"] or data.week != week:
        raise HTTPException(422, "Only this week's quiz counts.")
    db.add(GameResult(game=GAME, day=week, seconds=data.seconds, hints=QUESTIONS - data.score))
    db.execute(delete(GameResult).where(GameResult.game == GAME, GameResult.day < today - timedelta(days=KEEP_DAYS)))
    db.commit()
    return _stats(db, week, data.score, data.seconds)


# ---------- admin ----------


@router.get("/admin/quiz", dependencies=[Depends(require_editor)])
def admin_quiz(db: Session = Depends(get_db)):
    week = week_of(svc.local_today())
    stored = db.get(SiteSetting, locations.key(f"{KEY}:{week.isoformat()}"))
    preview = stored.value["questions"] if stored else candidates(db, week)[:QUESTIONS]
    return {**state(db), "number": number(week), "fixed": stored is not None, "questions": preview,
            "available": len(candidates(db, week)), "needed": QUESTIONS, "stats": _stats(db, week)}


class SwitchIn(BaseModel):
    on: bool


@router.put("/admin/quiz", dependencies=[Depends(require_admin)])
def switch_quiz(data: SwitchIn, db: Session = Depends(get_db), user: AdminUser = Depends(require_admin)):
    if data.on and len(candidates(db, week_of(svc.local_today()))) < QUESTIONS:
        raise HTTPException(422, "The site does not hold enough checked information for 5 questions yet "
                                 "(publish bus timings, holidays, prices or places first).")
    value = {"on": data.on, "checked_by": user.name if data.on else None,
             "on_since": svc.local_today().isoformat() if data.on else None}
    db.execute(insert(SiteSetting).values(key=locations.key(KEY), value=value)
               .on_conflict_do_update(index_elements=["key"], set_={"value": value}))
    db.commit()
    return admin_quiz(db)
