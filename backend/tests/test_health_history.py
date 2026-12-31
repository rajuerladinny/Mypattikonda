"""Daily health history: totals add up across processes, survive a database failure, and stay with admins."""
from datetime import timedelta
from unittest.mock import Mock

import pytest

from app import backup, health_history as hh, runtime_health as rh
from app.models import HealthDay

URL = "/api/admin/runtime-health/trends"


@pytest.fixture
def stats(monkeypatch):
    s = rh.RuntimeHealth()
    monkeypatch.setattr(hh, "monitor", s)
    monkeypatch.setattr(rh, "monitor", s)
    return s


def add_day(db, ago, **values):
    speeds = values.pop("speeds", [0] * (len(rh.SPEEDS_MS) + 1))
    db.add(HealthDay(day=hh.today() - timedelta(days=ago), speeds=speeds, **values))
    db.commit()


def test_two_processes_add_to_the_same_day(db, stats, monkeypatch):
    for i in range(20):
        stats.record(0.04 if i < 18 else 2.5, 500 if i == 0 else 200)
    stats.job("news", False)
    stats.job("news", True)
    hh.save(db)
    hh.save(db)  # nothing new: must not count twice
    other = rh.RuntimeHealth()  # the next deploy
    monkeypatch.setattr(hh, "monitor", other)
    other.record(20, 503)
    hh.save(db)
    [day] = hh.trends(db, 30)["days"]
    assert (day["requests"], day["errors"], day["job_failures"]) == (21, 2, 1)
    assert day["p95_ms"] == 3000 and day["db_bytes"] > 0 and day["connections_peak"] >= 1
    assert db.query(HealthDay).one().speeds[0] == 18 and db.query(HealthDay).one().speeds[-1] == 1


def test_counts_survive_a_failed_save(db, stats):
    stats.record(0.1, 200)
    broken = Mock()
    broken.scalar.side_effect = RuntimeError("database down")
    with pytest.raises(RuntimeError):
        hh.save(broken)
    stats.record(0.1, 500)
    hh.save(db)
    [day] = hh.trends(db, 30)["days"]
    assert (day["requests"], day["errors"]) == (2, 1)


def test_speed_is_the_limit_most_answers_stayed_under():
    none = [0] * (len(rh.SPEEDS_MS) + 1)
    assert hh.p95_ms(none) is None
    assert hh.p95_ms([95, 0, 0, 5] + none[4:]) == 50
    assert hh.p95_ms([94, 0, 0, 6] + none[4:]) == 300
    assert hh.p95_ms(none[:-1] + [1]) == rh.SPEEDS_MS[-1] + 1


def test_growth_needs_a_week_and_says_when_storage_fills(db):
    add_day(db, 3, db_bytes=100)
    add_day(db, 0, db_bytes=400)
    assert hh.trends(db, 30)["db_bytes_per_day"] is None
    gb = 1024**3  # the limit in tests is 5 GB, the warning at 4 GB
    add_day(db, 10, db_bytes=2 * gb)
    db.query(HealthDay).filter_by(day=hh.today()).one().db_bytes = 3 * gb
    db.query(HealthDay).filter_by(day=hh.today() - timedelta(days=3)).one().db_bytes = int(2.7 * gb)
    db.commit()
    t = hh.trends(db, 30)
    assert t["db_bytes_per_day"] == pytest.approx(gb / 10, rel=0.01) and t["db_days_left"] in (9, 10)
    assert [d["day"] for d in t["days"]] == sorted(d["day"] for d in t["days"]) and len(t["days"]) == 3
    db.query(HealthDay).update({HealthDay.db_bytes: gb})
    db.commit()
    t = hh.trends(db, 30)
    assert t["db_bytes_per_day"] == 0 and t["db_days_left"] is None


def test_backup_size_joins_the_day_and_never_breaks_the_backup(db, stats, tmp_path, capsys):
    dump = tmp_path / "pattikonda-x.dump"
    dump.write_bytes(b"x" * 1234)
    backup.record_size(str(dump))
    hh.save(db)  # must not wipe it
    assert hh.trends(db, 7)["days"][0]["backup_bytes"] == 1234
    client = Mock()
    client.head_object.return_value = {"ContentLength": 99}
    assert backup.size_of("s3://bucket/backups/a.dump", client) == 99
    client.head_object.assert_called_once_with(Bucket="bucket", Key="backups/a.dump")
    backup.record_size(str(tmp_path / "missing.dump"))
    assert "Could not record" in capsys.readouterr().out


def test_only_admins_see_trends_and_enter_bills(client, editor, writer):
    bill = "/api/admin/runtime-health/bill"
    month = f"{hh.today():%Y-%m}"
    assert client.get(URL).status_code in (401, 403)
    assert client.get(URL, headers=writer).status_code == 403
    assert client.put(bill, json={"month": month, "rupees": 1}, headers=writer).status_code == 403
    assert client.get(URL + "?days=2", headers=editor).status_code == 422
    assert client.put(bill, json={"month": month, "rupees": 1450}, headers=editor).json() == {month: 1450}
    client.put(bill, json={"month": "2026-01", "rupees": 900}, headers=editor)
    r = client.get(URL, headers=editor)
    assert r.json()["bills"] == [{"month": "2026-01", "rupees": 900}, {"month": month, "rupees": 1450}]
    assert "no-store" in r.headers["cache-control"]
    for wrong in ("2099-01", "2026-13", "hello"):
        assert client.put(bill, json={"month": wrong, "rupees": 5}, headers=editor).status_code == 422
    assert client.put(bill, json={"month": month, "rupees": -5}, headers=editor).status_code == 422
    assert client.put(bill, json={"month": month}, headers=editor).json() == {"2026-01": 900}


def test_daily_transfer_is_additive_and_missing_history_is_unknown(db, stats):
    from app.transfer import GROUPS

    add_day(db, 1)
    images = GROUPS.index("images")
    stats.record_transfer(images, 4_000_000_000)
    hh.save(db)
    stats.record_transfer(images, 100)
    pending = stats.take_pending()
    stats.record_transfer(images, 15)
    stats.put_back(pending)
    hh.save(db)
    hh.record_backup_size(db, 300)
    before, after = hh.trends(db, 7)["days"]
    assert before["traffic"] is None
    assert after["traffic"] == {"images": {"count": 3, "bytes": 4_000_000_115}}
