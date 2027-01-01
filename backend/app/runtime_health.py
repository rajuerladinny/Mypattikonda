"""Bounded per-process diagnostics. Never retain URLs, parameters, headers or exception text."""
from bisect import bisect_left
from collections import deque
from datetime import datetime, timezone
from functools import wraps
from math import ceil
from threading import Lock
from time import monotonic
from zoneinfo import ZoneInfo

from sqlalchemy import text

from .transfer import SIZE

WINDOW = 900
MAX_SAMPLES = 2000
SPEEDS_MS = (50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 10000)  # one count per limit, plus slower
IST = ZoneInfo("Asia/Kolkata")


class RuntimeHealth:
    def __init__(self):
        self.lock = Lock()
        self.samples = deque(maxlen=MAX_SAMPLES)
        self.jobs = {}
        self.pending = {}  # India day -> counts not yet in health_days (app/health_history.py)

    def _today(self):
        return self.pending.setdefault(datetime.now(IST).date(), {"requests": 0, "errors": 0, "job_failures": 0,
                                                                  "speeds": [0] * (len(SPEEDS_MS) + 1), "transfer": [0] * SIZE})

    def take_pending(self):
        with self.lock:
            taken, self.pending = self.pending, {}
            return taken

    def put_back(self, taken):
        with self.lock:
            for day, old in taken.items():
                new = self.pending.get(day)
                if new:
                    old = {k: [a + b for a, b in zip(v, new[k])] if k in ("speeds", "transfer") else v + new[k] for k, v in old.items()}
                self.pending[day] = old

    def record_transfer(self, bucket, size):
        with self.lock:
            counts = self._today()["transfer"]
            counts[2 * bucket] += 1
            counts[2 * bucket + 1] += size

    def record(self, elapsed, status):
        with self.lock:
            day = self._today()
            day["requests"] += 1
            day["errors"] += status >= 500
            day["speeds"][bisect_left(SPEEDS_MS, elapsed * 1000)] += 1
            self.samples.append((monotonic(), elapsed, status >= 500))

    def job(self, name, succeeded):
        with self.lock:
            row = self.jobs.setdefault(name, {"last_success": None, "last_failure": None, "failures": 0})
            row["last_success" if succeeded else "last_failure"] = datetime.now(timezone.utc).isoformat()
            row["failures"] = 0 if succeeded else row["failures"] + 1
            if not succeeded:
                self._today()["job_failures"] += 1

    def last_success(self, name):
        with self.lock:
            at = self.jobs.get(name, {}).get("last_success")
        return datetime.fromisoformat(at) if at else None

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
