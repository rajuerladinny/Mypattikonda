"""90s Memories: a page for remembering the town in the 1990s.

Three parts:
- "Do you remember?" cards (written on the site, one key per card). A visitor taps "I remember!" and
  the count goes up, once per device (a hash of the IP, never the IP itself). Only counts are shown.
- Residents send a memory of the old town, with an old photo if they have one. Nothing appears until an
  editor approves it; the sender's phone stays private and their name shows only if they give it.
- A 90s quiz, built in the page from checked facts (no server part).
"""

from __future__ import annotations

import re
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from ..auth import require_editor
from ..db import current_location_id, get_db
from ..models import Memory, MemoryVote
from ..ratelimit import client_ip, limit
from ..security import INDIAN_MOBILE, author_tag, lookup_hash, normalise_phone
from ..storage import MAX_UPLOAD_BYTES, process_photo
from .community2 import _drop_photo, _photo

router = APIRouter(prefix="/api", tags=["nineties"])
editor = Depends(require_editor)
_LINK = re.compile(r"https?://|www\.", re.I)

# Must match the cards in frontend/src/pages/Nineties.tsx. A new card needs its key here too.
CARD_KEYS = (
    "antenna", "doordarshan", "radio", "cassette", "std-booth", "letters", "power-cut", "cinema-hall",
    "slate", "ink-pen", "goli", "gilli-danda", "street-cricket", "goli-soda", "ice-cart", "cycle-hire",
    "coin-phone", "dial-phone", "vcr", "film-roll", "computer-class", "scooter", "moped", "ambassador", "motorbike",
    "tailor",
)


def _voter(request: Request, card: str) -> str:
    return lookup_hash(f"90s:{current_location_id()}:{card}:{client_ip(request)}")


def memory_out(m: Memory) -> dict:
    return {"id": m.id, "body": m.body, "place": m.place, "year_text": m.year_text, "name": m.name,
            "author": author_tag("memory", m.id, m.contact_phone if m.name else None), "lang": m.lang,
            "published_at": m.published_at, "photo": _photo(m.photo_key, m.photo_variants, m.photo_width, m.photo_height)}


def _counts(db: Session) -> dict[str, int]:
    return dict(db.execute(select(MemoryVote.card, func.count()).group_by(MemoryVote.card)).all())


@router.get("/nineties")
def nineties(request: Request, db: Session = Depends(get_db)):
    """Card counts, which cards this device already tapped, and approved memories (newest first)."""
    mine = set(db.scalars(select(MemoryVote.card).where(MemoryVote.voter_hash.in_([_voter(request, k) for k in CARD_KEYS]))))
    memories = db.scalars(select(Memory).where(Memory.status == "published")
                          .order_by(Memory.published_at.desc().nulls_last(), Memory.id.desc()).limit(60)).all()
    return {"counts": _counts(db), "mine": sorted(mine), "memories": [memory_out(m) for m in memories]}


@router.post("/nineties/remember/{card}", dependencies=[Depends(limit("remember", 60, 3600))])
def remember(card: str, request: Request, db: Session = Depends(get_db)):
    if card not in CARD_KEYS:
        raise HTTPException(404, "No such card.")
    db.execute(insert(MemoryVote).values(card=card, voter_hash=_voter(request, card))
               .on_conflict_do_nothing(constraint="uq_memory_vote"))
    db.commit()
    n = db.scalar(select(func.count()).select_from(MemoryVote).where(MemoryVote.card == card)) or 0
    return {"card": card, "count": n, "mine": True}


@router.post("/nineties/memories", status_code=201, dependencies=[Depends(limit("memory-send", 5, 3600))])
async def send_memory(
    body: str = Form(..., min_length=20, max_length=600),
    place: str | None = Form(None, max_length=120),
    year_text: str | None = Form(None, max_length=40),
    name: str | None = Form(None, max_length=80),
    contact_phone: str = Form(..., max_length=20),
    lang: str = Form("te"),
    confirm: bool = Form(False),
    website: str | None = Form(None),
    photo: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    """A resident sends a memory (and maybe an old photo). Nothing appears until an editor approves it."""
    ref = "MEM-" + secrets.token_hex(3).upper()
    if website:  # honeypot: bots fill every field
        return {"reference": ref}
    if not confirm:
        raise HTTPException(422, "Please confirm this is your own memory and you have the right to share the photo.")
    phone = normalise_phone(contact_phone)
    if not INDIAN_MOBILE.match(phone):
        raise HTTPException(422, "Enter a 10-digit mobile number. It is only for our editors, never shown.")
    if any(_LINK.search(x or "") for x in (body, place, year_text, name)):
        raise HTTPException(422, "Links aren't allowed.")
    clean = lambda x: (x or "").strip() or None  # noqa: E731
    m = Memory(body=body.strip(), place=clean(place), year_text=clean(year_text), name=clean(name), contact_phone=phone,
               lang="en" if lang == "en" else "te", reference=ref, status="draft")
    if photo is not None and photo.filename:
        data = await photo.read(MAX_UPLOAD_BYTES + 1)
        try:
            img = await process_photo(data)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        m.photo_key, m.photo_variants, m.photo_width, m.photo_height = img.storage_key, img.variants, img.width, img.height
    db.add(m)
    db.commit()
    return {"reference": ref}


# ---------------- editors ----------------

@router.get("/admin/nineties", dependencies=[editor])
def admin_memories(status_filter: str | None = None, db: Session = Depends(get_db)):
    q = select(Memory)
    if status_filter:
        q = q.where(Memory.status == status_filter)
    rows = db.scalars(q.order_by(Memory.created_at.desc()).limit(300)).all()
    return {"counts": _counts(db),
            "memories": [{**memory_out(m), "status": m.status, "reference": m.reference, "contact_phone": m.contact_phone,
                          "created_at": m.created_at} for m in rows]}


@router.post("/admin/nineties/{mid}/status/{value}", dependencies=[editor])
def memory_status(mid: int, value: str, db: Session = Depends(get_db)):
    m = db.get(Memory, mid)
    if not m:
        raise HTTPException(404, "Memory not found.")
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    m.status = value
    if value == "published" and not m.published_at:
        m.published_at = datetime.now(timezone.utc)
    db.commit()
    return {"status": m.status}


@router.delete("/admin/nineties/{mid}", status_code=204, dependencies=[editor])
def memory_delete(mid: int, db: Session = Depends(get_db)):
    m = db.get(Memory, mid)
    if m:
        _drop_photo(m.photo_key, m.photo_variants)
        db.delete(m)
        db.commit()
