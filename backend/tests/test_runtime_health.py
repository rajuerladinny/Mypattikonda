"""Operational monitoring must recover and must not collect request or exception text."""
import asyncio
from unittest.mock import Mock

import pytest

from app import runtime_health as rh


def test_window_alerts_and_recovery(monkeypatch):
    db = Mock()
    db.execute.return_value.one.return_value = (85, 100)
    clock = [1000]
    monkeypatch.setattr(rh, "monotonic", lambda: clock[0])
    stats = rh.RuntimeHealth()
    assert stats.snapshot(db)["p95_ms"] is None
    for i in range(20):
        stats.record(4 if i < 2 else 0.1, 503 if i < 5 else 200)
    body = stats.snapshot(db)
    assert body["p95_ms"] == 4000 and body["errors"] == 5
    assert set(body["alerts"]) == {"connections", "errors", "latency"}
    clock[0] += rh.WINDOW + 1
    db.execute.return_value.one.return_value = (1, 100)
    assert stats.snapshot(db)["samples"] == 0
    for _ in range(rh.MAX_SAMPLES + 1):
        stats.record(0.1, 404)
    assert stats.snapshot(db)["samples"] == rh.MAX_SAMPLES
    assert stats.snapshot(db)["alerts"] == []


def test_failed_worker_then_success(db, monkeypatch):
    stats = rh.RuntimeHealth()
    monkeypatch.setattr(rh, "monitor", stats)

    def fail():
        raise RuntimeError("private error")

    for _ in range(2):
        with pytest.raises(RuntimeError):
            rh.tracked("prices", fail)()
    body = stats.snapshot(db)
    assert "jobs" in body["alerts"] and "private" not in str(body)
    assert rh.tracked("prices", lambda: 42)() == 42
    body = stats.snapshot(db)
    assert "jobs" not in body["alerts"]
    job = body["jobs"]["prices"]
    assert job["last_success"] and job["last_failure"] and job["failures"] == 0


def test_api_timing_counts_exceptions_without_storing_paths(db, monkeypatch):
    stats = rh.RuntimeHealth()
    monkeypatch.setattr(rh, "monitor", stats)

    async def failing(scope, receive, send):
        raise RuntimeError("private detail")

    for path in ("/api/health", "/api/health/status", "/api/private", "/admin"):
        with pytest.raises(RuntimeError):
            asyncio.run(rh.ApiTiming(failing)({"type": "http", "path": path}, None, None))
    body = stats.snapshot(db)
    assert body["samples"] == body["errors"] == 1
    assert "private" not in str(body)


def test_metrics_only_for_admins(client, editor, writer):
    url = "/api/admin/runtime-health"
    assert client.get(url).status_code in (401, 403)
    assert client.get(url, headers=writer).status_code == 403
    response = client.get(url, headers=editor)
    assert response.status_code == 200
    assert "no-store" in response.headers["cache-control"]
    details = response.json()
    assert details["samples"] >= 2 and details["capacity"] >= details["connections"] > 0
    public = client.get("/api/health/status").json()
    assert isinstance(public["runtime_alerts"], list)
    assert {"samples", "connections", "jobs", "capacity"}.isdisjoint(public)
