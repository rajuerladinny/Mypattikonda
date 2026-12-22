"""Invite neighbours (M15): a private link a resident chooses to make, which counts how many phones used it.

Nobody has an invite until they make one. We keep a code, a one-way hash of the key that lives on the maker's phone,
and a number: not who made it, who opened it, or from where. The person invited is counted only when they tap to go
on, after being told so. There is no reward, so there is nothing to win by inflating the number."""

from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Path
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .. import services as svc
from ..db import get_db
from ..models import Invite
from ..ratelimit import limit
from ..security import key_hash, new_key

router = APIRouter(prefix="/api/invites", tags=["invites"])
CODE = r"^[0-9a-f]{12}$"


def _mine(code: str = Path(pattern=CODE), x_invite_key: str = Header(max_length=80), db: Session = Depends(get_db)) -> Invite:
    invite = db.scalar(select(Invite).where(Invite.code == code))
    if invite is None or not secrets.compare_digest(invite.key_hash, key_hash(x_invite_key)):
        raise HTTPException(404, "This invite link no longer exists.")
    return invite


@router.post("", status_code=201, dependencies=[Depends(limit("invite-make", 10, 3600))])
def make(db: Session = Depends(get_db)):
    code, key, today = secrets.token_hex(6), new_key(), svc.local_today()
    db.add(Invite(code=code, key_hash=key_hash(key), used=0, created_on=today, last_on=today))
    db.commit()
    return {"code": code, "key": key}


@router.get("/{code}", dependencies=[Depends(limit("invite-see", 120, 3600))])
def see(invite: Invite = Depends(_mine)):
    return {"used": invite.used, "created_on": invite.created_on}


@router.delete("/{code}", status_code=204, dependencies=[Depends(limit("invite-see", 120, 3600))])
def remove(invite: Invite = Depends(_mine), db: Session = Depends(get_db)):
    db.delete(invite)
    db.commit()


@router.post("/{code}/use", status_code=204, dependencies=[Depends(limit("invite-use", 20, 3600))])
def use(code: str = Path(pattern=CODE), db: Session = Depends(get_db)):
    """One more phone went on from this link. Says nothing about whether the link still exists."""
    db.execute(update(Invite).where(Invite.code == code).values(used=Invite.used + 1, last_on=svc.local_today()))
    db.commit()
