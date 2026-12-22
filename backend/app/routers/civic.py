"""Local issues: things in town that stay broken (a streetlight, garbage, a blocked drain), and what happens to them.

A resident sends one, an editor checks it, and then neighbours can say they see it too or that it is fixed. The sender
gets a reference and a private code to correct it, say it is fixed, or withdraw it (which deletes it). Nothing here files
a government complaint: the page links to the official places for that, and anything an office said is entered by an
editor with its source, apart from what residents say.
"""

from __future__ import annotations

import re
import secrets
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import case, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from .. import locations
from .. import services as svc
from ..auth import require_editor
from ..db import get_db
from ..models import CivicAnswer, CivicIssue, CivicUpdate, Town
from ..ratelimit import limit
from ..security import key_hash, new_key, seal, unseal
from ..storage import MAX_UPLOAD_BYTES, get_storage, process_upload
from ..towns import public_town_id, town_ref
from .autofill import DEVICE, _net, _voter
from .community2 import _drop_photo, _photo

router = APIRouter(prefix="/api", tags=["local issues"])
editor = Depends(require_editor)

Kind = Literal["streetlight", "garbage", "road", "drain", "water", "footpath", "tree", "other"]
FIXED_NEEDED = 3   # the last three neighbours all say "fixed", from at least two connections
STILL_NEEDED = 2   # after it was marked fixed, this many neighbours still seeing it is shown
FIXED_SHOWN = timedelta(days=30)
QUIET = timedelta(days=60)      # nobody has said anything for this long: the page says so
LISTED = timedelta(days=180)    # and after this long it leaves the list
MAX_ITEMS = 100
_LINK = re.compile(r"https?://|www\.", re.I)
_PHONE = re.compile(r"(?<!\d)(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)")

# Official places to complain. Links only: their phone numbers show on the Emergency page once an editor has called them.
_AP = {"key": "ap-pgrs", "url": "https://meekosam.ap.gov.in/", "name_en": "Andhra Pradesh public grievance portal (PGRS, Meekosam)",
       "name_te": "ఆంధ్రప్రదేశ్ ప్రజా ఫిర్యాదుల పోర్టల్ (PGRS, మీకోసం)", "name_kn": "ಆಂಧ್ರಪ್ರದೇಶ ಸಾರ್ವಜನಿಕ ದೂರು ಪೋರ್ಟಲ್ (PGRS, ಮೀಕೋಸಂ)"}
_GHMC = {"key": "ghmc", "url": "https://www.ghmc.gov.in/", "name_en": "Greater Hyderabad Municipal Corporation (GHMC)",
         "name_te": "గ్రేటర్ హైదరాబాద్ మున్సిపల్ కార్పొరేషన్ (GHMC)", "name_kn": "ಗ್ರೇಟರ್ ಹೈದರಾಬಾದ್ ಮುನ್ಸಿಪಲ್ ಕಾರ್ಪೊರೇಷನ್ (GHMC)"}
_GBA = {"key": "gba", "url": "https://gba.karnataka.gov.in/", "name_en": "Greater Bengaluru Authority (Sahaaya complaints)",
        "name_te": "గ్రేటర్ బెంగళూరు అథారిటీ (సహాయ ఫిర్యాదులు)", "name_kn": "ಗ್ರೇಟರ್ ಬೆಂಗಳೂರು ಪ್ರಾಧಿಕಾರ (ಸಹಾಯ ದೂರುಗಳು)"}
_BSWML = {"key": "bswml", "url": "https://bswml.karnataka.gov.in/174/register-complaint/en", "name_en": "Garbage: Bengaluru Solid Waste Management",
          "name_te": "చెత్త: బెంగళూరు ఘన వ్యర్థాల నిర్వహణ సంస్థ", "name_kn": "ಕಸ: ಬೆಂಗಳೂರು ಘನತ್ಯಾಜ್ಯ ನಿರ್ವಹಣೆ"}
_INDIA = {"key": "cpgrams", "url": "https://pgportal.gov.in/", "name_en": "Government of India grievance portal (CPGRAMS)",
          "name_te": "భారత ప్రభుత్వ ఫిర్యాదుల పోర్టల్ (CPGRAMS)", "name_kn": "ಭಾರತ ಸರ್ಕಾರದ ದೂರು ಪೋರ್ಟಲ್ (CPGRAMS)"}


def offices() -> list[dict]:
    own = {"bengaluru": [_GBA, _BSWML], "hyderabad": [_GHMC]}.get(locations.here().slug, [_AP])
    return [*own, _INDIA]


def _clean(text: str, least: int, what: str) -> str:
    """Links and phone numbers would be published with the report, so they aren't taken."""
    text = text.strip()
    if len(text) < least:
        raise HTTPException(422, f"{what}: please write a little more.")
    if _LINK.search(text):
        raise HTTPException(422, "Please leave out web links.")
    if _PHONE.search(text):
        raise HTTPException(422, "Please leave out phone numbers: this part is shown to everyone. There is a private box for yours.")
    return text


def _spot(lat: float | None, lon: float | None) -> tuple[float | None, float | None]:
    if lat is None or lon is None:
        return None, None
    if not (6 <= lat <= 38 and 68 <= lon <= 98):
        raise HTTPException(422, "That spot isn't in India.")
    return round(lat, 3), round(lon, 3)


def _say(i: CivicIssue, by: str, kind: str, now: datetime, **more) -> None:
    i.updates.append(CivicUpdate(by=by, kind=kind, at=now, location_id=i.location_id, **more))
    i.active_at = now


def _answers(db: Session, issues: list[CivicIssue]) -> dict[int, dict]:
    """What neighbours say. They never close an issue; the page shows it as their word."""
    fixed_at = {i.id: i.closed_at if i.status == "fixed" else None for i in issues}
    out = {i.id: {"same": 0, "fixed": 0, "fixed_at": None, "still_there": False} for i in issues}
    nets: dict[int, list[str]] = {i.id: [] for i in issues}
    still = dict.fromkeys(out, 0)
    if issues:
        for a in db.scalars(select(CivicAnswer).where(CivicAnswer.issue_id.in_(out)).order_by(CivicAnswer.at, CivicAnswer.id)):
            o, n = out[a.issue_id], nets[a.issue_id]
            o[a.answer] += 1
            if a.answer == "same":
                n.clear()
                o["fixed_at"] = None
                still[a.issue_id] += bool(fixed_at[a.issue_id] and a.at > fixed_at[a.issue_id])
                continue
            n.append(a.ip_hash)
            if o["fixed_at"] is None and len(n) >= FIXED_NEEDED and len(set(n)) >= 2:
                o["fixed_at"] = a.at
    for k, v in still.items():
        out[k]["still_there"] = v >= STILL_NEEDED
    return out


def _update_out(u: CivicUpdate) -> dict:
    return {"by": u.by, "kind": u.kind, "office": u.office, "body": u.body, "source": u.source, "source_url": u.source_url, "at": u.at}


def _out(i: CivicIssue, said: dict, now: datetime) -> dict:
    return {"id": i.id, "kind": i.kind, "place": i.place, "details": i.details, "lang": i.lang, "area": town_ref(i.town), "status": i.status,
            "spot": {"latitude": i.latitude, "longitude": i.longitude} if i.latitude is not None else None,
            "photo": _photo(i.photo_key, i.photo_variants, i.photo_width, i.photo_height),
            "published_at": i.published_at, "active_at": i.active_at, "fixed_at": i.closed_at if i.status == "fixed" else None,
            "quiet": i.status == "published" and i.active_at < now - QUIET,
            "neighbours": said, "updates": [_update_out(u) for u in i.updates]}


def _listed(now: datetime):
    return (((CivicIssue.status == "published") & (CivicIssue.active_at > now - LISTED))
            | ((CivicIssue.status == "fixed") & (CivicIssue.closed_at > now - FIXED_SHOWN)))


@router.get("/issues")
def list_issues(area: str | None = Query(default=None, max_length=80, pattern=r"^[a-z0-9-]+$"), kind: Kind | None = None,
                db: Session = Depends(get_db)):
    """Open issues, newest word first, then the ones fixed in the last 30 days. ``area`` keeps that area's and the whole town's."""
    now = svc.local_now()
    q = select(CivicIssue).where(_listed(now)).options(selectinload(CivicIssue.updates))
    if area:
        tid = db.scalar(select(Town.id).where(Town.slug == area, Town.status == "published"))
        if tid is None:
            raise HTTPException(404, "No such area in this town.")
        q = q.where((CivicIssue.town_id == tid) | CivicIssue.town_id.is_(None))
    if kind:
        q = q.where(CivicIssue.kind == kind)
    rows = list(db.scalars(q.order_by(case((CivicIssue.status == "published", 0), else_=1), CivicIssue.active_at.desc()).limit(MAX_ITEMS)))
    said = _answers(db, rows)
    return {"items": [_out(i, said[i.id], now) for i in rows], "offices": offices()}


@router.get("/issues/{iid}")
def one_issue(iid: int, db: Session = Depends(get_db)):
    i = db.scalar(select(CivicIssue).where(CivicIssue.id == iid, CivicIssue.status.in_(("published", "fixed"))))
    if not i:
        raise HTTPException(404, "This issue isn't on the site. It may have been withdrawn, or is being checked again.")
    return {**_out(i, _answers(db, [i])[i.id], svc.local_now()), "offices": offices()}


@router.post("/issues", status_code=201, dependencies=[Depends(limit("civic-report", 5, 3600))])
async def report_issue(
    kind: Kind = Form(...),
    place: str = Form(..., max_length=160),
    details: str = Form(..., max_length=1000),
    device: str = Form(..., min_length=8, max_length=64, pattern=DEVICE),
    area: str | None = Form(None, max_length=80),
    latitude: float | None = Form(None),
    longitude: float | None = Form(None),
    contact: str | None = Form(None, max_length=120),
    lang: Literal["en", "te", "kn"] = Form("en"),
    confirm: bool = Form(False),
    website: str | None = Form(None),
    photo: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    ref, key = "CIV-" + secrets.token_hex(4).upper(), new_key()
    if website:
        return {"reference": ref, "key": key}
    if not confirm:
        raise HTTPException(422, "Please confirm that you saw this yourself.")
    lat, lon = _spot(latitude, longitude)
    now = svc.local_now()
    i = CivicIssue(reference=ref, manage_hash=key_hash(key), reporter_hash=_voter(device), kind=kind, place=_clean(place, 3, "Where"),
                   details=_clean(details, 10, "Details"), lang=lang, town_id=public_town_id(db, area), latitude=lat, longitude=lon,
                   contact_sealed=seal(contact.strip()) if contact and contact.strip() else None, status="review", active_at=now)
    if photo is not None and photo.filename:
        try:
            img = process_upload(await photo.read(MAX_UPLOAD_BYTES + 1), get_storage())
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        i.photo_key, i.photo_variants, i.photo_width, i.photo_height = img.storage_key, img.variants, img.width, img.height
    db.add(i)
    db.commit()
    return {"reference": ref, "key": key}


class AnswerIn(BaseModel):
    device: str = Field(min_length=8, max_length=64, pattern=DEVICE)
    answer: Literal["same", "fixed"] | None  # None takes it back


@router.post("/issues/{iid}/answer", dependencies=[Depends(limit("civic-answer", 30, 3600))])
def answer_issue(iid: int, data: AnswerIn, request: Request, db: Session = Depends(get_db)):
    now = svc.local_now()
    i = db.scalar(select(CivicIssue).where(CivicIssue.id == iid, _listed(now)))
    if not i:
        raise HTTPException(404, "This issue is no longer listed.")
    voter = _voter(data.device)
    if voter == i.reporter_hash:
        raise HTTPException(409, "You reported this one. Use \"My reports\" to say it's fixed.")
    if data.answer is None:
        db.execute(delete(CivicAnswer).where(CivicAnswer.issue_id == iid, CivicAnswer.voter_hash == voter))
    else:
        add = insert(CivicAnswer).values(issue_id=iid, answer=data.answer, voter_hash=voter, ip_hash=_net(request), at=now, location_id=i.location_id)
        db.execute(add.on_conflict_do_update(constraint="uq_civic_answers_voter",
                                             set_={"answer": data.answer, "at": now, "ip_hash": add.excluded.ip_hash}))
        if i.status == "published":
            i.active_at = now
    db.commit()
    return _answers(db, [i])[iid]


# ---------- the sender's own report ----------

class MineIn(BaseModel):
    reference: str = Field(max_length=20)
    key: str = Field(min_length=10, max_length=100)


class CorrectIn(MineIn):
    kind: Kind
    place: str = Field(max_length=160)
    details: str = Field(max_length=1000)
    area: str | None = Field(default=None, max_length=80)
    remove_photo: bool = False
    remove_spot: bool = False


class ComplaintIn(MineIn):
    office: str = Field(max_length=20)
    number: str | None = Field(default=None, max_length=60)


class StateIn(MineIn):
    fixed: bool


def _mine(data: MineIn, db: Session) -> CivicIssue:
    i = db.scalar(select(CivicIssue).where(CivicIssue.reference == data.reference.strip().upper()).with_for_update(of=CivicIssue))
    if not i or not secrets.compare_digest(i.manage_hash, key_hash(data.key.strip())):
        raise HTTPException(404, "No report matches that reference and code.")
    return i


def _mine_out(i: CivicIssue, db: Session) -> dict:
    return {**_out(i, _answers(db, [i])[i.id], svc.local_now()), "reference": i.reference, "editor_note": i.editor_note, "sent_at": i.created_at,
            "complaint_number": unseal(i.complaint_sealed) if i.complaint_sealed else None, "has_contact": bool(i.contact_sealed), "offices": offices()}


def _forget_photo(i: CivicIssue) -> tuple:
    """Take the photo off the row; the files go once the change is saved."""
    old = (i.photo_key, i.photo_variants)
    i.photo_key = i.photo_variants = i.photo_width = i.photo_height = None
    return old


mine_limit = [Depends(limit("civic-mine", 60, 3600))]


@router.post("/issues/mine", dependencies=mine_limit)
def my_issue(data: MineIn, db: Session = Depends(get_db)):
    return _mine_out(_mine(data, db), db)


@router.post("/issues/mine/correct", dependencies=mine_limit)
def correct_issue(data: CorrectIn, db: Session = Depends(get_db)):
    """New words are checked again before they show, so the issue leaves the site until then."""
    i = _mine(data, db)
    if i.status == "fixed":
        raise HTTPException(409, "This one is marked fixed. Say it's still broken first.")
    place, details = _clean(data.place, 3, "Where"), _clean(data.details, 10, "Details")
    if data.kind != i.kind or place != i.place:  # neighbours answered about something else
        db.execute(delete(CivicAnswer).where(CivicAnswer.issue_id == i.id))
    i.kind, i.place, i.details, i.town_id = data.kind, place, details, public_town_id(db, data.area)
    if data.remove_spot:
        i.latitude = i.longitude = None
    old = _forget_photo(i) if data.remove_photo else (None, None)
    i.status, i.closed_at, i.editor_note, i.rev = "review", None, None, i.rev + 1
    i.active_at = svc.local_now()
    db.commit()
    _drop_photo(*old)
    return _mine_out(i, db)


@router.post("/issues/mine/complaint", dependencies=mine_limit)
def my_complaint(data: ComplaintIn, db: Session = Depends(get_db)):
    """The sender also complained officially. Which office shows on the page; the number stays between them and the editors."""
    if data.office not in {o["key"] for o in offices()}:
        raise HTTPException(422, "Choose one of the official places listed.")
    i = _mine(data, db)
    number = (data.number or "").strip()
    if number:
        i.complaint_sealed = seal(number)
    if not any(u.kind == "complaint" and u.office == data.office for u in i.updates):
        _say(i, "resident", "complaint", svc.local_now(), office=data.office)
    db.commit()
    return _mine_out(i, db)


@router.post("/issues/mine/state", dependencies=mine_limit)
def my_state(data: StateIn, db: Session = Depends(get_db)):
    i = _mine(data, db)
    if i.status not in ("published", "fixed"):
        raise HTTPException(409, "An editor hasn't published this one yet. You can withdraw it instead.")
    if (i.status == "fixed") != data.fixed:
        _set_fixed(i, data.fixed, "resident", svc.local_now())
        db.commit()
    return _mine_out(i, db)


def _set_fixed(i: CivicIssue, fixed: bool, by: str, now: datetime, **more) -> None:
    i.status, i.closed_at = ("fixed", now) if fixed else ("published", None)
    if fixed:
        i.contact_sealed = None
    _say(i, by, "fixed" if fixed else "reopened", now, **more)


@router.post("/issues/mine/withdraw", status_code=204, dependencies=mine_limit)
def withdraw_issue(data: MineIn, db: Session = Depends(get_db)):
    """Gone for good: the report, its photo, history and answers."""
    _remove(_mine(data, db), db)


def _remove(i: CivicIssue, db: Session) -> None:
    photo = (i.photo_key, i.photo_variants)
    db.delete(i)
    db.commit()
    _drop_photo(*photo)


# ---------- editors ----------

class PublishIn(BaseModel):
    rev: int
    remove_photo: bool = False
    remove_spot: bool = False


class ReturnIn(BaseModel):
    note: str = Field(min_length=5, max_length=300)


class SayIn(BaseModel):
    by: Literal["editor", "office"]
    body: str = Field(min_length=5, max_length=600)
    source: str | None = Field(default=None, max_length=200)
    source_url: str | None = Field(default=None, max_length=400, pattern=r"^https?://\S+$")
    fixed: bool | None = None  # also mark it fixed (True) or open again (False)


def _any(iid: int, db: Session) -> CivicIssue:
    i = db.scalar(select(CivicIssue).where(CivicIssue.id == iid).with_for_update(of=CivicIssue))
    if not i:
        raise HTTPException(404, "This report is gone. The sender may have withdrawn it.")
    return i


def waiting(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(CivicIssue).where(CivicIssue.status == "review")) or 0


@router.get("/admin/issues", dependencies=[editor])
def admin_issues(db: Session = Depends(get_db)):
    order = case((CivicIssue.status == "review", 0), (CivicIssue.status == "published", 1), else_=2)
    rows = list(db.scalars(select(CivicIssue).options(selectinload(CivicIssue.updates)).order_by(order, CivicIssue.active_at.desc()).limit(300)))
    said, now = _answers(db, rows), svc.local_now()
    return {"offices": offices(), "items": [
        {**_out(i, said[i.id], now), "reference": i.reference, "rev": i.rev, "sent_at": i.created_at, "editor_note": i.editor_note,
         "contact": unseal(i.contact_sealed) if i.contact_sealed else None,
         "complaint_number": unseal(i.complaint_sealed) if i.complaint_sealed else None} for i in rows]}


@router.post("/admin/issues/{iid}/publish", status_code=204, dependencies=[editor])
def publish_issue(iid: int, data: PublishIn, db: Session = Depends(get_db)):
    i = _any(iid, db)
    if i.rev != data.rev:
        raise HTTPException(409, "The sender changed this report since you opened it. Read it again first.")
    if i.status != "review":
        raise HTTPException(409, "This report isn't waiting for a check.")
    now = svc.local_now()
    old = _forget_photo(i) if data.remove_photo else (None, None)
    if data.remove_spot:
        i.latitude = i.longitude = None
    again = i.published_at is not None
    i.status, i.editor_note, i.closed_at, i.published_at = "published", None, None, i.published_at or now
    _say(i, "resident" if again else "editor", "corrected" if again else "published", now)
    db.commit()
    _drop_photo(*old)


@router.post("/admin/issues/{iid}/return", status_code=204, dependencies=[editor])
def return_issue(iid: int, data: ReturnIn, db: Session = Depends(get_db)):
    """Send it back with a reason only the sender sees. They can correct it and send it again."""
    i = _any(iid, db)
    i.status, i.editor_note, i.closed_at = "returned", data.note.strip(), svc.local_now()
    db.commit()


@router.post("/admin/issues/{iid}/say", status_code=204, dependencies=[editor])
def say_issue(iid: int, data: SayIn, db: Session = Depends(get_db)):
    i = _any(iid, db)
    if i.status not in ("published", "fixed"):
        raise HTTPException(409, "Publish the report first.")
    source = (data.source or "").strip() or None
    if data.by == "office" and not source:
        raise HTTPException(422, "Say where the office said this: a letter, its website, or who told you and when.")
    more = {"body": data.body.strip(), "source": source, "source_url": data.source_url}
    now = svc.local_now()
    if data.fixed is not None and data.fixed != (i.status == "fixed"):
        _set_fixed(i, data.fixed, data.by, now, **more)
    else:
        _say(i, data.by, "note", now, **more)
    db.commit()


@router.delete("/admin/issues/{iid}", status_code=204, dependencies=[editor])
def delete_issue(iid: int, db: Session = Depends(get_db)):
    _remove(_any(iid, db), db)
