"""Schemas for Phase 1 (users, activity, statistics) and Phase 2 (numbers, notices, events, jobs)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .models import SPECIALTIES

Status = Literal["draft", "published", "archived"]


class Schema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- essential numbers ----------

class NumberIn(BaseModel):
    label_en: str = Field(min_length=2, max_length=120)
    label_te: str | None = Field(default=None, max_length=120)
    number: str = Field(min_length=2, max_length=30, pattern=r"^[0-9+\- ]+$")
    note_en: str | None = None
    note_te: str | None = None
    scope: Literal["national", "state", "local"] = "local"
    is_emergency: bool = False
    sort_order: int = 0


class NumberOut(Schema):
    id: int
    label_en: str
    label_te: str | None
    number: str
    note_en: str | None
    note_te: str | None
    scope: str
    is_emergency: bool
    checked_on: date | None = None
    # Residents can confirm local numbers ("Still right"); see app/routers/confirm.py.
    confirmed_by_residents: bool = False
    ask_confirm: bool = False


class NumberAdminOut(NumberOut):
    status: Status
    sort_order: int


# ---------- notices ----------

NoticeKind = Literal["power", "water", "road", "health", "general", "exam"]


class NoticeIn(BaseModel):
    kind: NoticeKind = "general"
    title_en: str = Field(min_length=3, max_length=200)
    title_te: str | None = Field(default=None, max_length=200)
    body_en: str | None = None
    body_te: str | None = None
    area: str | None = Field(default=None, max_length=200)
    starts_at: datetime
    ends_at: datetime | None = None
    source: str | None = None
    town_slug: str | None = Field(default=None, max_length=80)  # empty = Pattikonda

    @field_validator("starts_at", "ends_at")
    @classmethod
    def _aware(cls, v):
        if v is not None and v.tzinfo is None:
            raise ValueError("Include a time zone offset, e.g. +05:30.")
        return v


class NoticeOut(Schema):
    id: int
    kind: str
    town: dict | None = None

    @field_validator("town", mode="before")
    @classmethod
    def _town(cls, v):
        from .towns import town_ref
        return v if v is None or isinstance(v, dict) else town_ref(v)
    title_en: str
    title_te: str | None
    body_en: str | None
    body_te: str | None
    area: str | None
    starts_at: datetime
    ends_at: datetime | None
    source: str | None
    society: str | None = None  # the residents' association that posted it

    @field_validator("society", mode="before")
    @classmethod
    def _society(cls, v):
        return v if v is None or isinstance(v, str) else v.name


class NoticesOut(BaseModel):
    current: list[NoticeOut]
    upcoming: list[NoticeOut]


class NoticeAdminOut(NoticeOut):
    status: Status
    town_slug: str | None = None
    reporter_contact: str | None = None
    alerted_at: datetime | None = None  # when its phone alert went out
    outage: dict | None = None  # neighbours' answers in the last 12 hours, and since when they say it is over


# ---------- events ----------

EventKind = Literal["festival", "school", "market", "sports", "community", "other"]


class EventIn(BaseModel):
    kind: EventKind = "other"
    title_en: str = Field(min_length=3, max_length=200)
    title_te: str | None = Field(default=None, max_length=200)
    description_en: str | None = None
    description_te: str | None = None
    venue: str | None = Field(default=None, max_length=200)
    place_slug: str | None = None
    starts_at: datetime
    ends_at: datetime | None = None
    all_day: bool = False
    weekly_weekday: int | None = Field(default=None, ge=0, le=6)
    source: str | None = None
    town_slug: str | None = Field(default=None, max_length=80)

    @field_validator("starts_at", "ends_at")
    @classmethod
    def _aware(cls, v):
        if v is not None and v.tzinfo is None:
            raise ValueError("Include a time zone offset, e.g. +05:30.")
        return v


class EventOccurrence(BaseModel):
    id: int
    kind: str
    title_en: str
    title_te: str | None
    description_en: str | None
    description_te: str | None
    venue: str | None
    place_slug: str | None
    place_path: str | None
    starts_at: datetime
    ends_at: datetime | None
    all_day: bool
    weekly: bool
    area: dict | None = None  # {slug, name_en, name_te}: the village or city area, when it has one
    source_url: str | None = None  # the organiser's own page


class EventAdminOut(BaseModel):
    id: int
    kind: str
    title_en: str
    title_te: str | None
    venue: str | None
    starts_at: datetime
    ends_at: datetime | None
    weekly_weekday: int | None
    all_day: bool = False
    description_en: str | None = None
    description_te: str | None = None
    source: str | None = None
    status: Status
    town_slug: str | None = None


# ---------- jobs ----------

class JobIn(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    employer: str = Field(min_length=2, max_length=160)
    description: str = Field(min_length=20, max_length=3000)
    location: str | None = Field(default=None, max_length=200)
    pay: str | None = Field(default=None, max_length=120)
    job_type: Literal["full-time", "part-time", "daily-wage", "contract", "internship"] | None = None
    contact_phone: str = Field(min_length=6, max_length=40, pattern=r"^[0-9+\- ]+$")
    days_open: int = Field(default=30, ge=1, le=60)
    website: str | None = None  # honeypot


class JobOut(Schema):
    id: int
    title: str
    employer: str
    description: str
    location: str | None
    pay: str | None
    job_type: str | None
    contact_phone: str
    expires_on: date
    published_at: datetime | None
    boosted_until: date | None = None
    author: str = ""


class JobAdminOut(JobOut):
    reference: str
    status: Status
    created_at: datetime


class JobReceipt(BaseModel):
    reference: str


# ---------- statistics ----------

class ViewIn(BaseModel):
    path: str = Field(min_length=1, max_length=300)
    # Sent with the first page view of the day only: has this browser visited on an earlier day?
    visit: Literal["new", "returning"] | None = None
    # Sent with the first page only: the kind of site or app the link was on (app/found.py), never its address.
    source: Literal["google", "bing", "duckduckgo", "yahoo", "ai", "whatsapp", "facebook", "instagram", "youtube"] | None = None


class CountRow(BaseModel):
    key: str
    count: int


class SearchRow(BaseModel):
    query: str
    searches: int
    results: int


class DayRow(BaseModel):
    day: date
    views: int


class DaySummary(BaseModel):
    day: date
    visitors: int
    views: int
    shares: int


class StatsOut(BaseModel):
    recent: list[DaySummary] = []  # today first, then yesterday
    days: int
    total_views: int
    daily: list[DayRow]
    top_pages: list[CountRow]
    top_searches: list[SearchRow]
    no_result_searches: list[SearchRow]


# ---------- users & activity ----------

class UserIn(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=10, max_length=200)
    role: Literal["admin", "editor", "town"] = "editor"
    town_slug: str | None = Field(default=None, max_length=80)  # required for role "town"


class UserPatch(BaseModel):
    role: Literal["admin", "editor", "town"] | None = None
    town_slug: str | None = Field(default=None, max_length=80)
    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=10, max_length=200)


class UserOut(Schema):
    id: int
    email: str
    name: str
    role: str
    is_active: bool
    two_step: bool = False
    town: dict | None = None
    location: dict | None = None  # Mana Ooru town the account works for; empty for admins (every town)

    @classmethod
    def of(cls, u) -> "UserOut":
        from .locations import by_id

        t, loc = u.town, by_id(u.location_id)
        return cls(id=u.id, email=u.email, name=u.name, role=u.role, is_active=u.is_active, two_step=u.totp_secret is not None,
                   town={"slug": t.slug, "name_en": t.name_en, "name_te": t.name_te} if t else None,
                   location={"slug": loc.slug, "name_en": loc.name_en, "name_te": loc.name_te} if loc else None)


class ActivityOut(BaseModel):
    id: int
    at: datetime
    user_name: str | None
    action: str
    entity: str
    entity_id: int | None
    label: str | None
    before: dict | None
    after: dict | None
    undone_at: datetime | None


# ---------- doctors ----------

Specialty = Literal[SPECIALTIES]  # type: ignore[valid-type]


class DoctorIn(BaseModel):
    name: str = Field(min_length=3, max_length=160)
    name_te: str | None = Field(default=None, max_length=160)
    qualification: str | None = Field(default=None, max_length=160)
    specialty: Specialty = "general"
    place_slug: str | None = None
    clinic_text: str | None = Field(default=None, max_length=200)
    opd_hours_spec: str | None = None  # e.g. "Mon-Sat 10:00-13:00, 17:00-20:00"
    phone: str | None = Field(default=None, max_length=40, pattern=r"^[0-9+\- ]*$")
    languages: str | None = Field(default=None, max_length=120)
    notes_en: str | None = None
    notes_te: str | None = None


class ClinicRef(BaseModel):
    slug: str
    name_en: str
    name_te: str | None
    path: str


class DoctorOut(BaseModel):
    id: int
    name: str
    name_te: str | None
    qualification: str | None
    specialty: str
    clinic: ClinicRef | None
    clinic_text: str | None
    opd_rows: list[dict]
    opd_hours_spec: str | None
    open_status: dict | None
    phone: str | None
    languages: str | None
    notes_en: str | None
    notes_te: str | None
    verified_at: date | None
    is_fictional: bool
    token: dict | None = None  # today's clinic token: {now, state, at}; None when the clinic hasn't updated today


class DoctorAdminOut(DoctorOut):
    status: Status
    has_token_link: bool = False


# ---------- re-check list ----------

class RecheckItem(BaseModel):
    kind: Literal["listing", "doctor", "timings", "number"]
    id: int
    slug: str | None
    name: str
    path: str | None
    last_checked: date | None
    days_since: int | None


# ---------- public event submission ----------

class EventSubmitIn(BaseModel):
    kind: EventKind = "other"
    title: str = Field(min_length=5, max_length=200)
    starts_at: datetime
    venue: str = Field(min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    contact: str = Field(min_length=6, max_length=255)  # private, for editors
    website: str | None = None  # honeypot

    @field_validator("starts_at")
    @classmethod
    def _aware(cls, v):
        if v.tzinfo is None:
            raise ValueError("Include a time zone offset, e.g. +05:30.")
        return v
