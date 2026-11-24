"""Daily database backup.

    python -m app.backup

Runs pg_dump (custom format) and keeps it either in BACKUP_DIR or, when BACKUP_BUCKET is set,
in that private S3-compatible bucket under backups/. Backups older than BACKUP_KEEP_DAYS are
deleted. Restore with: pg_restore --clean --no-owner -d "$DATABASE_URL" pattikonda-YYYY-MM-DD.dump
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


if __name__ == "__main__":
    print("Backup written to", run())
