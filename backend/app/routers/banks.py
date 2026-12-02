"""Banks in and near Pattikonda with IFSC and MICR codes (/banks).

People need the IFSC to send or receive money (NEFT, RTGS, IMPS) and the MICR for cheques. Codes come
from RBI's IFSC list (app/bank_data.py); editors confirm them, add missing branches and note ATMs.
"""

from __future__ import annotations

import re
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import BankBranch

router = APIRouter(prefix="/api", tags=["banks"])
editor = Depends(require_editor)
IFSC_RE = re.compile(r"^[A-Z]{4}0[A-Z0-9]{6}$")


def home() -> str:
    """Branches "in town" are those whose area is the current town's name (others are nearby)."""
    return locations.here().name_en


def branch_out(b: BankBranch) -> dict:
    return {"ifsc": b.ifsc, "bank": b.bank, "bank_te": b.bank_te, "branch": b.branch, "area": b.area, "address": b.address,
            "phone": b.phone, "micr": b.micr, "swift": b.swift, "neft": b.neft, "rtgs": b.rtgs, "imps": b.imps, "upi": b.upi,
            "has_atm": b.has_atm, "note": b.note, "source": b.source, "checked_on": b.checked_on}


@router.get("/banks")
def banks(response: Response, db: Session = Depends(get_db)):
    """Every published branch: those in Pattikonda first, then nearby ones."""
    rows = db.scalars(select(BankBranch).where(BankBranch.status == "published")
                      .order_by((BankBranch.area != home()), BankBranch.sort_order, BankBranch.bank)).all()
    response.headers["Cache-Control"] = "public, max-age=600"
    in_town = [b for b in rows if b.area == home()]
    return {"in_town": len(in_town), "banks_in_town": len({b.bank for b in in_town}), "branches": [branch_out(b) for b in rows]}


@router.get("/banks/{ifsc}")
def bank(ifsc: str, db: Session = Depends(get_db)):
    b = db.scalar(select(BankBranch).where(BankBranch.ifsc == ifsc.upper(), BankBranch.status == "published"))
    if not b:
        raise HTTPException(404, "No branch with that IFSC on this site.")
    return branch_out(b)


# ---------- editors ----------

class BranchIn(BaseModel):
    ifsc: str = Field(max_length=11)
    bank: str = Field(min_length=2, max_length=120)
    bank_te: str | None = Field(default=None, max_length=160)
    branch: str = Field(min_length=2, max_length=120)
    area: str | None = Field(default=None, min_length=2, max_length=80)  # empty = the current town
    address: str | None = Field(default=None, max_length=400)
    phone: str | None = Field(default=None, max_length=40)
    micr: str | None = Field(default=None, pattern=r"^$|^\d{9}$")
    swift: str | None = Field(default=None, max_length=11)
    neft: bool = True
    rtgs: bool = True
    imps: bool = True
    upi: bool = True
    has_atm: bool | None = None
    note: str | None = Field(default=None, max_length=500)
    source: str | None = Field(default=None, max_length=300)
    sort_order: int = 0

    @field_validator("ifsc")
    @classmethod
    def _ifsc(cls, v: str) -> str:
        v = v.strip().upper()
        if not IFSC_RE.match(v):
            raise ValueError("An IFSC has 11 characters: 4 letters, a zero, then 6 letters or numbers (e.g. SBIN0000981).")
        return v


def _clean(data: BranchIn) -> dict:
    d = data.model_dump()
    for k in ("bank_te", "address", "phone", "micr", "swift", "note", "source"):
        d[k] = (d[k] or "").strip() or None
    d["area"] = (d["area"] or "").strip() or home()
    return d


@router.get("/admin/banks", dependencies=[editor])
def admin_banks(db: Session = Depends(get_db)):
    rows = db.scalars(select(BankBranch).order_by((BankBranch.area != home()), BankBranch.sort_order)).all()
    return [{**branch_out(b), "id": b.id, "status": b.status} for b in rows]


@router.post("/admin/banks", status_code=201, dependencies=[editor])
def add_bank(data: BranchIn, db: Session = Depends(get_db)):
    if db.scalar(select(BankBranch).where(BankBranch.ifsc == data.ifsc)):
        raise HTTPException(409, "That IFSC is already on the list.")
    b = BankBranch(**_clean(data), checked_on=svc.local_today(), status="draft")
    db.add(b)
    db.commit()
    return {**branch_out(b), "id": b.id, "status": b.status}


@router.put("/admin/banks/{bid}", dependencies=[editor])
def edit_bank(bid: int, data: BranchIn, db: Session = Depends(get_db)):
    b = db.get(BankBranch, bid)
    if not b:
        raise HTTPException(404, "Not found.")
    clash = db.scalar(select(BankBranch).where(BankBranch.ifsc == data.ifsc, BankBranch.id != bid))
    if clash:
        raise HTTPException(409, "Another branch already has that IFSC.")
    for k, v in _clean(data).items():
        setattr(b, k, v)
    b.checked_on = svc.local_today()
    db.commit()
    return {**branch_out(b), "id": b.id, "status": b.status}


@router.post("/admin/banks/{bid}/status/{value}", dependencies=[editor])
def bank_status(bid: int, value: str, db: Session = Depends(get_db)):
    b = db.get(BankBranch, bid)
    if not b:
        raise HTTPException(404, "Not found.")
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    b.status = value
    if value == "published":
        b.checked_on = svc.local_today()
    db.commit()
    return {"status": b.status}


def count_published(db: Session) -> int:
    return len(db.scalars(select(BankBranch.id).where(BankBranch.status == "published")).all())
