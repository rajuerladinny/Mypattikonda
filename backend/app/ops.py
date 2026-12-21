"""Operational status for the outage alarm (.github/workflows/uptime.yml).

The backup job records each backup in site_settings["ops_status"]; GET /api/health/status reports the database size
against the plan's disk and how old the last backup is. Nothing personal or secret is in it.
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import text
from sqlalchemy.orm import Session

from .config import get_settings

KEY = "ops_status"
BACKUP_MAX_AGE_HOURS = 30  # the job runs every 24 h; a missed night shows up the next morning
SIZE_WARN_PCT = 80.0


def database_bytes(db: Session) -> int:
    return int(db.execute(text("select pg_database_size(current_database())")).scalar_one())


def record_backup(db: Session, key: str, size: int | None = None, now: datetime | None = None) -> dict:
    from .models import SiteSetting

    now = now or datetime.now(timezone.utc)
    value = {"last_backup_at": now.isoformat(), "last_backup": key.rsplit("/", 1)[-1], "last_backup_bytes": size,
             "db_bytes": database_bytes(db)}
    row = db.get(SiteSetting, KEY)
    if row is None:
        db.add(SiteSetting(key=KEY, value=value))
    else:
        row.value = value
    db.commit()
    return value


def status(db: Session, now: datetime | None = None) -> dict:
    from .models import SiteSetting

    now = now or datetime.now(timezone.utc)
    limit = int(get_settings().db_limit_gb * 1024**3)
    used = database_bytes(db)
    pct = round(100 * used / limit, 1) if limit else 0.0
    row = db.get(SiteSetting, KEY)
    last = (row.value or {}).get("last_backup_at") if row else None
    age = round((now - datetime.fromisoformat(last)).total_seconds() / 3600, 1) if last else None
    backup_ok = age is not None and age <= BACKUP_MAX_AGE_HOURS
    size_ok = pct < SIZE_WARN_PCT
    return {"ok": backup_ok and size_ok, "db_bytes": used, "db_limit_bytes": limit, "db_used_pct": pct,
            "size_ok": size_ok, "last_backup_at": last, "backup_age_hours": age, "backup_ok": backup_ok}
