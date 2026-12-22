"""Daily database backup.

    python -m app.backup

Runs pg_dump (custom format) and keeps it either in BACKUP_DIR or, when BACKUP_BUCKET is set,
in that private S3-compatible bucket under backups/. Backups older than BACKUP_KEEP_DAYS are
deleted. See docs/RELEASE_CHECKLIST.md for the isolated recovery drill.

Moving to a new, empty database: set RESTORE_LATEST=1 on the backup job (with DATABASE_URL pointing at the new
database) and run it once. It downloads the newest backup from BACKUP_BUCKET and restores it, and refuses to touch a
database that already has tables, unless RESTORE_REPLACE=yes is set too: then everything in the public schema is
dropped after archive preflight. That drop is separate from the restore transaction. Only use replacement on a
disposable target. RESTORE_NAME=pattikonda-2026-12-20-2031.dump picks an older backup instead of the newest.
Every restore signs all editors out (see sign_everyone_out). Remove the flags afterwards so the job goes back to making backups.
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


def size_of(where: str, client=None) -> int:
    """The size of the backup just written, as the place it was written to reports it."""
    if not where.startswith("s3://"):
        return Path(where).stat().st_size
    s = get_settings()
    if client is None:
        import boto3

        client = boto3.client("s3", endpoint_url=s.s3_endpoint_url or None, region_name=s.s3_region or None)
    bucket, key = where.removeprefix("s3://").split("/", 1)
    return client.head_object(Bucket=bucket, Key=key)["ContentLength"]


def record_size(where: str, client=None) -> None:
    """Add the backup's size to the daily history. Kept apart from record_status, which the outage alarm relies on."""
    try:
        from . import health_history
        from .db import SessionLocal

        size = size_of(where, client)
        with SessionLocal() as db:
            health_history.record_backup_size(db, size)
        print(f"Backup size: {size / 1024**2:.1f} MB")
    except Exception as exc:  # noqa: BLE001
        print("Could not record the backup size:", exc)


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


def latest_key(client, bucket: str, name: str | None = None) -> str:
    """The newest backup, or the one called `name`, for damage that was noticed only after another backup was made."""
    listing = client.list_objects_v2(Bucket=bucket, Prefix=PREFIX).get("Contents", [])
    dumps = [o for o in listing if o["Key"].endswith(".dump")]
    if not dumps:
        raise SystemExit(f"no backups in s3://{bucket}/{PREFIX}")
    if name:
        if PREFIX + name not in {o["Key"] for o in dumps}:
            raise SystemExit(f"no backup called {name}. There are: " + ", ".join(sorted(o["Key"].removeprefix(PREFIX) for o in dumps)))
        return PREFIX + name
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


def sign_everyone_out() -> None:
    """A backup also brings back sign-ins that were cancelled after it was made, such as a stolen editor session.
    A step far beyond any number in use cancels every session from before the restore."""
    import psycopg

    with psycopg.connect(libpq_url(get_settings().database_url)) as conn:
        if conn.execute("select to_regclass('public.admin_users')").fetchone()[0]:
            conn.execute("update admin_users set token_version = coalesce(token_version, 0) + 1000")


def _pg_restore(args: list[str], archive: Path, stage: str) -> bytes:
    # Never include the command (database credentials) or stderr (possibly row data) in job logs.
    result = subprocess.run(["pg_restore", *args, str(archive)], capture_output=True)
    if result.returncode:
        raise SystemExit(f"pg_restore {stage} failed (exit {result.returncode})")
    return result.stdout


def restore_latest(client=None, replace: bool = False, name: str | None = None) -> str:
    """Restore the newest backup (or the one called `name`) from the bucket into an EMPTY database (moving to a new host). With replace,
    the database's public schema is dropped first."""
    s = get_settings()
    if not s.backup_bucket:
        raise SystemExit("BACKUP_BUCKET is not set")
    if (n := table_count()) > 0 and not replace:
        raise SystemExit(f"refusing to restore: the database already has {n} tables")
    import boto3

    client = client or boto3.client("s3", endpoint_url=s.s3_endpoint_url or None, region_name=s.s3_region or None)
    key = latest_key(client, s.backup_bucket, name)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "backup.dump"
        client.download_file(s.backup_bucket, key, str(path))
        options = ["--no-owner", "--no-acl", "--exit-on-error"]
        if replace:
            catalogue = _pg_restore(["--list"], path, "catalogue")
            if not any(b" TABLE public alembic_version " in line for line in catalogue.splitlines()):
                raise SystemExit("refusing replacement: archive lacks the migration table")
            # Read the data blocks too. A truncated dump may still have a valid catalogue.
            _pg_restore([*options, "--file", os.devnull], path, "preflight")
            drop_public_schema()
        _pg_restore([*options, "--single-transaction", "-d", libpq_url(s.database_url)], path, "restore")
    restored = table_count()
    if not restored:
        raise SystemExit("restore failed: no public tables found")
    open_public_schema()
    sign_everyone_out()
    return f"restored s3://{s.backup_bucket}/{key}: {restored} tables"


if __name__ == "__main__":
    if os.environ.get("FIX_GRANTS") == "1":
        open_public_schema()
        print("public schema opened to every login of this database")
    elif os.environ.get("RESTORE_LATEST") == "1":
        print(restore_latest(replace=os.environ.get("RESTORE_REPLACE") == "yes", name=os.environ.get("RESTORE_NAME") or None))
    else:
        where = run()
        print("Backup written to", where)
        record_status(where)
        record_size(where)
