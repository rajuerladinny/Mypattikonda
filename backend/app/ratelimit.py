"""Simple in-memory rate limits for public forms and sign-in.

Counts requests per client IP in a sliding window. This is per process: with several app
processes, put the same limits on the reverse proxy or move the counters to Redis.
"""

from __future__ import annotations

import ipaddress
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from .config import get_settings

_hits: dict[str, deque[float]] = defaultdict(deque)
_ends: dict[str, float] = {}  # when each count can be forgotten
CLEAN_EVERY = 300
_clean_at = 0.0


def _forget_old(now: float) -> None:
    """Without this, every address that ever called would stay in memory."""
    global _clean_at
    if now < _clean_at:
        return
    _clean_at = now + CLEAN_EVERY
    for key in [k for k, end in list(_ends.items()) if end <= now]:
        _ends.pop(key, None)
        _hits.pop(key, None)


def _ip(value: str | None) -> str | None:
    """The address, or for IPv6 its /64: a phone or home gets that whole range and can use any address in it, so one
    person could otherwise pass every limit and vote many times."""
    try:
        ip = ipaddress.ip_address((value or "").strip())
    except ValueError:
        return None
    if ip.version == 4:
        return str(ip)
    return str(ip.ipv4_mapped or ipaddress.ip_network((ip.packed, 64), strict=False).network_address)


def client_ip(request: Request) -> str:
    """The visitor's address, for rate limits and one-vote-per-person checks.

    Never the first X-Forwarded-For entry: a visitor can write anything there, which would let one
    person bypass sign-in limits or vote many times. Only what a trusted proxy adds is believed.
    """
    s = get_settings()
    if s.trust_proxy_headers:
        if s.client_ip_header and (ip := _ip(request.headers.get(s.client_ip_header))):
            return ip
        hops = [h for h in (request.headers.get("x-forwarded-for") or "").split(",") if h.strip()]
        if hops and (ip := _ip(hops[max(0, len(hops) - max(1, s.proxy_hops))])):
            return ip
    host = request.client.host if request.client else "unknown"
    return _ip(host) or host


def limit(name: str, max_requests: int, per_seconds: int):
    def dependency(request: Request) -> None:
        if not get_settings().rate_limits_enabled:
            return
        key = f"{name}:{client_ip(request)}"
        now = time.monotonic()
        _forget_old(now)
        q = _hits[key]
        while q and q[0] <= now - per_seconds:
            q.popleft()
        if len(q) >= max_requests:
            retry = int(per_seconds - (now - q[0])) + 1
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                                "Too many requests. Please wait a little and try again.",
                                headers={"Retry-After": str(retry)})
        q.append(now)
        _ends[key] = now + per_seconds
    return dependency


# Wrong passwords for emails that have no account. They get the same "locked" answer as a real one, or five tries would
# show which emails belong to editors.
_strangers: dict[str, tuple[int, float]] = {}
STRANGERS = 5000


def stranger_locked_for(email: str) -> int:
    """Minutes left of a pretended lock (0 = none)."""
    _, until = _strangers.get(email, (0, 0.0))
    left = until - time.monotonic()
    return int(left // 60) + 1 if left > 0 else 0


def stranger_failed(email: str, lock_after: int, lock_minutes: int) -> None:
    if len(_strangers) >= STRANGERS:
        _strangers.clear()
    n = _strangers.get(email, (0, 0.0))[0] + 1
    _strangers[email] = (0, time.monotonic() + lock_minutes * 60) if n >= lock_after else (n, 0.0)


def reset() -> None:
    _hits.clear()
    _ends.clear()
    _strangers.clear()
