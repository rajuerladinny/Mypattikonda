"""Income per town, with a revenue share for the town's local editor.

Each town can give its local editors a share (0–60%) of what they sell: shop plans, featured listings,
offers, sponsor days, highlights, listing fees. The rate is fixed on each payment when it is recorded
(Payment.share_pct), so changing the rate later never rewrites past deals. Only an editor who works
for that town earns a share; payments recorded by an admin don't. Each month an editor sees their own
statement (sales, share, paid, still due); an admin sees every editor's and records payouts with the
UPI reference. The site never moves money itself.
"""

from __future__ import annotations

import calendar
import re
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import event, func, select
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import require_admin, require_editor
from ..db import current_location_id, get_db
from ..models import AdminUser, EditorPayout, Payment, SiteSetting

router = APIRouter(prefix="/api", tags=["income"])
KEY = "editor_share_pct"
MAX_PCT = 60
_MONTH = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def share_pct(db_or_conn, location_id: int | None = None) -> int:
    """The town's current rate (0 when none was set)."""
    town = locations.by_id(location_id) if location_id is not None else locations.here()
    if town is None:
        return 0
    name = f"{KEY}@{town.slug}"
    if isinstance(db_or_conn, Session):
        row = db_or_conn.get(SiteSetting, name)
        value = row.value if row else None
    else:
        value = db_or_conn.execute(select(SiteSetting.value).where(SiteSetting.key == name)).scalar()
    try:
        return max(0, min(MAX_PCT, int(value or 0)))
    except (TypeError, ValueError):
        return 0


@event.listens_for(Payment, "before_insert")
def _fix_share(mapper, connection, target: Payment) -> None:
    """Every way of recording a payment goes through here: a local editor's sale gets the town's rate."""
    if target.share_pct is not None or not target.recorded_by_id:
        return
    town_id = target.location_id or current_location_id()
    row = connection.execute(select(AdminUser.role, AdminUser.location_id).where(AdminUser.id == target.recorded_by_id)).first()
    if not row or row.role == "admin" or row.location_id is None or row.location_id != town_id:
        return
    pct = share_pct(connection, town_id)
    target.share_pct = pct or None


def _bounds(month: str) -> tuple[date, date]:
    y, m = int(month[:4]), int(month[5:])
    return date(y, m, 1), date(y, m, calendar.monthrange(y, m)[1])


def statement(db: Session, month: str, editor_id: int | None = None) -> list[dict]:
    """One row per editor with sales or payouts that month, in the current town."""
    start, end = _bounds(month)
    q = (select(Payment.recorded_by_id, func.sum(Payment.amount_rupees), func.sum(Payment.amount_rupees * Payment.share_pct))
         .where(Payment.share_pct.is_not(None), Payment.received_on >= start, Payment.received_on <= end)
         .group_by(Payment.recorded_by_id))
    paid_q = select(EditorPayout.editor_id, func.sum(EditorPayout.amount_rupees)).where(EditorPayout.month == month).group_by(EditorPayout.editor_id)
    if editor_id is not None:
        q = q.where(Payment.recorded_by_id == editor_id)
        paid_q = paid_q.where(EditorPayout.editor_id == editor_id)
    sales = {eid: (int(total), int(share_x100) // 100) for eid, total, share_x100 in db.execute(q).all() if eid}
    paid = {eid: int(n) for eid, n in db.execute(paid_q).all()}
    ids = sorted(set(sales) | set(paid))
    names = dict(db.execute(select(AdminUser.id, AdminUser.name).where(AdminUser.id.in_(ids))).all()) if ids else {}
    rows = []
    for eid in ids:
        sold, share = sales.get(eid, (0, 0))
        got = paid.get(eid, 0)
        rows.append({"editor_id": eid, "name": names.get(eid, "?"), "sales": sold, "share": share, "paid": got, "due": max(0, share - got)})
    return sorted(rows, key=lambda r: -r["sales"])


def month_income(db: Session, month: str | None = None) -> int:
    start, end = _bounds(month or svc.local_today().isoformat()[:7])
    return int(db.scalar(select(func.coalesce(func.sum(Payment.amount_rupees), 0))
                         .where(Payment.received_on >= start, Payment.received_on <= end)) or 0)


@router.get("/admin/earnings")
def earnings(month: str | None = Query(default=None), user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    """This town's month: total income, the share rate, and each editor's statement (an editor sees only their own)."""
    month = month or svc.local_today().isoformat()[:7]
    if not _MONTH.fullmatch(month):
        raise HTTPException(422, "Month must look like 2026-12.")
    admin = user.role == "admin"
    rows = statement(db, month, None if admin else user.id)
    payouts = db.scalars(select(EditorPayout).where(EditorPayout.month == month, *(() if admin else (EditorPayout.editor_id == user.id,)))
                         .order_by(EditorPayout.paid_on.desc(), EditorPayout.id.desc())).all()
    editors = []
    if admin:
        town = locations.here()
        editors = [{"id": i, "name": n} for i, n in db.execute(select(AdminUser.id, AdminUser.name).where(
            AdminUser.location_id == town.id, AdminUser.role != "admin", AdminUser.is_active.is_(True)).order_by(AdminUser.name)).all()]
    return {"month": month, "share_pct": share_pct(db), "max_pct": MAX_PCT, "income": month_income(db, month),
            "is_admin": admin, "rows": rows, "editors": editors,
            "payouts": [{"id": p.id, "editor_id": p.editor_id, "amount_rupees": p.amount_rupees, "reference": p.reference,
                         "paid_on": p.paid_on} for p in payouts]}


class ShareIn(BaseModel):
    percent: int = Field(ge=0, le=MAX_PCT)


@router.put("/admin/earnings/share", dependencies=[Depends(require_admin)])
def set_share(data: ShareIn, db: Session = Depends(get_db)):
    """This town's rate for sales recorded from now on. Past sales keep the rate they were recorded with."""
    db.merge(SiteSetting(key=locations.key(KEY), value=data.percent))
    db.commit()
    return {"share_pct": data.percent}


class PayoutIn(BaseModel):
    editor_id: int = Field(ge=1)
    month: str = Field(pattern=_MONTH.pattern)
    amount_rupees: int = Field(ge=1, le=1_000_000)
    reference: str = Field(min_length=4, max_length=60)


@router.post("/admin/earnings/payouts", status_code=201)
def add_payout(data: PayoutIn, user: AdminUser = Depends(require_admin), db: Session = Depends(get_db)):
    """Record money sent to an editor for a month. Never more than what is still due."""
    row = next(iter(statement(db, data.month, data.editor_id)), None)
    due = row["due"] if row else 0
    if data.amount_rupees > due:
        raise HTTPException(409, f"Only ₹{due} is due to this editor for {data.month}.")
    p = EditorPayout(editor_id=data.editor_id, month=data.month, amount_rupees=data.amount_rupees,
                     reference=data.reference.strip(), paid_on=svc.local_today(), paid_by_id=user.id)
    db.add(p)
    db.commit()
    return {"id": p.id, "due": due - data.amount_rupees}
