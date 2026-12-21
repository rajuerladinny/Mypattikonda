"""CI-only recovery exercise. Uses a fresh PostgreSQL 17 service and disposable test roles."""
import os
import shutil
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from time import monotonic
from unittest.mock import patch

import psycopg


def url(database, user="drill_restore"):
    return f"postgresql://{user}:fixture@drilldb:5432/{database}"


class Archive:
    """Local stand-in for object storage. Never access a real bucket."""

    def __init__(self, path):
        self.path = path

    def list_objects_v2(self, **kwargs):
        return {"Contents": [{"Key": "backups/synthetic.dump", "LastModified": 1}]}

    def download_file(self, bucket, key, path):
        shutil.copyfile(self.path, path)


def snapshot(dsn):
    with psycopg.connect(dsn) as conn:
        return (
            conn.execute("select version_num from alembic_version order by 1").fetchall(),
            conn.execute("select location_id, count(*) from area_places group by 1 order by 1").fetchall(),
            conn.execute("select ref_id, name from area_places order by 1, 2").fetchall(),
            conn.execute("select count(*) from pg_tables where schemaname='public'").fetchone(),
        )


def main():
    if os.getenv("GITHUB_ACTIONS") != "true" or not __debug__:
        raise SystemExit("Run only in the isolated CI job with assertions enabled")
    # Fixed service host and test-only URLs. No shared or externally supplied database.
    with psycopg.connect(url("postgres"), autocommit=True) as conn:
        assert conn.info.server_version // 10000 == 17
        conn.execute("create role drill_web login password 'fixture'")
        conn.execute("create database drill_target")
        conn.execute("create database drill_broken")

    source = url("drill_source")
    os.environ["DATABASE_URL"] = source
    subprocess.run(["alembic", "upgrade", "head"], check=True)
    from app import area_places, backup, locations
    from app.config import get_settings
    from app.db import SessionLocal, engine
    from app.models import AreaPlace, Location

    with SessionLocal() as db:
        for slug, status in (("fixture-one", "published"), ("fixture-two", "draft")):
            town = Location(slug=slug, name_en=slug, name_te=slug, district="Test", latitude=12,
                            longitude=77, mandi_market="Test", status=status)
            db.add(town)
            db.flush()
            db.add(AreaPlace(location_id=town.id, ref_id=slug, area="fixture-city", list="retail",
                             name="Original", category="shops", type="shop", locality="Test", band=100,
                             lat=12, lon=77, pos_source="osm", pos_accuracy=15))
        db.commit()
    with psycopg.connect(source) as conn:
        conn.execute("update area_places set name='Edited' where ref_id='fixture-one'")
    expected = snapshot(source)
    assert expected[0] and ("fixture-one", "Edited") in expected[2]
    engine.dispose()

    with tempfile.TemporaryDirectory() as directory:
        archive = Path(directory) / "synthetic.dump"
        started = datetime.now(timezone.utc)
        backup.dump(archive)
        subprocess.run(["pg_restore", "--list", str(archive)], check=True, stdout=subprocess.DEVNULL)
        size = archive.stat().st_size
        target = url("drill_target")
        settings = get_settings().model_copy(update={"database_url": target, "backup_bucket": "fixture"})
        before = monotonic()
        with patch.object(backup, "get_settings", return_value=settings):
            backup.restore_latest(client=Archive(archive))
            duration = monotonic() - before
            try:
                backup.restore_latest(client=Archive(archive))
            except SystemExit as exc:
                assert "already has" in str(exc)
            else:
                raise AssertionError("populated target accepted")

        web = url("drill_target", "drill_web")
        assert snapshot(web) == expected
        with psycopg.connect(web) as conn:
            assert conn.execute("select current_user").fetchone()[0] == "drill_web"
            assert conn.execute("update area_places set name='Write test' where ref_id='fixture-one'").rowcount == 1
            conn.rollback()
        assert snapshot(web) == expected

        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker
        from app import db as database
        from app.main import health

        restored = create_engine(web.replace("postgresql://", "postgresql+psycopg://"))
        sessions = sessionmaker(bind=restored)
        with patch.object(database, "SessionLocal", sessions), sessions() as db:
            assert health() == {"ok": True}
            locations.refresh(db)
            published = {town.slug for town in locations.published()}
            assert "fixture-one" in published and "fixture-two" not in published
            for slug in ("fixture-one", "fixture-two"):
                with locations.using(slug):
                    assert [p["id"] for p in area_places.nearby(db, 12, 77, 1000)] == [slug]
        restored.dispose()

        # A valid catalogue with missing data blocks must fail and roll back all schema writes.
        with archive.open("r+b") as file:
            file.truncate(size // 2)
        broken = settings.model_copy(update={"database_url": url("drill_broken")})
        with patch.object(backup, "get_settings", return_value=broken):
            try:
                backup.restore_latest(client=Archive(archive))
            except SystemExit as exc:
                assert "pg_restore restore failed" in str(exc)
            else:
                raise AssertionError("truncated archive accepted")
            assert backup.table_count() == 0

    age = (datetime.now(timezone.utc) - started).total_seconds()
    print(f"Synthetic PG17 drill passed. Archive {size} bytes, {expected[3][0]} tables, "
          f"restore {duration:.2f}s, snapshot age {age:.2f}s (simulated potential loss window).")


if __name__ == "__main__":
    main()
