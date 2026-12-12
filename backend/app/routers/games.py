"""Padham (పదం / ಪದ), the daily word game.

Every day the whole town gets the same word: an emoji clue and the word's letters shuffled with a few
decoys (the shuffling, the letter splitting and the typed-answer check run on the phone, in Rust:
wasm/game). Players get a time, stars, a streak (kept on the phone) and a card to share on WhatsApp; the
town sees how many played and how fast. Results are anonymous: a time and a hint count, nothing else.

The word lists below are everyday words (fruits, animals, home, nature). An editor reads the list in the
Games tab, hides any word that is wrong or unsuitable, adds local ones, and an admin switches the game on;
until then the page is hidden. The word of the day is fixed the first time anyone opens it that day, so
adding words later never changes a day's puzzle.

English: when a visitor reads the site in English, the game uses an English word instead (?lang=en): the
same list's English meanings, so editors keep one list. Its word of the day and its "played today" count
are separate from the Telugu/Kannada game, and after solving it shows the local word, so players learn both.
"""

from __future__ import annotations

import hashlib
import re
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import require_admin, require_editor
from ..db import get_db
from ..models import AdminUser, GameResult, SiteSetting
from ..ratelimit import limit

router = APIRouter(prefix="/api", tags=["games"])
GAME = "padham"
GAME_EN = "padham-en"
GAMES = (GAME, GAME_EN)
_EN_WORD = re.compile(r"^[a-z]{4,10}$")  # one plain English word, not too easy, that fits on the tiles
KEY = "game_padham"
LAUNCH = date(2026, 12, 1)  # puzzle #1
KEEP_DAYS = 90
REPEAT_AFTER = 45  # a word comes back only after this many days

CATEGORIES = {  # key: (English, Telugu, Kannada)
    "food": ("Food", "తిండి", "ಆಹಾರ"),
    "veg": ("Fruit & veg", "పండ్లు, కూరగాయలు", "ಹಣ್ಣು, ತರಕಾರಿ"),
    "animal": ("Animals & birds", "జంతువులు, పక్షులు", "ಪ್ರಾಣಿ, ಪಕ್ಷಿ"),
    "nature": ("Nature", "ప్రకృతి", "ಪ್ರಕೃತಿ"),
    "things": ("Things", "వస్తువులు", "ವಸ್ತುಗಳು"),
    "travel": ("On the move", "ప్రయాణం", "ಪ್ರಯಾಣ"),
    "fun": ("Fun", "సరదా", "ಮೋಜು"),
}

# (word, emoji clue, meaning in English, category)
TELUGU: list[tuple[str, str, str, str]] = [
    ("టమాటా", "🍅", "tomato", "veg"), ("ఉల్లిపాయ", "🧅", "onion", "veg"), ("మామిడి", "🥭", "mango", "veg"),
    ("అరటి", "🍌", "banana", "veg"), ("కొబ్బరి", "🥥", "coconut", "veg"), ("ద్రాక్ష", "🍇", "grapes", "veg"),
    ("పుచ్చకాయ", "🍉", "watermelon", "veg"), ("నిమ్మకాయ", "🍋", "lemon", "veg"), ("బంగాళదుంప", "🥔", "potato", "veg"),
    ("క్యారెట్", "🥕", "carrot", "veg"), ("మిరపకాయ", "🌶️", "chilli", "veg"), ("వంకాయ", "🍆", "brinjal", "veg"),
    ("మొక్కజొన్న", "🌽", "corn", "veg"), ("పాలు", "🥛", "milk", "food"), ("అన్నం", "🍚", "rice (cooked)", "food"),
    ("తేనె", "🍯", "honey", "food"), ("కాఫీ", "☕", "coffee", "food"),
    ("ఏనుగు", "🐘", "elephant", "animal"), ("పులి", "🐅", "tiger", "animal"), ("సింహం", "🦁", "lion", "animal"),
    ("కోతి", "🐒", "monkey", "animal"), ("కుక్క", "🐕", "dog", "animal"), ("పిల్లి", "🐈", "cat", "animal"),
    ("ఆవు", "🐄", "cow", "animal"), ("గుర్రం", "🐎", "horse", "animal"), ("చేప", "🐟", "fish", "animal"),
    ("పాము", "🐍", "snake", "animal"), ("నెమలి", "🦚", "peacock", "animal"), ("చిలుక", "🦜", "parrot", "animal"),
    ("సీతాకోకచిలుక", "🦋", "butterfly", "animal"), ("కోడి", "🐔", "hen", "animal"), ("తాబేలు", "🐢", "tortoise", "animal"),
    ("కుందేలు", "🐇", "rabbit", "animal"),
    ("సూర్యుడు", "☀️", "sun", "nature"), ("చంద్రుడు", "🌙", "moon", "nature"), ("నక్షత్రం", "⭐", "star", "nature"),
    ("వర్షం", "🌧️", "rain", "nature"), ("ఇంద్రధనుస్సు", "🌈", "rainbow", "nature"), ("పువ్వు", "🌸", "flower", "nature"),
    ("చెట్టు", "🌳", "tree", "nature"), ("కొండ", "⛰️", "hill", "nature"), ("సముద్రం", "🌊", "sea", "nature"),
    ("నది", "🏞️", "river", "nature"),
    ("పుస్తకం", "📚", "book", "things"), ("గడియారం", "⏰", "clock", "things"), ("గొడుగు", "☂️", "umbrella", "things"),
    ("కళ్ళజోడు", "👓", "spectacles", "things"), ("ఇల్లు", "🏠", "house", "things"), ("దీపం", "🪔", "lamp", "things"),
    ("బహుమతి", "🎁", "gift", "things"),
    ("బస్సు", "🚌", "bus", "travel"), ("రైలు", "🚆", "train", "travel"), ("విమానం", "✈️", "aeroplane", "travel"),
    ("సైకిల్", "🚲", "bicycle", "travel"),
    ("గాలిపటం", "🪁", "kite", "fun"), ("క్రికెట్", "🏏", "cricket", "fun"), ("సినిమా", "🎬", "cinema", "fun"),
    ("పాట", "🎵", "song", "fun"),
]

KANNADA: list[tuple[str, str, str, str]] = [
    ("ಮಾವು", "🥭", "mango", "veg"), ("ಬಾಳೆಹಣ್ಣು", "🍌", "banana", "veg"), ("ತೆಂಗಿನಕಾಯಿ", "🥥", "coconut", "veg"),
    ("ದ್ರಾಕ್ಷಿ", "🍇", "grapes", "veg"), ("ಕಲ್ಲಂಗಡಿ", "🍉", "watermelon", "veg"), ("ನಿಂಬೆಹಣ್ಣು", "🍋", "lemon", "veg"),
    ("ಈರುಳ್ಳಿ", "🧅", "onion", "veg"), ("ಆಲೂಗಡ್ಡೆ", "🥔", "potato", "veg"), ("ಮೆಣಸಿನಕಾಯಿ", "🌶️", "chilli", "veg"),
    ("ಬದನೆಕಾಯಿ", "🍆", "brinjal", "veg"), ("ಜೋಳ", "🌽", "corn", "veg"),
    ("ಹಾಲು", "🥛", "milk", "food"), ("ಅನ್ನ", "🍚", "rice (cooked)", "food"), ("ಜೇನು", "🍯", "honey", "food"),
    ("ಕಾಫಿ", "☕", "coffee", "food"),
    ("ಆನೆ", "🐘", "elephant", "animal"), ("ಹುಲಿ", "🐅", "tiger", "animal"), ("ಸಿಂಹ", "🦁", "lion", "animal"),
    ("ಕೋತಿ", "🐒", "monkey", "animal"), ("ನಾಯಿ", "🐕", "dog", "animal"), ("ಬೆಕ್ಕು", "🐈", "cat", "animal"),
    ("ಹಸು", "🐄", "cow", "animal"), ("ಕುದುರೆ", "🐎", "horse", "animal"), ("ಮೀನು", "🐟", "fish", "animal"),
    ("ಹಾವು", "🐍", "snake", "animal"), ("ನವಿಲು", "🦚", "peacock", "animal"), ("ಗಿಳಿ", "🦜", "parrot", "animal"),
    ("ಚಿಟ್ಟೆ", "🦋", "butterfly", "animal"), ("ಕೋಳಿ", "🐔", "hen", "animal"), ("ಆಮೆ", "🐢", "tortoise", "animal"),
    ("ಮೊಲ", "🐇", "rabbit", "animal"),
    ("ಸೂರ್ಯ", "☀️", "sun", "nature"), ("ಚಂದ್ರ", "🌙", "moon", "nature"), ("ನಕ್ಷತ್ರ", "⭐", "star", "nature"),
    ("ಮಳೆ", "🌧️", "rain", "nature"), ("ಕಾಮನಬಿಲ್ಲು", "🌈", "rainbow", "nature"), ("ಹೂವು", "🌸", "flower", "nature"),
    ("ಮರ", "🌳", "tree", "nature"), ("ಬೆಟ್ಟ", "⛰️", "hill", "nature"), ("ಸಮುದ್ರ", "🌊", "sea", "nature"),
    ("ನದಿ", "🏞️", "river", "nature"),
    ("ಪುಸ್ತಕ", "📚", "book", "things"), ("ಗಡಿಯಾರ", "⏰", "clock", "things"), ("ಕೊಡೆ", "☂️", "umbrella", "things"),
    ("ಮನೆ", "🏠", "house", "things"), ("ದೀಪ", "🪔", "lamp", "things"), ("ಉಡುಗೊರೆ", "🎁", "gift", "things"),
    ("ಬಸ್ಸು", "🚌", "bus", "travel"), ("ರೈಲು", "🚆", "train", "travel"), ("ವಿಮಾನ", "✈️", "aeroplane", "travel"),
    ("ಗಾಳಿಪಟ", "🪁", "kite", "fun"), ("ಹಾಡು", "🎵", "song", "fun"),
]


def _lang() -> str:
    return "kn" if locations.here().second_lang == "kn" else "te"


def _settings(db: Session) -> dict:
    row = db.get(SiteSetting, locations.key(KEY))
    return dict((row.value if row else None) or {})


def _save(db: Session, value: dict) -> None:
    db.execute(insert(SiteSetting).values(key=locations.key(KEY), value=value)
               .on_conflict_do_update(index_elements=["key"], set_={"value": value}))


def _word(text: str, emoji: str, meaning: str, category: str, added: bool = False) -> dict:
    return {"text": text, "emoji": emoji, "meaning_en": meaning, "category": category, "added": added}


def words(db: Session, include_hidden: bool = False) -> list[dict]:
    """The town's words: the starter list for its language minus hidden ones, plus words editors added."""
    s = _settings(db)
    hidden = set(s.get("hidden", []))
    out = [dict(_word(*w), hidden=w[0] in hidden) for w in (KANNADA if _lang() == "kn" else TELUGU)]
    out += [dict(_word(w["text"], w["emoji"], w["meaning_en"], w["category"], True), hidden=w["text"] in hidden)
            for w in s.get("extra", [])]
    return out if include_hidden else [w for w in out if not w["hidden"]]


def english_words(db: Session) -> list[dict]:
    """The English game's words: the town's visible words whose English meaning is one plain word. The
    local word becomes the 'meaning', shown after solving."""
    out, seen = [], set()
    for w in words(db):
        m = w["meaning_en"].strip().lower()
        if _EN_WORD.match(m) and m not in seen:
            seen.add(m)
            out.append({"text": m.upper(), "emoji": w["emoji"], "meaning_en": w["text"], "category": w["category"]})
    return out


def state(db: Session) -> dict:
    s = _settings(db)
    return {"on": bool(s.get("on")), "checked_by": s.get("checked_by"), "on_since": s.get("on_since")}


def number(day: date) -> int:
    return (day - LAUNCH).days + 1


def word_of_the_day(db: Session, day: date, en: bool = False) -> dict | None:
    """Fixed the first time anyone asks for the day (stored), chosen from words not used recently."""
    prefix = f"{KEY}_en" if en else KEY
    key = locations.key(f"{prefix}:{day.isoformat()}")
    row = db.get(SiteSetting, key)
    pool = english_words(db) if en else words(db)
    if row is None:
        if not pool:
            return None
        recent_keys = [locations.key(f"{prefix}:{(day - timedelta(days=i)).isoformat()}") for i in range(1, REPEAT_AFTER + 1)]
        recent = {r.value.get("text") for r in db.scalars(select(SiteSetting).where(SiteSetting.key.in_(recent_keys))).all()}
        fresh = [w for w in pool if w["text"] not in recent] or pool
        seed = int(hashlib.sha256(f"{locations.here().slug}:{day.isoformat()}{':en' if en else ''}".encode()).hexdigest(), 16)
        pick = sorted(fresh, key=lambda w: w["text"])[seed % len(fresh)]
        db.execute(insert(SiteSetting).values(key=key, value=pick).on_conflict_do_nothing(index_elements=["key"]))
        db.commit()
        row = db.get(SiteSetting, key)
    return row.value


def _stats(db: Session, day: date, seconds: int | None = None, game: str = GAME) -> dict:
    q = select(GameResult.seconds).where(GameResult.game == game, GameResult.day == day)
    times = sorted(db.scalars(q).all())
    out = {"players": len(times), "median_seconds": times[len(times) // 2] if times else None}
    if seconds is not None and len(times) > 1:
        slower = sum(1 for t in times if t > seconds)
        out["faster_than_pct"] = round(100 * slower / (len(times) - 1))
    return out


@router.get("/games/padham")
def padham(lang: Literal["en"] | None = None, db: Session = Depends(get_db)):
    """Today's puzzle. ?lang=en gives the English word game (for visitors reading in English)."""
    if not state(db)["on"]:
        return {"enabled": False}
    en = lang == "en"
    today = svc.local_today()
    w = word_of_the_day(db, today, en)
    if w is None:
        return {"enabled": False}
    local = _lang()
    cats = {k: {"en": v[0], "local": v[2] if local == "kn" else v[1]} for k, v in CATEGORIES.items()}
    pool = english_words(db) if en else words(db)
    return {"enabled": True, "lang": "en" if en else local, "day": today.isoformat(), "number": number(today),
            "word": w, "categories": cats, "stats": _stats(db, today, game=GAME_EN if en else GAME),
            # all the town's words, for practice rounds after the daily one, and for decoy letters
            "practice": [{k: x[k] for k in ("text", "emoji", "meaning_en", "category")} for x in pool]}


class ResultIn(BaseModel):
    day: date
    seconds: int = Field(ge=1, le=24 * 3600)
    hints: int = Field(ge=0, le=5)
    lang: Literal["en"] | None = None


@router.post("/games/padham/result", dependencies=[Depends(limit("game-result", 30, 3600))])
def padham_result(data: ResultIn, db: Session = Depends(get_db)):
    """An anonymous finish: only today's puzzle counts. Answers how the player did against the town."""
    today = svc.local_today()
    if not state(db)["on"] or data.day != today:
        raise HTTPException(422, "Only today's puzzle counts.")
    game = GAME_EN if data.lang == "en" else GAME
    db.add(GameResult(game=game, day=today, seconds=data.seconds, hints=data.hints))
    db.execute(delete(GameResult).where(GameResult.day < today - timedelta(days=KEEP_DAYS)))
    db.commit()
    return _stats(db, today, data.seconds, game)


# ---------- editors ----------

@router.get("/admin/games", dependencies=[Depends(require_editor)])
def admin_games(db: Session = Depends(get_db)):
    today = svc.local_today()
    days = []
    for i in range(7):
        d = today - timedelta(days=i)
        row = db.get(SiteSetting, locations.key(f"{KEY}:{d.isoformat()}"))
        if row:
            st = _stats(db, d)
            days.append({"day": d.isoformat(), "number": number(d), "text": row.value.get("text"),
                         "emoji": row.value.get("emoji"), "players": st["players"], "median_seconds": st["median_seconds"]})
    return {**state(db), "lang": _lang(), "words": words(db, include_hidden=True), "days": days,
            "categories": {k: v[0] for k, v in CATEGORIES.items()}}


class WordIn(BaseModel):
    text: str = Field(min_length=2, max_length=40)
    emoji: str = Field(min_length=1, max_length=16)
    meaning_en: str = Field(min_length=2, max_length=60)
    category: str

    @field_validator("text")
    @classmethod
    def _script(cls, v: str) -> str:
        v = v.strip()
        if not re.fullmatch(r"[ఀ-೿‌‍]+", v):
            raise ValueError("One word in Telugu or Kannada letters, no spaces.")
        return v

    @field_validator("category")
    @classmethod
    def _cat(cls, v: str) -> str:
        if v not in CATEGORIES:
            raise ValueError("Unknown category.")
        return v


@router.post("/admin/games/words", dependencies=[Depends(require_editor)])
def add_word(data: WordIn, db: Session = Depends(get_db)):
    s = _settings(db)
    if any(w["text"] == data.text for w in words(db, include_hidden=True)):
        raise HTTPException(409, "That word is already in the list.")
    s["extra"] = [*s.get("extra", []), {**data.model_dump(), "text": data.text}]
    _save(db, s)
    db.commit()
    return admin_games(db)


class HideIn(BaseModel):
    text: str
    hidden: bool


@router.put("/admin/games/words/hidden", dependencies=[Depends(require_editor)])
def hide_word(data: HideIn, db: Session = Depends(get_db)):
    """Hide a word that is wrong or unsuitable (or show it again). Added words are removed instead."""
    s = _settings(db)
    if data.hidden and any(w.get("text") == data.text for w in s.get("extra", [])):
        s["extra"] = [w for w in s["extra"] if w.get("text") != data.text]
    else:
        hidden = set(s.get("hidden", []))
        (hidden.add if data.hidden else hidden.discard)(data.text)
        s["hidden"] = sorted(hidden)
    _save(db, s)
    db.commit()
    return admin_games(db)


class SwitchIn(BaseModel):
    on: bool


@router.put("/admin/games", dependencies=[Depends(require_admin)])
def switch(data: SwitchIn, db: Session = Depends(get_db), user: AdminUser = Depends(require_admin)):
    s = _settings(db)
    if data.on and len(words(db)) < 10:
        raise HTTPException(422, "Keep at least 10 words in the list before switching the game on.")
    s.update(on=data.on, checked_by=user.name if data.on else None,
             on_since=svc.local_today().isoformat() if data.on else None)
    _save(db, s)
    db.commit()
    return admin_games(db)
