"""Delete my data: a request, a phone call, and one step that deletes everything kept under that number.

The page can't show or delete anything by itself: anyone can type someone else's number. So an editor calls the number
first. The form gives the same answer whether or not we hold anything.
"""

from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import locations, my_data
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import AdminUser, DataRequest
from ..ratelimit import limit
from ..security import INDIAN_MOBILE, lookup_hash, normalise_phone, seal, unseal

router = APIRouter(prefix="/api", tags=["data-requests"])


class RequestIn(BaseModel):
    phone: str = Field(max_length=20)
    note: str | None = Field(default=None, max_length=600)
    website: str | None = None  # honeypot


@router.post("/data-requests", status_code=201, dependencies=[Depends(limit("data-request", 5, 86400))])
def ask(data: RequestIn, db: Session = Depends(get_db)):
    if data.website:
        return {"ok": True}
    phone = normalise_phone(data.phone)
    if not INDIAN_MOBILE.match(phone):
        raise HTTPException(422, "Enter a 10-digit mobile number, so we can call you.")
    note, h = (data.note or "").strip() or None, lookup_hash(phone)
    db.add(DataRequest(reference="DEL-" + secrets.token_hex(3).upper(), phone_sealed=seal(phone), phone_hash=h, note=note))
    try:
        db.commit()
    except IntegrityError:  # asked before and still open: add what is new, and say the same thing
        db.rollback()
        if note:
            r = db.scalar(select(DataRequest).where(DataRequest.phone_hash == h, DataRequest.status == "open"))
            if r and note not in (r.note or ""):
                r.note = "\n".join(x for x in (r.note, note) if x)[:2000]
                db.commit()
    return {"ok": True}


# ---------- editors ----------

def _scope(user: AdminUser) -> int | None:
    """An editor deletes in their own town; an admin in every town."""
    return None if user.role == "admin" else locations.here().id


def _query(user: AdminUser):
    q = select(DataRequest)
    return q.execution_options(all_locations=True) if user.role == "admin" else q


def _open(db: Session, user: AdminUser, rid: int) -> tuple[DataRequest, str]:
    r = db.scalar(_query(user).where(DataRequest.id == rid).with_for_update())
    if r is None:
        raise HTTPException(404, "Request not found.")
    if r.status != "open":
        raise HTTPException(409, "This request was already closed.")
    return r, unseal(r.phone_sealed)


def _left(db: Session, user: AdminUser, phone: str) -> dict:
    town = _scope(user)
    by_hand = my_data.by_hand(db, phone, town)
    here = my_data.find(db, phone, town)
    elsewhere = False
    if town is not None:  # only that there is something, not what or where
        count = lambda t: sum(my_data.find(db, phone, t, my_data.SOURCES + my_data.BY_HAND).values())  # noqa: E731
        elsewhere = count(None) > sum(here.values()) + len(by_hand)
    return {"found": here, "by_hand": by_hand, "elsewhere": elsewhere}


def _finish(r: DataRequest, user: AdminUser, status: str) -> None:
    """The number and note go at once; the reference stays for a while to show it was done (app/retention_people.py)."""
    r.status, r.closed_on, r.closed_by_id = status, svc.local_today(), user.id
    r.phone_sealed, r.phone_hash, r.note, r.needs_admin = "", "", None, False


def _out(r: DataRequest) -> dict:
    town = locations.by_id(r.location_id)
    return {"id": r.id, "reference": r.reference, "town": town.name_en if town else None, "status": r.status, "note": r.note,
            "phone": unseal(r.phone_sealed) if r.phone_sealed else None, "needs_admin": r.needs_admin, "removed": r.removed,
            "created_at": r.created_at, "closed_on": r.closed_on}


@router.get("/admin/data-requests")
def list_requests(user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    rows = db.scalars(_query(user).order_by(DataRequest.status != "open", DataRequest.created_at).limit(200)).all()
    return [_out(r) for r in rows]


@router.get("/admin/data-requests/{rid}")
def what_we_hold(rid: int, user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    r, phone = _open(db, user, rid)
    return {**_out(r), **_left(db, user, phone)}


class EraseIn(BaseModel):
    called: bool  # "I called this number and they said yes"


@router.post("/admin/data-requests/{rid}/erase")
def erase(rid: int, data: EraseIn, user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    if not data.called:
        raise HTTPException(422, "Call the number first and check that it is theirs.")
    r, phone = _open(db, user, rid)
    done, files = my_data.erase(db, phone, _scope(user))
    r.removed = {k: r.removed.get(k, 0) + done.get(k, 0) for k in {**r.removed, **done}}
    left = _left(db, user, phone)
    r.needs_admin = left["elsewhere"]
    if not left["by_hand"] and not left["elsewhere"]:
        if user.role == "admin":  # every town is done, so the same person's requests in other towns are too
            t = DataRequest.__table__
            db.execute(update(t).where(t.c.phone_hash == r.phone_hash, t.c.status == "open", t.c.id != r.id).values(
                status="done", closed_on=svc.local_today(), closed_by_id=user.id, phone_sealed="", phone_hash="", note=None, needs_admin=False))
        _finish(r, user, "done")
    db.commit()
    if files:
        from .community2 import _drop_photo
        for key, variants in files:
            _drop_photo(key, variants)
    return {**_out(r), **left, "erased": done}


class CloseIn(BaseModel):
    done: bool  # False: it isn't their number, or nobody answered after several tries


@router.post("/admin/data-requests/{rid}/close")
def close(rid: int, data: CloseIn, user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    r, phone = _open(db, user, rid)
    if data.done:
        left = _left(db, user, phone)
        if left["elsewhere"]:
            r.needs_admin = True
            db.commit()
            raise HTTPException(409, "There is more in another town. An admin has to finish this request.")
        if left["found"]:  # a shop or clinic may stay listed if they said so on the call
            raise HTTPException(409, "Something is still kept under this number. Delete it first.")
    _finish(r, user, "done" if data.done else "refused")
    db.commit()
    return _out(r)


def waiting(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(DataRequest).where(DataRequest.status == "open")) or 0
