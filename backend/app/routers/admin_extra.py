"""Admin endpoints for Phase 1 (users, activity log, statistics) and Phase 2 content."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from .. import area_updates, locations, towns
from .. import schemas_extra as x
from .. import services as svc
from ..audit import UndoError, undo
from ..auth import hash_password, issue_token, require_admin, require_editor, revoke_tokens, verify_password
from ..ratelimit import limit
from ..security import check_password
from ..db import get_db
from .. import hours as hrs
from .. import totp
from ..models import AdminUser, Answer, AuditLog, Doctor, EssentialNumber, Event, Job, Notice, PageStat, Place, PromoStat, SearchStat, Town, VisitStat
from .community import doctor_out, expand_events

router = APIRouter(prefix="/api/admin", tags=["admin"])
editor = Depends(require_editor)
own = Depends(limit("own-account", 10, 900))  # someone at an unlocked computer can't try passwords and codes for ever
admin = Depends(require_admin)


def _status(obj, value: str):
    if value not in ("draft", "published", "archived"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown status.")
    obj.status = value


def _get(db: Session, cls, id_: int, what: str):
    obj = db.get(cls, id_)
    if not obj:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{what} not found.")
    return obj


# ---------- users (admin only) ----------

@router.get("/me", response_model=x.UserOut)
def me(user: AdminUser = editor):
    return x.UserOut.of(user)


@router.get("/client-ip", dependencies=[admin])
def seen_address(request: Request):
    """What the site sees as your address, so an admin can check after going live that rate limits and
    votes see each visitor's real address (compare with "what is my IP" in a search engine)."""
    from ..config import get_settings
    from ..ratelimit import client_ip
    s = get_settings()
    return {"seen": client_ip(request), "trust_proxy_headers": s.trust_proxy_headers, "client_ip_header": s.client_ip_header,
            "header_present": bool(s.client_ip_header and request.headers.get(s.client_ip_header)),
            "forwarded_hops": len([h for h in (request.headers.get("x-forwarded-for") or "").split(",") if h.strip()])}


@router.get("/users", response_model=list[x.UserOut], dependencies=[admin])
def list_users(db: Session = Depends(get_db)):
    return [x.UserOut.of(u) for u in db.scalars(select(AdminUser).where(AdminUser.closed_on.is_(None)).order_by(AdminUser.name)).all()]


@router.post("/users", response_model=x.UserOut, status_code=201, dependencies=[admin])
def create_user(data: x.UserIn, db: Session = Depends(get_db)):
    _strong(data.password, data.email)
    u = AdminUser(email=data.email.strip().lower(), name=data.name, role=data.role,
                  password_hash=hash_password(data.password), town_id=_user_town(db, data.role, data.town_slug),
                  location_id=_user_location(data.role))
    db.add(u)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "That email already has an account.") from exc
    return x.UserOut.of(u)


@router.patch("/users/{user_id}", response_model=x.UserOut)
def update_user(user_id: int, data: x.UserPatch, me_: AdminUser = admin, db: Session = Depends(get_db)):
    u = _open_account(db, user_id)
    if u.id == me_.id and (data.is_active is False or data.role == "editor"):
        raise HTTPException(status.HTTP_409_CONFLICT, "You can't remove your own admin access.")
    if data.role and data.role != u.role:
        u.role = data.role
        u.location_id = _user_location(u.role)
        revoke_tokens(u)
    if data.role or data.town_slug is not None:
        u.town_id = _user_town(db, u.role, data.town_slug if data.town_slug is not None else (u.town.slug if u.town else None))
    if data.is_active is not None:
        u.is_active = data.is_active
        if not data.is_active:
            revoke_tokens(u)
    if data.password:
        _strong(data.password, u.email)
        u.password_hash = hash_password(data.password)
        u.failed_logins, u.locked_until = 0, None
        revoke_tokens(u)
    db.commit()
    return x.UserOut.of(u)


def _open_account(db: Session, user_id: int) -> AdminUser:
    u = _get(db, AdminUser, user_id, "User")
    if u.closed_on:
        raise HTTPException(status.HTTP_409_CONFLICT, "This account was closed for good. Add the person again instead.")
    return u


@router.post("/users/{user_id}/close", status_code=204)
def close_user(user_id: int, me_: AdminUser = admin, db: Session = Depends(get_db)):
    """Closes an account for good: the name, email, password and two-step codes are deleted and the person is signed out.
    The row stays as "Former editor 12", so the activity log and the payment records still add up."""
    u = _open_account(db, user_id)
    if u.id == me_.id:
        raise HTTPException(status.HTTP_409_CONFLICT, "You can't close your own account. Ask another admin.")
    # Their answers in Ask the town carry their name.
    db.execute(update(Answer.__table__).where(Answer.__table__.c.by_editor.is_(True), Answer.__table__.c.name == u.name).values(name="Mana Ooru"))
    u.name, u.email, u.password_hash = f"Former editor {u.id}", f"former-{u.id}@closed.invalid", "closed"
    u.is_active, u.closed_on, u.town_id = False, svc.local_today(), None
    u.totp_secret = u.totp_pending = u.totp_last_step = u.locked_until = None
    u.recovery_codes, u.failed_logins = [], 0
    revoke_tokens(u)
    db.commit()


def _user_location(role: str) -> int | None:
    """Admins work on every town; editors and town editors only on the town they were added in."""
    return None if role == "admin" else locations.here().id


def _user_town(db: Session, role: str, slug: str | None) -> int | None:
    """Town editors must have a town; other roles have none."""
    if role != towns.TOWN_ROLE:
        return None
    if not slug:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose the town this editor looks after.")
    t = db.scalar(select(Town).where(Town.slug == slug))
    if not t:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown town.")
    return t.id


def _strong(password: str, email: str | None) -> None:
    problem = check_password(password, email)
    if problem:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, problem)


class _NewPassword(BaseModel):
    current: str = Field(max_length=200)
    new: str = Field(max_length=200)


@router.post("/me/password", dependencies=[own])
def change_my_password(data: _NewPassword, user: AdminUser = editor, db: Session = Depends(get_db)):
    """Change your own password. Signs you out everywhere else; this device gets a fresh token."""
    if not verify_password(data.current, user.password_hash):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your current password is incorrect.")
    _strong(data.new, user.email)
    user.password_hash = hash_password(data.new)
    revoke_tokens(user)
    db.commit()
    return {"token": issue_token(user)}


# ---------- two-step sign-in ----------

class _Code(BaseModel):
    code: str = Field(min_length=6, max_length=20)


class _Password(BaseModel):
    password: str = Field(max_length=200)


@router.get("/two-step")
def two_step_status(user: AdminUser = editor):
    return {"enabled": user.totp_secret is not None, "recovery_left": len(user.recovery_codes or [])}


@router.post("/two-step/setup")
def two_step_setup(user: AdminUser = editor, db: Session = Depends(get_db)):
    """Start setup: a new secret to scan. Nothing changes until a code from it is confirmed."""
    if user.totp_secret:
        raise HTTPException(status.HTTP_409_CONFLICT, "Two-step sign-in is already on.")
    user.totp_pending = totp.new_secret()
    db.commit()
    uri = totp.provisioning_uri(user.totp_pending, user.email)
    return {"secret": user.totp_pending, "uri": uri, "qr": totp.qr_data_uri(uri)}


@router.post("/two-step/enable", dependencies=[own])
def two_step_enable(data: _Code, user: AdminUser = editor, db: Session = Depends(get_db)):
    if not user.totp_pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "Start the setup first.")
    step = totp.verify(user.totp_pending, data.code)
    if step is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "That code didn't match. Check the time on your phone and try the newest code.")
    codes, hashes = totp.new_recovery_codes()
    user.totp_secret, user.totp_pending, user.totp_last_step, user.recovery_codes = user.totp_pending, None, step, hashes
    db.commit()
    return {"enabled": True, "recovery_codes": codes}


@router.post("/two-step/recovery-codes", dependencies=[own])
def two_step_new_codes(data: _Code, user: AdminUser = editor, db: Session = Depends(get_db)):
    if not user.totp_secret:
        raise HTTPException(status.HTTP_409_CONFLICT, "Two-step sign-in is off.")
    step = totp.verify(user.totp_secret, data.code, user.totp_last_step)
    if step is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "That code didn't match.")
    codes, hashes = totp.new_recovery_codes()
    user.totp_last_step, user.recovery_codes = step, hashes
    db.commit()
    return {"recovery_codes": codes}


@router.post("/two-step/disable", dependencies=[own])
def two_step_disable(data: _Password, user: AdminUser = editor, db: Session = Depends(get_db)):
    if not verify_password(data.password, user.password_hash):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Password is incorrect.")
    user.totp_secret = user.totp_pending = user.totp_last_step = None
    user.recovery_codes = []
    revoke_tokens(user)
    db.commit()
    return {"enabled": False, "token": issue_token(user)}


@router.post("/users/{user_id}/reset-two-step", response_model=x.UserOut, dependencies=[admin])
def reset_two_step(user_id: int, db: Session = Depends(get_db)):
    """For an editor who lost their phone and recovery codes. Check who is asking first."""
    u = _open_account(db, user_id)
    u.totp_secret = u.totp_pending = u.totp_last_step = None
    u.recovery_codes = []
    revoke_tokens(u)
    db.commit()
    return x.UserOut.of(u)


# ---------- activity log & undo ----------

@router.get("/activity", response_model=list[x.ActivityOut])
def activity(entity: str | None = None, user_id: int | None = None, limit: int = 100, user: AdminUser = editor, db: Session = Depends(get_db)):
    q = select(AuditLog).options(selectinload(AuditLog.user)).order_by(AuditLog.id.desc()).limit(min(limit, 500))
    if entity:
        q = q.where(AuditLog.entity == entity)
    if user_id:  # everything one account did, for when it was stolen (docs/INCIDENTS.md)
        q = q.where(AuditLog.user_id == user_id)
    if user.role != "admin":
        q = q.where(AuditLog.location_id == locations.here().id)
    return [x.ActivityOut(id=a.id, at=a.at, user_name=a.user.name if a.user else None, action=a.action, entity=a.entity,
                          entity_id=a.entity_id, label=a.label, before=a.before, after=a.after, undone_at=a.undone_at)
            for a in db.scalars(q).all()]


@router.post("/activity/{entry_id}/undo", dependencies=[admin])
def undo_change(entry_id: int, db: Session = Depends(get_db)):
    entry = _get(db, AuditLog, entry_id, "Change")
    if entry.undone_at:
        raise HTTPException(status.HTTP_409_CONFLICT, "This change was already undone.")
    try:
        undo(db, entry)
        entry.undone_at = svc.local_now()
        db.commit()
    except UndoError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Undo would conflict with other data.") from exc
    return {"undone": entry_id}


# ---------- statistics ----------

def _day_summary(db: Session, day) -> x.DaySummary:
    """One day's visitors, page views and shares (taps on "Follow" links are not shares)."""
    from .growth import SHARE_CARDS

    not_shares = (SHARE_CARDS["channel"], SHARE_CARDS["instagram"])
    visitors = db.scalar(select(func.coalesce(func.sum(VisitStat.visitors), 0)).where(VisitStat.day == day)) or 0
    views = db.scalar(select(func.coalesce(func.sum(PageStat.views), 0)).where(PageStat.day == day)) or 0
    shared = db.scalar(select(func.coalesce(func.sum(PromoStat.clicks), 0)).where(
        PromoStat.kind == "share", PromoStat.day == day, PromoStat.target_id.not_in(not_shares))) or 0
    return x.DaySummary(day=day, visitors=int(visitors), views=int(views), shares=int(shared))


@router.get("/stats", response_model=x.StatsOut, dependencies=[editor])
def stats(days: int = 30, db: Session = Depends(get_db)):
    days = max(1, min(days, 365))
    since = svc.local_today() - timedelta(days=days - 1)
    daily = db.execute(select(PageStat.day, func.sum(PageStat.views)).where(PageStat.day >= since)
                       .group_by(PageStat.day).order_by(PageStat.day)).all()
    pages = db.execute(select(PageStat.path, func.sum(PageStat.views).label("v")).where(PageStat.day >= since)
                       .group_by(PageStat.path).order_by(func.sum(PageStat.views).desc()).limit(25)).all()
    searches = db.execute(select(SearchStat.query, func.sum(SearchStat.searches), func.max(SearchStat.results))
                          .where(SearchStat.day >= since).group_by(SearchStat.query).having(func.sum(SearchStat.searches) > 0)
                          .order_by(func.sum(SearchStat.searches).desc()).limit(200)).all()
    rows = [x.SearchRow(query=q, searches=n, results=r) for q, n, r in searches]
    return x.StatsOut(
        recent=[_day_summary(db, svc.local_today() - timedelta(days=n)) for n in (0, 1)],
        days=days, total_views=sum(v for _, v in daily),
        daily=[x.DayRow(day=d, views=v) for d, v in daily],
        top_pages=[x.CountRow(key=p, count=v) for p, v in pages],
        top_searches=rows[:25],
        no_result_searches=[r for r in rows if r.results == 0][:25],
    )


@router.get("/usage", dependencies=[editor])
def usage_report(days: int = 60, db: Session = Depends(get_db)):
    """Which sections carry this town's visits, and which are quiet (see app/usage.py)."""
    from .. import usage
    return usage.report(db, max(7, min(days, 365)))


@router.get("/demand", dependencies=[editor])
def demand_report(db: Session = Depends(get_db)):
    """What people look for and don't find, and how visits change from week to week (see app/demand.py)."""
    from .. import demand
    return demand.report(db)


@router.get("/taps", dependencies=[editor])
def taps_report(days: int = 30, db: Session = Depends(get_db)):
    """How often our links to the family trips and the festival page are tapped (see app/taps.py)."""
    from .. import taps
    return taps.report(db, max(1, min(days, 365)))


@router.get("/come-back", dependencies=[editor])
def come_back_report(db: Session = Depends(get_db)):
    """Do more people come back since "This week" and Sunday's message began (see app/come_back.py)?"""
    from .. import come_back
    return come_back.report(db)


# ---------- essential numbers ----------

def _num_admin(n): return x.NumberAdminOut.model_validate(n)


@router.get("/essential-numbers", response_model=list[x.NumberAdminOut], dependencies=[editor])
def admin_numbers(db: Session = Depends(get_db)):
    return [_num_admin(n) for n in db.scalars(select(EssentialNumber).order_by(EssentialNumber.sort_order, EssentialNumber.id)).all()]


@router.post("/essential-numbers", response_model=x.NumberAdminOut, status_code=201, dependencies=[editor])
def create_number(data: x.NumberIn, db: Session = Depends(get_db)):
    n = EssentialNumber(**data.model_dump(), status="draft")
    db.add(n)
    db.commit()
    return _num_admin(n)


@router.put("/essential-numbers/{nid}", response_model=x.NumberAdminOut, dependencies=[editor])
def update_number(nid: int, data: x.NumberIn, db: Session = Depends(get_db)):
    n = _get(db, EssentialNumber, nid, "Number")
    for k, v in data.model_dump().items():
        setattr(n, k, v)
    db.commit()
    return _num_admin(n)


NUMBER_DAYS = 90


@router.post("/essential-numbers/{nid}/checked", response_model=x.NumberAdminOut, dependencies=[editor])
def number_checked(nid: int, db: Session = Depends(get_db)):
    """The editor called the number today and it answered (local and state helplines only)."""
    n = _get(db, EssentialNumber, nid, "Number")
    if n.is_emergency or n.scope == "national":
        raise HTTPException(422, "Emergency and national numbers aren't test-called.")
    n.checked_on = svc.local_today()
    db.commit()
    return _num_admin(n)


@router.post("/essential-numbers/{nid}/status/{value}", response_model=x.NumberAdminOut, dependencies=[editor])
def number_status(nid: int, value: str, db: Session = Depends(get_db)):
    n = _get(db, EssentialNumber, nid, "Number")
    _status(n, value)
    db.commit()
    return _num_admin(n)


# ---------- notices ----------

def _notice_admin(n: Notice) -> x.NoticeAdminOut:
    out = x.NoticeAdminOut.model_validate(n)
    out.town_slug = n.town.slug if n.town else None
    return out


@router.get("/notices", response_model=list[x.NoticeAdminOut])
def admin_notices(user: AdminUser = editor, db: Session = Depends(get_db)):
    q = towns.scope(select(Notice), Notice, user)
    rows = list(db.scalars(q.order_by(Notice.starts_at.desc()).limit(200)).all())
    said = area_updates.outages(db, rows, area_updates.city_areas(db))
    out = [_notice_admin(n) for n in rows]
    for n in out:
        if (o := said.get(n.id)) and (o.out or o.back or o.back_at):
            n.outage = {"out": o.out, "back": o.back, "back_at": o.back_at}
    return out


def _check_range(start, end):
    if end is not None and end <= start:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "The end must be after the start.")


@router.post("/notices", response_model=x.NoticeAdminOut, status_code=201)
def create_notice(data: x.NoticeIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    _check_range(data.starts_at, data.ends_at)
    n = Notice(**data.model_dump(exclude={"town_slug"}), town_id=towns.town_id_for(db, user, data.town_slug), status="draft")
    db.add(n)
    db.commit()
    return _notice_admin(n)


@router.put("/notices/{nid}", response_model=x.NoticeAdminOut)
def update_notice(nid: int, data: x.NoticeIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    _check_range(data.starts_at, data.ends_at)
    n = _get(db, Notice, nid, "Notice")
    towns.check(user, n)
    for k, v in data.model_dump(exclude={"town_slug"}).items():
        setattr(n, k, v)
    n.town_id = towns.town_id_for(db, user, data.town_slug)
    db.commit()
    return _notice_admin(n)


@router.post("/notices/{nid}/status/{value}", response_model=x.NoticeAdminOut)
def notice_status(nid: int, value: str, background: BackgroundTasks, user: AdminUser = editor, db: Session = Depends(get_db)):
    n = _get(db, Notice, nid, "Notice")
    towns.check(user, n)
    was = n.status
    _status(n, value)
    db.commit()
    if value == "published" and was == "draft":
        from .push import notify_notice
        notify_notice(db, background, n)
    return _notice_admin(n)


# ---------- events ----------

def _event_admin(e: Event) -> x.EventAdminOut:
    return x.EventAdminOut(id=e.id, kind=e.kind, title_en=e.title_en, title_te=e.title_te, venue=e.venue,
                           starts_at=e.starts_at, ends_at=e.ends_at, weekly_weekday=e.weekly_weekday, status=e.status,
                           all_day=e.all_day, description_en=e.description_en, description_te=e.description_te, source=e.source,
                           town_slug=e.town.slug if e.town else None)


def _apply_event(db: Session, e: Event, data: x.EventIn, user: AdminUser):
    _check_range(data.starts_at, data.ends_at)
    for k, v in data.model_dump(exclude={"place_slug", "town_slug"}).items():
        setattr(e, k, v)
    e.town_id = towns.town_id_for(db, user, data.town_slug)
    e.place = None
    if data.place_slug:
        e.place = db.scalar(select(Place).where(Place.slug == data.place_slug))
        if e.place is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "No listing with that slug.")


@router.get("/events", response_model=list[x.EventAdminOut])
def admin_events(user: AdminUser = editor, db: Session = Depends(get_db)):
    q = towns.scope(select(Event), Event, user)
    return [_event_admin(e) for e in db.scalars(q.order_by(Event.starts_at.desc()).limit(300)).all()]


@router.post("/events", response_model=x.EventAdminOut, status_code=201)
def create_event(data: x.EventIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    e = Event(status="draft")
    _apply_event(db, e, data, user)
    db.add(e)
    db.commit()
    return _event_admin(e)


@router.put("/events/{eid}", response_model=x.EventAdminOut)
def update_event(eid: int, data: x.EventIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    e = _get(db, Event, eid, "Event")
    towns.check(user, e)
    _apply_event(db, e, data, user)
    db.commit()
    return _event_admin(e)


@router.post("/events/{eid}/status/{value}", response_model=x.EventAdminOut)
def event_status(eid: int, value: str, user: AdminUser = editor, db: Session = Depends(get_db)):
    e = _get(db, Event, eid, "Event")
    towns.check(user, e)
    _status(e, value)
    db.commit()
    return _event_admin(e)


# ---------- jobs ----------

@router.get("/jobs", response_model=list[x.JobAdminOut], dependencies=[editor])
def admin_jobs(db: Session = Depends(get_db)):
    return [x.JobAdminOut.model_validate(j) for j in db.scalars(select(Job).order_by(Job.created_at.desc()).limit(300)).all()]


@router.post("/jobs/{jid}/status/{value}", response_model=x.JobAdminOut, dependencies=[editor])
def job_status(jid: int, value: str, db: Session = Depends(get_db)):
    j = _get(db, Job, jid, "Job")
    _status(j, value)
    if value == "published" and j.published_at is None:
        j.published_at = svc.local_now()
    db.commit()
    return x.JobAdminOut.model_validate(j)


@router.delete("/jobs/{jid}", status_code=204, dependencies=[editor])
def delete_job(jid: int, db: Session = Depends(get_db)):
    db.delete(_get(db, Job, jid, "Job"))
    db.commit()
    return Response(status_code=204)


# ---------- doctors ----------

def _doctor_admin(d: Doctor) -> x.DoctorAdminOut:
    return x.DoctorAdminOut(**doctor_out(d).model_dump(), status=d.status, has_token_link=bool(d.token_hash))


def _apply_doctor(db: Session, d: Doctor, data: x.DoctorIn):
    try:
        rules = hrs.parse_spec(data.opd_hours_spec)
    except hrs.HoursError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"OPD timings: {exc}") from exc
    for k, v in data.model_dump(exclude={"place_slug", "opd_hours_spec"}).items():
        setattr(d, k, v)
    d.opd_hours = rules
    d.place = None
    if data.place_slug:
        d.place = db.scalar(select(Place).where(Place.slug == data.place_slug))
        if d.place is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "No listing with that slug.")


@router.get("/doctors", response_model=list[x.DoctorAdminOut], dependencies=[editor])
def admin_doctors(db: Session = Depends(get_db)):
    return [_doctor_admin(d) for d in db.scalars(select(Doctor).order_by(Doctor.name)).all()]


@router.post("/doctors", response_model=x.DoctorAdminOut, status_code=201, dependencies=[editor])
def create_doctor(data: x.DoctorIn, db: Session = Depends(get_db)):
    d = Doctor(status="draft")
    _apply_doctor(db, d, data)
    db.add(d)
    db.commit()
    return _doctor_admin(d)


@router.put("/doctors/{did}", response_model=x.DoctorAdminOut, dependencies=[editor])
def update_doctor(did: int, data: x.DoctorIn, db: Session = Depends(get_db)):
    d = _get(db, Doctor, did, "Doctor")
    _apply_doctor(db, d, data)
    db.commit()
    return _doctor_admin(d)


@router.post("/doctors/{did}/status/{value}", response_model=x.DoctorAdminOut, dependencies=[editor])
def doctor_status(did: int, value: str, db: Session = Depends(get_db)):
    d = _get(db, Doctor, did, "Doctor")
    _status(d, value)
    db.commit()
    return _doctor_admin(d)


@router.post("/doctors/{did}/verify", response_model=x.DoctorAdminOut, dependencies=[editor])
def verify_doctor(did: int, db: Session = Depends(get_db)):
    d = _get(db, Doctor, did, "Doctor")
    d.verified_at = svc.local_today()
    db.commit()
    return _doctor_admin(d)


# ---------- re-check list ----------

@router.get("/recheck", response_model=list[x.RecheckItem], dependencies=[editor])
def recheck(days: int = 180, db: Session = Depends(get_db)):
    """Published listings, doctors and timings not checked for `days` days (or never), oldest first."""
    today = svc.local_today()
    cutoff = today - timedelta(days=days)
    items: list[x.RecheckItem] = []

    def since(d):
        return (today - d).days if d else None

    places = db.scalars(svc.public_places_query()).all()
    for p in places:
        if p.is_fictional:
            continue
        if p.verified_at is None or p.verified_at < cutoff:
            items.append(x.RecheckItem(kind="listing", id=p.id, slug=p.slug, name=p.name_en, path=svc.place_path(p),
                                       last_checked=p.verified_at, days_since=since(p.verified_at)))
        checked = (p.travel or {}).get("timings_checked")
        if p.opening_hours and checked:
            cd = date.fromisoformat(checked)
            if cd < cutoff:
                items.append(x.RecheckItem(kind="timings", id=p.id, slug=p.slug, name=p.name_en, path=svc.place_path(p),
                                           last_checked=cd, days_since=since(cd)))
    for d in db.scalars(select(Doctor).where(Doctor.status == "published", Doctor.is_fictional.is_(False))).all():
        if d.verified_at is None or d.verified_at < cutoff:
            items.append(x.RecheckItem(kind="doctor", id=d.id, slug=None, name=d.name, path="/doctors",
                                       last_checked=d.verified_at, days_since=since(d.verified_at)))
    # Local and state helplines matter most when they're wrong, so they're due every NUMBER_DAYS. Emergency
    # lines (100, 108…) and national numbers are never test-called: that would tie up the line.
    num_cutoff = today - timedelta(days=min(days, NUMBER_DAYS))
    for n in db.scalars(select(EssentialNumber).where(EssentialNumber.status == "published", EssentialNumber.is_emergency.is_(False),
                                                      EssentialNumber.scope != "national")).all():
        if n.checked_on is None or n.checked_on < num_cutoff:
            items.append(x.RecheckItem(kind="number", id=n.id, slug=None, name=f"{n.label_en} ({n.number})", path="/emergency",
                                       last_checked=n.checked_on, days_since=since(n.checked_on)))
    return sorted(items, key=lambda i: (i.last_checked is not None, i.last_checked or today))
