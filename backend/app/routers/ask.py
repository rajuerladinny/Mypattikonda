"""Milestone 8: Ask the town.

- Questions and answers: residents ask ("Which doctor sees children on Sunday?"); questions and
  public answers appear after an editor checks them; editors can answer directly (marked "Editor").
  People can mark an answer as helpful, once each.
- Missing person or animal: the family posts with a photo; an editor calls them (and, for a person,
  asks whether the police have been told) before publishing. Published alerts go to phones that chose
  "missing" alerts and are pinned in the live feed. The family marks it found with their private code.
- Polls: editors ask the town a question with a few choices. One vote per person (per network
  address); results show after voting or when the poll closes.
"""

from __future__ import annotations

import re
import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from .. import locations
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import QUESTION_TOPICS, AdminUser, Answer, AnswerVote, CivicIssue, MissingAlert, Poll, PollVote, Question
from ..ratelimit import client_ip, limit
from ..security import INDIAN_MOBILE, author_tag, key_hash, lookup_hash, new_key, normalise_phone
from ..storage import MAX_UPLOAD_BYTES, process_photo
from ..towns import public_town_id, town_ref
from .community2 import _drop_photo, _photo

router = APIRouter(prefix="/api", tags=["ask"])
editor = Depends(require_editor)
_LINK = re.compile(r"https?://|www\.", re.I)
MISSING_DAYS = 30


def _no_links(*texts: str | None) -> None:
    if any(t and _LINK.search(t) for t in texts):
        raise HTTPException(422, "Links aren't allowed here.")


# ======================= questions and answers =======================

def post_author(kind: str, post: Question | Answer, name: str | None) -> str:
    """Posts with a name and posts without one get different tags, so hiding one doesn't show who wrote the other."""
    return author_tag(f"ask:{'named' if name else 'unnamed'}" if post.sender_hash else kind, post.id, post.sender_hash)


def _sender(device: str | None) -> str | None:
    return lookup_hash(f"ask:{device}") if device else None


def answer_out(a: Answer) -> dict:
    return {"id": a.id, "body": a.body, "name": a.name, "by_editor": a.by_editor,
            "author": None if a.by_editor else post_author("answer", a, a.name), "helpful": a.helpful, "created_at": a.created_at}


def question_out(q: Question, with_answers: bool = False) -> dict:
    published = [a for a in q.answers if a.status == "published"]
    out = {"id": q.id, "topic": q.topic, "title": q.title, "details": q.details, "asker_name": q.asker_name, "author": post_author("question", q, q.asker_name), "lang": q.lang,
           "published_at": q.published_at, "answers_count": len(published), "town": town_ref(q.town) if q.town_id else None}
    if with_answers:
        out["answers"] = [answer_out(a) for a in sorted(published, key=lambda a: (not a.by_editor, -a.helpful, a.id))]
    return out


@router.get("/questions")
def questions(topic: str | None = None, unanswered: bool = False, db: Session = Depends(get_db)):
    q = select(Question).where(Question.status == "published").options(selectinload(Question.answers))
    if topic:
        if topic not in QUESTION_TOPICS:
            raise HTTPException(422, "Unknown topic.")
        q = q.where(Question.topic == topic)
    if unanswered:
        q = q.where(Question.answered_at.is_(None))
    return [question_out(x) for x in db.scalars(q.order_by(Question.published_at.desc()).limit(100)).all()]


@router.get("/questions/{qid}")
def question(qid: int, db: Session = Depends(get_db)):
    q = db.scalar(select(Question).where(Question.id == qid, Question.status == "published").options(selectinload(Question.answers)))
    if not q:
        raise HTTPException(404, "This question isn't on the site.")
    return question_out(q, True)


class QuestionIn(BaseModel):
    topic: str = Field(default="other", pattern=r"^(health|education|government|farming|shopping|transport|other)$")
    title: str = Field(min_length=10, max_length=200)
    details: str | None = Field(default=None, max_length=1500)
    asker_name: str | None = Field(default=None, max_length=80)
    lang: str = Field(default="te", pattern=r"^(en|te)$")
    town_slug: str | None = Field(default=None, max_length=80)
    device: str | None = Field(default=None, min_length=8, max_length=64)  # the phone's random id; only a keyed hash is kept
    website: str | None = None  # honeypot


def _ref(prefix: str) -> str:
    return f"{prefix}-{secrets.token_hex(3).upper()}"


@router.post("/questions", status_code=201, dependencies=[Depends(limit("ask", 5, 3600))])
def ask(data: QuestionIn, db: Session = Depends(get_db)):
    key, ref = new_key(), _ref("ASK")
    if data.website:
        return {"reference": ref, "manage_key": key}
    _no_links(data.title, data.details)
    db.add(Question(topic=data.topic, title=data.title.strip(), details=(data.details or "").strip() or None,
                    asker_name=(data.asker_name or "").strip() or None, sender_hash=_sender(data.device), lang=data.lang, reference=ref, manage_hash=key_hash(key),
                    town_id=public_town_id(db, data.town_slug), status="draft"))
    db.commit()
    return {"reference": ref, "manage_key": key}


class ManageIn(BaseModel):
    reference: str = Field(max_length=20)
    key: str = Field(max_length=100)


@router.post("/questions/remove", dependencies=[Depends(limit("ask-manage", 20, 3600))])
def remove_question(data: ManageIn, db: Session = Depends(get_db)):
    q = db.scalar(select(Question).where(Question.reference == data.reference.strip().upper()))
    if not q or not secrets.compare_digest(q.manage_hash, key_hash(data.key.strip())):
        raise HTTPException(404, "No question matches that reference and code.")
    q.status = "archived"
    db.commit()
    return {"ok": True}


class AnswerIn(BaseModel):
    body: str = Field(min_length=5, max_length=1500)
    name: str | None = Field(default=None, max_length=80)
    device: str | None = Field(default=None, min_length=8, max_length=64)
    website: str | None = None


@router.post("/questions/{qid}/answers", status_code=201, dependencies=[Depends(limit("answer", 10, 3600))])
def answer(qid: int, data: AnswerIn, db: Session = Depends(get_db)):
    """Anyone can answer; answers appear after an editor checks them."""
    q = db.scalar(select(Question).where(Question.id == qid, Question.status == "published"))
    if not q:
        raise HTTPException(404, "This question isn't on the site.")
    if data.website:
        return {"ok": True}
    _no_links(data.body)
    db.add(Answer(question_id=q.id, body=data.body.strip(), name=(data.name or "").strip() or None,
                  sender_hash=_sender(data.device), status="draft"))
    db.commit()
    return {"ok": True}


@router.post("/answers/{aid}/helpful", dependencies=[Depends(limit("helpful", 60, 3600))])
def helpful(aid: int, request: Request, db: Session = Depends(get_db)):
    a = db.scalar(select(Answer).where(Answer.id == aid, Answer.status == "published"))
    if not a:
        raise HTTPException(404, "Answer not found.")
    # RETURNING tells us reliably whether this person's vote was new (rowcount isn't reliable here).
    added = db.execute(insert(AnswerVote).values(answer_id=a.id, voter_hash=lookup_hash(f"helpful:{a.id}:{client_ip(request)}"))
                       .on_conflict_do_nothing(constraint="uq_answer_vote").returning(AnswerVote.id)).scalar() is not None
    if added:
        a.helpful += 1
    db.commit()
    return {"helpful": a.helpful, "counted": bool(added)}


# ---- editors ----

@router.get("/admin/questions", dependencies=[editor])
def admin_questions(status_filter: str | None = None, db: Session = Depends(get_db)):
    q = select(Question).options(selectinload(Question.answers))
    if status_filter:
        q = q.where(Question.status == status_filter)
    return [{**question_out(x, False), "status": x.status, "reference": x.reference, "created_at": x.created_at,
             "answers": [{**answer_out(a), "status": a.status} for a in x.answers]}
            for x in db.scalars(q.order_by(Question.created_at.desc()).limit(200)).all()]


@router.post("/admin/questions/{qid}/status/{value}", dependencies=[editor])
def question_status(qid: int, value: str, db: Session = Depends(get_db)):
    q = db.get(Question, qid)
    if not q:
        raise HTTPException(404, "Question not found.")
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    q.status = value
    if value == "published" and not q.published_at:
        q.published_at = datetime.now(timezone.utc)
    db.commit()
    return {"status": q.status}


class EditorAnswerIn(BaseModel):
    body: str = Field(min_length=5, max_length=3000)


@router.post("/admin/questions/{qid}/answer", status_code=201)
def editor_answer(qid: int, data: EditorAnswerIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    """An editor's own answer: published straight away and marked "Editor"."""
    q = db.get(Question, qid)
    if not q:
        raise HTTPException(404, "Question not found.")
    db.add(Answer(question_id=q.id, body=data.body.strip(), name=user.name, by_editor=True, status="published"))
    q.answered_at = q.answered_at or datetime.now(timezone.utc)
    if q.status == "draft":
        q.status, q.published_at = "published", q.published_at or datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.get("/admin/answers", dependencies=[editor])
def admin_answers(status_filter: str = "draft", db: Session = Depends(get_db)):
    rows = db.scalars(select(Answer).where(Answer.status == status_filter).options(selectinload(Answer.question))
                      .order_by(Answer.created_at.desc()).limit(200)).all()
    return [{**answer_out(a), "status": a.status, "question": {"id": a.question.id, "title": a.question.title}} for a in rows]


@router.post("/admin/answers/{aid}/status/{value}", dependencies=[editor])
def answer_status(aid: int, value: str, db: Session = Depends(get_db)):
    a = db.get(Answer, aid)
    if not a:
        raise HTTPException(404, "Answer not found.")
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    a.status = value
    if value == "published":
        a.question.answered_at = a.question.answered_at or datetime.now(timezone.utc)
    db.commit()
    return {"status": a.status}


# ======================= missing person or animal =======================

def missing_out(m: MissingAlert) -> dict:
    return {"id": m.id, "kind": m.kind, "name": m.name, "age": m.age, "description": m.description, "last_seen_place": m.last_seen_place,
            "last_seen_at": m.last_seen_at, "contact_name": m.contact_name, "contact_phone": m.contact_phone,
            "police_station": m.police_station, "published_at": m.published_at, "found_at": m.found_at,
            "photo": _photo(m.photo_key, m.photo_variants, m.photo_width, m.photo_height)}


def _public_missing(db: Session):
    now, today = datetime.now(timezone.utc), svc.local_today()
    return select(MissingAlert).where(MissingAlert.status == "published", MissingAlert.expires_on >= today,
                                      (MissingAlert.found_at.is_(None)) | (MissingAlert.found_at >= now - timedelta(days=2)))


@router.get("/missing")
def missing(db: Session = Depends(get_db)):
    rows = db.scalars(_public_missing(db).order_by(MissingAlert.found_at.is_not(None), MissingAlert.published_at.desc())).all()
    return [missing_out(m) for m in rows]


@router.get("/missing/{mid}")
def missing_one(mid: int, db: Session = Depends(get_db)):
    m = db.scalar(_public_missing(db).where(MissingAlert.id == mid))
    if not m:
        raise HTTPException(404, "This alert isn't on the site.")
    return missing_out(m)


@router.post("/missing", status_code=201, dependencies=[Depends(limit("missing", 3, 3600))])
async def report_missing(
    kind: str = Form("person"),
    name: str = Form(..., min_length=2, max_length=120),
    age: int | None = Form(None, ge=0, le=120),
    description: str = Form(..., min_length=10, max_length=1500),
    last_seen_place: str = Form(..., min_length=3, max_length=200),
    last_seen_at: datetime | None = Form(None),
    contact_name: str = Form(..., min_length=2, max_length=80),
    contact_phone: str = Form(..., max_length=20),
    police_station: str | None = Form(None, max_length=160),
    consent: bool = Form(False),
    website: str | None = Form(None),
    photo: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    key, ref = new_key(), _ref("MIS")
    if website:
        return {"reference": ref, "manage_key": key}
    if kind not in ("person", "animal"):
        raise HTTPException(422, "Choose person or animal.")
    if not consent:
        raise HTTPException(422, "Please confirm you are family (or the owner) and agree to show the photo and phone number.")
    phone = normalise_phone(contact_phone)
    if not INDIAN_MOBILE.match(phone):
        raise HTTPException(422, "Enter a 10-digit mobile number people can call.")
    _no_links(name, description, last_seen_place)
    m = MissingAlert(kind=kind, name=name.strip(), age=age, description=description.strip(), last_seen_place=last_seen_place.strip(),
                     last_seen_at=last_seen_at, contact_name=contact_name.strip(), contact_phone=phone,
                     police_station=(police_station or "").strip() or None, reference=ref, manage_hash=key_hash(key),
                     expires_on=svc.local_today() + timedelta(days=MISSING_DAYS), status="draft")
    if photo is not None and photo.filename:
        data = await photo.read(MAX_UPLOAD_BYTES + 1)
        try:
            img = await process_photo(data)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        m.photo_key, m.photo_variants, m.photo_width, m.photo_height = img.storage_key, img.variants, img.width, img.height
    db.add(m)
    db.commit()
    return {"reference": ref, "manage_key": key}


@router.post("/missing/found", dependencies=[Depends(limit("missing-manage", 20, 3600))])
def mark_found(data: ManageIn, db: Session = Depends(get_db)):
    """The family marks the alert found (it stays two days with "Found", then disappears)."""
    m = db.scalar(select(MissingAlert).where(MissingAlert.reference == data.reference.strip().upper()))
    if not m or not secrets.compare_digest(m.manage_hash, key_hash(data.key.strip())):
        raise HTTPException(404, "No alert matches that reference and code.")
    m.found_at = m.found_at or datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.get("/admin/missing", dependencies=[editor])
def admin_missing(db: Session = Depends(get_db)):
    rows = db.scalars(select(MissingAlert).order_by(MissingAlert.created_at.desc()).limit(200)).all()
    return [{**missing_out(m), "status": m.status, "reference": m.reference, "created_at": m.created_at, "expires_on": m.expires_on} for m in rows]


@router.post("/admin/missing/{mid}/status/{value}", dependencies=[editor])
def missing_status(mid: int, value: str, background: BackgroundTasks, db: Session = Depends(get_db)):
    m = db.get(MissingAlert, mid)
    if not m:
        raise HTTPException(404, "Not found.")
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    first = value == "published" and m.published_at is None
    m.status = value
    if first:
        m.published_at = datetime.now(timezone.utc)
    db.commit()
    if first:
        from ..push import send_in_background
        what_en = f"Missing: {m.name}" + (f", {m.age}" if m.age else "")
        what_te = f"తప్పిపోయారు: {m.name}" + (f", {m.age}" if m.age else "") if m.kind == "person" else f"తప్పిపోయింది: {m.name}"
        background.add_task(send_in_background, "missing", {"en": what_en, "te": what_te},
                            {"en": f"Last seen: {m.last_seen_place}. Call {m.contact_phone}", "te": f"చివరగా: {m.last_seen_place}. ఫోన్ {m.contact_phone}"},
                            "/missing", f"missing-{m.id}")
    return {"status": m.status, "alert_sent": first}


@router.post("/admin/missing/{mid}/found", dependencies=[editor])
def admin_found(mid: int, db: Session = Depends(get_db)):
    m = db.get(MissingAlert, mid)
    if not m:
        raise HTTPException(404, "Not found.")
    m.found_at = m.found_at or datetime.now(timezone.utc)
    db.commit()
    return {"found_at": m.found_at}


@router.delete("/admin/missing/{mid}", status_code=204, dependencies=[editor])
def missing_delete(mid: int, db: Session = Depends(get_db)):
    m = db.get(MissingAlert, mid)
    if m:
        _drop_photo(m.photo_key, m.photo_variants)
        db.delete(m)
        db.commit()


# ======================= polls =======================

def _counts(db: Session, poll: Poll) -> list[int]:
    rows = dict(db.execute(select(PollVote.option, func.count()).where(PollVote.poll_id == poll.id).group_by(PollVote.option)).all())
    return [int(rows.get(i, 0)) for i in range(len(poll.options))]


def _voter(request: Request, poll_id: int) -> str:
    return lookup_hash(f"poll:{poll_id}:{client_ip(request)}")


def _options(db: Session, p: Poll) -> list[dict]:
    """A poll about local issues keeps only their numbers. Their words are read now, so they go when a report is withdrawn."""
    ids = [o["issue"] for o in p.options if o.get("issue")]
    if not ids:
        return p.options
    live = {i.id: i for i in db.scalars(select(CivicIssue).where(CivicIssue.id.in_(ids), CivicIssue.status.in_(("published", "fixed"))))}
    out = []
    for o in p.options:
        i = live.get(o["issue"])
        out.append({"en": i.place, "te": i.place, "issue": {"id": i.id, "kind": i.kind, "fixed": i.status == "fixed"}} if i
                   else {"en": "No longer listed", "te": "ಈಗ ಪಟ್ಟಿಯಲ್ಲಿಲ್ಲ" if locations.here().second_lang == "kn" else "ఇప్పుడు జాబితాలో లేదు", "issue": None})
    return out


def poll_out(db: Session, p: Poll, request: Request | None = None) -> dict:
    closed = p.closes_on < svc.local_today()
    voted = None
    if request is not None:
        v = db.scalar(select(PollVote).where(PollVote.poll_id == p.id, PollVote.voter_hash == _voter(request, p.id)))
        voted = v.option if v else None
    show = closed or voted is not None or request is None
    counts = _counts(db, p) if show else None
    return {"id": p.id, "question_en": p.question_en, "question_te": p.question_te, "options": _options(db, p), "closes_on": p.closes_on,
            "closed": closed, "voted": voted, "counts": counts, "total": sum(counts) if counts else None}


@router.get("/polls")
def polls(request: Request, db: Session = Depends(get_db)):
    """Open polls, and ones closed in the last 2 weeks (with results)."""
    rows = db.scalars(select(Poll).where(Poll.status == "published", Poll.closes_on >= svc.local_today() - timedelta(days=14))
                      .order_by(Poll.closes_on.desc())).all()
    rows = sorted(rows, key=lambda p: (p.closes_on < svc.local_today(), -p.id))
    return [poll_out(db, p, request) for p in rows]


class VoteIn(BaseModel):
    option: int = Field(ge=0, le=9)


@router.post("/polls/{pid}/vote", dependencies=[Depends(limit("vote", 30, 3600))])
def vote(pid: int, data: VoteIn, request: Request, db: Session = Depends(get_db)):
    p = db.scalar(select(Poll).where(Poll.id == pid, Poll.status == "published"))
    if not p:
        raise HTTPException(404, "Poll not found.")
    if p.closes_on < svc.local_today():
        raise HTTPException(422, "This poll has closed.")
    if data.option >= len(p.options):
        raise HTTPException(422, "Choose one of the options.")
    chosen = _options(db, p)[data.option]
    if "issue" in chosen and (chosen["issue"] is None or chosen["issue"]["fixed"]):
        raise HTTPException(409, "That issue is fixed or no longer listed. Choose another.")
    db.execute(insert(PollVote).values(poll_id=p.id, option=data.option, voter_hash=_voter(request, p.id))
               .on_conflict_do_nothing(constraint="uq_poll_vote"))
    db.commit()
    return poll_out(db, p, request)


class Choice(BaseModel):
    en: str = Field(min_length=1, max_length=120)
    te: str | None = Field(default=None, max_length=160)


class PollIn(BaseModel):
    question_en: str = Field(min_length=5, max_length=200)
    question_te: str | None = Field(default=None, max_length=300)
    options: list[Choice] = Field(min_length=2, max_length=6)
    closes_on: date


@router.get("/admin/polls", dependencies=[editor])
def admin_polls(db: Session = Depends(get_db)):
    rows = db.scalars(select(Poll).order_by(Poll.created_at.desc()).limit(100)).all()
    return [{**poll_out(db, p), "status": p.status} for p in rows]


@router.post("/admin/polls", status_code=201, dependencies=[editor])
def add_poll(data: PollIn, db: Session = Depends(get_db)):
    if data.closes_on < svc.local_today():
        raise HTTPException(422, "The closing date has passed.")
    p = Poll(question_en=data.question_en.strip(), question_te=(data.question_te or "").strip() or None,
             options=[c.model_dump() for c in data.options], closes_on=data.closes_on, status="draft")
    db.add(p)
    db.commit()
    return {**poll_out(db, p), "status": p.status}


@router.post("/admin/polls/{pid}/status/{value}", dependencies=[editor])
def poll_status(pid: int, value: str, db: Session = Depends(get_db)):
    p = db.get(Poll, pid)
    if not p:
        raise HTTPException(404, "Poll not found.")
    if value not in ("draft", "published", "archived"):
        raise HTTPException(422, "Unknown status.")
    p.status = value
    if value == "published" and not p.published_at:
        p.published_at = datetime.now(timezone.utc)
    db.commit()
    return {"status": p.status}


# ---------- counts for the editor's Today list ----------

def waiting(db: Session) -> dict:
    c = lambda q: db.scalar(q) or 0  # noqa: E731
    return {"questions": c(select(func.count()).select_from(Question).where(Question.status == "draft")),
            "answers": c(select(func.count()).select_from(Answer).where(Answer.status == "draft")),
            "missing": c(select(func.count()).select_from(MissingAlert).where(MissingAlert.status == "draft"))}
