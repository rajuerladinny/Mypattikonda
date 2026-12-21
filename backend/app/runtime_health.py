"""Bounded per-process diagnostics. Never retain URLs, parameters, headers or exception text."""
from collections import deque
from datetime import datetime, timezone
from functools import wraps
from math import ceil
from threading import Lock
from time import monotonic

from sqlalchemy import text

WINDOW = 900
MAX_SAMPLES = 2000


class RuntimeHealth:
    def __init__(self):
        self.lock = Lock()
        self.samples = deque(maxlen=MAX_SAMPLES)
        self.jobs = {}

    def record(self, elapsed, status):
        with self.lock:
            self.samples.append((monotonic(), elapsed, status >= 500))

    def job(self, name, succeeded):
        with self.lock:
            row = self.jobs.setdefault(name, {"last_success": None, "last_failure": None, "failures": 0})
            row["last_success" if succeeded else "last_failure"] = datetime.now(timezone.utc).isoformat()
            row["failures"] = 0 if succeeded else row["failures"] + 1

    def snapshot(self, db):
        # Count cluster client connections against the cluster limit, excluding background workers.
        used, limit = db.execute(text(
            "select count(*), current_setting('max_connections')::int "
            "from pg_stat_activity where backend_type = 'client backend'"
        )).one()
        cutoff = monotonic() - WINDOW
        with self.lock:
            samples = [s for s in self.samples if s[0] >= cutoff]
            jobs = {name: row.copy() for name, row in self.jobs.items()}
        count = len(samples)
        errors = sum(s[2] for s in samples)
        timings = sorted(s[1] for s in samples)
        p95 = round(1000 * timings[ceil(count * .95) - 1]) if count else None
        alerts = []
        if used >= limit * .85:
            alerts.append("connections")
        if count >= 20 and errors >= 5 and errors / count >= .05:
            alerts.append("errors")
        if count >= 20 and p95 >= 3000:
            alerts.append("latency")
        if any(row["failures"] >= 2 for row in jobs.values()):
            alerts.append("jobs")
        return {"connections": used, "capacity": limit, "samples": count, "errors": errors,
                "p95_ms": p95, "jobs": jobs, "alerts": alerts}


monitor = RuntimeHealth()


def tracked(name, callback):
    """Wrap one worker cycle. Inner handlers may handle individual item errors separately."""
    @wraps(callback)
    def run(*args, **kwargs):
        try:
            result = callback(*args, **kwargs)
        except Exception:
            monitor.job(name, False)
            raise
        monitor.job(name, True)
        return result
    return run


class ApiTiming:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        if scope["type"] != "http" or not path.startswith("/api/") or path.startswith("/api/health"):
            return await self.app(scope, receive, send)
        start = monotonic()
        status = 500

        async def capture(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, capture)
        except Exception:
            status = 500
            raise
        finally:
            monitor.record(monotonic() - start, status)
