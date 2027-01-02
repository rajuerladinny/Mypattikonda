"""Editor-only routes: sign in, directory editing, publishing, photos, slides, the
submissions inbox and pilot payment confirmation."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from .. import schemas as s
from .. import locations, textkit, towns
from .. import services as svc
from ..auth import check_shared, hash_password, issue_token, require_admin, require_editor, require_every_town, shared_admin, verify_password
from ..ratelimit import limit, stranger_failed, stranger_locked_for
from ..db import get_db
from ..hours import HoursError, parse_spec
from .. import mandi
from .. import news as news_svc
from ..models import AdminUser, TripPlan, Article, BusRoute, Category, HistoryEntry, MarketPrice, NewsFeed, NewsItem, Photo, Place, Screening, Slide, Submission, Town
from ..storage import process_photo

router = APIRouter(prefix="/api/admin", tags=["admin"])
editor = Depends(require_editor)
shared = Depends(shared_admin)


LOCK_AFTER, LOCK_MINUTES = 5, 15
_DUMMY_HASH = hash_password("timing-equaliser")


@router.post("/logout-everywhere", status_code=204)
def logout_everywhere(user: AdminUser = editor, db: Session = Depends(get_db)):
    """Signs this editor out on every phone and computer."""
    from ..auth import revoke_tokens
    revoke_tokens(user)
    db.commit()


def _locked(mins: int) -> HTTPException:
    return HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                         f"Too many wrong tries. This account is locked for {mins} more minutes.")


def _check_lock(user: AdminUser) -> None:
    left = (user.locked_until - datetime.now(timezone.utc)).total_seconds() if user.locked_until else 0
    if left > 0:
        raise _locked(int(left // 60) + 1)


def _count_failure(db: Session, user: AdminUser) -> None:
    """A wrong password or sign-in code, from any address. The fifth locks the account for a while."""
    user.failed_logins = (user.failed_logins or 0) + 1
    if user.failed_logins >= LOCK_AFTER:
        user.locked_until, user.failed_logins = datetime.now(timezone.utc) + timedelta(minutes=LOCK_MINUTES), 0
    db.commit()


@router.post("/login", response_model=s.TokenOut, dependencies=[Depends(limit("login", 10, 900))])
def login(data: s.LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(AdminUser).where(func.lower(AdminUser.email) == data.email.strip().lower()))
    if not user or not user.is_active:  # answers exactly as a real account would, in the same time
        email = data.email.strip().lower()
        if mins := stranger_locked_for(email):
            raise _locked(mins)
        verify_password(data.password, _DUMMY_HASH)
        stranger_failed(email, LOCK_AFTER, LOCK_MINUTES)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or password is incorrect.")
    _check_lock(user)
    right = verify_password(data.password, user.password_hash)
    db.refresh(user, with_for_update={"of": AdminUser})  # many guesses sent at once are counted one by one
    _check_lock(user)
    if not right:
        _count_failure(db, user)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or password is incorrect.")
    if user.totp_secret:  # wrong tries are only forgotten after the second step
        db.commit()
        return s.TokenOut(two_step=True, ticket=issue_token(user, "two-step", 300), name=user.name, role=user.role)
    user.failed_logins, user.locked_until = 0, None
    db.commit()
    return s.TokenOut(token=issue_token(user), name=user.name, role=user.role)


@router.post("/login/two-step", response_model=s.TokenOut, dependencies=[Depends(limit("login-2", 10, 900))])
def login_two_step(data: s.TwoStepLoginIn, db: Session = Depends(get_db)):
    """Second step: a 6-digit code from the authenticator app, or one recovery code."""
    from .. import totp
    from ..auth import user_for
    user = user_for(db, data.ticket, "two-step")
    if not user or not user.totp_secret:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign-in took too long. Enter your email and password again.")
    db.refresh(user, with_for_update={"of": AdminUser})  # one code signs in once, even when it is sent twice at the same moment
    _check_lock(user)
    step = totp.verify(user.totp_secret, data.code, user.totp_last_step)
    left = None
    if step is not None:
        user.totp_last_step = step
    else:
        remaining = totp.use_recovery(data.code, user.recovery_codes or [])
        if remaining is None:
            _count_failure(db, user)
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "That code didn't work. Check the time on your phone and try the newest code.")
        user.recovery_codes = remaining
        left = len(remaining)
    user.failed_logins, user.locked_until = 0, None
    db.commit()
    return s.TokenOut(token=issue_token(user), name=user.name, role=user.role, recovery_left=left)


def _commit(db: Session, conflict_msg: str = "That slug is already in use."):
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, conflict_msg) from exc


def _set_status(obj, value: str):
    if value not in ("draft", "published", "archived"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown status.")
    obj.status = value


# ---------- categories ----------


def _category_admin(db: Session, c: Category) -> s.CategoryAdminOut:
    n = db.scalar(select(func.count(Place.id)).where(Place.category_id == c.id)) or 0
    return s.CategoryAdminOut(
        id=c.id, slug=c.slug, group=c.group_key, name_en=c.name_en, name_te=c.name_te,
        sort_order=c.sort_order, status=c.status, place_count=n,
    )


@router.get("/categories", response_model=list[s.CategoryAdminOut], dependencies=[editor])
def admin_categories(db: Session = Depends(get_db)):
    cats = db.scalars(select(Category).order_by(Category.group_key, Category.sort_order, Category.name_en)).all()
    return [_category_admin(db, c) for c in cats]


@router.post("/categories", response_model=s.CategoryAdminOut, status_code=201, dependencies=[editor])
def create_category(data: s.CategoryIn, db: Session = Depends(get_db)):
    c = Category(slug=data.slug, group_key=data.group, name_en=data.name_en, name_te=data.name_te,
                 sort_order=data.sort_order, status="draft")
    db.add(c)
    _commit(db)
    return _category_admin(db, c)


@router.put("/categories/{slug}", response_model=s.CategoryAdminOut)
def update_category(slug: str, data: s.CategoryIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    c = _get_category(db, slug)
    check_shared(user, c)
    c.slug, c.group_key, c.name_en, c.name_te, c.sort_order = (
        data.slug, data.group, data.name_en, data.name_te, data.sort_order)
    _commit(db)
    return _category_admin(db, c)


@router.post("/categories/{slug}/status/{value}", response_model=s.CategoryAdminOut, dependencies=[shared])
def set_category_status(slug: str, value: str, db: Session = Depends(get_db)):
    c = _get_category(db, slug)
    _set_status(c, value)
    db.commit()
    return _category_admin(db, c)


def _get_category(db: Session, slug: str) -> Category:
    c = db.scalar(select(Category).where(Category.slug == slug))
    if not c:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Category not found.")
    return c


# ---------- places ----------


def _load_place(db: Session, slug: str) -> Place:
    place = db.scalar(
        select(Place)
        .where(Place.slug == slug)
        .options(
            selectinload(Place.category), selectinload(Place.photos), selectinload(Place.terms),
            selectinload(Place.owner), selectinload(Place.screenings).selectinload(Screening.theatre),
        )
    )
    if not place:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found.")
    return place


def _place_admin(place: Place) -> s.PlaceAdminOut:
    return s.PlaceAdminOut(
        id=place.id,
        status=place.status,
        town_slug=place.town.slug if place.town else None,
        delivery_area_slugs=[t.slug for t in place.delivery_areas],
        verified_at=place.verified_at,
        owner=s.MerchantOut.model_validate(place.owner) if place.owner else None,
        contact_verified_at=place.contact_verified_at,
        images_verified_at=place.images_verified_at,
        owner_approved_at=place.owner_approved_at,
        preview_token=place.preview_token,
        terms=[s.ListingTermOut.model_validate(t) for t in place.terms],
        raw_hours=place.hours or [],
        public=svc.place_detail(place, include_drafts=True),
    )


@router.get("/places", response_model=list[s.PlaceAdminOut], dependencies=[editor])
def admin_places(status_filter: str | None = None, q: str | None = None, db: Session = Depends(get_db)):
    query = (
        select(Place).join(Place.category)
        .options(selectinload(Place.category), selectinload(Place.photos), selectinload(Place.terms),
                 selectinload(Place.owner), selectinload(Place.screenings))
        .order_by(Place.updated_at.desc())
    )
    if status_filter:
        query = query.where(Place.status == status_filter)
    if q and (cond := svc.search_condition(q)) is not None:
        query = query.where(cond)
    return [_place_admin(p) for p in db.scalars(query).all()]


@router.get("/places/{slug}", response_model=s.PlaceAdminOut, dependencies=[editor])
def admin_place(slug: str, db: Session = Depends(get_db)):
    """Preview: includes drafts and unpublished photos."""
    return _place_admin(_load_place(db, slug))


def _apply_place(db: Session, place: Place, data: s.PlaceIn):
    category = _get_category(db, data.category_slug)
    fields = data.model_dump(exclude={"category_slug", "hours", "offerings", "opening_hours_spec", "upi_id", "town_slug", "delivery_area_slugs", "amenities"})
    if "amenities" in data.model_fields_set and data.amenities is not None:
        place.amenities = data.amenities
    if "town_slug" in data.model_fields_set:
        place.town_id = towns.area_id(db, data.town_slug)
    if "delivery_area_slugs" in data.model_fields_set:
        ids = {towns.area_id(db, slug) for slug in data.delivery_area_slugs if slug} - {None, place.town_id}
        place.delivery_areas = list(db.scalars(select(Town).where(Town.id.in_(ids)))) if ids else []
    if "upi_id" in data.model_fields_set:
        place.upi_id = data.upi_id
    for k, v in fields.items():
        setattr(place, k, v)
    place.category = category
    place.hours = [h.model_dump() for h in data.hours]
    place.offerings = [o.model_dump() for o in data.offerings]
    try:
        place.opening_hours = parse_spec(data.opening_hours_spec)
    except HoursError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Opening hours: {exc}") from exc


@router.post("/places", response_model=s.PlaceAdminOut, status_code=201, dependencies=[editor])
def create_place(data: s.PlaceIn, db: Session = Depends(get_db)):
    place = Place(status="draft")
    _apply_place(db, place, data)
    db.add(place)
    _commit(db)
    return _place_admin(_load_place(db, place.slug))


@router.put("/places/{slug}", response_model=s.PlaceAdminOut, dependencies=[editor])
def update_place(slug: str, data: s.PlaceIn, db: Session = Depends(get_db)):
    place = _load_place(db, slug)
    _apply_place(db, place, data)
    # The owner approved a specific draft; editorial changes before publication need re-approval.
    if place.owner_id and place.status == "draft":
        place.owner_approved_at = None
    _commit(db)
    return _place_admin(_load_place(db, place.slug))


@router.post("/places/{slug}/status/{value}", response_model=s.PlaceAdminOut, dependencies=[editor])
def set_place_status(slug: str, value: str, db: Session = Depends(get_db)):
    place = _load_place(db, slug)
    if value == "published" and place.owner_id and not any(t.expires_on > svc.local_today() for t in place.terms):
        raise HTTPException(status.HTTP_409_CONFLICT, "Merchant pages publish when payment is confirmed.")
    _set_status(place, value)
    db.commit()
    return _place_admin(place)


@router.post("/places/{slug}/verify", response_model=s.PlaceAdminOut, dependencies=[editor])
def verify_place(slug: str, checked_on: date | None = None, db: Session = Depends(get_db)):
    """Editor confirms the details against a source and records the last-checked date."""
    place = _load_place(db, slug)
    place.verified_at = checked_on or svc.local_today()
    db.commit()
    return _place_admin(place)


@router.post("/places/{slug}/verify-contact", response_model=s.PlaceAdminOut, dependencies=[editor])
def verify_contact(slug: str, db: Session = Depends(get_db)):
    place = _load_place(db, slug)
    place.contact_verified_at = svc.local_now()
    db.commit()
    return _place_admin(place)


@router.post("/places/{slug}/verify-images", response_model=s.PlaceAdminOut, dependencies=[editor])
def verify_images(slug: str, db: Session = Depends(get_db)):
    place = _load_place(db, slug)
    if any(not p.permission_recorded for p in place.photos if p.status != "archived"):
        raise HTTPException(status.HTTP_409_CONFLICT, "Record permission for every photo first.")
    place.images_verified_at = svc.local_now()
    db.commit()
    return _place_admin(place)


@router.post("/places/{slug}/payments", response_model=s.PaymentResult, dependencies=[editor])
def record_payment(slug: str, data: s.PaymentIn, user: AdminUser = editor, db: Session = Depends(get_db)):
    place = _load_place(db, slug)
    try:
        term, created = svc.confirm_payment(db, place, data, user.id)
    except svc.PaymentError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc
    return s.PaymentResult(
        created=created,
        published=place.status == "published",
        term=s.ListingTermOut.model_validate(term),
        public_url=f"/shops/{place.slug}",
        renewal_date=term.expires_on,
    )


# ---------- photos ----------


def _photo_admin(p: Photo) -> s.PhotoAdminOut:
    return s.PhotoAdminOut(
        **svc.photo_out(p).model_dump(),
        place_slug=p.place.slug if p.place else None,
        permission_note=p.permission_note,
        permission_recorded=p.permission_recorded,
        sort_order=p.sort_order,
        status=p.status,
        is_static=p.is_static,
        now_photo_id=p.now_photo_id,
    )


@router.get("/photos", response_model=list[s.PhotoAdminOut], dependencies=[editor])
def admin_photos(place: str | None = None, db: Session = Depends(get_db)):
    q = select(Photo).options(selectinload(Photo.place)).order_by(Photo.place_id.nulls_first(), Photo.sort_order, Photo.id)
    if place:
        q = q.join(Photo.place).where(Place.slug == place)
    return [_photo_admin(p) for p in db.scalars(q).all()]


@router.post("/photos", response_model=s.PhotoAdminOut, status_code=201, dependencies=[editor])
async def upload_photo(
    file: UploadFile = File(...),
    place_slug: str | None = Form(None),
    alt_text: str = Form(..., min_length=3),
    credit: str = Form(..., min_length=2),
    caption: str | None = Form(None),
    kind: str = Form("landmark"),
    permission_note: str | None = Form(None),
    permission_recorded: bool = Form(False),
    focal_x: float = Form(0.5, ge=0, le=1),
    focal_y: float = Form(0.5, ge=0, le=1),
    taken_label: str | None = Form(None, max_length=60),
    source_url: str | None = Form(None),
    db: Session = Depends(get_db),
):
    if kind not in ("landmark", "storefront", "product", "archive"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown photo kind.")
    if not place_slug and kind != "archive":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose the listing this photo belongs to.")
    place = _load_place(db, place_slug) if place_slug else None
    if place and place.owner_id and len([p for p in place.photos if p.status != "archived"]) >= 5:
        raise HTTPException(status.HTTP_409_CONFLICT, "Merchant pages include up to five approved photos.")
    try:
        processed = await process_photo(await file.read())
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    siblings = place.photos if place else db.scalars(select(Photo).where(Photo.place_id.is_(None))).all()
    next_order = (max((p.sort_order for p in siblings), default=-1)) + 1
    photo = Photo(
        place=place, kind=kind, storage_key=processed.storage_key, variants=processed.variants,
        width=processed.width, height=processed.height, alt_text=alt_text, credit=credit, caption=caption,
        permission_note=permission_note, permission_recorded=permission_recorded,
        focal_x=focal_x, focal_y=focal_y, sort_order=next_order, status="draft",
        taken_label=taken_label, source_url=source_url,
    )
    db.add(photo)
    if place and place.owner_id:
        place.images_verified_at = None  # new image needs a fresh permission check
    db.commit()
    return _photo_admin(photo)


@router.patch("/photos/{photo_id}", response_model=s.PhotoAdminOut, dependencies=[editor])
def update_photo(photo_id: int, data: s.PhotoPatch, db: Session = Depends(get_db)):
    p = _get_photo(db, photo_id)
    changes = data.model_dump(exclude_unset=True)
    if changes.get("status") == "published" and not changes.get("permission_recorded", p.permission_recorded):
        raise HTTPException(status.HTTP_409_CONFLICT, "Record the photographer's permission before publishing.")
    if changes.get("now_photo_id") is not None:
        now = db.get(Photo, changes["now_photo_id"])
        if now is None or now.id == p.id:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose a different photo for \"now\".")
        if changes.get("kind", p.kind) != "archive":
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Only an old (archive) photo can have a \"now\" photo.")
        if now.now_photo_id is not None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "That photo is itself an old photo with a pair.")
    for k, v in changes.items():
        setattr(p, k, v)
    db.commit()
    return _photo_admin(p)


@router.post("/photos/reorder", status_code=204, dependencies=[editor])
def reorder_photos(data: s.ReorderIn, db: Session = Depends(get_db)):
    for i, pid in enumerate(data.ids):
        _get_photo(db, pid).sort_order = i
    db.commit()
    return Response(status_code=204)


@router.delete("/photos/{photo_id}", status_code=204, dependencies=[editor])
def delete_photo(photo_id: int, db: Session = Depends(get_db)):
    p = _get_photo(db, photo_id)
    if p.is_static:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "This photo is kept in the repository. Remove it from photos.json instead.")
    svc.delete_photo(db, p)
    return Response(status_code=204)


def _get_photo(db: Session, photo_id: int) -> Photo:
    p = db.get(Photo, photo_id)
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found.")
    return p


# ---------- slides ----------


def _slide_admin(sl: Slide) -> s.SlideAdminOut:
    return s.SlideAdminOut(
        **svc.slide_out(sl).model_dump(), status=sl.status, sort_order=sl.sort_order,
        permission_recorded=sl.photo.permission_recorded,
    )


def _slides_query():
    return select(Slide).options(
        selectinload(Slide.photo), selectinload(Slide.place).selectinload(Place.category)
    ).order_by(Slide.sort_order, Slide.id)


@router.get("/slides", response_model=list[s.SlideAdminOut], dependencies=[editor])
def admin_slides(db: Session = Depends(get_db)):
    return [_slide_admin(sl) for sl in db.scalars(_slides_query()).all()]


@router.post("/slides", response_model=s.SlideAdminOut, status_code=201, dependencies=[editor])
def create_slide(data: s.SlideIn, db: Session = Depends(get_db)):
    photo = _get_photo(db, data.photo_id)
    place = _load_place(db, data.place_slug)
    n = db.scalar(select(func.count(Slide.id))) or 0
    sl = Slide(photo=photo, place=place, title_en=data.title_en, title_te=data.title_te,
               caption=data.caption, action_label=data.action_label, sort_order=n)
    db.add(sl)
    db.commit()
    return _slide_admin(db.scalar(_slides_query().where(Slide.id == sl.id)))


@router.post("/slides/{slide_id}/status/{value}", response_model=s.SlideAdminOut, dependencies=[editor])
def set_slide_status(slide_id: int, value: str, db: Session = Depends(get_db)):
    sl = db.scalar(_slides_query().where(Slide.id == slide_id))
    if not sl:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Slide not found.")
    if value == "published" and not (sl.photo.permission_recorded and sl.photo.status == "published"):
        raise HTTPException(status.HTTP_409_CONFLICT, "Publish the photo with recorded permission first.")
    _set_status(sl, value)
    db.commit()
    return _slide_admin(sl)


@router.post("/slides/reorder", status_code=204, dependencies=[editor])
def reorder_slides(data: s.ReorderIn, db: Session = Depends(get_db)):
    for i, sid in enumerate(data.ids):
        sl = db.get(Slide, sid)
        if sl:
            sl.sort_order = i
    db.commit()
    return Response(status_code=204)


@router.delete("/slides/{slide_id}", status_code=204, dependencies=[editor])
def delete_slide(slide_id: int, db: Session = Depends(get_db)):
    sl = db.get(Slide, slide_id)
    if sl:
        db.delete(sl)
        db.commit()
    return Response(status_code=204)


# ---------- screenings & bus routes ----------


@router.post("/screenings", response_model=s.ScreeningOut, status_code=201, dependencies=[editor])
def create_screening(data: s.ScreeningIn, db: Session = Depends(get_db)):
    theatre = _load_place(db, data.theatre_slug)
    if theatre.category.group_key != "movies":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Screenings belong to a cinema listing.")
    sc = Screening(theatre=theatre, film_title=data.film_title, language=data.language,
                   starts_at=data.starts_at, source=data.source)
    db.add(sc)
    db.commit()
    return svc.screening_out(sc)


@router.delete("/screenings/{screening_id}", status_code=204, dependencies=[editor])
def delete_screening(screening_id: int, db: Session = Depends(get_db)):
    sc = db.get(Screening, screening_id)
    if sc:
        db.delete(sc)
        db.commit()
    return Response(status_code=204)


def _route_admin(r: BusRoute) -> s.BusRouteAdminOut:
    return s.BusRouteAdminOut(**svc.bus_route_out(r).model_dump(), status=r.status)


@router.get("/bus-routes", response_model=list[s.BusRouteAdminOut], dependencies=[editor])
def admin_routes(db: Session = Depends(get_db)):
    return [_route_admin(r) for r in db.scalars(select(BusRoute).order_by(BusRoute.destination)).all()]


@router.post("/bus-routes", response_model=s.BusRouteAdminOut, status_code=201, dependencies=[editor])
def create_route(data: s.BusRouteIn, db: Session = Depends(get_db)):
    r = BusRoute(status="draft")
    _apply_route(r, data)
    db.add(r)
    _commit(db)
    return _route_admin(r)


@router.put("/bus-routes/{slug}", response_model=s.BusRouteAdminOut, dependencies=[editor])
def update_route(slug: str, data: s.BusRouteIn, db: Session = Depends(get_db)):
    r = _get_route(db, slug)
    _apply_route(r, data)
    _commit(db)
    return _route_admin(r)


@router.post("/bus-routes/{slug}/status/{value}", response_model=s.BusRouteAdminOut, dependencies=[editor])
def set_route_status(slug: str, value: str, db: Session = Depends(get_db)):
    r = _get_route(db, slug)
    _set_status(r, value)
    db.commit()
    return _route_admin(r)


def _apply_route(r: BusRoute, data: s.BusRouteIn):
    skip = {"booking_url"} | ({"confirmed_departures", "last_checked"} - data.model_fields_set)
    for k, v in data.model_dump(exclude=skip).items():
        setattr(r, k, v)
    r.booking_url = str(data.booking_url) if data.booking_url else None


def _get_route(db: Session, slug: str) -> BusRoute:
    r = db.scalar(select(BusRoute).where(BusRoute.slug == slug))
    if not r:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Route not found.")
    return r


# ---------- submissions inbox ----------


def _submission_admin(sub: Submission) -> s.SubmissionAdminOut:
    return s.SubmissionAdminOut(
        photo=svc.photo_out(sub.photo) if sub.photo else None,
        id=sub.id, reference=sub.reference, kind=sub.kind, place_slug=sub.place.slug if sub.place else None,
        message=sub.message, reply_contact=sub.reply_contact, status=sub.status, editor_note=sub.editor_note,
        public_reply=sub.public_reply,
        created_at=sub.created_at, reviewed_at=sub.reviewed_at,
    )


@router.get("/submissions", response_model=list[s.SubmissionAdminOut], dependencies=[editor])
def inbox(status_filter: str | None = None, everywhere: bool = False, user: AdminUser = Depends(require_editor), db: Session = Depends(get_db)):
    """This town's messages, or (``everywhere``, for an admin of all towns) every town's, the newest 500."""
    if everywhere:
        require_every_town(require_admin(user))
        return _inbox_everywhere(db, status_filter)
    q = select(Submission).options(selectinload(Submission.place), selectinload(Submission.photo)).order_by(Submission.created_at.desc())
    if status_filter:
        q = q.where(Submission.status == status_filter)
    out = [_submission_admin(x) for x in db.scalars(q).all()]
    _possibly_listed(db, [x for x in out if x.kind == "new_listing" and x.status in ("new", "in_review")])
    return out


def _inbox_everywhere(db: Session, status_filter: str | None) -> list[s.SubmissionAdminOut]:
    q = select(Submission).options(selectinload(Submission.place), selectinload(Submission.photo)).order_by(Submission.created_at.desc()).limit(500)
    if status_filter:
        q = q.where(Submission.status == status_filter)
    with locations.all_towns():
        rows = [(x.location_id, _submission_admin(x)) for x in db.scalars(q)]
    for town_id in {i for i, _ in rows}:
        town = locations.by_id(town_id)
        mine = [x for i, x in rows if i == town_id]
        for x in mine:
            x.town = s.TownRef(slug=town.slug, name_en=town.name_en, name_te=town.name_te, second_lang=town.second_lang) if town else None
        if town:
            with locations.using(town):
                _possibly_listed(db, [x for x in mine if x.kind == "new_listing" and x.status in ("new", "in_review")])
    return [x for _, x in rows]


def _possibly_listed(db: Session, subs: list[s.SubmissionAdminOut]) -> None:
    """Warn before a duplicate is added: "Sree Sai Medical, near the bus stand" when "Sri Sai Medicals" is
    already listed (or draft). Matched by the site's text engine across spellings and scripts (app/textkit.py)."""
    if not subs:
        return
    places = db.scalars(select(Place).where(Place.status != "archived")).all()
    by_id = {str(p.id): p for p in places}
    hits = textkit.mentions([x.message for x in subs], [(str(p.id), [p.name_en, p.name_te or ""]) for p in places])
    for sub, ids in zip(subs, hits):
        sub.possibly_listed = [s.ListingRef(slug=by_id[i].slug, name_en=by_id[i].name_en, name_te=by_id[i].name_te,
                                            status=by_id[i].status) for i in ids[:5]]


@router.patch("/submissions/{reference}", response_model=s.SubmissionAdminOut, dependencies=[editor])
def update_submission(reference: str, data: s.SubmissionPatch, db: Session = Depends(get_db)):
    sub = db.scalar(select(Submission).where(Submission.reference == reference))
    if not sub:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Submission not found.")
    sub.status = data.status
    sub.editor_note = data.editor_note
    if "public_reply" in data.model_fields_set:
        sub.public_reply = (data.public_reply or "").strip() or None
    if data.status in ("resolved", "rejected"):
        sub.reviewed_at = svc.local_now()
    db.commit()
    return _submission_admin(sub)


# ---------- history ----------


def _history_admin(e: HistoryEntry) -> s.HistoryAdminOut:
    return s.HistoryAdminOut(**svc.history_entry_out(e, include_drafts=True).model_dump(),
                             status=e.status, sort_order=e.sort_order)


def _get_history(db: Session, entry_id: int) -> HistoryEntry:
    e = db.scalar(select(HistoryEntry).where(HistoryEntry.id == entry_id).options(selectinload(HistoryEntry.photo)))
    if not e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "History entry not found.")
    return e


def _apply_history(db: Session, e: HistoryEntry, data: s.HistoryIn):
    if data.photo_id is not None:
        _get_photo(db, data.photo_id)
    for k, v in data.model_dump(exclude={"sources"}).items():
        setattr(e, k, v)
    e.sources = [src.model_dump(mode="json") for src in data.sources]


@router.get("/history", response_model=list[s.HistoryAdminOut], dependencies=[editor])
def admin_history(db: Session = Depends(get_db)):
    q = select(HistoryEntry).options(selectinload(HistoryEntry.photo)).order_by(
        HistoryEntry.section, HistoryEntry.sort_order, HistoryEntry.id)
    return [_history_admin(e) for e in db.scalars(q).all()]


@router.post("/history", response_model=s.HistoryAdminOut, status_code=201, dependencies=[editor])
def create_history(data: s.HistoryIn, db: Session = Depends(get_db)):
    e = HistoryEntry(status="draft")
    _apply_history(db, e, data)
    db.add(e)
    db.commit()
    return _history_admin(_get_history(db, e.id))


@router.put("/history/{entry_id}", response_model=s.HistoryAdminOut, dependencies=[editor])
def update_history(entry_id: int, data: s.HistoryIn, db: Session = Depends(get_db)):
    e = _get_history(db, entry_id)
    _apply_history(db, e, data)
    db.commit()
    return _history_admin(_get_history(db, e.id))


@router.post("/history/{entry_id}/status/{value}", response_model=s.HistoryAdminOut, dependencies=[editor])
def set_history_status(entry_id: int, value: str, db: Session = Depends(get_db)):
    e = _get_history(db, entry_id)
    if value == "published" and not e.sources:
        raise HTTPException(status.HTTP_409_CONFLICT, "Add at least one source before publishing.")
    _set_status(e, value)
    db.commit()
    return _history_admin(e)


@router.delete("/history/{entry_id}", status_code=204, dependencies=[editor])
def delete_history(entry_id: int, db: Session = Depends(get_db)):
    db.delete(_get_history(db, entry_id))
    db.commit()
    return Response(status_code=204)


# ---------- market prices ----------


@router.get("/market-prices", response_model=list[s.MarketPriceOut], dependencies=[editor])
def admin_prices(commodity: str = "tomato", market: str | None = None, db: Session = Depends(get_db)):
    market = market or locations.here().mandi_market
    rows = db.scalars(select(MarketPrice).where(MarketPrice.commodity == commodity, MarketPrice.market == market)
                      .order_by(MarketPrice.price_date.desc()).limit(120)).all()
    return [svc.price_out(r) for r in rows]


def _paise(v: float | None) -> int | None:
    return None if v is None else round(v * 100)


def _own_market(user: AdminUser, market: str) -> None:
    """Every town shows every market. An editor keeps the prices of their own town's market; an admin, all of them."""
    if user.role != "admin" and market != locations.here().mandi_market:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can change the prices of your own town's market only.")


@router.put("/market-prices/{price_date}", response_model=s.MarketPriceOut, dependencies=[editor])
def upsert_price(price_date: date, data: s.MarketPriceIn, background: BackgroundTasks, user: AdminUser = editor,
                 db: Session = Depends(get_db)):
    if data.commodity not in mandi.COMMODITIES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown crop.")
    if data.market not in mandi.MARKETS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown market.")
    _own_market(user, data.market)
    if data.max_rupees < data.min_rupees:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Maximum price is lower than minimum price.")
    if data.modal_rupees is not None and not (data.min_rupees <= data.modal_rupees <= data.max_rupees):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Most common price must be between minimum and maximum.")
    if price_date > svc.local_today():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Prices can't be entered for a future date.")
    row = db.scalar(select(MarketPrice).where(MarketPrice.market == data.market, MarketPrice.commodity == data.commodity,
                                              MarketPrice.price_date == price_date))
    is_new = row is None
    if not row:
        row = MarketPrice(market=data.market, commodity=data.commodity, price_date=price_date)
        db.add(row)
    row.min_paise, row.max_paise, row.modal_paise = _paise(data.min_rupees), _paise(data.max_rupees), _paise(data.modal_rupees)
    row.observations = None
    row.note, row.source, row.entered_by_id = data.note, data.source, user.id
    db.commit()
    if is_new and data.commodity == "tomato" and data.market == locations.here().mandi_market and price_date == svc.local_today():
        _notify_price(background, data)
    background.add_task(check_rows_by_id, row.id)
    return svc.price_out(row)


def check_rows_by_id(price_id: int) -> None:
    """Background task: price alerts for one saved price (own session)."""
    from ..db import SessionLocal
    from ..price_alerts import check_rows
    with SessionLocal() as db:
        row = db.get(MarketPrice, price_id)
        if row:
            check_rows(db, [row])


def _notify_price(background: BackgroundTasks, data: s.MarketPriceIn) -> None:
    """Tell 'prices' subscribers today's tomato price, once, when it's first entered."""
    from .. import push
    fmt = lambda v: f"{v:g}"  # noqa: E731
    main = data.modal_rupees if data.modal_rupees is not None else data.min_rupees
    rng = f"₹{fmt(data.min_rupees)}–₹{fmt(data.max_rupees)}"
    en, te = mandi.MARKETS.get(data.market, (data.market, data.market))
    background.add_task(push.send_in_background, "prices",
                        {"en": f"Tomato today: ₹{fmt(main)}/kg", "te": f"నేటి టమాటా ధర: ₹{fmt(main)}/కిలో",
                         "kn": f"ಇಂದಿನ ಟೊಮೆಟೊ ಬೆಲೆ: ₹{fmt(main)}/ಕೆಜಿ"},
                        {"en": f"{en} market, range {rng} per kg", "te": f"{te} మార్కెట్, కిలోకు {rng}",
                         "kn": f"{te} ಮಾರುಕಟ್ಟೆ, ಕೆಜಿಗೆ {rng}"},
                        "/market-prices", "price-today")


@router.delete("/market-prices/{price_date}", status_code=204)
def delete_price(price_date: date, commodity: str = "tomato", market: str | None = None, user: AdminUser = editor,
                 db: Session = Depends(get_db)):
    market = market or locations.here().mandi_market
    _own_market(user, market)
    row = db.scalar(select(MarketPrice).where(MarketPrice.market == market, MarketPrice.commodity == commodity,
                                              MarketPrice.price_date == price_date))
    if row:
        db.delete(row)
        db.commit()
    return Response(status_code=204)


# ---------- news feeds ----------


def _feed_out(db: Session, f: NewsFeed) -> s.FeedOut:
    n = db.scalar(select(func.count(NewsItem.id)).where(NewsItem.feed_id == f.id)) or 0
    return s.FeedOut.model_validate(f).model_copy(update={"item_count": n})


@router.get("/news/feeds", response_model=list[s.FeedOut], dependencies=[editor])
def list_feeds(db: Session = Depends(get_db)):
    return [_feed_out(db, f) for f in db.scalars(select(NewsFeed).order_by(NewsFeed.section, NewsFeed.name)).all()]


@router.post("/news/feeds", response_model=s.FeedOut, status_code=201, dependencies=[shared])
def add_feed(data: s.FeedIn, db: Session = Depends(get_db)):
    f = NewsFeed(section=data.section, name=data.name, url=str(data.url), language=data.language, enabled=data.enabled)
    db.add(f)
    _commit(db, "That feed is already added.")
    return _feed_out(db, f)


@router.patch("/news/feeds/{feed_id}", response_model=s.FeedOut, dependencies=[shared])
def toggle_feed(feed_id: int, enabled: bool, db: Session = Depends(get_db)):
    f = db.get(NewsFeed, feed_id)
    if not f:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Feed not found.")
    f.enabled = enabled
    db.commit()
    return _feed_out(db, f)


@router.delete("/news/feeds/{feed_id}", status_code=204, dependencies=[shared])
def delete_feed(feed_id: int, db: Session = Depends(get_db)):
    f = db.get(NewsFeed, feed_id)
    if f:
        db.delete(f)
        db.commit()
    return Response(status_code=204)


@router.post("/news/refresh", dependencies=[editor])
def refresh_news(db: Session = Depends(get_db)):
    return {"added": news_svc.refresh_all(db)}


@router.get("/news/items", response_model=list[s.NewsItemAdminOut], dependencies=[editor])
def admin_news_items(section: str | None = None, db: Session = Depends(get_db)):
    q = select(NewsItem).options(selectinload(NewsItem.feed)).order_by(NewsItem.published_at.desc()).limit(150)
    if section:
        q = q.where(NewsItem.section == section)
    return [s.NewsItemAdminOut(**s.NewsItemOut.model_validate(i).model_dump(), section=i.section, hidden=i.hidden,
                               feed_name=i.feed.name) for i in db.scalars(q).all()]


@router.patch("/news/items/{item_id}", dependencies=[shared])
def hide_news_item(item_id: int, hidden: bool, db: Session = Depends(get_db)):
    i = db.get(NewsItem, item_id)
    if not i:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Headline not found.")
    i.hidden = hidden
    db.commit()
    return {"id": i.id, "hidden": i.hidden}


# ---------- learn articles ----------


def _article_admin(a: Article) -> s.ArticleAdminOut:
    return s.ArticleAdminOut(
        id=a.id, status=a.status, sort_order=a.sort_order, slug=a.slug, topic=a.topic, title_en=a.title_en,
        title_te=a.title_te, summary_en=a.summary_en, summary_te=a.summary_te, reading_minutes=a.reading_minutes,
        published_at=a.published_at, body_en=a.body_en, body_te=a.body_te,
        sources=[s.HistorySource(**x) for x in a.sources or []],
    )


def _get_article(db: Session, slug: str) -> Article:
    a = db.scalar(select(Article).where(Article.slug == slug))
    if not a:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Article not found.")
    return a


@router.get("/articles", response_model=list[s.ArticleAdminOut], dependencies=[editor])
def admin_articles(db: Session = Depends(get_db)):
    return [_article_admin(a) for a in db.scalars(select(Article).order_by(Article.sort_order, Article.id)).all()]


@router.post("/articles", response_model=s.ArticleAdminOut, status_code=201, dependencies=[editor])
def create_article(data: s.ArticleIn, db: Session = Depends(get_db)):
    a = Article(status="draft", **data.model_dump(exclude={"sources"}),
                sources=[x.model_dump(mode="json") for x in data.sources])
    db.add(a)
    _commit(db)
    return _article_admin(a)


@router.put("/articles/{slug}", response_model=s.ArticleAdminOut, dependencies=[editor])
def update_article(slug: str, data: s.ArticleIn, db: Session = Depends(get_db)):
    a = _get_article(db, slug)
    for k, v in data.model_dump(exclude={"sources"}).items():
        setattr(a, k, v)
    a.sources = [x.model_dump(mode="json") for x in data.sources]
    _commit(db)
    return _article_admin(a)


@router.post("/articles/{slug}/status/{value}", response_model=s.ArticleAdminOut, dependencies=[editor])
def set_article_status(slug: str, value: str, db: Session = Depends(get_db)):
    a = _get_article(db, slug)
    _set_status(a, value)
    if value == "published" and a.published_at is None:
        a.published_at = svc.local_now()
    db.commit()
    return _article_admin(a)


# ---------- places to visit ----------


@router.put("/places/{slug}/travel", response_model=s.PlaceAdminOut, dependencies=[editor])
def update_travel(slug: str, data: s.TravelInfo, db: Session = Depends(get_db)):
    place = _load_place(db, slug)
    place.travel = data.model_dump(mode="json", exclude_none=True)
    db.commit()
    return _place_admin(place)


def _trip_admin(t: TripPlan) -> s.TripAdminOut:
    return s.TripAdminOut(id=t.id, slug=t.slug, title_en=t.title_en, title_te=t.title_te, summary_en=t.summary_en,
                          days=t.days, stops=t.stops, status=t.status, sort_order=t.sort_order)


def _check_stops(db: Session, stops: list[str]):
    found = set(db.scalars(select(Place.slug).where(Place.slug.in_(stops))).all())
    missing = [x for x in stops if x not in found]
    if missing:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown listing slug(s): " + ", ".join(missing))


@router.get("/trips", response_model=list[s.TripAdminOut], dependencies=[editor])
def admin_trips(db: Session = Depends(get_db)):
    return [_trip_admin(t) for t in db.scalars(select(TripPlan).order_by(TripPlan.sort_order, TripPlan.id)).all()]


@router.post("/trips", response_model=s.TripAdminOut, status_code=201, dependencies=[editor])
def create_trip(data: s.TripIn, db: Session = Depends(get_db)):
    _check_stops(db, data.stops)
    t = TripPlan(**data.model_dump(), status="draft")
    db.add(t)
    _commit(db)
    return _trip_admin(t)


@router.put("/trips/{slug}", response_model=s.TripAdminOut, dependencies=[editor])
def update_trip(slug: str, data: s.TripIn, db: Session = Depends(get_db)):
    _check_stops(db, data.stops)
    t = db.scalar(select(TripPlan).where(TripPlan.slug == slug))
    if not t:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trip not found.")
    for k, v in data.model_dump().items():
        setattr(t, k, v)
    _commit(db)
    return _trip_admin(t)


@router.post("/trips/{slug}/status/{value}", response_model=s.TripAdminOut, dependencies=[editor])
def trip_status(slug: str, value: str, db: Session = Depends(get_db)):
    t = db.scalar(select(TripPlan).where(TripPlan.slug == slug))
    if not t:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trip not found.")
    _set_status(t, value)
    db.commit()
    return _trip_admin(t)



@router.post("/market-prices/import")
async def import_prices(file: UploadFile = File(...), replace: bool = Form(False), user: AdminUser = editor,
                        db: Session = Depends(get_db)):
    """Upload an Agmarknet / data.gov.in price report (CSV). An editor's upload fills their own town's market; an
    admin's, every market we show."""
    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "File is larger than 5 MB.")
    try:
        records = mandi.parse_csv(data)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    rows, skipped = mandi.normalise_all(records)
    if user.role != "admin":
        mine = [r for r in rows if r["market"] == locations.here().mandi_market]
        rows, skipped = mine, skipped + len(rows) - len(mine)
    if not rows:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "No prices for known crops in "
                            + ("the markets we show" if user.role == "admin" else f"{locations.here().mandi_market} market") + " were found in this file.")
    result = mandi.save(db, rows, f"Agmarknet report ({file.filename})", replace=replace)
    crops = sorted({r["commodity"] for r in rows})
    markets = sorted({r["market"] for r in rows})
    return {**result, "skipped": skipped, "crops": crops, "markets": markets,
            "from": min(r["price_date"] for r in rows).isoformat(), "to": max(r["price_date"] for r in rows).isoformat()}


@router.get("/market-prices/coverage", dependencies=[editor])
def price_coverage(db: Session = Depends(get_db)):
    from ..models import MarketImport

    return [{"area": m.area, "requested": m.requested, "succeeded": m.succeeded, **m.report}
            for m in db.scalars(select(MarketImport).order_by(MarketImport.area))]


@router.post("/market-prices/fetch", dependencies=[editor])
def fetch_prices(db: Session = Depends(get_db)):
    try:
        return mandi.import_from_api(db)
    except mandi.data_gov.DataGovError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Couldn't fetch prices: {exc}") from exc


@router.get("/runtime-health", dependencies=[Depends(require_admin)])
def runtime_health(db: Session = Depends(get_db)):
    from .. import freshness, ops
    from ..runtime_health import monitor

    return {**ops.status(db), **monitor.snapshot(db), "sources": freshness.sources(db), "alarm": freshness.alarm(db)}


@router.post("/runtime-health/alarm-received", dependencies=[Depends(require_admin)])
def alarm_received(db: Session = Depends(get_db)):
    """An admin ran the alarm test and its email arrived."""
    from .. import freshness

    return freshness.alarm_received(db)


@router.get("/runtime-health/trends", dependencies=[Depends(require_admin)])
def runtime_health_trends(days: int = Query(30, ge=7, le=365), db: Session = Depends(get_db)):
    from .. import health_history

    return health_history.trends(db, days)


@router.get("/found", dependencies=[Depends(require_admin)])
def found_report(days: int = Query(30, ge=7, le=365), db: Session = Depends(get_db)):
    """Which pages Google and Bing have read, and how people arrive, for every open town (see app/found.py)."""
    from .. import found

    return found.report(db, days)


class HostingBillIn(BaseModel):
    month: str = Field(max_length=7)
    rupees: int | None = Field(None, ge=0, le=10_000_000)  # empty removes that month


@router.put("/runtime-health/bill", dependencies=[Depends(require_admin)])
def set_hosting_bill(data: HostingBillIn, db: Session = Depends(get_db)):
    from .. import health_history

    try:
        return health_history.set_bill(db, data.month, data.rupees)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
