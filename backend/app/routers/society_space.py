"""Members-only space for apartment associations (Kodigehalli pilot, milestone M8).

1. An approved association turns the space on from its private link (it is off until then).
2. A resident finds their association and asks to join with a name and phone (no flat number).
3. The association, not the site's editors, approves them and gets a private member link, shown once.
4. Members and the association post announcements, maintenance contacts, events, buy-and-sell and
   discussion. Members can remove their own posts; the association can remove any post or member.

Posts live in their own table and are never public: not in notices, search, the sitemap, the live feed
or directory answers. Phones are sealed; only the association sees an applicant's phone, to check them.
"""
from __future__ import annotations

import base64
from io import BytesIO
from datetime import date, datetime, timedelta, timezone
from uuid import uuid4
from typing import Literal

from PIL import Image, ImageOps
from fastapi import Response, APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..db import get_db
from ..models import SPACE_POST_KINDS, MarketEnquiry, MarketPickup, Society, SocietyMember, SocietyPost
from ..ratelimit import limit
from ..security import INDIAN_MOBILE, author_tag, key_hash, lookup_hash, new_key, normalise_phone, seal, unseal
from .societies import _area_ref, _society

router = APIRouter(prefix="/api", tags=["society-space"])

MAX_POSTS_PER_DAY = 10  # per member
PAGE = 50


def _member(db: Session, key: str) -> SocietyMember:
    m = db.scalar(select(SocietyMember).where(SocietyMember.key_hash == key_hash(key))) if key else None
    if m is None or m.status != "approved":
        raise HTTPException(404, "This member link is not valid. Ask your association for a new one.")
    soc = db.get(Society, m.society_id)
    if soc is None or soc.status != "approved" or not soc.members_enabled:
        raise HTTPException(403, "Your association's members space is closed for now.")
    return m


# ---------- residents ----------

@router.get("/societies/spaces")
def open_spaces(db: Session = Depends(get_db)):
    """Associations whose members space is open, so residents can find theirs. Names and areas only."""
    rows = db.scalars(select(Society).where(Society.status == "approved", Society.members_enabled.is_(True))
                      .order_by(Society.name)).all()
    return [{"id": s.id, "name": s.name, "area": _area_ref(s.area)} for s in rows]


class JoinIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(max_length=20)
    note: str | None = Field(default=None, max_length=300)
    website: str | None = None  # honeypot

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        v = normalise_phone(v)
        if not INDIAN_MOBILE.match(v):
            raise ValueError("Enter a 10-digit mobile number.")
        return v


@router.post("/societies/{sid}/join-space", status_code=201, dependencies=[Depends(limit("space-join", 5, 3600))])
def ask_to_join(sid: int, data: JoinIn, db: Session = Depends(get_db)):
    if data.website:
        return {"ok": True}
    soc = db.get(Society, sid)
    if soc is None or soc.status != "approved" or not soc.members_enabled:
        raise HTTPException(404, "This association's members space isn't open.")
    db.add(SocietyMember(society_id=soc.id, name=data.name.strip(), phone_sealed=seal(data.phone),
                         phone_hash=lookup_hash(data.phone), note=(data.note or "").strip() or None))
    try:
        db.commit()
    except IntegrityError:  # asked before: say the same thing, reveal nothing
        db.rollback()
    return {"ok": True}


# ---------- the association (X-Society-Key) ----------

class SpaceSwitch(BaseModel):
    enabled: bool


@router.post("/society/space", dependencies=[Depends(limit("society-post", 20, 3600))])
def switch_space(data: SpaceSwitch, x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    soc = _society(db, x_society_key)
    soc.members_enabled = data.enabled
    db.commit()
    return {"members_enabled": soc.members_enabled}


@router.get("/society/members", dependencies=[Depends(limit("society", 120, 3600))])
def members(x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    soc = _society(db, x_society_key)
    rows = db.scalars(select(SocietyMember).where(SocietyMember.society_id == soc.id, SocietyMember.status != "removed")
                      .order_by(SocietyMember.status.desc(), SocietyMember.created_at.desc())).all()
    return {"members_enabled": soc.members_enabled,
            "members": [{"id": m.id, "name": m.name, "phone": unseal(m.phone_sealed), "note": m.note, "status": m.status,
                         "created_at": m.created_at} for m in rows]}


def _own(db: Session, soc: Society, mid: int) -> SocietyMember:
    m = db.get(SocietyMember, mid)
    if m is None or m.society_id != soc.id:
        raise HTTPException(404, "Member not found.")
    return m


@router.post("/society/members/{mid}/approve", dependencies=[Depends(limit("society-post", 20, 3600))])
def approve_member(mid: int, x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    """Approve (or make a new link for) a member. The link is shown once; any older one stops working."""
    soc = _society(db, x_society_key)
    m = _own(db, soc, mid)
    key = new_key()
    m.key_hash, m.status, m.removed_on = key_hash(key), "approved", None
    m.approved_at = m.approved_at or datetime.now(timezone.utc)
    db.commit()
    return {"url": locations.link("/society/space", key)}


@router.delete("/society/members/{mid}", status_code=204, dependencies=[Depends(limit("society-post", 20, 3600))])
def remove_member(mid: int, x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    soc = _society(db, x_society_key)
    m = _own(db, soc, mid)
    m.status, m.key_hash, m.removed_on = "removed", None, svc.local_today()
    asked = select(MarketEnquiry.id).where(MarketEnquiry.asker_id == mid)
    authored = select(SocietyPost.id).where(SocietyPost.member_id == mid)
    db.execute(delete(MarketPickup).where(or_(MarketPickup.enquiry_id.in_(asked), MarketPickup.post_id.in_(authored))))
    db.commit()


# ---------- the space (a member's link, or the association's) ----------

def _who(db: Session, member_key: str, society_key: str) -> tuple[Society, SocietyMember | None]:
    if member_key:
        m = _member(db, member_key)
        return db.get(Society, m.society_id), m
    soc = _society(db, society_key)
    if not soc.members_enabled:
        raise HTTPException(403, "Turn on the members space first.")
    return soc, None


def _post(p: SocietyPost, me: SocietyMember | None, admin: bool) -> dict:
    return {"id": p.id, "market": p.market, "kind": p.kind, "body": p.body, "created_at": p.created_at,
            "by": p.member.name if p.member else None,  # None: the association
            "author": author_tag("member", p.id, str(p.member_id)) if p.member_id else None,
            "mine": bool(me and p.member_id == me.id), "can_remove": admin or bool(me and p.member_id == me.id)}


@router.get("/society/space", dependencies=[Depends(limit("space-read", 240, 3600))])
def read_space(response: Response, market: bool = False, x_member_key: str = Header(default="", max_length=100), x_society_key: str = Header(default="", max_length=100),
               db: Session = Depends(get_db)):
    soc, me = _who(db, x_member_key, x_society_key)
    response.headers["Cache-Control"] = "private, no-store"
    stmt = select(SocietyPost).where(SocietyPost.society_id == soc.id, SocietyPost.removed.is_(False))
    if market:
        stmt = stmt.where(SocietyPost.kind == "buy-sell")
    rows = db.scalars(stmt.order_by(SocietyPost.created_at.desc(), SocietyPost.id.desc()).limit(PAGE)).all()
    return {"society": {"name": soc.name, "area": _area_ref(soc.area)}, "me": me.name if me else None,
            "posts": [_post(p, me, me is None) for p in rows],
            **({"enquiries": _inbox(db, soc, me)} if market else {})}


class Listing(BaseModel):
    title: str = Field(min_length=2, max_length=80)
    trade: Literal["buy", "sell", "rent", "exchange"]
    price: int | None = Field(default=None, strict=True, ge=0, le=99999999)
    period: Literal["day", "month"] | None = None

    @field_validator("title", mode="before")
    @classmethod
    def trim_title(cls, v):
        return v.strip() if isinstance(v, str) else v


def _private_jpeg(encoded: str) -> bytes:
    # Keep a bounded, metadata-free copy in the protected database only.
    try:
        raw = base64.b64decode(encoded, validate=True)
        with Image.open(BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as image:
            if image.width * image.height > 4_000_000 or getattr(image, "is_animated", False):
                raise ValueError
            image.thumbnail((800, 800))
            oriented = ImageOps.exif_transpose(image).convert("RGB")
            clean = Image.new("RGB", oriented.size)
            clean.paste(oriented)
            out = BytesIO()
            clean.save(out, "JPEG", quality=80)
            return out.getvalue()
    except (ValueError, OSError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(422, "Choose a smaller JPEG, PNG or WebP image.") from None


class PostIn(BaseModel):
    market: Listing | None = None
    photo: str | None = Field(default=None, min_length=1, max_length=1000000)
    kind: Literal[SPACE_POST_KINDS] = "discussion"  # type: ignore[valid-type]
    body: str = Field(min_length=2, max_length=1500)


@router.post("/society/space/posts", status_code=201, dependencies=[Depends(limit("space-post", 20, 3600))])
def add_post(data: PostIn, x_member_key: str = Header(default="", max_length=100), x_society_key: str = Header(default="", max_length=100),
             db: Session = Depends(get_db)):
    soc, me = _who(db, x_member_key, x_society_key)
    if me is not None:
        since = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        n = db.scalar(select(func.count()).select_from(SocietyPost).where(SocietyPost.member_id == me.id,
                                                                          SocietyPost.created_at >= since)) or 0
        if n >= MAX_POSTS_PER_DAY:
            raise HTTPException(429, "That's enough posts for today. Please try again tomorrow.")
        if data.kind in ("announcement", "maintenance"):
            raise HTTPException(403, "Only the association posts announcements and maintenance contacts.")
    p = SocietyPost(society_id=soc.id, member_id=me.id if me else None, kind=data.kind, body=data.body.strip())
    if data.market is not None:
        if data.kind != "buy-sell" or (data.market.trade == "rent") != (data.market.period is not None):
            raise HTTPException(422, "Check the listing type and rental period.")
        p.market = {**data.market.model_dump(), "status": "available", "has_photo": bool(data.photo)}
        if data.photo:
            p.market_photo = _private_jpeg(data.photo)
    elif data.photo:
        raise HTTPException(422, "Only marketplace listings support photos.")
    db.add(p)
    db.commit()
    return _post(p, me, me is None)


@router.delete("/society/space/posts/{pid}", status_code=204, dependencies=[Depends(limit("space-post", 20, 3600))])
def remove_post(pid: int, x_member_key: str = Header(default="", max_length=100), x_society_key: str = Header(default="", max_length=100),
                db: Session = Depends(get_db)):
    soc, me = _who(db, x_member_key, x_society_key)
    p = db.get(SocietyPost, pid, with_for_update={"of": SocietyPost})
    if p is None or p.society_id != soc.id or (me is not None and p.member_id != me.id):
        raise HTTPException(404, "Post not found.")
    db.execute(delete(MarketPickup).where(MarketPickup.post_id == pid))
    p.market_photo = None
    p.removed = True
    db.commit()


def _listing(db: Session, pid: int, sid: int) -> SocietyPost:
    post = db.get(SocietyPost, pid)
    if not post or post.society_id != sid or post.removed or not post.market:
        raise HTTPException(404, "Listing not found.")
    return post


@router.get("/society/space/posts/{pid}/photo", dependencies=[Depends(limit("space-read", 240, 3600))])
def listing_photo(pid: int, x_member_key: str = Header(default="", max_length=100),
                  x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    soc, _ = _who(db, x_member_key, x_society_key)
    post = _listing(db, pid, soc.id)
    if not post.market_photo:
        raise HTTPException(404, "Photo not found.")
    return Response(post.market_photo, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


class Availability(BaseModel):
    status: Literal["available", "reserved", "closed"]


@router.patch("/society/space/posts/{pid}/availability", dependencies=[Depends(limit("space-post", 20, 3600))])
def availability(pid: int, data: Availability, x_member_key: str = Header(default="", max_length=100),
                 x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    soc, me = _who(db, x_member_key, x_society_key)
    post = _listing(db, pid, soc.id)
    if me and post.member_id != me.id:
        raise HTTPException(404, "Listing not found.")
    post.market = {**post.market, "status": data.status}
    if data.status == "closed":
        db.flush()
        db.execute(delete(MarketPickup).where(MarketPickup.post_id == pid))
    db.commit()
    return _post(post, me, me is None)


class Question(BaseModel, extra="forbid"):
    question: Literal["available", "negotiable", "viewing"]


class Answer(BaseModel, extra="forbid"):
    reply: Literal["yes", "no"]


def _inbox(db: Session, soc: Society, me: SocietyMember | None) -> list[dict]:
    # Association moderation rights do not confer access to a resident's inbox.
    party = (or_(MarketEnquiry.asker_id == me.id, SocietyPost.member_id == me.id)
             if me else SocietyPost.member_id.is_(None))
    active = select(SocietyMember.id).where(SocietyMember.society_id == soc.id, SocietyMember.status == "approved")
    now = datetime.now(timezone.utc)
    stmt = (select(MarketEnquiry, SocietyPost.market, MarketPickup)
            .outerjoin(MarketPickup, (MarketPickup.enquiry_id == MarketEnquiry.id) &
                       (MarketPickup.start > now - timedelta(hours=1)) &
                       (MarketPickup.confirmed.is_(True) | (MarketPickup.start > now)))
            .join(SocietyPost, MarketEnquiry.post_id == SocietyPost.id)
            .where(SocietyPost.society_id == soc.id, SocietyPost.removed.is_(False), party,
                   MarketEnquiry.asker_id.in_(active),
                   or_(SocietyPost.member_id.is_(None), SocietyPost.member_id.in_(active)))
            .order_by(MarketEnquiry.updated_at.desc(), MarketEnquiry.id.desc()))
    # Keep pending questions visible even if newer listings push the item off the board.
    active_rows = db.execute(stmt.where(or_(MarketEnquiry.reply.is_(None), MarketPickup.post_id.is_not(None)))).all()
    recent = db.execute(stmt.where(MarketEnquiry.reply.is_not(None), MarketPickup.post_id.is_(None)).limit(PAGE)).all()
    return [{"id": row.id, "post": row.post_id, "title": item["title"], "status": item["status"],
             "question": row.question, "reply": row.reply, "updated": row.updated_at, "completed_at": row.completed_at,
             "pickup": {"version": plan.version, "area": plan.area, "start": plan.start,
                        "confirmed": plan.confirmed, "started": plan.start <= now,
                        "author_done": plan.author_done, "asker_done": plan.asker_done} if plan else None,
             "author": None if me and row.asker_id == me.id else author_tag("member", row.id, str(row.asker_id)),
             "sent": bool(me and row.asker_id == me.id)} for row, item, plan in active_rows + recent]


class PostReport(BaseModel):
    reason: str = Field(pattern=r"^(scam|wrong|offensive|private|other)$")
    detail: str | None = Field(default=None, max_length=500)


@router.post("/society/space/posts/{pid}/report", status_code=201, dependencies=[Depends(limit("space-report", 10, 3600))])
def report(pid: int, data: PostReport, x_member_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    """A member reports a post to the site's editors. Only members of the same society can: others can't see the post."""
    from .site import ReportIn, take_report

    me = _member(db, x_member_key)
    post = db.scalar(select(SocietyPost).where(SocietyPost.id == pid, SocietyPost.society_id == me.society_id, SocietyPost.removed.is_(False)))
    if not post:
        raise HTTPException(404, "That post isn't here any more.")
    return take_report(db, post, ReportIn.model_construct(kind="member", id=pid, reason=data.reason, detail=data.detail),
                       lookup_hash(f"report:member:{me.id}"))


@router.post("/society/space/posts/{pid}/enquiries", status_code=204, dependencies=[Depends(limit("space-ask", 30, 3600))])
def enquire(pid: int, data: Question, x_member_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    me = _member(db, x_member_key)
    post = _listing(db, pid, me.society_id)
    if post.member_id == me.id:
        raise HTTPException(403, "You cannot enquire about your own listing.")
    if post.member_id is not None and (not post.member or post.member.status != "approved"):
        raise HTTPException(404, "Listing unavailable.")
    if post.market["status"] != "available":
        raise HTTPException(409, "This listing is no longer available.")
    db.add(MarketEnquiry(post_id=post.id, asker_id=me.id, question=data.question))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "You already have a pending question for this item.") from None


@router.patch("/society/space/enquiries/{eid}", status_code=204, dependencies=[Depends(limit("space-answer", 60, 3600))])
def answer_enquiry(eid: int, data: Answer, x_member_key: str = Header(default="", max_length=100),
                   x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    soc, me = _who(db, x_member_key, x_society_key)
    row = db.get(MarketEnquiry, eid, with_for_update=True)
    if not row:
        raise HTTPException(404, "Enquiry not found.")
    post = _listing(db, row.post_id, soc.id)
    asker = db.get(SocietyMember, row.asker_id)
    if post.member_id != (me.id if me else None) or not asker or asker.status != "approved" or asker.society_id != soc.id:
        raise HTTPException(404, "Enquiry not found.")
    if row.reply or post.market["status"] != "available":
        raise HTTPException(409, "This enquiry is no longer open.")
    row.reply = data.reply
    db.commit()


@router.delete("/society/space/enquiries/{eid}", status_code=204, dependencies=[Depends(limit("space-ask", 30, 3600))])
def withdraw_enquiry(eid: int, x_member_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    me = _member(db, x_member_key)
    row = db.get(MarketEnquiry, eid, with_for_update=True)
    if not row or row.asker_id != me.id:
        raise HTTPException(404, "Enquiry not found.")
    if row.reply:
        raise HTTPException(409, "This question has already been answered.")
    db.delete(row)
    db.commit()


IST = timezone(timedelta(hours=5, minutes=30))


class PickupOffer(BaseModel, extra="forbid"):
    action: Literal["propose"]
    day: date
    hour: Literal[9, 13, 18]
    area: Literal["gate", "lobby", "clubhouse"]


class PickupDecision(BaseModel, extra="forbid"):
    action: Literal["confirm", "decline", "cancel", "handover"]
    version: str = Field(min_length=32, max_length=32)


@router.post("/society/space/enquiries/{eid}/pickup", status_code=204,
             dependencies=[Depends(limit("space-pickup", 60, 3600))])
def plan_pickup(eid: int, data: PickupOffer | PickupDecision, x_member_key: str = Header(default="", max_length=100),
                x_society_key: str = Header(default="", max_length=100), db: Session = Depends(get_db)):
    soc, me = _who(db, x_member_key, x_society_key)
    row = db.get(MarketEnquiry, eid)
    missing = HTTPException(404, "Enquiry not found.")
    if not row:
        raise missing
    # Serialize proposals for different enquiries on the same listing.
    post = db.get(SocietyPost, row.post_id, with_for_update={"of": SocietyPost})
    if not post or post.society_id != soc.id or post.removed or not post.market:
        raise missing
    db.refresh(row)  # Reload completion after acquiring the listing lock.
    author = post.member_id == (me.id if me else None)
    asker = me is not None and row.asker_id == me.id
    if not (author or asker):
        raise missing
    participants = {row.asker_id, post.member_id} - {None}
    active = db.scalars(select(SocietyMember.id).where(SocietyMember.id.in_(participants),
                        SocietyMember.society_id == soc.id, SocietyMember.status == "approved").with_for_update()).all()
    if set(active) != participants:
        raise missing
    if row.completed_at:
        raise HTTPException(409, "Handover already completed.")
    if row.reply != "yes" or post.market["status"] == "closed":
        raise HTTPException(409, "Pickup requires a Yes reply and an active listing.")
    now = datetime.now(IST)
    plan = db.get(MarketPickup, post.id)
    if plan and plan.start + timedelta(hours=int(plan.confirmed)) <= now:
        db.delete(plan)
        db.flush()
        plan = None
    if isinstance(data, PickupOffer):
        if not author:
            raise missing
        if plan:
            raise HTTPException(409, "A pickup is already planned for this listing.")
        if not 1 <= (data.day - now.date()).days <= 7:
            raise HTTPException(422, "Choose one of the next seven days in India.")
        start = datetime.combine(data.day, datetime.min.time(), tzinfo=IST).replace(hour=data.hour)
        db.add(MarketPickup(post_id=post.id, enquiry_id=eid, version=uuid4().hex, start=start, area=data.area))
    else:
        if not plan or plan.enquiry_id != eid or data.version != plan.version:
            raise HTTPException(409, "The pickup changed. Refresh to see the latest plan.")
        if data.action in ("confirm", "decline") and (not asker or plan.confirmed):
            raise HTTPException(409, "Only the recipient can respond to a pending pickup.")
        if data.action == "handover":
            if not plan.confirmed or now < plan.start:
                raise HTTPException(409, "Confirm handover during the agreed pickup hour.")
            if author:
                plan.author_done = True
            else:
                plan.asker_done = True
            if plan.author_done and plan.asker_done:
                row.completed_at = now
                db.delete(plan)
        elif data.action == "confirm":
            plan.confirmed = True
            plan.version = uuid4().hex
        else:
            db.delete(plan)
    row.updated_at = now
    db.commit()
