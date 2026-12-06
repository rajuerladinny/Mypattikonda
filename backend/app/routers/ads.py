"""Advertising.

Sponsored ads: banners sold directly to local businesses, managed by editors, always labelled
"Sponsored", shown only on chosen placements, removed automatically after their end date.
Only daily view/click totals are stored.

Google AdSense: off by default. An admin turns it on and enters the publisher and slot IDs;
the site then serves /ads.txt and the frontend asks visitors for cookie consent before loading it.
"""

from __future__ import annotations

import random
import re
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, Response, UploadFile, status
from fastapi.responses import PlainTextResponse, RedirectResponse
from pydantic import BaseModel, Field, HttpUrl, field_validator
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..auth import require_admin, require_editor
from ..db import get_db
from ..models import AD_PLACEMENTS, Ad, AdStat, SiteSetting
from ..ratelimit import limit
from ..security import key_hash, new_key
from ..storage import get_storage, og_key, process_upload
from .community import BOT_RE

router = APIRouter(tags=["ads"])
Placement = Literal["home", "news", "shops", "learn", "listing", "visit", "property"]


# ---------- schemas ----------

class AdImage(BaseModel):
    src: str
    srcset: str
    width: int
    height: int


class AdOut(BaseModel):
    id: int
    advertiser: str
    title: str
    alt_text: str
    click_url: str
    image: AdImage


class AdAdminOut(AdOut):
    link_url: str
    placements: list[str]
    starts_on: date
    ends_on: date
    price_note: str | None
    status: str
    active: bool
    views: int
    clicks: int


class AdPatch(BaseModel):
    advertiser: str = Field(min_length=2, max_length=160)
    title: str = Field(min_length=2, max_length=160)
    alt_text: str = Field(min_length=3, max_length=500)
    link_url: HttpUrl
    placements: list[Placement] = Field(min_length=1)
    starts_on: date
    ends_on: date
    price_note: str | None = Field(default=None, max_length=200)


class ViewsIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=10)


class AdSenseConfig(BaseModel):
    enabled: bool = False
    client: str | None = None  # ca-pub-XXXXXXXXXXXXXXXX
    slots: dict[Placement, str] = {}

    @field_validator("client")
    @classmethod
    def _client(cls, v):
        if v and not re.fullmatch(r"ca-pub-\d{10,20}", v):
            raise ValueError("Publisher ID looks like ca-pub-1234567890123456.")
        return v or None

    @field_validator("slots")
    @classmethod
    def _slots(cls, v):
        for k, slot in v.items():
            if slot and not re.fullmatch(r"\d{6,20}", slot):
                raise ValueError(f"Ad slot for {k} should be digits only.")
        return {k: s for k, s in v.items() if s}


class SiteConfigOut(BaseModel):
    adsense: AdSenseConfig


# ---------- helpers ----------

def _active(db_query, today: date):
    return db_query.where(Ad.status == "published", Ad.starts_on <= today, Ad.ends_on >= today)


def _image(ad: Ad) -> AdImage:
    st = get_storage()
    return AdImage(src=st.url(ad.storage_key), width=ad.width, height=ad.height,
                   srcset=", ".join(f"{st.url(v['key'])} {v['width']}w" for v in ad.variants))


def _out(ad: Ad) -> AdOut:
    # A plain link sends no X-Location header, so other towns' ads name their town in the address.
    town = locations.prefix().lstrip("/")
    click = f"/api/ads/{ad.id}/click" + (f"?ooru={town}" if town else "")
    return AdOut(id=ad.id, advertiser=ad.advertiser, title=ad.title, alt_text=ad.alt_text, click_url=click, image=_image(ad))


def _bump(db: Session, ad_ids: list[int], field: str) -> None:
    today = svc.local_today()
    for ad_id in ad_ids:
        stmt = insert(AdStat).values(ad_id=ad_id, day=today, views=int(field == "views"), clicks=int(field == "clicks"))
        db.execute(stmt.on_conflict_do_update(constraint="uq_ad_stat", set_={field: getattr(AdStat, field) + 1}))
    db.commit()


def get_adsense(db: Session) -> AdSenseConfig:
    row = db.get(SiteSetting, "adsense")
    return AdSenseConfig(**(row.value if row else {}))


# ---------- public ----------

@router.get("/api/ads", response_model=list[AdOut])
def ads_for(placement: Placement, db: Session = Depends(get_db)):
    rows = list(db.scalars(_active(select(Ad), svc.local_today()).where(Ad.placements.any(placement))).all())
    random.shuffle(rows)  # simple rotation between advertisers sharing a placement
    return [_out(a) for a in rows[:3]]


@router.get("/api/ads/{ad_id}/click", dependencies=[Depends(limit("ad-clicks", 60, 60))])
def ad_click(ad_id: int, request: Request, db: Session = Depends(get_db)):
    ad = db.get(Ad, ad_id)
    if not ad:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ad not found.")
    today = svc.local_today()
    if ad.status == "published" and ad.starts_on <= today <= ad.ends_on and not BOT_RE.search(request.headers.get("user-agent", "")):
        _bump(db, [ad.id], "clicks")
    return RedirectResponse(ad.link_url, status_code=302, headers={"Cache-Control": "no-store", "X-Robots-Tag": "noindex"})


@router.post("/api/ads/views", status_code=204, dependencies=[Depends(limit("ad-views", 120, 60))])
def ad_views(data: ViewsIn, request: Request, db: Session = Depends(get_db)):
    if BOT_RE.search(request.headers.get("user-agent", "")):
        return Response(status_code=204)
    active = set(db.scalars(_active(select(Ad.id), svc.local_today()).where(Ad.id.in_(data.ids))).all())
    _bump(db, sorted(active), "views")
    return Response(status_code=204)


@router.get("/api/site-config", response_model=SiteConfigOut)
def site_config(db: Session = Depends(get_db)):
    cfg = get_adsense(db)
    if not (cfg.enabled and cfg.client):
        cfg = AdSenseConfig()  # don't advertise half-configured settings
    return SiteConfigOut(adsense=cfg)


@router.get("/ads.txt", response_class=PlainTextResponse)
def ads_txt(db: Session = Depends(get_db)):
    """Required by Google AdSense: declares which publisher may sell ads on this site."""
    cfg = get_adsense(db)
    if not cfg.client:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    pub = cfg.client.removeprefix("ca-")
    return f"google.com, {pub}, DIRECT, f08c47fec0942fa0\n"


# ---------- admin ----------

editor = Depends(require_editor)


def _admin_out(db: Session, ad: Ad) -> AdAdminOut:
    views, clicks = db.execute(select(func.coalesce(func.sum(AdStat.views), 0), func.coalesce(func.sum(AdStat.clicks), 0))
                               .where(AdStat.ad_id == ad.id)).one()
    today = svc.local_today()
    return AdAdminOut(**_out(ad).model_dump(), link_url=ad.link_url, placements=ad.placements, starts_on=ad.starts_on,
                      ends_on=ad.ends_on, price_note=ad.price_note, status=ad.status,
                      active=ad.status == "published" and ad.starts_on <= today <= ad.ends_on, views=views, clicks=clicks)


def _get_ad(db: Session, ad_id: int) -> Ad:
    ad = db.get(Ad, ad_id)
    if not ad:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ad not found.")
    return ad


def _check_dates(starts: date, ends: date):
    if ends < starts:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "The end date must be on or after the start date.")


@router.get("/api/admin/ads", response_model=list[AdAdminOut], dependencies=[editor])
def admin_ads(db: Session = Depends(get_db)):
    return [_admin_out(db, a) for a in db.scalars(select(Ad).order_by(Ad.ends_on.desc(), Ad.id.desc())).all()]


@router.post("/api/admin/ads", response_model=AdAdminOut, status_code=201, dependencies=[editor])
async def create_ad(
    file: UploadFile = File(...),
    advertiser: str = Form(..., min_length=2, max_length=160),
    title: str = Form(..., min_length=2, max_length=160),
    alt_text: str = Form(..., min_length=3, max_length=500),
    link_url: str = Form(...),
    placements: str = Form(...),  # comma separated
    starts_on: date = Form(...),
    ends_on: date = Form(...),
    price_note: str | None = Form(None, max_length=200),
    db: Session = Depends(get_db),
):
    try:
        data = AdPatch(advertiser=advertiser, title=title, alt_text=alt_text, link_url=link_url,
                       placements=[p.strip() for p in placements.split(",") if p.strip()],
                       starts_on=starts_on, ends_on=ends_on, price_note=price_note or None)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    _check_dates(data.starts_on, data.ends_on)
    try:
        img = process_upload(await file.read(), get_storage())
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    ad = Ad(**data.model_dump(exclude={"link_url"}), link_url=str(data.link_url), storage_key=img.storage_key,
            variants=img.variants, width=img.width, height=img.height, status="draft")
    db.add(ad)
    db.commit()
    return _admin_out(db, ad)


@router.put("/api/admin/ads/{ad_id}", response_model=AdAdminOut, dependencies=[editor])
def update_ad(ad_id: int, data: AdPatch, db: Session = Depends(get_db)):
    _check_dates(data.starts_on, data.ends_on)
    ad = _get_ad(db, ad_id)
    for k, v in data.model_dump(exclude={"link_url"}).items():
        setattr(ad, k, v)
    ad.link_url = str(data.link_url)
    db.commit()
    return _admin_out(db, ad)


@router.post("/api/admin/ads/{ad_id}/status/{value}", response_model=AdAdminOut, dependencies=[editor])
def ad_status(ad_id: int, value: Literal["draft", "published", "archived"], db: Session = Depends(get_db)):
    ad = _get_ad(db, ad_id)
    ad.status = value
    db.commit()
    return _admin_out(db, ad)


# ---------- advertiser report: a private link the advertiser can open any time ----------

@router.post("/api/admin/ads/{ad_id}/report-link", dependencies=[editor])
def make_report_link(ad_id: int, db: Session = Depends(get_db)):
    """A new private link for the advertiser (an older one stops working). For an advertiser in several
    towns the report covers every town's copy. Only a hash is stored, so the link is shown just once."""
    ad = _get_ad(db, ad_id)
    k = new_key()
    ad.report_hash = key_hash(k)
    db.commit()
    return {"link": locations.link("/ad-report", k)}


@router.get("/api/ad-report", dependencies=[Depends(limit("ad-report", 30, 3600))])
def ad_report(x_report_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    """Views and clicks per town and month for the advertiser holding the link. Counts only."""
    ad = db.scalar(select(Ad).where(Ad.report_hash == key_hash(x_report_key)).execution_options(all_locations=True)) \
        if x_report_key else None
    if not ad:
        raise HTTPException(404, "This report link is not valid. Ask us for a new one.")
    ads = db.scalars(select(Ad).where(Ad.campaign == ad.campaign).execution_options(all_locations=True)).all() \
        if ad.campaign else [ad]
    town_of = {a.id: locations.by_id(a.location_id) for a in ads}
    month = func.to_char(AdStat.day, "YYYY-MM")
    rows = db.execute(select(AdStat.ad_id, month, func.sum(AdStat.views), func.sum(AdStat.clicks))
                      .where(AdStat.ad_id.in_([a.id for a in ads])).group_by(AdStat.ad_id, month)
                      .execution_options(all_locations=True)).all()
    months: dict[str, list] = {}
    for ad_id, m, v, c in rows:
        t = town_of[ad_id]
        months.setdefault(m, []).append({"town": t.name_en if t else "?", "views": int(v or 0), "clicks": int(c or 0)})
    today = svc.local_today()
    return {
        "advertiser": ad.advertiser, "title": ad.title, "starts_on": ad.starts_on, "ends_on": ad.ends_on,
        "towns": [{"town": t.name_en if t else "?", "running": a.status == "published" and a.starts_on <= today <= a.ends_on}
                  for a, t in ((a, town_of[a.id]) for a in ads)],
        "months": [{"month": m, "towns": sorted(v, key=lambda r: r["town"]),
                    "views": sum(r["views"] for r in v), "clicks": sum(r["clicks"] for r in v)} for m, v in sorted(months.items(), reverse=True)],
        "views": sum(int(r[2] or 0) for r in rows), "clicks": sum(int(r[3] or 0) for r in rows),
    }


@router.delete("/api/admin/ads/{ad_id}", status_code=204, dependencies=[editor])
def delete_ad(ad_id: int, db: Session = Depends(get_db)):
    ad = _get_ad(db, ad_id)
    keys = {v["key"] for v in ad.variants} | {ad.storage_key, og_key(ad.storage_key)}
    # Copies of a campaign in other towns share the banner files: keep them while any copy remains.
    shared = db.scalar(select(func.count()).select_from(Ad).where(Ad.storage_key == ad.storage_key, Ad.id != ad.id)
                       .execution_options(all_locations=True))
    db.delete(ad)
    db.commit()
    if shared:
        return Response(status_code=204)
    st = get_storage()
    for k in keys:
        st.delete(k)
    return Response(status_code=204)


@router.get("/api/admin/settings/adsense", response_model=AdSenseConfig, dependencies=[Depends(require_admin)])
def read_adsense(db: Session = Depends(get_db)):
    return get_adsense(db)


@router.put("/api/admin/settings/adsense", response_model=AdSenseConfig, dependencies=[Depends(require_admin)])
def save_adsense(data: AdSenseConfig, db: Session = Depends(get_db)):
    if data.enabled and not data.client:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Enter the AdSense publisher ID before turning ads on.")
    row = db.get(SiteSetting, "adsense") or SiteSetting(key="adsense")
    row.value = data.model_dump()
    db.add(row)
    db.commit()
    return data
