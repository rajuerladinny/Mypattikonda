import os
import time
from datetime import datetime, timedelta, timezone

import boto3
import pytest
from moto import mock_aws

from app import backup
from app.config import get_settings
from app.storage import S3Storage


@pytest.fixture
def aws_env(monkeypatch):
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "test")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "test")
    monkeypatch.setenv("AWS_DEFAULT_REGION", "ap-south-1")


def test_s3_storage_roundtrip(aws_env):
    with mock_aws():
        boto3.client("s3", region_name="ap-south-1").create_bucket(
            Bucket="photos", CreateBucketConfiguration={"LocationConstraint": "ap-south-1"})
        st = S3Storage("photos", "https://media.example.com/", region="ap-south-1")
        st.save("photos/a-480.webp", b"data")
        head = st.client.head_object(Bucket="photos", Key="photos/a-480.webp")
        assert head["ContentType"] == "image/webp" and "immutable" in head["CacheControl"]
        assert st.exists("photos/a-480.webp") and st.url("photos/a-480.webp") == "https://media.example.com/photos/a-480.webp"
        st.delete("photos/a-480.webp")
        assert not st.exists("photos/a-480.webp")


def test_local_backup_runs_pg_dump(tmp_path, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "backup_bucket", None)
    monkeypatch.setattr(s, "backup_dir", tmp_path)
    old = tmp_path / "pattikonda-2000-01-01-0000.dump"
    old.write_bytes(b"old")
    os.utime(old, (time.time() - 40 * 86400,) * 2)
    out = backup.run()
    data = open(out, "rb").read()
    assert data.startswith(b"PGDMP") and not old.exists()


def test_s3_backup_upload_and_retention(aws_env, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "backup_bucket", "private-backups")
    monkeypatch.setattr(s, "s3_endpoint_url", None)
    monkeypatch.setattr(s, "s3_region", "ap-south-1")
    with mock_aws():
        client = boto3.client("s3", region_name="ap-south-1")
        client.create_bucket(Bucket="private-backups", CreateBucketConfiguration={"LocationConstraint": "ap-south-1"})
        client.put_object(Bucket="private-backups", Key="backups/old.dump", Body=b"x")
        future = datetime.now(timezone.utc) + timedelta(days=40)  # makes the existing object 40 days old
        out = backup.run(now=future, client=client)
        keys = [o["Key"] for o in client.list_objects_v2(Bucket="private-backups", Prefix="backups/")["Contents"]]
        assert out.startswith("s3://private-backups/backups/pattikonda-") and keys == [out.split("private-backups/")[1]]


def test_restore_picks_newest_backup_and_never_touches_a_database_with_tables(aws_env, monkeypatch):
    import pytest

    s = get_settings()
    monkeypatch.setattr(s, "backup_bucket", "private-backups")
    with mock_aws():
        client = boto3.client("s3", region_name="ap-south-1")
        client.create_bucket(Bucket="private-backups", CreateBucketConfiguration={"LocationConstraint": "ap-south-1"})
        for name in ("pattikonda-2026-12-19-2031.dump", "pattikonda-2026-12-20-2031.dump"):
            client.put_object(Bucket="private-backups", Key="backups/" + name, Body=b"PGDMP")
        assert backup.latest_key(client, "private-backups") == "backups/pattikonda-2026-12-20-2031.dump"
        assert backup.table_count() > 0  # the test database
        with pytest.raises(SystemExit, match="refusing to restore"):
            backup.restore_latest(client=client)


def test_open_public_schema_lets_every_login_use_the_tables():
    import psycopg

    backup.open_public_schema()
    with psycopg.connect(backup.libpq_url(get_settings().database_url)) as conn:
        acl = conn.execute("select nspacl::text from pg_namespace where nspname = 'public'").fetchone()[0]
        assert "=UC/" in acl  # usage and create for PUBLIC, i.e. every login
