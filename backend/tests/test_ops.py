"""Outage alarm support: /api/health/status, the backup record, and the narrow starter-town fixes."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update

from app import locations, ops
from app.models import Location


def test_status_without_a_backup_is_not_ok(client):
    r = client.get("/api/health/status")
    assert r.status_code == 200
    body = r.json()
    assert body["backup_ok"] is False and body["ok"] is False and body["last_backup_at"] is None
    assert body["db_bytes"] > 0 and body["size_ok"] is True


def test_recent_backup_is_ok_and_old_one_is_not(db):
    now = datetime.now(timezone.utc)
    info = ops.record_backup(db, "s3://bucket/backups/pattikonda-2026-12-21-2031.dump", now=now - timedelta(hours=7))
    assert info["last_backup"] == "pattikonda-2026-12-21-2031.dump"
    s = ops.status(db, now=now)
    assert s["backup_ok"] is True and s["backup_age_hours"] == 7.0 and s["ok"] is True
    assert ops.status(db, now=now + timedelta(hours=30))["backup_ok"] is False


def test_database_over_80_percent_warns(db, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "db_limit_gb", ops.database_bytes(db) / 1024**3 / 0.9)  # 90% used
    s = ops.status(db)
    assert s["size_ok"] is False and 89 < s["db_used_pct"] < 91


def test_vijayawada_prices_come_from_ntr_district_but_editor_changes_stay(db):
    db.execute(update(Location).where(Location.slug == "vijayawada").values(mandi_district="Krishna"))
    locations.ensure_starter_locations(db)
    assert db.scalar(select(Location.mandi_district).where(Location.slug == "vijayawada")) == "NTR"
    db.execute(update(Location).where(Location.slug == "vijayawada").values(mandi_district="Somewhere"))
    locations.ensure_starter_locations(db)
    assert db.scalar(select(Location.mandi_district).where(Location.slug == "vijayawada")) == "Somewhere"
