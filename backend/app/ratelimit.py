"""Simple in-memory rate limits for public forms and sign-in.

Counts requests per client IP in a sliding window. This is per process: with several app
processes, put the same limits on the reverse proxy or move the counters to Redis.
"""

from __future__ import annotations

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from .config import get_settings

_hits: dict[str, deque[float]] = defaultdict(deque)


def client_ip(request: Request) -> str:
    if get_settings().trust_proxy_headers:
        fwd = request.headers.get("x-forwarded-for")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def limit(name: str, max_requests: int, per_seconds: int):
    def dependency(request: Request) -> None:
        if not get_settings().rate_limits_enabled:
            return
        key = f"{name}:{client_ip(request)}"
        now = time.monotonic()
        q = _hits[key]
        while q and q[0] <= now - per_seconds:
            q.popleft()
        if len(q) >= max_requests:
            retry = int(per_seconds - (now - q[0])) + 1
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                                "Too many requests. Please wait a little and try again.",
                                headers={"Retry-After": str(retry)})
        q.append(now)
    return dependency


def reset() -> None:
    _hits.clear()
