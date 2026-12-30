"""Board exam timetables (data/exams.json) for the current town's state: the page's data, its text for search engines,
and the opt-in reminder the evening before a paper. Dates are copied only from the boards' own timetables.

A paper: {"id": "maths", "day": "2027-03-22", "from": "09:30", "to": "12:45", "name": [English, Telugu, Kannada]}."""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta
from functools import lru_cache
from html import escape as e
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import locations
from . import services as svc
from .models import PushSubscription

LANG = {"en": 0, "te": 1, "kn": 2}
WEEKDAY = (("Mon", "సోమ", "ಸೋಮ"), ("Tue", "మంగళ", "ಮಂಗಳ"), ("Wed", "బుధ", "ಬುಧ"), ("Thu", "గురు", "ಗುರು"), ("Fri", "శుక్ర", "ಶುಕ್ರ"), ("Sat", "శని", "ಶನಿ"), ("Sun", "ఆది", "ಭಾನು"))
MONTH = {1: ("January", "జనవరి", "ಜನವರಿ"), 2: ("February", "ఫిబ్రవరి", "ಫೆಬ್ರವರಿ"), 3: ("March", "మార్చి", "ಮಾರ್ಚ್"), 4: ("April", "ఏప్రిల్", "ಏಪ್ರಿಲ್"),
         5: ("May", "మే", "ಮೇ"), 6: ("June", "జూన్", "ಜೂನ್")}


@lru_cache
def all_boards() -> list[dict]:
    return json.loads((Path(__file__).resolve().parents[2] / "data" / "exams.json").read_text(encoding="utf-8"))["boards"]


def topics() -> list[str]:
    return [b["id"] for b in all_boards()]


def boards() -> list[dict]:
    """The boards of the current town's state."""
    return [b for b in all_boards() if b["state"] == locations.here().state]


def last_day(board: dict) -> date | None:
    return date.fromisoformat(board["papers"][-1]["day"]) if board["papers"] else None


def reminders(today: date) -> list[dict]:
    """The boards that still have a paper to come: only for these is a reminder offered."""
    return [b for b in boards() if b["papers"] and last_day(b) > today]


def label(board: dict) -> tuple[str, str]:
    return (f"{board['short'][0]} exams: the evening before each paper", f"{board['short'][1]} పరీక్షలు: ప్రతి పరీక్షకు ముందు రోజు సాయంత్రం")


def listed(today: date) -> int:
    """Papers on the page, for the menus and the sitemap. The page stays for the results, two months after the last one."""
    return sum(len(b["papers"]) for b in boards() if b["papers"] and last_day(b) + timedelta(days=60) >= today)


def clock(hhmm: str) -> str:
    h, m = map(int, hhmm.split(":"))
    return f"{h % 12 or 12}:{m:02} {'am' if h < 12 else 'pm'}"


def send_eve(db: Session, now: datetime) -> int:
    from . import push
    from .auto_alerts import EVENING, claim

    if now.hour not in EVENING:
        return 0
    tomorrow = now.date() + timedelta(days=1)
    midnight = datetime.combine(tomorrow, datetime.min.time(), now.tzinfo)
    sent = 0
    for board in reminders(now.date()):
        papers = [p for p in board["papers"] if p["day"] == tomorrow.isoformat()]
        if not papers or not db.scalar(select(PushSubscription.id).where(PushSubscription.topics.contains([board["id"]])).limit(1)):
            continue
        tag = f"{board['id']}-{tomorrow}"  # the same in every town, so a phone in two towns shows it once
        if not claim(db, tag):
            continue
        short, times = board["short"], sorted({p["from"] for p in papers})
        at = " / ".join(clock(t) for t in times)
        title = {"en": f"📝 {short[0]}: exam tomorrow, {at}", "te": f"📝 {short[1]}: రేపు పరీక్ష, {at}", "kn": f"📝 {short[2]}: ನಾಳೆ ಪರೀಕ್ಷೆ, {at}"}
        body = {lang: f"{' · '.join(p['name'][i] for p in papers)[:150]}. {('Keep your hall ticket ready.', 'హాల్ టికెట్ సిద్ధంగా పెట్టుకోండి.', 'ಪ್ರವೇಶ ಪತ್ರ ಸಿದ್ಧವಾಗಿಡಿ.')[i]}"
                for lang, i in LANG.items()}
        push.send_topic(db, board["id"], title, body, url="/exams", tag=tag, ttl=int((midnight - now).total_seconds()))
        sent += 1
    return sent


def heading(lang: str) -> tuple[str, str] | None:
    """Title and description once the state's timetables are in, in the words people search for."""
    if not listed(svc.local_today()):
        return None
    year = max(last_day(b) for b in boards() if b["papers"]).year
    ap = locations.here().state == "Andhra Pradesh"
    if lang == "te":
        return (f"ఏపీ 10వ తరగతి, ఇంటర్ పరీక్షల టైమ్‌టేబుల్ {year}", f"ఏపీ 10వ తరగతి (SSC), ఇంటర్ పరీక్షల తేదీలు, సమయాలు {year}, బోర్డు టైమ్‌టేబుల్ నుంచి. మీ పరీక్షలు ఎంచుకొని పంపండి.")
    if lang == "kn":
        return (f"SSLC, ದ್ವಿತೀಯ ಪಿಯುಸಿ ಪರೀಕ್ಷಾ ವೇಳಾಪಟ್ಟಿ {year}", f"ಕರ್ನಾಟಕ SSLC, ದ್ವಿತೀಯ ಪಿಯುಸಿ ಪರೀಕ್ಷೆ 1 ದಿನಾಂಕ, ಸಮಯ {year}, ಮಂಡಳಿಯ ವೇಳಾಪಟ್ಟಿಯಿಂದ.")
    which = "AP 10th class (SSC) and Inter" if ap else "Karnataka SSLC and 2nd PUC"
    return (f"{which} exam time table {year}", f"{which} exam dates and times {year}, from the board's own timetable. Choose your papers, share the timetable and get a reminder the evening before.")


def text(lang: str) -> str:
    """Every paper as plain text for search engines."""
    i = LANG.get(lang, 0)
    out = []
    for b in boards():
        rows = []
        for p in b["papers"]:
            d = date.fromisoformat(p["day"])
            when = f"{WEEKDAY[d.weekday()][i]}, {d.day} {MONTH[d.month][i]} {d.year}"
            rows.append(f"<li>{e(when)}, {clock(p['from'])} – {clock(p['to'])}: {e(p['name'][i])}</li>")
        site = f'<p><a href="{e(b["site"])}" rel="noopener">{("Official website", "అధికారిక వెబ్‌సైట్", "ಅಧಿಕೃತ ಜಾಲತಾಣ")[i]}</a></p>'
        out.append(f"<h2>{e(b['name'][i])}</h2>{'<ul>' + ''.join(rows) + '</ul>' if rows else ''}{site}")
    return "".join(out)
