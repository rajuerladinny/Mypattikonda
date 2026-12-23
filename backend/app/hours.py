"""Structured opening hours and the "open now" calculation (Asia/Kolkata).

Rules are stored as [{"days": [0..6], "opens": "09:30", "closes": "20:30"}] with Monday = 0.
A closing time earlier than the opening time means the shop closes after midnight.
Editors type them in a compact form: "Mon-Sat 09:30-20:30; Sun 10:00-14:00".
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta

DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
_TIME = re.compile(r"^([01]?\d|2[0-3]):([0-5]\d)$")


class HoursError(ValueError):
    pass


def _minutes(t: str) -> int:
    m = _TIME.match(t)
    if not m:
        raise HoursError(f"{t!r} is not a time like 09:30.")
    return int(m.group(1)) * 60 + int(m.group(2))


def _fmt(mins: int) -> str:
    return f"{mins // 60:02d}:{mins % 60:02d}"


def _days(token: str) -> list[int]:
    token = token.lower().strip()
    if token in ("daily", "everyday", "all"):
        return list(range(7))
    out: list[int] = []
    for part in token.split(","):
        part = part.strip()
        if "-" in part:
            a, b = (p.strip()[:3] for p in part.split("-", 1))
            if a not in DAYS or b not in DAYS:
                raise HoursError(f"Unknown day range {part!r}.")
            i, j = DAYS.index(a), DAYS.index(b)
            out += list(range(i, j + 1)) if i <= j else list(range(i, 7)) + list(range(0, j + 1))
        else:
            if part[:3] not in DAYS:
                raise HoursError(f"Unknown day {part!r}.")
            out.append(DAYS.index(part[:3]))
    return sorted(set(out))


def parse_spec(spec: str | None) -> list[dict]:
    """"Mon-Sat 09:30-13:00, 16:00-20:30; Sun closed" -> rules."""
    rules: list[dict] = []
    for chunk in (spec or "").split(";"):
        chunk = chunk.strip()
        if not chunk:
            continue
        m = re.match(r"^([A-Za-z ,\-]+?)\s+(closed|[\d:,\-\s]+)$", chunk, re.I)
        if not m:
            raise HoursError(f"Couldn't read {chunk!r}. Use e.g. 'Mon-Sat 09:30-20:30'.")
        days = _days(m.group(1))
        if m.group(2).lower() == "closed":
            continue
        for span in m.group(2).split(","):
            try:
                opens, closes = (s.strip() for s in span.split("-"))
            except ValueError as exc:
                raise HoursError(f"Couldn't read the times in {chunk!r}.") from exc
            o, c = _minutes(opens), _minutes(closes)
            if o == c:
                raise HoursError("Opening and closing times are the same.")
            rules.append({"days": days, "opens": _fmt(o), "closes": _fmt(c)})
    return rules


def overlapping(rules: list[dict]) -> bool:
    """Whether a day has two openings at the same time, which is always a slip."""
    week = 7 * 1440
    spans = []
    for r in rules:
        o, c = _minutes(r["opens"]), _minutes(r["closes"])
        spans += [(d * 1440 + o, d * 1440 + (c if c > o else c + 1440)) for d in r["days"]]
    spans.sort()
    return any(b[0] < a[1] for a, b in zip(spans, spans[1:])) or bool(spans and spans[-1][1] - week > spans[0][0])


def to_spec(rules: list[dict]) -> str:
    groups: dict[tuple[int, ...], list[str]] = {}
    for r in rules:
        groups.setdefault(tuple(r["days"]), []).append(f"{r['opens']}-{r['closes']}")
    parts = []
    for days, spans in groups.items():
        label = _day_label(list(days))
        parts.append(f"{label} {', '.join(spans)}")
    return "; ".join(parts)


def _day_label(days: list[int]) -> str:
    if days == list(range(7)):
        return "Daily"
    names = [DAYS[d].capitalize() for d in days]
    if len(days) > 2 and days == list(range(days[0], days[-1] + 1)):
        return f"{names[0]}-{names[-1]}"
    return ",".join(names)


def display_rows(rules: list[dict]) -> list[dict]:
    """[{"label": "Mon-Sat", "value": "09:30-20:30"}] for the visit panel."""
    rows = []
    spec = to_spec(rules)
    for part in spec.split("; ") if spec else []:
        label, _, value = part.partition(" ")
        rows.append({"label": label, "value": value})
    return rows


def open_status(rules: list[dict], now: datetime) -> dict | None:
    """{"is_open": bool, "closes": "20:30"|None, "next_open": {"in_days": 1, "weekday": 6, "time": "10:00"}|None}"""
    if not rules:
        return None
    minute_of_week = now.weekday() * 1440 + now.hour * 60 + now.minute
    week = 7 * 1440
    intervals = []
    for r in rules:
        o, c = _minutes(r["opens"]), _minutes(r["closes"])
        for d in r["days"]:
            start = d * 1440 + o
            end = d * 1440 + c if c > o else (d + 1) * 1440 + c
            intervals.append((start, end))
    for start, end in intervals:
        for shift in (-week, 0):
            if start + shift <= minute_of_week < end + shift:
                return {"is_open": True, "closes": _fmt((end + shift) % 1440), "next_open": None}
    upcoming = min(((start - minute_of_week) % week, start) for start, _ in intervals)
    delta, start = upcoming
    at = now + timedelta(minutes=delta)
    return {
        "is_open": False,
        "closes": None,
        "next_open": {"in_days": (at.date() - now.date()).days, "weekday": at.weekday(), "time": _fmt(start % 1440)},
    }
