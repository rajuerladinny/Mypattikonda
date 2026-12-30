"""The town's weekly photo contest.

Every week (Monday to Sunday, India time) has a theme, picked automatically from the list below. Anyone
can send a photo for it (two a week per phone); an editor approves it before it is shown, because people
and private places can appear in photos. Everyone votes for their favourite (one vote per phone per week,
which they can move). When the week ends, the photo with the most votes wins and is shown on the home
page all next week, and stays in the winners' list. Nothing to set up each week: an admin only switches
the contest on for a town.

No accounts: a phone keeps a random id, and only a keyed hash of it (and of the IP address, to stop one
connection from casting hundreds of votes) is stored. Entries that did not win are deleted after 8 weeks.
"""

from __future__ import annotations

import mimetypes
from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import contest_alerts, crowd, locations, push, sankranti
from .. import services as svc
from ..auth import require_admin, require_editor
from ..db import current_location_id, get_db
from ..models import AdminUser, ContestEntry, ContestVote, PushSubscription, SiteSetting
from ..ratelimit import client_ip, limit
from ..security import author_tag, lookup_hash
from ..storage import get_storage, og_key, process_in_turn

router = APIRouter(prefix="/api", tags=["contest"])

KEY = "photo_contest"
LAUNCH = date(2026, 11, 30)  # a Monday: week 1
PER_PHONE = 2  # photos a phone may send each week
# Mobile networks put hundreds of homes behind one address, so these only stop a machine. An editor sees when many of a
# photo's votes came from one address (`_from_one_place`).
PHOTOS_PER_IP = 40  # a day
VOTES_PER_IP = 150  # a week
TELL_FROM = 10
KEEP_WEEKS = 8

# (emoji, English, Telugu, Kannada, tip in English, Telugu, Kannada)
THEMES = [
    ("🌅", "Sunrise or sunset", "సూర్యోదయం లేదా సూర్యాస్తమయం", "ಸೂರ್ಯೋದಯ ಅಥವಾ ಸೂರ್ಯಾಸ್ತ",
     "The sky over our town, early morning or evening.", "తెల్లవారుజామున లేదా సాయంత్రం మన ఊరి ఆకాశం.", "ಬೆಳಗಿನ ಜಾವ ಅಥವಾ ಸಂಜೆ ನಮ್ಮ ಊರಿನ ಆಕಾಶ."),
    ("🍅", "Market day", "సంత రోజు", "ಸಂತೆ ದಿನ",
     "Colours of the market: vegetables, fruit, flowers (ask before photographing people).",
     "సంతలోని రంగులు: కూరగాయలు, పండ్లు, పూలు (మనుషుల ఫోటోకు ముందు అడగండి).", "ಸಂತೆಯ ಬಣ್ಣಗಳು: ತರಕಾರಿ, ಹಣ್ಣು, ಹೂವು (ಜನರ ಫೋಟೋ ಮೊದಲು ಕೇಳಿ)."),
    ("🌾", "Fields and farms", "పొలాలు", "ಹೊಲ, ಗದ್ದೆ",
     "Crops, tractors, bullocks, wells and the work in the fields.", "పంటలు, ట్రాక్టర్లు, ఎద్దులు, బావులు, పొలం పని.", "ಬೆಳೆ, ಟ್ರ್ಯಾಕ್ಟರ್, ಎತ್ತು, ಬಾವಿ, ಹೊಲದ ಕೆಲಸ."),
    ("🍲", "Food we love", "మనకిష్టమైన తిండి", "ನಮಗಿಷ್ಟದ ಊಟ",
     "Home food, street food, a festival plate.", "ఇంటి వంట, రోడ్డు పక్క తిండి, పండుగ భోజనం.", "ಮನೆಯೂಟ, ರಸ್ತೆ ಬದಿ ತಿಂಡಿ, ಹಬ್ಬದ ಊಟ."),
    ("🐄", "Animals around us", "మన చుట్టూ జంతువులు", "ನಮ್ಮ ಸುತ್ತಲಿನ ಪ್ರಾಣಿಗಳು",
     "Pets, cattle, birds, anything with feathers or fur.", "పెంపుడు జంతువులు, పశువులు, పక్షులు.", "ಸಾಕುಪ್ರಾಣಿ, ದನ, ಹಕ್ಕಿಗಳು."),
    ("🛕", "Temples and old buildings", "గుడులు, పాత కట్టడాలు", "ದೇವಸ್ಥಾನ, ಹಳೆಯ ಕಟ್ಟಡ",
     "Carvings, gopurams, old doors and walls.", "శిల్పాలు, గోపురాలు, పాత తలుపులు, గోడలు.", "ಕೆತ್ತನೆ, ಗೋಪುರ, ಹಳೆಯ ಬಾಗಿಲು, ಗೋಡೆ."),
    ("🌧️", "Rain and clouds", "వాన, మబ్బులు", "ಮಳೆ, ಮೋಡ",
     "Dark clouds, puddles, wet leaves, the smell of rain in a picture.", "నల్లని మబ్బులు, నీటి గుంటలు, తడిసిన ఆకులు.", "ಕಪ್ಪು ಮೋಡ, ನೀರಿನ ಹೊಂಡ, ಒದ್ದೆ ಎಲೆ."),
    ("🎨", "Colours", "రంగులు", "ಬಣ್ಣಗಳು",
     "The brightest thing you can find: rangoli, walls, saris, lorries.", "మీకు కనిపించే అత్యంత రంగుల దృశ్యం: ముగ్గులు, గోడలు, లారీలు.", "ನಿಮಗೆ ಕಾಣುವ ಅತಿ ಬಣ್ಣದ ದೃಶ್ಯ: ರಂಗೋಲಿ, ಗೋಡೆ, ಲಾರಿ."),
    ("🌙", "Night lights", "రాత్రి వెలుగులు", "ರಾತ್ರಿ ಬೆಳಕು",
     "Streets, shops and the moon after dark (hold the phone steady).", "చీకటి పడ్డాక వీధులు, షాపులు, చంద్రుడు (ఫోన్ కదలకుండా పట్టుకోండి).", "ಕತ್ತಲಾದ ಮೇಲೆ ಬೀದಿ, ಅಂಗಡಿ, ಚಂದ್ರ (ಫೋನ್ ಅಲುಗಾಡದಂತೆ ಹಿಡಿಯಿರಿ)."),
    ("🌳", "Trees and flowers", "చెట్లు, పూలు", "ಮರ, ಹೂವು",
     "The big tree everyone knows, a garden, a single flower.", "అందరికీ తెలిసిన పెద్ద చెట్టు, తోట, ఒక్క పువ్వు.", "ಎಲ್ಲರಿಗೂ ಗೊತ್ತಿರುವ ದೊಡ್ಡ ಮರ, ತೋಟ, ಒಂದು ಹೂವು."),
    ("🛠️", "Hands at work", "పని చేసే చేతులు", "ಕೆಲಸ ಮಾಡುವ ಕೈಗಳು",
     "Potters, tailors, mechanics, cooks: show the work (with their permission).", "కుమ్మరి, దర్జీ, మెకానిక్, వంటవారు: వారి అనుమతితో.", "ಕುಂಬಾರ, ದರ್ಜಿ, ಮೆಕ್ಯಾನಿಕ್, ಅಡುಗೆಯವರು: ಅವರ ಅನುಮತಿಯೊಂದಿಗೆ."),
    ("🏏", "Play and sport", "ఆటలు", "ಆಟ",
     "Gully cricket, kabaddi, kites, games on the street.", "వీధి క్రికెట్, కబడ్డీ, గాలిపటాలు, ఆటలు.", "ಗಲ್ಲಿ ಕ್ರಿಕೆಟ್, ಕಬಡ್ಡಿ, ಗಾಳಿಪಟ, ಬೀದಿ ಆಟ."),
    ("🛣️", "Roads and journeys", "దారులు, ప్రయాణాలు", "ದಾರಿ, ಪ್ರಯಾಣ",
     "Buses, trains, a road through the hills.", "బస్సులు, రైళ్లు, కొండల మధ్య దారి.", "ಬಸ್, ರೈಲು, ಬೆಟ್ಟಗಳ ನಡುವಿನ ದಾರಿ."),
    ("🏡", "My street", "మా వీధి", "ನಮ್ಮ ಬೀದಿ",
     "Your street, your doorstep, your corner of the town.", "మీ వీధి, మీ ఇంటి గుమ్మం, ఊరిలో మీ మూల.", "ನಿಮ್ಮ ಬೀದಿ, ನಿಮ್ಮ ಮನೆ ಬಾಗಿಲು, ಊರಿನಲ್ಲಿ ನಿಮ್ಮ ಮೂಲೆ."),
]


# ---------- the week ----------


def week_of(day: date) -> date:
    return day - timedelta(days=day.weekday())


def number(week: date) -> int:
    return (week - LAUNCH).days // 7 + 1


def theme(week: date) -> dict:
    if week == sankranti.WEEK:
        return dict(sankranti.THEME)
    e, en, te, kn, tip_en, tip_te, tip_kn = THEMES[((week - LAUNCH).days // 7) % len(THEMES)]
    return {"emoji": e, "en": en, "te": te, "kn": kn, "tip_en": tip_en, "tip_te": tip_te, "tip_kn": tip_kn}


def ends_at(week: date) -> str:
    return datetime.combine(week + timedelta(days=7), time(0, 0), tzinfo=svc.local_now().tzinfo).isoformat()


# ---------- settings ----------


def _settings(db: Session) -> dict:
    row = db.get(SiteSetting, locations.key(KEY))
    return dict(row.value) if row else {}


def state(db: Session) -> dict:
    """Switched on by an admin, or for Sankranti week in every town. An admin can still switch it off that week."""
    s = _settings(db)
    festival = week_of(svc.local_today()) == sankranti.WEEK and s.get("off_week") != sankranti.WEEK.isoformat()
    if festival and not s.get("on"):
        return {"on": True, "checked_by": "Sankranti", "on_since": sankranti.WEEK.isoformat()}
    return {"on": bool(s.get("on")), "checked_by": s.get("checked_by"), "on_since": s.get("on_since")}


# ---------- entries ----------


def _url(key: str) -> str:
    return get_storage().url(key)


def _entry(e: ContestEntry, votes: int | None = None) -> dict:
    return {"id": e.id, "week": e.week.isoformat(), "name": e.name, "caption": e.caption,
            "author": author_tag("contest", e.id, e.sender_hash), "status": e.status,
            "src": _url(e.storage_key), "width": e.width, "height": e.height,
            "variants": [{"width": v["width"], "height": v["height"], "url": _url(v["key"])} for v in e.variants],
            **({"votes": votes} if votes is not None else {})}


def _votes(db: Session, week: date) -> dict[int, int]:
    return dict(db.execute(select(ContestVote.entry_id, func.count()).where(ContestVote.week == week)
                           .group_by(ContestVote.entry_id)).all())


def winner(db: Session, week: date) -> dict | None:
    """The approved photo with the most votes that week (the earlier one wins a tie); none without votes."""
    votes = _votes(db, week)
    entries = db.scalars(select(ContestEntry).where(ContestEntry.week == week, ContestEntry.status == "approved")
                         .order_by(ContestEntry.created_at)).all()
    best = max(entries, key=lambda e: votes.get(e.id, 0), default=None)
    if not best or votes.get(best.id, 0) == 0:
        return None
    return {**_entry(best, votes[best.id]), "number": number(week), "theme": theme(week)}


def _delete_files(e: ContestEntry) -> None:
    storage = get_storage()
    if e.storage_key:
        for key in {e.storage_key, og_key(e.storage_key), *(v["key"] for v in e.variants)}:
            try:
                storage.delete(key)
            except Exception:  # noqa: BLE001 - a missing file must not stop the clean-up
                pass


def _delete(db: Session, entries: list[ContestEntry]) -> None:
    for e in entries:
        _delete_files(e)
        db.delete(e)


def _from_one_place(db: Session, week: date) -> dict[int, int]:
    """For each photo, the most votes that came from one address, when that is many."""
    n = func.count().label("n")
    per = select(ContestVote.entry_id, n).where(ContestVote.week == week).group_by(ContestVote.entry_id, ContestVote.ip_hash)
    out: dict[int, int] = {}
    for entry, votes in db.execute(per.having(n >= TELL_FROM)).all():
        out[entry] = max(votes, out.get(entry, 0))
    return out


def _clean_up(db: Session, today: date) -> None:
    """Entries that did not win are deleted 8 weeks after their week (winners stay in the winners' list)."""
    cutoff = week_of(today) - timedelta(weeks=KEEP_WEEKS)
    old_weeks = db.scalars(select(ContestEntry.week).where(ContestEntry.week < cutoff).distinct()).all()
    for week in old_weeks:
        keep = winner(db, week)
        _delete(db, list(db.scalars(select(ContestEntry).where(
            ContestEntry.week == week, ContestEntry.id != (keep["id"] if keep else -1))).all()))


# ---------- public ----------


@router.get("/contest")
def contest(device: str | None = Query(default=None, max_length=64), db: Session = Depends(get_db)):
    if not state(db)["on"]:
        return {"enabled": False}
    today = svc.local_today()
    week = week_of(today)
    votes = _votes(db, week)
    entries = db.scalars(select(ContestEntry).where(ContestEntry.week == week, ContestEntry.status == "approved")
                         .order_by(ContestEntry.created_at.desc())).all()
    mine = None
    if device:
        mine = db.scalar(select(ContestVote.entry_id).where(ContestVote.week == week,
                                                           ContestVote.voter_hash == lookup_hash(f"contest:{device}")))
    winners = [w for w in (winner(db, week - timedelta(weeks=i)) for i in range(1, 9)) if w]
    return {"enabled": True, "week": week.isoformat(), "number": number(week), "ends_at": ends_at(week),
            "theme": theme(week), "next_theme": theme(week + timedelta(weeks=1)),
            "entries": [_entry(e, votes.get(e.id, 0)) for e in entries], "my_vote": mine,
            "voters": sum(votes.values()), "winners": winners}


@router.get("/sankranti")
def sankranti_page(db: Session = Depends(get_db)):
    """This town's muggulu photos. They stay on the page after the contest closes."""
    week, today = sankranti.WEEK, svc.local_today()
    votes = _votes(db, week)
    entries = db.scalars(select(ContestEntry).where(ContestEntry.week == week, ContestEntry.status == "approved")
                         .order_by(ContestEntry.created_at.desc())).all()
    rows = sorted((_entry(e, votes.get(e.id, 0)) for e in entries), key=lambda e: -e["votes"])
    best = winner(db, week) if today > week + timedelta(days=6) else None
    if week_of(today) > week + timedelta(weeks=KEEP_WEEKS):  # the promise for photos that did not win
        rows = [e for e in rows if best and e["id"] == best["id"]]
    return {"contest": {"open": week_of(today) == week and state(db)["on"], "count": len(rows), "photos": rows[:6], "winner": best}}


@router.get("/contest/winners/{entry_id}/photo", dependencies=[Depends(limit("winner-photo", 60, 3600))])
def winner_photo(entry_id: int, db: Session = Depends(get_db)):
    """A finished week's winning photo from the site's own address, so a phone may draw it into the picture people share."""
    e = db.get(ContestEntry, entry_id)
    best = winner(db, e.week) if e and e.week < week_of(svc.local_today()) else None
    if not best or best["id"] != entry_id:
        raise HTTPException(404, "Not found")
    try:
        data = get_storage().read(e.storage_key)
    except Exception as exc:  # noqa: BLE001 - gone from the storage: the picture is made without it
        raise HTTPException(404, "Not found") from exc
    return Response(data, media_type=mimetypes.guess_type(e.storage_key)[0] or "image/webp", headers={"Cache-Control": "public, max-age=3600"})


@router.get("/contest/me")
def my_contest(device: str = Query(min_length=8, max_length=64), db: Session = Depends(get_db)):
    """For the phone's own badges page: how many photos this phone sent and had shown, and the weeks it won.
    Only works with the phone's own random id; nothing here identifies the person."""
    if not state(db)["on"]:
        return {"enabled": False}
    sender = lookup_hash(f"contest:{device}")
    mine = db.scalars(select(ContestEntry).where(ContestEntry.sender_hash == sender)).all()
    this = week_of(svc.local_today())
    wins = []
    for week in sorted({e.week for e in mine if e.week < this}):
        w = winner(db, week)
        if w and any(e.id == w["id"] for e in mine):
            wins.append({"week": week.isoformat(), "number": number(week), "theme": theme(week)})
    voted = db.scalar(select(func.count()).select_from(ContestVote).where(ContestVote.voter_hash == sender)) or 0
    return {"enabled": True, "sent": len(mine), "shown": sum(e.status == "approved" for e in mine), "wins": wins,
            "voted_weeks": voted}


@router.post("/contest/entries", status_code=201, dependencies=[Depends(limit("contest-entry", PHOTOS_PER_IP, 86400))])
async def send_entry(request: Request, file: UploadFile = File(...),
                     name: str = Form(..., min_length=2, max_length=60), caption: str | None = Form(None, max_length=200),
                     device: str = Form(..., min_length=8, max_length=64), consent: bool = Form(...),
                     send_id: str | None = Form(None, max_length=36), website: str | None = Form(None), db: Session = Depends(get_db)):
    if not state(db)["on"]:
        raise HTTPException(404, "There is no photo contest in this town yet.")
    if website:  # honeypot
        return {"ok": True}
    if not consent:
        raise HTTPException(422, "Please confirm you took this photo and everyone in it agreed.")
    today = svc.local_today()
    week = week_of(today)
    sender = lookup_hash(f"contest:{device}")

    def already() -> bool:
        """This very photo is here (the phone didn't hear our answer). Refuses a phone's third photo."""
        mine = db.scalars(select(ContestEntry.send_id).where(ContestEntry.week == week, ContestEntry.sender_hash == sender)).all()
        if send_id and send_id in mine:
            return True
        if len(mine) >= PER_PHONE:
            raise HTTPException(429, f"You have sent {PER_PHONE} photos this week. Next week has a new theme!")
        return False

    if already():
        return {"ok": True}
    db.close()  # the wait for our turn can be long: give the connection and the place in the site's line back
    entry = None
    try:
        async with crowd.outside_the_line(request):
            img = await process_in_turn(file)
            entry = ContestEntry(week=week, name=name.strip(), caption=(caption or "").strip() or None, storage_key=img.storage_key,
                                 send_id=send_id, variants=img.variants, width=img.width, height=img.height, sender_hash=sender)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except HTTPException:  # no place came free afterwards: the phone sends it again
        if entry:
            _delete_files(entry)
        raise
    db.execute(select(func.pg_advisory_xact_lock(func.hashtext(sender))))  # two photos sent at once are counted one after the other
    try:
        if already():
            _delete_files(entry)
            return {"ok": True}
    except HTTPException:
        _delete_files(entry)
        raise
    db.add(entry)
    _clean_up(db, today)
    db.commit()
    return {"ok": True}


class VoteIn(BaseModel):
    entry_id: int
    device: str = Field(min_length=8, max_length=64)


@router.post("/contest/vote", dependencies=[Depends(limit("contest-vote", 300, 3600))])
def vote(data: VoteIn, request: Request, db: Session = Depends(get_db)):
    if not state(db)["on"]:
        raise HTTPException(404, "There is no photo contest in this town yet.")
    week = week_of(svc.local_today())
    entry = db.get(ContestEntry, data.entry_id)
    if not entry or entry.week != week or entry.status != "approved":
        raise HTTPException(404, "That photo is not in this week's contest.")
    voter, ip = lookup_hash(f"contest:{data.device}"), lookup_hash(f"contest-ip:{client_ip(request)}")
    already = db.scalar(select(ContestVote).where(ContestVote.week == week, ContestVote.voter_hash == voter))
    if not already:
        from_ip = db.scalar(select(func.count()).select_from(ContestVote).where(ContestVote.week == week, ContestVote.ip_hash == ip)) or 0
        if from_ip >= VOTES_PER_IP:
            raise HTTPException(429, "Too many votes from this connection this week.")
    db.execute(insert(ContestVote).values(location_id=current_location_id(), week=week, entry_id=entry.id, voter_hash=voter, ip_hash=ip)
               .on_conflict_do_update(constraint="uq_contest_votes_voter", set_={"entry_id": entry.id}))
    db.commit()
    return {"my_vote": entry.id, "votes": _votes(db, week)}


# ---------- editors ----------


@router.get("/admin/contest", dependencies=[Depends(require_editor)])
def admin_contest(db: Session = Depends(get_db)):
    week = week_of(svc.local_today())
    last = week - timedelta(weeks=1)  # photos sent late on Sunday are checked on Monday
    votes, one_place = {**_votes(db, last), **_votes(db, week)}, {**_from_one_place(db, last), **_from_one_place(db, week)}
    rows = db.scalars(select(ContestEntry).where(ContestEntry.week.in_((last, week))).order_by(ContestEntry.created_at)).all()

    def shown(of: date) -> list[dict]:
        return [{**_entry(e, votes.get(e.id, 0)), "from_one_place": one_place.get(e.id, 0)}
                for e in rows if e.status == "approved" and e.week == of]

    return {**state(db), "week": week.isoformat(), "number": number(week), "theme": theme(week),
            "pending": [{**_entry(e), "late": e.week == last} for e in rows if e.status == "pending"],
            "approved": shown(week), "last_week": shown(last),
            "winners": [w for w in (winner(db, week - timedelta(weeks=i)) for i in range(1, 5)) if w]}


@router.get("/admin/contest/waiting", dependencies=[Depends(require_admin)])
def waiting_everywhere(db: Session = Depends(get_db)):
    """Photos waiting for a check in every town, so an admin need not open them one by one."""
    return [{"slug": t.slug, "name_en": t.name_en, "name_te": t.name_te, "second_lang": t.second_lang, "count": n,
             "path": locations.path("/admin?tab=Photo%20contest", t)} for t, n in contest_alerts.waiting(db, svc.local_today())]


class ReminderIn(BaseModel):
    endpoint: str = Field(max_length=1000)
    p256dh: str = Field(min_length=20, max_length=200)
    auth: str = Field(min_length=8, max_length=100)
    lang: str = Field(default="en", max_length=10)
    on: bool | None = None  # empty: only say whether it is on


@router.post("/admin/contest/reminder", dependencies=[Depends(require_admin)])
def reminder(data: ReminderIn, db: Session = Depends(get_db)):
    """"Photos waiting" messages on this admin's phone, for every town."""
    if not push.allowed_endpoint(data.endpoint):
        raise HTTPException(422, "This browser's push service isn't supported.")
    key = contest_alerts.CHECKERS
    with locations.all_towns():
        rows = db.scalars(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint)).all()
        on = any(key in s.topics for s in rows)
        if data.on is False:
            for s in rows:
                s.topics = [t for t in s.topics if t != key]
                if not s.topics:
                    db.delete(s)
            db.commit()
            return {"on": False}
    if data.on and not on:
        s = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == data.endpoint))
        if not s:
            s = PushSubscription(endpoint=data.endpoint, topics=[], lang=data.lang if data.lang in ("en", "te", "kn") else "en")
            db.add(s)
        s.p256dh, s.auth, s.topics = data.p256dh, data.auth, [*s.topics, key]
        db.commit()
    return {"on": on or bool(data.on)}


class DecisionIn(BaseModel):
    approve: bool


@router.put("/admin/contest/entries/{entry_id}", dependencies=[Depends(require_editor)])
def decide(entry_id: int, data: DecisionIn, db: Session = Depends(get_db)):
    e = db.get(ContestEntry, entry_id)
    if not e:
        raise HTTPException(404, "Not found")
    if data.approve:
        e.status = "approved"
    else:
        _delete(db, [e])  # rejected or removed: the photo and its votes are deleted
    db.commit()
    return admin_contest(db)


class SwitchIn(BaseModel):
    on: bool


@router.put("/admin/contest", dependencies=[Depends(require_admin)])
def switch(data: SwitchIn, db: Session = Depends(get_db), user: AdminUser = Depends(require_admin)):
    value = {"on": data.on, "checked_by": user.name if data.on else None,
             "on_since": svc.local_today().isoformat() if data.on else None,
             "off_week": None if data.on else week_of(svc.local_today()).isoformat()}
    db.execute(insert(SiteSetting).values(key=locations.key(KEY), value=value)
               .on_conflict_do_update(index_elements=["key"], set_={"value": value}))
    db.commit()
    return admin_contest(db)
