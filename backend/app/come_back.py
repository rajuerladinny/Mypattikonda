"""Did it work? (M24, part 4): do more people come back since "This week" writes itself and Sunday's message goes out?

Built from daily totals only. A phone says once a day whether it has been here on an earlier day, so "came back" counts
visits, not people: someone who comes on three days counts three times.

The weeks before are compared with the full weeks after, and a change is named only when it is bigger than chance
alone would easily give. It shows whether things moved, not why."""

from __future__ import annotations

from datetime import date, timedelta
from math import sqrt

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import services as svc
from .models import Arrival, PageStat, PromoStat, PushSubscription, VisitStat

STARTED = date(2026, 12, 28)  # the first full week with the page, the Sunday message and dated events
WEEKS = 8        # shown, this week included
COMPARE = 4      # weeks at most on each side
MIN_WEEKS = 2    # full weeks needed on each side
MIN_VISITS = 100 # visits needed on each side
PAGE = "/this-week"


def _sum(db: Session, table, column, start: date, end: date, *where) -> int:
    return int(db.scalar(select(func.coalesce(func.sum(column), 0)).where(table.day >= start, table.day < end, *where)) or 0)


def _week(db: Session, start: date) -> dict:
    from .routers.growth import SHARE_CARDS

    end = start + timedelta(days=7)
    return {
        "start": start.isoformat(),
        "visits": _sum(db, VisitStat, VisitStat.visitors, start, end),
        "came_back": _sum(db, VisitStat, VisitStat.returning, start, end),
        "page": _sum(db, PageStat, PageStat.views, start, end, PageStat.path == PAGE),
        "sent_on": _sum(db, PromoStat, PromoStat.clicks, start, end, PromoStat.kind == "share", PromoStat.target_id == SHARE_CARDS["week"]),
        "message_taps": _sum(db, Arrival, Arrival.people, start, end, Arrival.source == "alert", Arrival.path == PAGE),
        "alert_taps": _sum(db, Arrival, Arrival.people, start, end, Arrival.source == "alert"),
    }


def verdict(before: list[tuple[int, int]], after: list[tuple[int, int]]) -> dict:
    """(visits, came back) for each full week on either side of STARTED."""
    def side(weeks):
        visits, back = (sum(w[i] for w in weeks) for i in (0, 1))
        return visits, back, (back / visits if visits else 0)

    (n1, b1, p1), (n2, b2, p2) = side(before), side(after)
    out = {"before_pct": round(100 * p1) if n1 >= MIN_VISITS else None, "after_pct": round(100 * p2) if n2 >= MIN_VISITS else None,
           "before_weeks": len(before), "after_weeks": len(after)}
    if len(before) < MIN_WEEKS:
        return {**out, "answer": "no_before"}
    if len(after) < MIN_WEEKS:
        return {**out, "answer": "wait"}
    if min(n1, n2) < MIN_VISITS:
        return {**out, "answer": "few"}
    p = (b1 + b2) / (n1 + n2)
    margin = 2 * sqrt(p * (1 - p) * (1 / n1 + 1 / n2))
    return {**out, "answer": "same" if abs(p2 - p1) <= margin else "more" if p2 > p1 else "fewer"}


def report(db: Session) -> dict:
    today = svc.local_today()
    monday = today - timedelta(days=today.weekday())
    first = db.scalar(select(func.min(VisitStat.day)))
    starts = [monday - timedelta(days=7 * i) for i in range(WEEKS)]
    weeks = [_week(db, s) for s in starts if first and s + timedelta(days=6) >= first]

    def pairs(mondays):
        return [(w["visits"], w["came_back"]) for w in (_week(db, m) for m in mondays)]

    # A week that began before counting did is not a full week.
    before = [m for m in (STARTED - timedelta(days=7 * i) for i in range(2, COMPARE + 2)) if first and m >= first]
    after = [m for m in starts[1:] if m >= STARTED][:COMPARE]
    return {
        "weeks": weeks,  # newest first; the first one is still running
        "phones": db.scalar(select(func.count()).select_from(PushSubscription).where(PushSubscription.topics.contains(["week"]))) or 0,
        "answer_from": (STARTED + timedelta(days=7 * MIN_WEEKS)).isoformat(),
        **verdict(pairs(before), pairs(after)),
    }
