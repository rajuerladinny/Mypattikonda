"""Milestone 2: local news from residents, and local tournaments (cricket, kabaddi…) with scores.

Local news: anyone can send a story with an optional photo; an editor checks and publishes it.
The sender's phone stays private; their name is shown only if they give it.

Tournaments: editors create them. An editor can give the organiser a private link (only its hash is
stored) so they can add matches and update scores from the ground themselves.
"""

from __future__ import annotations

import re
import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .. import services as svc
from ..auth import require_editor
from .. import locations
from ..db import get_db
from ..models import NEWS_CATEGORIES, AdminUser, LocalNews, Match, Tournament
from ..towns import check, public_town_id, scope, town_ref
from ..ratelimit import limit
from ..security import INDIAN_MOBILE, author_tag, key_hash, new_key, normalise_phone
from ..storage import MAX_UPLOAD_BYTES, get_storage, og_key, process_photo

router = APIRouter(prefix="/api", tags=["community2"])
editor = Depends(require_editor)
_LINK = re.compile(r"https?://|www\.", re.I)


def _photo(key, variants, w, h) -> dict | None:
    if not key:
        return None
    st = get_storage()
    return {"src": st.url(key), "width": w, "height": h,
            "variants": [{"width": v["width"], "height": v["height"], "url": st.url(v["key"])} for v in variants or []]}


def _drop_photo(key, variants) -> None:
    if not key:
        return
    st = get_storage()
    for k in {v["key"] for v in variants or []} | {key, og_key(key)}:
        try:
            st.delete(k)
        except Exception:  # noqa: BLE001
            pass


# ======================= local news =======================

def news_out(n: LocalNews) -> dict:
    return {"id": n.id, "town": town_ref(n.town), "category": n.category, "title": n.title, "body": n.body, "place": n.place,
            "reporter_name": n.reporter_name, "author": author_tag("news", n.id, n.contact_phone if n.reporter_name else None), "lang": n.lang, "published_at": n.published_at,
            "photo": _photo(n.photo_key, n.photo_variants, n.photo_width, n.photo_height)}


@router.get("/local-news")
def list_news(category: str | None = None, db: Session = Depends(get_db)):
    q = select(LocalNews).where(LocalNews.status == "published")
    if category:
        if category not in NEWS_CATEGORIES:
            raise HTTPException(422, "Unknown category.")
        q = q.where(LocalNews.category == category)
    return [news_out(n) for n in db.scalars(q.order_by(LocalNews.published_at.desc()).limit(100)).all()]


@router.get("/local-news/{nid}")
def get_news(nid: int, db: Session = Depends(get_db)):
    n = db.scalar(select(LocalNews).where(LocalNews.id == nid, LocalNews.status == "published"))
    if not n:
        raise HTTPException(404, "This story isn't on the site.")
    return news_out(n)


@router.post("/local-news", status_code=201, dependencies=[Depends(limit("local-news", 5, 3600))])
async def post_news(
    category: str = Form("town"),
    title: str = Form(..., min_length=8, max_length=160),
    body: str = Form(..., min_length=30, max_length=5000),
    place: str | None = Form(None, max_length=120),
    reporter_name: str | None = Form(None, max_length=80),
    contact_phone: str = Form(..., max_length=20),
    lang: str = Form("te"),
    town: str | None = Form(None, max_length=80),
    confirm: bool = Form(False),
    website: str | None = Form(None),
    photo: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    """A resident sends a story. Nothing appears until an editor checks it."""
    ref, key = "NWS-" + secrets.token_hex(3).upper(), new_key()
    if website:
        return {"reference": ref, "manage_key": key}
    if category not in NEWS_CATEGORIES:
        raise HTTPException(422, "Choose a category.")
    if len(body) > 2500 and category != "heritage":  # town stories (Jatara, elders' memories) may run longer
        raise HTTPException(422, "Keep the story under 2500 letters.")
    if not confirm:
        raise HTTPException(422, "Please confirm the story is true and you have the right to share the photo.")
    phone = normalise_phone(contact_phone)
    if not INDIAN_MOBILE.match(phone):
        raise HTTPException(422, "Enter a 10-digit mobile number. It is only for our editors, never shown.")
    if _LINK.search(title) or _LINK.search(body):
        raise HTTPException(422, "Links aren't allowed in stories.")
    n = LocalNews(category=category, title=title.strip(), body=body.strip(), place=(place or "").strip() or None,
                  reporter_name=(reporter_name or "").strip() or None, contact_phone=phone, lang="en" if lang == "en" else "te",
                  reference=ref, manage_hash=key_hash(key), status="draft", town_id=public_town_id(db, town))
    if photo is not None and photo.filename:
        data = await photo.read(MAX_UPLOAD_BYTES + 1)
        try:
            img = await process_photo(data)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        n.photo_key, n.photo_variants, n.photo_width, n.photo_height = img.storage_key, img.variants, img.width, img.height
    db.add(n)
    db.commit()
    return {"reference": ref, "manage_key": key}


class RemoveIn(BaseModel):
    reference: str = Field(max_length=20)
    key: str = Field(max_length=100)


@router.post("/local-news/remove", dependencies=[Depends(limit("news-manage", 20, 3600))])
def remove_news(data: RemoveIn, db: Session = Depends(get_db)):
    n = db.scalar(select(LocalNews).where(LocalNews.reference == data.reference.strip().upper()))
    if not n or not secrets.compare_digest(n.manage_hash, key_hash(data.key.strip())):
        raise HTTPException(404, "No story matches that reference and code.")
    n.status = "archived"
    db.commit()
    return {"ok": True}


class NewsEdit(BaseModel):
    title: str | None = Field(default=None, min_length=8, max_length=160)
    body: str | None = Field(default=None, min_length=30, max_length=2500)
    category: str | None = Field(default=None, pattern=r"^(town|school|sports|health|farming|other)$")


@router.get("/admin/local-news")
def admin_news(status_filter: str | None = None, user: AdminUser = editor, db: Session = Depends(get_db)):
    q = scope(select(LocalNews), LocalNews, user)
    if status_filter:
        q = q.where(LocalNews.status == status_filter)
    return [{**news_out(n), "status": n.status, "reference": n.reference, "contact_phone": n.contact_phone,
             "created_at": n.created_at} for n in db.scalars(q.order_by(LocalNews.created_at.desc()).limit(300)).all()]


def _news(db: Session, nid: int, user: AdminUser | None = None) -> LocalNews:
    n = db.get(LocalNews, nid)
    if not n:
        raise HTTPException(404, "Story not found.")
    if user:
        check(user, n)
    return n


@router.patch("/admin/local-news/{nid}")
def edit_news(nid: int, data: NewsEdit, user: AdminUser = editor, db: Session = Depends(get_db)):
    """Editors may tidy the wording (spelling, headline) before publishing."""
    n = _news(db, nid, user)
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(n, k, v.strip() if isinstance(v, str) else v)
    db.commit()
    return news_out(n)


@router.post("/admin/local-news/{nid}/status/{value}")
def news_status(nid: int, value: str, user: AdminUser = editor, db: Session = Depends(get_db)):
    n = _news(db, nid, user)
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    n.status = value
    if value == "published" and not n.published_at:
        n.published_at = datetime.now(timezone.utc)
    db.commit()
    return {"status": n.status}


@router.delete("/admin/local-news/{nid}", status_code=204)
def news_delete(nid: int, user: AdminUser = editor, db: Session = Depends(get_db)):
    n = db.get(LocalNews, nid)
    if n:
        check(user, n)
        _drop_photo(n.photo_key, n.photo_variants)
        db.delete(n)
        db.commit()


# ======================= tournaments =======================

def match_out(m: Match) -> dict:
    return {"id": m.id, "team_a": m.team_a, "team_b": m.team_b, "starts_at": m.starts_at, "stage": m.stage,
            "score_a": m.score_a, "score_b": m.score_b, "result": m.result, "status": m.status}


def tournament_out(t: Tournament, with_matches: bool = True) -> dict:
    out = {"slug": t.slug, "name": t.name, "name_te": t.name_te, "sport": t.sport, "place": t.place, "organiser": t.organiser,
           "starts_on": t.starts_on, "ends_on": t.ends_on, "notes": t.notes}
    if with_matches:
        out["matches"] = [match_out(m) for m in t.matches]
    return out


def _running(t: Tournament, today: date) -> int:
    """Sort key: running now first, then upcoming, then finished (newest first)."""
    if t.starts_on and t.starts_on > today:
        return 1
    if t.ends_on and t.ends_on < today:
        return 2
    return 0


@router.get("/sports")
def sports(db: Session = Depends(get_db)):
    today = svc.local_today()
    rows = db.scalars(select(Tournament).where(Tournament.status == "published",
                                               (Tournament.ends_on.is_(None)) | (Tournament.ends_on >= today - timedelta(days=30)))
                      .options(selectinload(Tournament.matches))).all()
    rows = sorted(rows, key=lambda t: (_running(t, today), -(t.starts_on or today).toordinal()))
    return [tournament_out(t) for t in rows]


@router.get("/sports/{slug}")
def tournament(slug: str, db: Session = Depends(get_db)):
    t = db.scalar(select(Tournament).where(Tournament.slug == slug, Tournament.status == "published"))
    if not t:
        raise HTTPException(404, "Tournament not found.")
    return tournament_out(t)


class TournamentIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9-]{3,120}$")
    name: str = Field(min_length=3, max_length=160)
    name_te: str | None = Field(default=None, max_length=160)
    sport: str = Field(default="cricket", pattern=r"^(cricket|kabaddi|volleyball|kho-kho|other)$")
    place: str | None = Field(default=None, max_length=160)
    organiser: str | None = Field(default=None, max_length=160)
    starts_on: date | None = None
    ends_on: date | None = None
    notes: str | None = Field(default=None, max_length=1000)


class MatchIn(BaseModel):
    team_a: str = Field(min_length=1, max_length=80)
    team_b: str = Field(min_length=1, max_length=80)
    starts_at: datetime | None = None
    stage: str | None = Field(default=None, max_length=40)
    score_a: str | None = Field(default=None, max_length=40)
    score_b: str | None = Field(default=None, max_length=40)
    result: str | None = Field(default=None, max_length=200)
    status: str = Field(default="upcoming", pattern=r"^(upcoming|live|finished|abandoned)$")


def _tournament(db: Session, slug: str) -> Tournament:
    t = db.scalar(select(Tournament).where(Tournament.slug == slug).options(selectinload(Tournament.matches)))
    if not t:
        raise HTTPException(404, "Tournament not found.")
    return t


@router.get("/admin/tournaments", dependencies=[editor])
def admin_tournaments(db: Session = Depends(get_db)):
    rows = db.scalars(select(Tournament).options(selectinload(Tournament.matches)).order_by(Tournament.created_at.desc())).all()
    return [{**tournament_out(t), "status": t.status, "has_organiser_link": bool(t.organiser_key_hash)} for t in rows]


@router.post("/admin/tournaments", status_code=201, dependencies=[editor])
def create_tournament(data: TournamentIn, db: Session = Depends(get_db)):
    if db.scalar(select(Tournament).where(Tournament.slug == data.slug)):
        raise HTTPException(409, "That address (slug) is already in use.")
    t = Tournament(**data.model_dump(), status="draft")
    db.add(t)
    db.commit()
    return tournament_out(t)


@router.put("/admin/tournaments/{slug}", dependencies=[editor])
def update_tournament(slug: str, data: TournamentIn, db: Session = Depends(get_db)):
    t = _tournament(db, slug)
    for k, v in data.model_dump(exclude={"slug"}).items():
        setattr(t, k, v)
    db.commit()
    return tournament_out(t)


@router.post("/admin/tournaments/{slug}/status/{value}", dependencies=[editor])
def tournament_status(slug: str, value: str, db: Session = Depends(get_db)):
    t = _tournament(db, slug)
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    t.status = value
    db.commit()
    return {"status": t.status}


@router.post("/admin/tournaments/{slug}/organiser-link", dependencies=[editor])
def organiser_link(slug: str, db: Session = Depends(get_db)):
    """A private link for the organiser to post scores. A new link cancels the old one."""
    t = _tournament(db, slug)
    key = new_key()
    t.organiser_key_hash = key_hash(key)
    db.commit()
    return {"url": locations.link("/sports/scores", key)}


def _add_match(db: Session, t: Tournament, data: MatchIn) -> dict:
    m = Match(tournament=t, **data.model_dump())
    db.add(m)
    db.commit()
    return match_out(m)


def _update_match(db: Session, t: Tournament, mid: int, data: MatchIn) -> dict:
    m = db.get(Match, mid)
    if not m or m.tournament_id != t.id:
        raise HTTPException(404, "Match not found.")
    for k, v in data.model_dump().items():
        setattr(m, k, v)
    db.commit()
    return match_out(m)


@router.post("/admin/tournaments/{slug}/matches", status_code=201, dependencies=[editor])
def admin_add_match(slug: str, data: MatchIn, db: Session = Depends(get_db)):
    return _add_match(db, _tournament(db, slug), data)


@router.put("/admin/tournaments/{slug}/matches/{mid}", dependencies=[editor])
def admin_update_match(slug: str, mid: int, data: MatchIn, db: Session = Depends(get_db)):
    return _update_match(db, _tournament(db, slug), mid, data)


@router.delete("/admin/tournaments/{slug}/matches/{mid}", status_code=204, dependencies=[editor])
def admin_delete_match(slug: str, mid: int, db: Session = Depends(get_db)):
    t = _tournament(db, slug)
    m = db.get(Match, mid)
    if m and m.tournament_id == t.id:
        db.delete(m)
        db.commit()


# ---------- organisers (private link) ----------

def _organiser(db: Session, key: str | None) -> Tournament:
    if not key or len(key) > 100:
        raise HTTPException(401, "This scores link isn't valid. Ask the editors for a new one.")
    t = db.scalar(select(Tournament).where(Tournament.organiser_key_hash == key_hash(key)).options(selectinload(Tournament.matches)))
    if not t or t.status == "archived":
        raise HTTPException(401, "This scores link isn't valid. Ask the editors for a new one.")
    return t


@router.get("/sports-organiser/me", dependencies=[Depends(limit("organiser", 120, 3600))])
def organiser_me(x_organiser_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    t = _organiser(db, x_organiser_key)
    return {**tournament_out(t), "status": t.status}


@router.post("/sports-organiser/matches", status_code=201, dependencies=[Depends(limit("organiser-save", 120, 3600))])
def organiser_add_match(data: MatchIn, x_organiser_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    return _add_match(db, _organiser(db, x_organiser_key), data)


@router.put("/sports-organiser/matches/{mid}", dependencies=[Depends(limit("organiser-save", 120, 3600))])
def organiser_update_match(mid: int, data: MatchIn, x_organiser_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    return _update_match(db, _organiser(db, x_organiser_key), mid, data)


# ======================= 7 am alert =======================

@router.post("/admin/morning-push/send", dependencies=[editor])
def morning_send_now(db: Session = Depends(get_db)):
    """Editor's "send now" (e.g. to test, or if the 7 am send was missed)."""
    from .. import morning

    return morning.send_if_due(db, force=True)


@router.get("/admin/channel-post", dependencies=[editor])
def channel_post(db: Session = Depends(get_db)):
    """Today's ready-written post for the town's WhatsApp channel, and whether it was posted today."""
    from .. import morning

    posted = morning.posted_on(db)
    return {"text": morning.channel_post(db), "posted_today": posted == svc.local_today().isoformat(), "posted_on": posted}


@router.post("/admin/channel-post/posted", dependencies=[editor])
def channel_posted(db: Session = Depends(get_db)):
    from .. import morning

    return {"posted_on": morning.mark_posted(db)}


@router.get("/admin/morning-push/preview", dependencies=[editor])
def morning_preview(db: Session = Depends(get_db)):
    from .. import morning
    from ..models import PushSubscription

    title, body = morning.build(db)
    subs = db.scalar(select(func.count()).select_from(PushSubscription).where(PushSubscription.topics.contains(["morning"])))
    return {"title": title, "body": body, "subscribers": subs or 0}
