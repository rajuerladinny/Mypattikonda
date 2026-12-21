"""Daily database backup.

    python -m app.backup

Runs pg_dump (custom format) and keeps it either in BACKUP_DIR or, when BACKUP_BUCKET is set,
in that private S3-compatible bucket under backups/. Backups older than BACKUP_KEEP_DAYS are
deleted. Restore with: pg_restore --clean --no-owner -d "$DATABASE_URL" pattikonda-YYYY-MM-DD.dump

Moving to a new, empty database: set RESTORE_LATEST=1 on the backup job (with DATABASE_URL pointing at the new
database) and run it once. It downloads the newest backup from BACKUP_BUCKET and restores it, and refuses to touch a
database that already has tables, unless RESTORE_REPLACE=yes is set too: then everything in the public schema is
dropped first (for a database the website has only just filled with its built-in content). Remove RESTORE_LATEST afterwards so the job goes back to making backups.
FIX_GRANTS=1 only re-grants the public schema and its tables to every login (see open_public_schema).
Photos are already in object storage; enable versioning on that bucket to protect them too.
"""

from __future__ import annotations

import os
import subprocess
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .config import get_settings

PREFIX = "backups/"


def libpq_url(sqlalchemy_url: str) -> str:
    return sqlalchemy_url.replace("postgresql+psycopg://", "postgresql://", 1)


def dump(target: Path) -> None:
    subprocess.run(["pg_dump", "--format=custom", "--no-owner", f"--file={target}",
                    libpq_url(get_settings().database_url)], check=True, capture_output=True)


def run(now: datetime | None = None, client=None) -> str:
    s = get_settings()
    now = now or datetime.now(timezone.utc)
    name = f"pattikonda-{now:%Y-%m-%d-%H%M}.dump"
    cutoff = now - timedelta(days=s.backup_keep_days)
    if s.backup_bucket:
        import boto3

        client = client or boto3.client("s3", endpoint_url=s.s3_endpoint_url or None, region_name=s.s3_region or None)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / name
            dump(path)
            client.upload_file(str(path), s.backup_bucket, PREFIX + name)
        listing = client.list_objects_v2(Bucket=s.backup_bucket, Prefix=PREFIX).get("Contents", [])
        for obj in listing:
            # Never delete the backup just written, whatever the clocks say.
            if obj["Key"] != PREFIX + name and obj["LastModified"] < cutoff:
                client.delete_object(Bucket=s.backup_bucket, Key=obj["Key"])
        return f"s3://{s.backup_bucket}/{PREFIX}{name}"
    s.backup_dir.mkdir(parents=True, exist_ok=True)
    path = s.backup_dir / name
    dump(path)
    for old in s.backup_dir.glob("pattikonda-*.dump"):
        if old != path and datetime.fromtimestamp(old.stat().st_mtime, timezone.utc) < cutoff:
            old.unlink()
    os.chmod(path, 0o600)
    return str(path)


def record_status(where: str) -> None:
    """Note the backup in site_settings for /api/health/status. A failure here never fails the backup itself."""
    try:
        from . import ops
        from .db import SessionLocal

        with SessionLocal() as db:
            info = ops.record_backup(db, where)
        print(f"Database size: {info['db_bytes'] / 1024**2:.0f} MB")
    except Exception as exc:  # noqa: BLE001
        print("Could not record the backup status:", exc)


def table_count() -> int:
    import psycopg

    with psycopg.connect(libpq_url(get_settings().database_url)) as conn:
        return conn.execute("select count(*) from information_schema.tables where table_schema = 'public'").fetchone()[0]


def latest_key(client, bucket: str) -> str:
    listing = client.list_objects_v2(Bucket=bucket, Prefix=PREFIX).get("Contents", [])
    dumps = [o for o in listing if o["Key"].endswith(".dump")]
    if not dumps:
        raise SystemExit(f"no backups in s3://{bucket}/{PREFIX}")
    return max(dumps, key=lambda o: (o["LastModified"], o["Key"]))["Key"]  # names carry the date too


def drop_public_schema() -> None:
    import psycopg

    with psycopg.connect(libpq_url(get_settings().database_url), autocommit=True) as conn:
        conn.execute("drop schema public cascade")
        conn.execute("create schema public")
    open_public_schema()


GRANTS = (
    "grant usage, create on schema public to public",
    "grant all on all tables in schema public to public",
    "grant all on all sequences in schema public to public",
    "alter default privileges in schema public grant all on tables to public",
    "alter default privileges in schema public grant all on sequences to public",
)


def open_public_schema() -> None:
    """Let every login of this database use the public schema and its tables. A schema made with `create schema`
    (and tables restored with --no-owner) belong to the job's login only, so a website logging in as another user
    of the same database would see no tables at all. Render databases only accept internal connections."""
    import psycopg

    with psycopg.connect(libpq_url(get_settings().database_url), autocommit=True) as conn:
        for sql in GRANTS:
            conn.execute(sql)


def restore_latest(client=None, replace: bool = False) -> str:
    """Restore the newest backup from the bucket into an EMPTY database (moving to a new host). With replace,
    the database's public schema is dropped first."""
    s = get_settings()
    if not s.backup_bucket:
        raise SystemExit("BACKUP_BUCKET is not set")
    if (n := table_count()) > 0 and not replace:
        raise SystemExit(f"refusing to restore: the database already has {n} tables")
    import boto3

    client = client or boto3.client("s3", endpoint_url=s.s3_endpoint_url or None, region_name=s.s3_region or None)
    key = latest_key(client, s.backup_bucket)
    if replace:
        drop_public_schema()
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / Path(key).name
        client.download_file(s.backup_bucket, key, str(path))
        # --no-owner/--no-acl: the old host's roles don't exist here. Errors about such extras are reported, not fatal.
        done = subprocess.run(["pg_restore", "--no-owner", "--no-acl", "-d", libpq_url(s.database_url), str(path)],
                              capture_output=True, text=True)
        if done.returncode:
            print("pg_restore reported:", done.stderr[-4000:])
    open_public_schema()
    return f"restored s3://{s.backup_bucket}/{key}: {table_count()} tables"


if __name__ == "__main__":
    if os.environ.get("FIX_GRANTS") == "1":
        open_public_schema()
        print("public schema opened to every login of this database")
    elif os.environ.get("RESTORE_LATEST") == "1":
        print(restore_latest(replace=os.environ.get("RESTORE_REPLACE") == "yes"))
    else:
        where = run()
        print("Backup written to", where)
        record_status(where)
