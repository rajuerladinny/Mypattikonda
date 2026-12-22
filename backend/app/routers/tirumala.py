"""Tirumala: when TTD opens ticket booking, and a phone alert the evening before.

Editors copy each opening (₹300 darshan for a month, sevas, rooms…) from TTD's own announcement on
news.tirumala.org, naming it as the source. It stays a draft until an editor has checked it. The same
list shows in every town. People who chose the "tirumala" alert get one message per opening, about
16 hours before (6 pm the evening before a 10 am opening). TTD news headlines come from the news feeds
(section "tirumala"); the how-to text is on the page itself and says when editors last checked it.
"""

from __future__ import annotations

import asyncio
import hashlib
import html as htmllib
import logging
import re
from datetime import date, datetime, timedelta
from urllib.parse import urlparse

import httpx
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import check_shared, require_editor, shared_admin
from ..db import SessionLocal, get_db
from ..models import AdminUser, TTD_FEE_CATEGORIES, TTD_KINDS, SiteSetting, TtdFee, TtdPage, TtdRelease

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["tirumala"])
editor = Depends(require_editor)
shared = Depends(shared_admin)
OFFICIAL = "https://ttdevasthanams.ap.gov.in"
CHECKED_KEY = "ttd_guide_checked"  # one for every town: TTD's rules are the same everywhere
REMIND_BEFORE = timedelta(hours=16)
SHOW_AFTER_OPEN = timedelta(hours=12)  # keep "open now" on the page for a while after it opens


def out(r: TtdRelease, admin: bool = False) -> dict:
    d = {"id": r.id, "kind": r.kind, "title_en": r.title_en, "title_te": r.title_te,
         "for_month": r.for_month, "opens_at": r.opens_at, "note": r.note, "source": r.source}
    if admin:
        d["status"] = r.status
    return d


def guide_checked(db: Session) -> str | None:
    row = db.get(SiteSetting, CHECKED_KEY)
    return (row.value or {}).get("on") if row else None


@router.get("/tirumala")
def tirumala(db: Session = Depends(get_db)):
    now = svc.local_now()
    rows = db.scalars(select(TtdRelease).where(TtdRelease.status == "published", TtdRelease.opens_at > now - SHOW_AFTER_OPEN)
                      .order_by(TtdRelease.opens_at).limit(20)).all()
    fees = db.scalars(select(TtdFee).where(TtdFee.status == "published").order_by(TtdFee.sort_order, TtdFee.id)).all()
    pages = _pages(db, fees)
    return {"releases": [out(r) for r in rows], "guide_checked": guide_checked(db), "official": OFFICIAL,
            "fees": [fee_out(f, pages.get(f.source_url)) for f in fees]}


# ---------- editors ----------

class ReleaseIn(BaseModel):
    kind: Literal[TTD_KINDS]  # type: ignore[valid-type]
    title_en: str = Field(min_length=5, max_length=160)
    title_te: str | None = Field(default=None, max_length=200)
    for_month: date | None = None
    opens_at: datetime
    note: str | None = Field(default=None, max_length=300)
    source: str = Field(min_length=5, max_length=300)

    @field_validator("opens_at")
    @classmethod
    def _tz(cls, v: datetime) -> datetime:
        return v if v.tzinfo else v.replace(tzinfo=svc.local_now().tzinfo)

    @field_validator("for_month")
    @classmethod
    def _month(cls, v: date | None) -> date | None:
        return v.replace(day=1) if v else None


def _apply(r: TtdRelease, data: ReleaseIn) -> None:
    r.kind, r.title_en, r.title_te = data.kind, data.title_en.strip(), (data.title_te or "").strip() or None
    r.for_month, r.opens_at, r.note, r.source = data.for_month, data.opens_at, (data.note or "").strip() or None, data.source.strip()


def _get(db: Session, rid: int) -> TtdRelease:
    r = db.get(TtdRelease, rid)
    if r is None:
        raise HTTPException(404, "Not found.")
    return r


@router.get("/admin/ttd-releases", dependencies=[editor])
def admin_releases(db: Session = Depends(get_db)):
    rows = db.scalars(select(TtdRelease).order_by(TtdRelease.opens_at.desc()).limit(100)).all()
    return {"releases": [out(r, admin=True) for r in rows], "guide_checked": guide_checked(db)}


@router.post("/admin/ttd-releases", status_code=201, dependencies=[editor])
def add_release(data: ReleaseIn, db: Session = Depends(get_db)):
    r = TtdRelease(status="draft")
    _apply(r, data)
    db.add(r)
    db.commit()
    return out(r, admin=True)


@router.put("/admin/ttd-releases/{rid}")
def edit_release(rid: int, data: ReleaseIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    r = _get(db, rid)
    check_shared(user, r)
    _apply(r, data)
    db.commit()
    return out(r, admin=True)


@router.post("/admin/ttd-releases/{rid}/status/{value}", dependencies=[shared])
def release_status(rid: int, value: Literal["draft", "published", "archived"], db: Session = Depends(get_db)):
    r = _get(db, rid)
    r.status = value
    db.commit()
    return out(r, admin=True)


@router.delete("/admin/ttd-releases/{rid}", status_code=204)
def delete_release(rid: int, user: AdminUser = editor, db: Session = Depends(get_db)):
    r = _get(db, rid)
    check_shared(user, r)
    db.delete(r)
    db.commit()


@router.post("/admin/tirumala/checked", dependencies=[shared])
def mark_checked(db: Session = Depends(get_db)):
    """An editor read the how-to text against TTD's site today."""
    value = {"on": svc.local_today().isoformat()}
    db.execute(insert(SiteSetting).values(key=CHECKED_KEY, value=value).on_conflict_do_update(index_elements=["key"], set_={"value": value}))
    db.commit()
    return {"guide_checked": value["on"]}


# ---------- fees, each tied to an official TTD page ----------

OFFICIAL_HOSTS = ("ttdevasthanams.ap.gov.in", "tirumala.org")  # and their subdomains (news.tirumala.org)
STALE_AFTER = timedelta(days=120)  # a fee nobody has checked for this long is flagged too
AMOUNT = re.compile(r"(?:₹|\bRs\.?|\bINR)\s*([0-9][0-9,]{0,9})(?:\.\d{1,2})?", re.I)


def official(url: str) -> bool:
    u = urlparse(url)
    host = (u.hostname or "").lower()
    return u.scheme == "https" and any(host == h or host.endswith("." + h) for h in OFFICIAL_HOSTS)


def read_page(raw: str) -> tuple[list[int], str]:
    """The rupee amounts on a page (sorted, once each) and a hash of its visible text."""
    text = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", raw)
    text = re.sub(r"(?is)<input[^>]*>", " ", text)  # ASP.NET view state changes on every load
    text = re.sub(r"\s+", " ", htmllib.unescape(re.sub(r"<[^>]+>", " ", text))).strip()
    amounts = sorted({int(m.replace(",", "")) for m in AMOUNT.findall(text) if m.replace(",", "").isdigit()})
    return amounts, hashlib.sha256(text.encode()).hexdigest()


def _pages(db: Session, fees) -> dict[str, TtdPage]:
    urls = {f.source_url for f in fees}
    return {p.url: p for p in db.scalars(select(TtdPage).where(TtdPage.url.in_(urls))).all()} if urls else {}


def needs_check(f: TtdFee, page: TtdPage | None, today: date) -> str | None:
    """Why this fee should be confirmed on TTD's site before anyone relies on it, or None."""
    if f.verified_at is None:
        return "never"
    if today - f.verified_at > STALE_AFTER:
        return "old"
    if page and page.changed_at and (f.updated_at is None or page.changed_at > f.updated_at):  # changed since last checked
        return "page_changed"
    if page and page.amounts and f.amount not in page.amounts:
        return "not_on_page"
    return None


def fee_out(f: TtdFee, page: TtdPage | None, admin: bool = False) -> dict:
    today = svc.local_today()
    d = {"id": f.id, "category": f.category, "name_en": f.name_en, "name_te": f.name_te, "amount": f.amount,
         "unit_en": f.unit_en, "unit_te": f.unit_te, "note": f.note, "source_url": f.source_url,
         "verified_at": f.verified_at, "check": needs_check(f, page, today)}
    if admin:
        d |= {"status": f.status, "sort_order": f.sort_order,
              "page": {"amounts": page.amounts, "read": page.text_hash is not None, "checked_at": page.checked_at, "changed_at": page.changed_at, "error": page.error} if page else None}
    return d


class FeeIn(BaseModel):
    category: Literal[TTD_FEE_CATEGORIES]  # type: ignore[valid-type]
    name_en: str = Field(min_length=3, max_length=160)
    name_te: str | None = Field(default=None, max_length=200)
    amount: int = Field(ge=0, le=10_000_000)
    unit_en: str | None = Field(default=None, max_length=80)
    unit_te: str | None = Field(default=None, max_length=100)
    note: str | None = Field(default=None, max_length=300)
    source_url: str = Field(max_length=500)
    sort_order: int = 0

    @field_validator("source_url")
    @classmethod
    def _official(cls, v: str) -> str:
        if not official(v.strip()):
            raise ValueError("Use a page on TTD's official sites (ttdevasthanams.ap.gov.in or tirumala.org).")
        return v.strip()


def _fee(db: Session, fid: int) -> TtdFee:
    f = db.get(TtdFee, fid)
    if f is None:
        raise HTTPException(404, "Not found.")
    return f


def _fee_admin(db: Session, f: TtdFee) -> dict:
    return fee_out(f, db.get(TtdPage, f.source_url), admin=True)


@router.get("/admin/ttd-fees", dependencies=[editor])
def admin_fees(db: Session = Depends(get_db)):
    fees = db.scalars(select(TtdFee).order_by(TtdFee.sort_order, TtdFee.id)).all()
    pages = _pages(db, fees)
    return [fee_out(f, pages.get(f.source_url), admin=True) for f in fees]


@router.post("/admin/ttd-fees", status_code=201, dependencies=[editor])
def add_fee(data: FeeIn, db: Session = Depends(get_db)):
    f = TtdFee(status="draft", **data.model_dump())
    db.add(f)
    db.commit()
    return _fee_admin(db, f)


@router.put("/admin/ttd-fees/{fid}")
def edit_fee(fid: int, data: FeeIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    f = _fee(db, fid)
    check_shared(user, f)
    for k, v in data.model_dump().items():
        setattr(f, k, v)
    db.commit()
    return _fee_admin(db, f)


@router.post("/admin/ttd-fees/{fid}/checked", dependencies=[shared])
def fee_checked(fid: int, db: Session = Depends(get_db)):
    """The editor opened the official page today and the amount is right."""
    f = _fee(db, fid)
    f.verified_at = svc.local_today()
    f.updated_at = svc.local_now()
    db.commit()
    return _fee_admin(db, f)


@router.post("/admin/ttd-fees/{fid}/status/{value}", dependencies=[shared])
def fee_status(fid: int, value: Literal["draft", "published", "archived"], db: Session = Depends(get_db)):
    f = _fee(db, fid)
    if value == "published":
        f.verified_at, f.updated_at = svc.local_today(), svc.local_now()  # publishing means it was checked today
        if f.note and f.note.startswith("Draft:"):
            f.note = None
    f.status = value
    db.commit()
    return _fee_admin(db, f)


@router.delete("/admin/ttd-fees/{fid}", status_code=204)
def delete_fee(fid: int, user: AdminUser = editor, db: Session = Depends(get_db)):
    f = _fee(db, fid)
    check_shared(user, f)
    db.delete(f)
    db.commit()


def fetch(url: str) -> str:
    with httpx.Client(timeout=20, follow_redirects=True, headers={"User-Agent": "ManaOoruFeeCheck/1.0 (+reads public fee pages once a day)"}) as c:
        r = c.get(url)
        r.raise_for_status()
        return r.text[:3_000_000]


def check_pages(db: Session, get=fetch) -> dict:
    """Re-read every official page that a fee comes from. A change in the rupee amounts on it flags its fees."""
    now = svc.local_now()
    urls = sorted(set(db.scalars(select(TtdFee.source_url).where(TtdFee.status != "archived")).all()))
    changed = 0
    for url in urls:
        page = db.get(TtdPage, url) or TtdPage(url=url, amounts=[])
        db.add(page)
        try:
            amounts, h = read_page(get(url))
        except Exception as e:  # noqa: BLE001  (network, HTTP error): keep what we had, note the problem
            page.error, page.checked_at = str(e)[:300], now
            continue
        if page.checked_at is not None and page.text_hash is not None and amounts != list(page.amounts or []):
            page.changed_at = now
            changed += 1
        page.amounts, page.text_hash, page.checked_at, page.error = amounts, h, now, None
    db.commit()
    return {"pages": len(urls), "changed": changed}


@router.post("/admin/ttd-pages/check", dependencies=[editor])
def check_now(db: Session = Depends(get_db)):
    return check_pages(db)


def check_if_due() -> None:
    with SessionLocal() as db:
        last = db.scalar(select(TtdPage.checked_at).order_by(TtdPage.checked_at.desc().nulls_last()).limit(1))
        if last is None or svc.local_now() - last > timedelta(hours=20):
            log.info("ttd fee pages: %s", check_pages(db))


async def watch_loop(every_seconds: int = 3600) -> None:
    """Once a day, re-read the official pages behind the fees. Runs where outbound fetching is on."""
    from ..runtime_health import tracked

    while True:
        try:
            await asyncio.to_thread(tracked("fee_check", check_if_due))
        except Exception:  # noqa: BLE001
            log.exception("ttd fee page check failed")
        await asyncio.sleep(every_seconds)


# ---------- the evening-before alert ----------

def due(db: Session, now: datetime) -> list[TtdRelease]:
    return list(db.scalars(select(TtdRelease).where(
        TtdRelease.status == "published", TtdRelease.opens_at > now, TtdRelease.opens_at <= now + REMIND_BEFORE)).all())


def claim(db: Session, rid: int) -> bool:
    """Mark this opening as announced in the current town. True only for the one process that did it."""
    key = locations.key("ttd_reminded")
    db.execute(insert(SiteSetting).values(key=key, value={"ids": []}).on_conflict_do_nothing(index_elements=["key"]))
    done = db.execute(text(
        "UPDATE site_settings SET value = jsonb_build_object('ids', coalesce(value->'ids', '[]'::jsonb) || jsonb_build_array(CAST(:id AS int))) "
        "WHERE key = :key AND NOT coalesce(value->'ids', '[]'::jsonb) @> jsonb_build_array(CAST(:id AS int))"), {"key": key, "id": rid}).rowcount
    db.commit()
    return bool(done)


def message(r: TtdRelease, now: datetime) -> tuple[dict, dict]:
    at = r.opens_at.astimezone(now.tzinfo)
    clock = at.strftime("%I:%M %p").lstrip("0").lower()
    same_day = at.date() == now.date()
    title = {"en": f"🛕 TTD booking opens {'today' if same_day else 'tomorrow'} at {clock}",
             "te": f"🛕 టీటీడీ బుకింగ్ {'ఈరోజు' if same_day else 'రేపు'} {at.strftime('%H:%M')}కు ప్రారంభం"}
    body = {"en": f"{r.title_en}. Book only on the official TTD site.",
            "te": f"{r.title_te or r.title_en}. అధికారిక టీటీడీ సైట్‌లో మాత్రమే బుక్ చేయండి."}
    return title, body


def remind_due(db: Session) -> int:
    from ..push import send_topic

    now, sent = svc.local_now(), 0
    for r in due(db, now):
        if claim(db, r.id):
            title, body = message(r, now)
            send_topic(db, "tirumala", title, body, url="/tirumala", tag=f"ttd-{r.id}")
            sent += 1
    return sent


def run_all_towns() -> None:
    for town in locations.published():
        try:
            with locations.using(town), SessionLocal() as db:
                n = remind_due(db)
                if n:
                    log.info("tirumala alerts sent for %s: %s", town.slug, n)
        except Exception:  # noqa: BLE001
            log.exception("tirumala alert failed for %s", town.slug)


async def loop(every_seconds: int = 300) -> None:
    while True:
        await asyncio.to_thread(run_all_towns)
        await asyncio.sleep(every_seconds)
