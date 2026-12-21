"""Restore failure paths. No network or live database operations."""
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from app import backup


@pytest.fixture
def restore(monkeypatch):
    settings = SimpleNamespace(database_url="postgresql://redacted@invalid/db", backup_bucket="fixture")
    monkeypatch.setattr(backup, "get_settings", lambda: settings)
    bucket = Mock()
    bucket.list_objects_v2.return_value = {"Contents": [{"Key": "backups/test.dump", "LastModified": 1}]}
    for name in ("drop_public_schema", "open_public_schema", "table_count"):
        monkeypatch.setattr(backup, name, Mock(return_value=0))
    monkeypatch.setattr(backup, "subprocess", SimpleNamespace(run=Mock()))
    return bucket


def result(code=0, stdout=b""):
    return SimpleNamespace(returncode=code, stdout=stdout, stderr=b"private row")


def test_restore_error_is_fatal_and_redacted(restore):
    backup.subprocess.run.return_value = result(1)
    with pytest.raises(SystemExit, match="restore failed") as exc:
        backup.restore_latest(client=restore)
    assert "private" not in str(exc.value) and "redacted" not in str(exc.value)
    assert "--single-transaction" in backup.subprocess.run.call_args.args[0]
    backup.open_public_schema.assert_not_called()


def test_empty_restore_cannot_succeed(restore):
    backup.subprocess.run.return_value = result()
    with pytest.raises(SystemExit, match="no public tables"):
        backup.restore_latest(client=restore)
    backup.open_public_schema.assert_not_called()


def test_download_failure_preserves_target(restore):
    restore.download_file.side_effect = OSError("unavailable")
    with pytest.raises(OSError):
        backup.restore_latest(client=restore, replace=True)
    backup.drop_public_schema.assert_not_called()


@pytest.mark.parametrize("results", [
    [result(1)],
    [result(0, b"unrelated database")],
    [result(0, b"1; 1259 1 TABLE public alembic_version owner"), result(1)],
])
def test_preflight_preserves_target(restore, results):
    backup.subprocess.run.side_effect = results
    with pytest.raises(SystemExit):
        backup.restore_latest(client=restore, replace=True)
    backup.drop_public_schema.assert_not_called()
    backup.open_public_schema.assert_not_called()
