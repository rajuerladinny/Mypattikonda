"""Bus timetable: bus types, Stree Shakti (free travel for women) and the one-line-per-bus format
editors type in.

Format, one departure per line (everything after the time is optional, in any order):

    05:30 PV via Tuggali #4521 Mon-Sat (from platform 2)
    6.15 am Express
    17:45 Super Luxury daily
    21:00 UD except Sun

- Time: 05:30, 5.30, 5:30 am, 5.30pm, 17:30
- Bus type: PV / Palle Velugu, UPV / Ultra Palle Velugu, EXP / Express, UD / DLX / Ultra Deluxe,
  SL / Super Luxury, AC / Indra / Garuda / Amaravati / Dolphin Cruise, NS / Non-stop
- "via <place>" up to the next field; "#<service number>"; days such as daily, Mon-Sat, Sun,
  Mon,Wed,Fri, except Sun; a note in (brackets)
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import time

# type: (English, Telugu, free for women under Stree Shakti)
TYPES: dict[str, tuple[str, str, bool | None]] = {
    "pv": ("Palle Velugu", "పల్లె వెలుగు", True),
    "upv": ("Ultra Palle Velugu", "అల్ట్రా పల్లె వెలుగు", True),
    "exp": ("Express", "ఎక్స్‌ప్రెస్", True),
    "dlx": ("Ultra Deluxe", "అల్ట్రా డీలక్స్", False),
    "sl": ("Super Luxury", "సూపర్ లగ్జరీ", False),
    "ac": ("AC", "ఏసీ", False),
    "nonstop": ("Non-stop", "నాన్‌స్టాప్", False),
    "other": ("Bus", "బస్సు", None),
}
WORDS = [  # longest first, so "ultra palle velugu" wins over "palle velugu"
    ("ultra palle velugu", "upv"), ("ultra pallevelugu", "upv"), ("upv", "upv"),
    ("palle velugu", "pv"), ("pallevelugu", "pv"), ("pv", "pv"), ("ordinary", "pv"),
    ("express", "exp"), ("exp", "exp"),
    ("ultra deluxe", "dlx"), ("deluxe", "dlx"), ("dlx", "dlx"), ("ud", "dlx"),
    ("super luxury", "sl"), ("superluxury", "sl"), ("sl", "sl"),
    ("dolphin cruise", "ac"), ("amaravati", "ac"), ("garuda", "ac"), ("indra", "ac"), ("ac", "ac"),
    ("star liner", "nonstop"), ("non-stop", "nonstop"), ("nonstop", "nonstop"), ("ns", "nonstop"),
]
DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

TIME_RE = re.compile(r"^\s*(\d{1,2})[:.](\d{2})\s*(am|pm|a\.m\.|p\.m\.)?", re.I)
DAY_TOKEN = r"(?:monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)"
DAYS_RE = re.compile(rf"\b(daily|every\s*day|except\s+{DAY_TOKEN}|{DAY_TOKEN}\s*-\s*{DAY_TOKEN}|{DAY_TOKEN}(?:\s*,\s*{DAY_TOKEN})*)\b", re.I)


class TimetableError(ValueError):
    pass


@dataclass
class Row:
    departs: time
    bus_type: str = "other"
    via: str | None = None
    service_no: str | None = None
    days: list[int] = field(default_factory=list)
    note: str | None = None
    extra: str | None = None  # words on the line that were not understood


def _day(tok: str) -> int:
    return DAYS.index(tok.strip().lower()[:3])


def parse_days(text: str) -> list[int]:
    t = text.strip().lower()
    if t in ("daily", "everyday") or re.fullmatch(r"every\s*day", t):
        return []
    if t.startswith("except"):
        skip = _day(t.split()[-1])
        return [d for d in range(7) if d != skip]
    if "-" in t:
        a, b = (_day(x) for x in t.split("-"))
        return list(range(a, b + 1)) if a <= b else list(range(a, 7)) + list(range(0, b + 1))
    return sorted({_day(x) for x in t.split(",")})


def parse_line(line: str) -> Row:
    m = TIME_RE.match(line)
    if not m:
        raise TimetableError("Start the line with the time, like 05:30 or 5.30 pm.")
    h, mi, ampm = int(m.group(1)), int(m.group(2)), (m.group(3) or "").lower().replace(".", "")
    if ampm == "pm" and h < 12:
        h += 12
    if ampm == "am" and h == 12:
        h = 0
    if h > 23 or mi > 59:
        raise TimetableError(f"{m.group(0).strip()} isn't a real time.")
    row = Row(departs=time(h, mi))
    rest = line[m.end():]
    note = re.search(r"\(([^)]{1,200})\)", rest)
    if note:
        row.note = note.group(1).strip()
        rest = rest[:note.start()] + rest[note.end():]
    svc = re.search(r"#\s*([A-Za-z0-9-]{1,20})", rest)
    if svc:
        row.service_no = svc.group(1).upper()
        rest = rest[:svc.start()] + rest[svc.end():]
    days = DAYS_RE.search(rest)
    if days:
        row.days = parse_days(days.group(1))
        rest = rest[:days.start()] + rest[days.end():]
    via = re.search(r"\bvia\s+(.+)$", rest, re.I)
    if via:
        row.via = via.group(1).strip(" ,;-")[:120] or None
        rest = rest[:via.start()]
    low = " " + re.sub(r"\s+", " ", rest.lower()) + " "
    for word, code in WORDS:
        if f" {word} " in low:
            row.bus_type = code
            low = low.replace(f" {word} ", " ", 1)
            break
    row.extra = low.strip(" ,;-.") or None
    return row


def parse(text: str) -> list[Row]:
    """All departures in the text, or TimetableError naming every bad line."""
    rows, errors = [], []
    for n, raw in enumerate(text.splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("//"):
            continue
        try:
            rows.append(parse_line(line))
        except TimetableError as exc:
            errors.append(f"Line {n} ({line[:40]}): {exc}")
    if errors:
        raise TimetableError("\n".join(errors))
    if len(rows) > 200:
        raise TimetableError("That's more than 200 departures for one route.")
    return sorted(rows, key=lambda r: r.departs)


def days_label(days: list[int]) -> str:
    if not days or len(days) == 7:
        return "daily"
    if days == list(range(days[0], days[-1] + 1)) and len(days) > 2:
        return f"{DAY_NAMES[days[0]]}-{DAY_NAMES[days[-1]]}"
    if len(days) == 6:
        return f"except {DAY_NAMES[next(d for d in range(7) if d not in days)]}"
    return ",".join(DAY_NAMES[d] for d in days)


CODE_WORD = {"pv": "PV", "upv": "UPV", "exp": "Express", "dlx": "Ultra Deluxe", "sl": "Super Luxury", "ac": "AC", "nonstop": "Non-stop"}


def to_line(d) -> str:
    """The editor format for a saved departure, so the text box round-trips."""
    parts = [d.departs.strftime("%H:%M")]
    if d.bus_type in CODE_WORD:
        parts.append(CODE_WORD[d.bus_type])
    if d.service_no:
        parts.append(f"#{d.service_no}")
    if d.days and len(d.days) < 7:
        parts.append(days_label(d.days))
    if d.note:
        parts.append(f"({d.note})")
    if d.via:
        parts.append(f"via {d.via}")
    return " ".join(parts)


def regional_types():
    from .db import current_location

    town = current_location.get()
    if town and town.state == "Karnataka":
        return {"other": ("Bus", "ಬಸ್", None), "ac": ("AC", "ಹವಾನಿಯಂತ್ರಿತ", None),
                "exp": ("Express", "ಎಕ್ಸ್‌ಪ್ರೆಸ್", None), "nonstop": ("Non-stop", "ತಡೆರಹಿತ", None)}
    return TYPES


def departure_out(d) -> dict:
    types = regional_types()
    en, te, free = types.get(d.bus_type, types["other"])
    return {"id": d.id, "time": d.departs.strftime("%H:%M"), "type": d.bus_type, "type_en": en, "type_te": te, "women_free": free,
            "via": d.via, "service_no": d.service_no, "days": d.days or [], "note": d.note}
