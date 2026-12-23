"""Milestone 9: steady income.

- Monthly shop plans: "Plus" (featured listing + 2 offers a month) and "Premium" (featured + 4 offers a
  month + a morning card sponsor day each month, which editors schedule). Offers covered by a plan
  need no separate payment.
- Paid highlights for community board posts and jobs: shown first with a star for some days. The
  poster pays by UPI and types the reference; an editor confirms in the bank app.
- Reports: daily views and taps (call, WhatsApp, link) for offers, sponsors, featured shops, shop pages
  and highlighted posts. Counts only, nothing about visitors is stored. Editors see all of it; a shop
  owner sees their own shop's numbers on their private page.
"""

from __future__ import annotations

import calendar
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import AdminUser, Classified, Job, PageStat, Property, Place, PromoStat, ShopOffer, ShopPlan, ShopPlanAsk, Sponsorship
from ..ratelimit import limit
from .owner import _place_for_key

router = APIRouter(prefix="/api", tags=["growth"])
editor = Depends(require_editor)
PLAN_OFFERS = {"plus": 2, "premium": 4}


# ======================= view and tap counts =======================

def bump(db: Session, kind: str, ids, field: str = "views") -> None:
    """Add one view (or tap) for each id today. Never fails the page it is called from."""
    ids = [i for i in dict.fromkeys(ids) if i]
    if not ids:
        return
    today = svc.local_today()
    try:
        for i in ids:
            stmt = insert(PromoStat).values(kind=kind, target_id=i, day=today, views=1 if field == "views" else 0,
                                            clicks=1 if field == "clicks" else 0)
            col = PromoStat.views if field == "views" else PromoStat.clicks
            db.execute(stmt.on_conflict_do_update(constraint="uq_promo_stat", set_={field: col + 1}))
        db.commit()
    except Exception:  # noqa: BLE001 - counting must never break a page
        db.rollback()


class ClickIn(BaseModel):
    kind: Literal["offer", "sponsor", "featured", "place", "board", "job", "card", "message"]
    id: int = Field(ge=1)


@router.post("/promo/click", status_code=204, dependencies=[Depends(limit("promo-click", 120, 3600))])
def click(data: ClickIn, db: Session = Depends(get_db)):
    """A tap on call / WhatsApp / a sponsor link. Counted for the business's report."""
    bump(db, data.kind, [data.id], "clicks")


# Shareable cards. Each one's daily share count is kept under PromoStat kind "share", target_id = its number.
SHARE_CARDS = {"prices": 1, "prices_text": 2, "morning": 3, "padham": 4, "quiz": 5, "bus": 6, "holidays": 7, "wish": 8,
               "league": 9, "channel": 10, "trip": 11, "story": 12, "instagram": 13, "live": 14, "directory": 15, "week": 16}  # "channel": a tap on "Follow on WhatsApp"


class ShareIn(BaseModel):
    card: Literal["prices", "prices_text", "morning", "padham", "quiz", "bus", "holidays", "wish", "league", "channel", "trip", "story", "instagram", "live", "directory", "week"]


@router.post("/share", status_code=204, dependencies=[Depends(limit("share-count", 60, 3600))])
def count_share(data: ShareIn, db: Session = Depends(get_db)):
    """Someone shared one of the town's cards (to WhatsApp or elsewhere). A count per card per day, nothing else."""
    bump(db, "share", [SHARE_CARDS[data.card]], "clicks")


def shares(db: Session, since: date) -> dict[str, int]:
    """Shares per card since a day, in the current town."""
    rows = dict(db.execute(select(PromoStat.target_id, func.sum(PromoStat.clicks)).where(PromoStat.kind == "share", PromoStat.day >= since)
                           .group_by(PromoStat.target_id)).all())
    return {card: int(rows[n]) for card, n in SHARE_CARDS.items() if rows.get(n)}


def _totals(db: Session, kind: str, ids: list[int], since: date) -> dict[int, tuple[int, int]]:
    if not ids:
        return {}
    rows = db.execute(select(PromoStat.target_id, func.sum(PromoStat.views), func.sum(PromoStat.clicks))
                      .where(PromoStat.kind == kind, PromoStat.target_id.in_(ids), PromoStat.day >= since)
                      .group_by(PromoStat.target_id)).all()
    return {t: (int(v or 0), int(c or 0)) for t, v, c in rows}


@router.get("/admin/promo-report", dependencies=[editor])
def promo_report(days: int = 30, db: Session = Depends(get_db)):
    """What each paid placement got over the last N days: views and taps. Share these with sponsors."""
    days = max(1, min(days, 365))
    since = svc.local_today() - timedelta(days=days - 1)
    today = svc.local_today()
    out: dict[str, list] = {}
    sp = db.scalars(select(Sponsorship).where(Sponsorship.ends_on >= since).order_by(Sponsorship.starts_on.desc())).all()
    t = _totals(db, "sponsor", [s.id for s in sp], since)
    out["sponsors"] = [{"id": s.id, "name": s.sponsor_name, "from": s.starts_on, "to": s.ends_on, "views": t.get(s.id, (0, 0))[0],
                        "clicks": t.get(s.id, (0, 0))[1]} for s in sp]
    offers = db.scalars(select(ShopOffer).where(ShopOffer.ends_on >= since, ShopOffer.status == "published")).all()
    t = _totals(db, "offer", [o.id for o in offers], since)
    out["offers"] = [{"id": o.id, "name": f"{o.place.name_en}: {o.title}", "from": o.starts_on, "to": o.ends_on,
                      "views": t.get(o.id, (0, 0))[0], "clicks": t.get(o.id, (0, 0))[1]} for o in offers]
    feat = db.scalars(select(Place).where(Place.featured_until >= since)).all()
    t = _totals(db, "featured", [p.id for p in feat], since)
    tp = _totals(db, "place", [p.id for p in feat], since)
    out["featured"] = [{"id": p.id, "name": p.name_en, "to": p.featured_until, "views": t.get(p.id, (0, 0))[0],
                        "clicks": tp.get(p.id, (0, 0))[1], "page_views": _page_views(db, p, since)} for p in feat]
    for kind, model, label in (("board", Classified, "title"), ("job", Job, "title")):
        rows = db.scalars(select(model).where(model.boosted_until >= since)).all()
        t = _totals(db, kind, [r.id for r in rows], since)
        out[kind] = [{"id": r.id, "name": getattr(r, label), "to": r.boosted_until, "active": r.boosted_until >= today,
                      "views": t.get(r.id, (0, 0))[0], "clicks": t.get(r.id, (0, 0))[1]} for r in rows]
    return {"days": days, "since": since, **out}


WEEKS = 8
SMALL = 20  # below this, a change between two months says nothing


def _weeks(db: Session, p: Place) -> list[dict]:
    """Page views and taps in each of the last 8 weeks, oldest first. The last one ends today."""
    today = svc.local_today()
    first = today - timedelta(days=7 * WEEKS - 1)
    out = [{"from": first + timedelta(days=7 * n), "views": 0, "taps": 0} for n in range(WEEKS)]
    for day, n in db.execute(select(PageStat.day, PageStat.views).where(PageStat.path == svc.place_path(p), PageStat.day >= first, PageStat.day <= today)):
        out[(day - first).days // 7]["views"] += n
    for day, n in db.execute(select(PromoStat.day, PromoStat.clicks).where(PromoStat.kind == "place", PromoStat.target_id == p.id,
                                                                            PromoStat.day >= first, PromoStat.day <= today)):
        out[(day - first).days // 7]["taps"] += n
    return out


def _page_views(db: Session, p: Place, since: date) -> int:
    return int(db.scalar(select(func.sum(PageStat.views)).where(PageStat.path == svc.place_path(p), PageStat.day >= since)) or 0)


@router.get("/owner/report", dependencies=[Depends(limit("owner", 60, 3600))])
def owner_report(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    """The shop owner's own numbers for the last 30 days."""
    p = _place_for_key(db, x_owner_key)
    since = svc.local_today() - timedelta(days=29)
    taps = _totals(db, "place", [p.id], since).get(p.id, (0, 0))[1]
    feat_views = _totals(db, "featured", [p.id], since).get(p.id, (0, 0))[0]
    before = _page_views(db, p, since - timedelta(days=30)) - _page_views(db, p, since)
    offers = db.scalars(select(ShopOffer).where(ShopOffer.place_id == p.id, ShopOffer.ends_on >= since, ShopOffer.status == "published")).all()
    ot = _totals(db, "offer", [o.id for o in offers], since)
    return {"days": 30, "page_views": _page_views(db, p, since), "taps": taps, "featured_views": feat_views,
            "page_views_before": before if before >= SMALL else None, "weeks": _weeks(db, p),
            **{f"{k}_visits": _totals(db, k, [p.id], since).get(p.id, (0, 0))[1] for k in ("card", "message")},
            "featured_until": p.featured_until, "plan": plan_info(db, p.id),
            "offers": [{"title": o.title, "views": ot.get(o.id, (0, 0))[0], "clicks": ot.get(o.id, (0, 0))[1]} for o in offers]}


# ======================= monthly shop plans =======================

def active_plan(db: Session, place_id: int) -> ShopPlan | None:
    today = svc.local_today()
    return db.scalar(select(ShopPlan).where(ShopPlan.place_id == place_id, ShopPlan.status == "published",
                                            ShopPlan.starts_on <= today, ShopPlan.ends_on >= today).order_by(ShopPlan.ends_on.desc()))


def offers_used_this_month(db: Session, place_id: int) -> int:
    first = svc.local_today().replace(day=1)
    return db.scalar(select(func.count()).select_from(ShopOffer).where(
        ShopOffer.place_id == place_id, ShopOffer.in_plan.is_(True), ShopOffer.status != "archived",
        ShopOffer.created_at >= datetime.combine(first, datetime.min.time(), svc.local_now().tzinfo))) or 0


def plan_info(db: Session, place_id: int) -> dict | None:
    pl = active_plan(db, place_id)
    if not pl:
        return None
    used = offers_used_this_month(db, place_id)
    return {"plan": pl.plan, "ends_on": pl.ends_on, "offers_per_month": pl.offers_per_month, "offers_left": max(0, pl.offers_per_month - used)}


def clear_ask(db: Session, place_id: int, *wants: str) -> None:
    """The owner's open request is done (or withdrawn). With `wants`, only if it asked for one of those."""
    db.execute(delete(ShopPlanAsk).where(ShopPlanAsk.place_id == place_id, *([ShopPlanAsk.want.in_(wants)] if wants else [])))


def _add_months(d: date, months: int) -> date:
    y, m = d.year, d.month + months
    while m > 12:
        y, m = y + 1, m - 12
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


class PlanIn(BaseModel):
    place_slug: str = Field(max_length=160)
    plan: Literal["plus", "premium"]
    months: int = Field(default=1, ge=1, le=24)
    amount_rupees: int | None = Field(default=None, ge=0, le=1_000_000)
    reference: str | None = Field(default=None, max_length=60)
    note: str | None = Field(default=None, max_length=300)


def plan_out(pl: ShopPlan) -> dict:
    return {"id": pl.id, "place": {"slug": pl.place.slug, "name_en": pl.place.name_en}, "plan": pl.plan, "starts_on": pl.starts_on,
            "ends_on": pl.ends_on, "offers_per_month": pl.offers_per_month, "monthly_rupees": pl.monthly_rupees, "status": pl.status, "note": pl.note}


@router.get("/admin/plans", dependencies=[editor])
def admin_plans(db: Session = Depends(get_db)):
    rows = db.scalars(select(ShopPlan).where(ShopPlan.ends_on >= svc.local_today() - timedelta(days=60)).order_by(ShopPlan.ends_on.desc())).all()
    return [plan_out(p) for p in rows]


@router.post("/admin/plans", status_code=201)
def add_plan(data: PlanIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    """Start (or extend) a shop's monthly plan. The shop is featured until the plan ends."""
    from .income import prices, record_payment

    p = db.scalar(select(Place).where(Place.slug == data.place_slug.strip()))
    if not p:
        raise HTTPException(404, "No listing with that address.")
    current = active_plan(db, p.id)
    start = (current.ends_on + timedelta(days=1)) if current else svc.local_today()
    monthly = prices(db)[f"plan_{data.plan}"]
    pl = ShopPlan(place_id=p.id, plan=data.plan, starts_on=start, ends_on=_add_months(start, data.months) - timedelta(days=1),
                  offers_per_month=PLAN_OFFERS[data.plan], monthly_rupees=monthly, note=(data.note or "").strip() or None)
    db.add(pl)
    p.featured_until = max(p.featured_until or date.min, pl.ends_on)
    record_payment(db, user, "plan", data.amount_rupees, p.name_en, data.reference,
                   f"{data.plan.title()} plan {pl.starts_on} to {pl.ends_on}")
    clear_ask(db, p.id, "plus", "premium")
    db.commit()
    db.refresh(pl)
    return plan_out(pl)


@router.post("/admin/plans/{pid}/stop", dependencies=[editor])
def stop_plan(pid: int, db: Session = Depends(get_db)):
    pl = db.get(ShopPlan, pid)
    if not pl:
        raise HTTPException(404, "Plan not found.")
    pl.status = "archived"
    db.flush()
    p = pl.place
    left = db.scalar(select(func.max(ShopPlan.ends_on)).where(ShopPlan.place_id == p.id, ShopPlan.status == "published"))
    if p.featured_until == pl.ends_on:  # the paid place at the top came with this plan, so it goes with it
        p.featured_until = left
    clear_ask(db, p.id, "stop")
    db.commit()
    return plan_out(pl)


# ======================= paid highlights (board posts, jobs, property listings) =======================

_MODELS = {"board": Classified, "job": Job, "property": Property}

class HighlightIn(BaseModel):
    kind: Literal["board", "job", "property"]
    reference: str = Field(max_length=20)
    payment_ref: str = Field(min_length=4, max_length=60)


@router.post("/highlight", dependencies=[Depends(limit("highlight", 10, 3600))])
def request_highlight(data: HighlightIn, db: Session = Depends(get_db)):
    """The poster asks to highlight their post after paying by UPI. An editor confirms the payment."""
    model = _MODELS[data.kind]
    row = db.scalar(select(model).where(model.reference == data.reference.strip().upper(), model.status != "archived"))
    if not row:
        raise HTTPException(404, "No post with that reference.")
    row.boost_ref, row.boost_requested_at = data.payment_ref.strip(), datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


def _hl(kind: str, r) -> dict:
    return {"kind": kind, "id": r.id, "reference": r.reference, "title": r.title, "status": r.status, "boost_ref": r.boost_ref,
            "requested_at": r.boost_requested_at, "boosted_until": r.boosted_until,
            "rental": kind == "property" or (kind == "board" and r.kind == "rent")}


@router.get("/admin/highlights", dependencies=[editor])
def admin_highlights(db: Session = Depends(get_db)):
    """Highlight requests waiting for a payment check, and highlights running now."""
    today = svc.local_today()
    out = []
    for kind, model in _MODELS.items():
        rows = db.scalars(select(model).where((model.boost_requested_at.is_not(None)) | (model.boosted_until >= today))
                          .order_by(model.boost_requested_at.desc().nulls_last())).all()
        out += [_hl(kind, r) for r in rows]
    return out


class ConfirmIn(BaseModel):
    days: int = Field(ge=1, le=60)
    amount_rupees: int | None = Field(default=None, ge=0, le=1_000_000)


@router.post("/admin/highlights/{kind}/{rid}")
def confirm_highlight(kind: Literal["board", "job", "property"], rid: int, data: ConfirmIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    from .income import record_payment

    model = _MODELS[kind]
    r = db.get(model, rid)
    if not r:
        raise HTTPException(404, "Post not found.")
    start = max(svc.local_today(), (r.boosted_until or date.min) + timedelta(days=1))
    r.boosted_until = start + timedelta(days=data.days - 1)
    record_payment(db, user, "highlight", data.amount_rupees, r.title[:160], r.boost_ref, f"Highlight {kind} until {r.boosted_until}")
    r.boost_requested_at = None
    db.commit()
    return _hl(kind, r)


@router.delete("/admin/highlights/{kind}/{rid}", dependencies=[editor])
def cancel_highlight(kind: Literal["board", "job", "property"], rid: int, db: Session = Depends(get_db)):
    model = _MODELS[kind]
    r = db.get(model, rid)
    if not r:
        raise HTTPException(404, "Post not found.")
    r.boosted_until, r.boost_requested_at = None, None
    db.commit()
    return _hl(kind, r)


def count_highlight_requests(db: Session) -> int:
    return sum(db.scalar(select(func.count()).select_from(m).where(m.boost_requested_at.is_not(None))) or 0 for m in _MODELS.values())
