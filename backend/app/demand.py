"""How a town or city is doing (M12): what people look for and don't find, which areas and kinds of places they want,
and how visits change from week to week.

Everything comes from the daily totals (visits, page views, searches); no visitor data exists to look at. The totals
count searches, not people, so a single search text is shown only when it was asked at least SMALL times on two
different days. Rarer ones are only counted together, by kind of place.

The guess for next week is tested before it is shown. Each method is tried on the weeks already past, and one is used
only when it was clearly closer than the simple baseline, "the same as this week"."""

from __future__ import annotations

from datetime import timedelta
from functools import lru_cache

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import area_places, city_search, locations
from . import services as svc
from .models import BusRoute, PageStat, Place, SearchStat, VisitStat

DAYS = 28
SMALL = 5            # fewer searches than this, or all on one day: not shown by name
SMALL_AREA = 10      # views of an area's page
SMALL_WEEK = 30      # visitors a week, before a change or a guess means anything
WEEKS = 12
MIN_TESTS = 4        # past weeks a guess is tried on
CLEARLY = 0.9        # a method must miss by at most 90% of what the baseline misses by
RECHECK = 15         # not-found searches looked up again, because the place may have been added since
PILOT = "kodigehalli%"  # the pilot's own category counts, reported by /admin/launch-stats


@lru_cache(maxsize=4096)
def _kinds(query: str) -> tuple[str, ...]:
    """The kinds of places a search asks for ("medical shop near me" → pharmacies)."""
    return tuple(dict.fromkeys(c for w in city_search.keywords(query) if len(w) > 2 for c in city_search.categories(w)))


def found_now(db: Session, query: str) -> bool:
    """Would the search page find something for this today?"""
    cond = svc.search_condition(query)
    if cond is not None and db.scalar(svc.public_places_query().where(cond).with_only_columns(Place.id).limit(1)):
        return True
    like = f"%{query}%"
    if db.scalar(select(BusRoute.id).where(BusRoute.status == "published", BusRoute.destination.ilike(like)
                                           | BusRoute.destination_te.ilike(like) | BusRoute.boarding_point.ilike(like)).limit(1)):
        return True
    return bool(len(query) >= 2 and city_search.search(db, city_search.CityQuery(q=query)))


def guess(weeks: list[int]) -> dict | None:
    """Next week's number from complete past weeks, oldest first. None while there is too little to test it on."""
    methods = {"same": lambda h: h[-1], "average": lambda h: sum(h[-4:]) / len(h[-4:]), "trend": lambda h: max(0, 2 * h[-1] - h[-2])}
    tests = range(2, len(weeks))
    if len(tests) < MIN_TESTS or min(weeks[-2:]) < SMALL_WEEK:
        return None
    miss = {m: sum(abs(f(weeks[:i]) - weeks[i]) for i in tests) / len(tests) for m, f in methods.items()}
    best = min(("average", "trend"), key=miss.get)
    used = best if miss[best] < CLEARLY * miss["same"] else "same"
    value = methods[used](weeks)
    return {"value": round(value), "low": max(0, round(value - miss[used])), "high": round(value + miss[used]),
            "method": used, "miss": round(miss[used]), "baseline_miss": round(miss["same"]), "tested": len(tests)}


def _weeks(db: Session, today) -> list[dict]:
    """The last complete weeks (seven days ending yesterday, and the ones before), oldest first, from the first day
    anything was counted."""
    start = today - timedelta(days=7 * WEEKS)
    where = lambda t: (t.day >= start, t.day < today)  # noqa: E731
    days: dict = {}
    for key, table, col, extra in (("visitors", VisitStat, VisitStat.visitors, ()), ("views", PageStat, PageStat.views, ()),
                                   ("searches", SearchStat, SearchStat.searches, (SearchStat.query.not_like(PILOT),))):
        for day, n in db.execute(select(table.day, func.sum(col)).where(*where(table), *extra).group_by(table.day)):
            days.setdefault(day, {})[key] = int(n)
    if not days:
        return []
    out = []
    for w in range(WEEKS):
        a = start + timedelta(days=7 * w)
        if a < min(days):  # a week that began before counting did would look like growth
            continue
        week = [days.get(a + timedelta(days=d), {}) for d in range(7)]
        out.append({"start": a.isoformat(), **{k: sum(d.get(k, 0) for d in week) for k in ("visitors", "views", "searches")}})
    return out


def _change(now: int, before: int, small: int) -> int | None:
    return round(100 * (now - before) / before) if min(now, before) >= small else None


def report(db: Session) -> dict:
    today = svc.local_today()
    since, before = today - timedelta(days=DAYS), today - timedelta(days=2 * DAYS)
    recent = SearchStat.day >= since
    rows = db.execute(select(
        SearchStat.query, func.coalesce(func.sum(SearchStat.searches).filter(recent), 0),
        func.coalesce(func.sum(SearchStat.searches).filter(~recent), 0),
        func.count().filter(recent, SearchStat.searches > 0), func.coalesce(func.max(SearchStat.results).filter(recent), 0),
    ).where(SearchStat.day >= before, SearchStat.day < today, SearchStat.query.not_like(PILOT)).group_by(SearchStat.query)).all()

    total = missed_total = hidden = 0
    top, missed, kinds = [], [], {}
    for q, n, old, days, results in sorted(rows, key=lambda r: (-r[1], r[0])):
        n, old = int(n), int(old)
        total += n
        missed_total += 0 if results else n
        for c in _kinds(q):
            k = kinds.setdefault(c, [0, 0, 0])
            k[0] += n
            k[1] += old
            k[2] += 0 if results else n
        if n < SMALL or days < 2:
            hidden += n
            continue
        item = {"query": q, "searches": n, "change_pct": _change(n, old, SMALL)}
        (top if results else missed).append(item)
    for item in missed[:RECHECK]:
        item["found_now"] = found_now(db, item["query"])

    lang = locations.here().second_lang
    areas = []
    names = {p["slug"]: p for p in area_places.near_pages(db)} if area_places.city_of(locations.here().slug) else {}
    if names:
        for path, n, old in db.execute(select(
                PageStat.path, func.coalesce(func.sum(PageStat.views).filter(PageStat.day >= since), 0),
                func.coalesce(func.sum(PageStat.views).filter(PageStat.day < since), 0),
        ).where(PageStat.day >= before, PageStat.day < today, PageStat.path.like("/near/%")).group_by(PageStat.path)):
            page = names.get(path.removeprefix("/near/"))
            if page and n >= SMALL_AREA:
                areas.append({"slug": page["slug"], "name": page["name"], "name_local": page["name_local"], "views": int(n),
                              "change_pct": _change(int(n), int(old), SMALL_AREA)})
        areas.sort(key=lambda a: (-a["views"], a["name"]))

    weeks = _weeks(db, today)
    last, prev = (weeks[-1], weeks[-2]) if len(weeks) > 1 else (weeks[-1] if weeks else None, None)
    return {
        "days": DAYS, "small": SMALL, "searches": total, "missed_searches": missed_total, "hidden_searches": hidden,
        "missed": missed[:RECHECK], "top": top[:10],
        "kinds": [{"category": c, "label": area_places.category_label(c), "label_local": area_places.category_label(c, lang),
                   "searches": n, "missed": m, "change_pct": _change(n, old, SMALL)}
                  for c, (n, old, m) in sorted(kinds.items(), key=lambda kv: (-kv[1][0], kv[0])) if n >= SMALL][:10],
        "areas": areas[:10], "city": bool(names), "weeks": weeks,
        "change_pct": {k: _change(last[k], prev[k], SMALL_WEEK) if last and prev else None for k in ("visitors", "views", "searches")},
        "next_week": guess([w["visitors"] for w in weeks]), "needs": {"weeks": MIN_TESTS + 2, "visitors": SMALL_WEEK},
    }
