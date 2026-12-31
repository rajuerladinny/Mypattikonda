"""Daily history behind Admin -> Stats -> System health.

The web process counts requests in memory (runtime_health.monitor) and adds them to today's row every 15 minutes and
when it stops. A row holds totals only: no address, town, person or error text. Days are India days. A day with no row
means nothing was recorded, which is not the same as zero requests.
"""

from __future__ import annotations

import asyncio
import logging
import re
from datetime import date, datetime, timedelta

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from . import ops, transfer
from .config import get_settings
from .models import HealthDay, SiteSetting
from .runtime_health import IST, SPEEDS_MS, monitor, tracked

log = logging.getLogger(__name__)
EVERY_SECONDS = 900
BILLS_KEY = "hosting_bills"
MIN_GROWTH_DAYS = 7  # fewer days than this say nothing about where storage is heading


def today() -> date:
    return datetime.now(IST).date()


_MERGE = text("""
INSERT INTO health_days AS h (day, requests, errors, speeds, job_failures, connections_peak, db_bytes, backup_bytes, transfer)
VALUES (:day, :requests, :errors, :speeds, :job_failures, :peak, :db_bytes, :backup_bytes, CAST(:transfer AS bigint[]))
ON CONFLICT (day) DO UPDATE SET
  requests = h.requests + excluded.requests, errors = h.errors + excluded.errors,
  job_failures = h.job_failures + excluded.job_failures,
  speeds = array(SELECT a + b FROM unnest(h.speeds, excluded.speeds) WITH ORDINALITY AS t(a, b, n) ORDER BY n),
  connections_peak = greatest(h.connections_peak, excluded.connections_peak),
  db_bytes = coalesce(excluded.db_bytes, h.db_bytes), backup_bytes = coalesce(excluded.backup_bytes, h.backup_bytes),
  transfer = CASE WHEN excluded.transfer IS NULL THEN h.transfer WHEN h.transfer IS NULL THEN excluded.transfer
    ELSE array(SELECT coalesce(a, 0) + coalesce(b, 0)
               FROM unnest(h.transfer, excluded.transfer) WITH ORDINALITY AS t(a, b, n) ORDER BY n) END,
  updated_at = now()
""")
_NOTHING = {"requests": 0, "errors": 0, "job_failures": 0, "speeds": [0] * (len(SPEEDS_MS) + 1)}


def _merge(db: Session, day: date, add: dict | None = None, peak: int = 0, db_bytes: int | None = None,
           backup_bytes: int | None = None) -> None:
    """Add counts to a day's row in one statement, so two processes (an old and a new deploy) can both write."""
    db.execute(_MERGE, {"day": day, "transfer": None, **(add or _NOTHING), "peak": peak, "db_bytes": db_bytes, "backup_bytes": backup_bytes})


def save(db: Session) -> None:
    """Move what this process has counted into the daily rows. If the database refuses, nothing counted is lost."""
    pending = monitor.take_pending()
    try:
        now = today()
        used = db.scalar(text("select count(*) from pg_stat_activity where backend_type = 'client backend'"))
        for day, add in pending.items():
            if day != now:
                _merge(db, day, add)
        _merge(db, now, pending.get(now), peak=used, db_bytes=ops.database_bytes(db))
        db.commit()
    except Exception:
        monitor.put_back(pending)
        raise


def record_backup_size(db: Session, size: int) -> None:
    _merge(db, today(), backup_bytes=size)
    db.commit()


def p95_ms(speeds: list[int]) -> int | None:
    """The limit that 95% of the day's answers stayed under; SPEEDS_MS[-1] + 1 when some of them took longer."""
    total, seen = sum(speeds), 0
    if not total:
        return None
    for limit, count in zip([*SPEEDS_MS, SPEEDS_MS[-1] + 1], speeds):
        seen += count
        if seen >= total * 0.95:
            return limit
    return None


def growth(rows: list[HealthDay]) -> dict:
    """How fast the database grows, and when it would reach the warning size at that pace. None when unknown."""
    sized = [r for r in rows if r.db_bytes is not None]
    if not sized or (sized[-1].day - sized[0].day).days < MIN_GROWTH_DAYS:
        return {"db_bytes_per_day": None, "db_days_left": None}
    xs = [(r.day - sized[0].day).days for r in sized]
    ys = [r.db_bytes for r in sized]
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    room = get_settings().db_limit_gb * 1024**3 * ops.SIZE_WARN_PCT / 100 - ys[-1]
    left = max(0, int(room / slope)) if slope > 0 else None
    return {"db_bytes_per_day": round(slope), "db_days_left": left if left is not None and left <= 3650 else None}


def bills(db: Session) -> dict[str, int]:
    row = db.get(SiteSetting, BILLS_KEY)
    return dict(sorted((row.value or {}).items())) if row else {}


def set_bill(db: Session, month: str, rupees: int | None) -> dict[str, int]:
    if not re.fullmatch(r"20\d\d-(0[1-9]|1[0-2])", month) or month > f"{today():%Y-%m}":
        raise ValueError("Choose this month or an earlier one")
    kept = bills(db)
    kept.pop(month, None)
    if rupees is not None:
        kept[month] = rupees
    db.merge(SiteSetting(key=BILLS_KEY, value=kept))
    db.commit()
    return bills(db)


def trends(db: Session, days: int) -> dict:
    end = today()
    rows = list(db.scalars(select(HealthDay).where(HealthDay.day > end - timedelta(days=days)).order_by(HealthDay.day)))
    return {
        "from": (end - timedelta(days=days - 1)).isoformat(), "to": end.isoformat(),
        "db_limit_bytes": int(get_settings().db_limit_gb * 1024**3), "slowest_ms": SPEEDS_MS[-1],
        "days": [{"day": r.day.isoformat(), "requests": r.requests, "errors": r.errors, "p95_ms": p95_ms(r.speeds),
                  "job_failures": r.job_failures, "connections_peak": r.connections_peak, "db_bytes": r.db_bytes,
                  "backup_bytes": r.backup_bytes, "traffic": transfer.breakdown(r.transfer)} for r in rows],
        **growth(rows), "bills": [{"month": m, "rupees": v} for m, v in bills(db).items()],
    }


def _save_once() -> None:
    from .db import SessionLocal

    with SessionLocal() as db:
        save(db)


def _save_found(look_up: bool = True) -> None:
    from . import found
    from .db import SessionLocal

    with SessionLocal() as db:
        found.save(db, look_up)


async def loop() -> None:
    while True:
        await asyncio.sleep(EVERY_SECONDS)
        try:
            await asyncio.to_thread(tracked("history", _save_once))
        except Exception:  # noqa: BLE001 - the counts are kept and tried again
            log.exception("health history could not be saved")
        try:
            await asyncio.to_thread(tracked("found", _save_found))
        except Exception:  # noqa: BLE001 - what was read is kept and tried again
            log.exception("what search engines read could not be saved")


def save_at_stop() -> None:
    try:
        _save_once()
    except Exception:  # noqa: BLE001 - stopping must never hang on this
        log.exception("health history could not be saved at stop")
    try:
        _save_found(look_up=False)  # DNS could keep the old version waiting
    except Exception:  # noqa: BLE001
        log.exception("what search engines read could not be saved at stop")
