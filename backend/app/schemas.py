"""Request/response schemas.

Public ``*Out`` schemas deliberately omit merchant contact, billing and submission
reply contact. Admin schemas live at the bottom of the file.
"""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator

SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
Status = Literal["draft", "published", "archived"]
Group = Literal["shops", "education", "movies", "landmarks", "services", "visit"]


class Schema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- public ----------


class PhotoVariant(Schema):
    width: int
    height: int
    url: str


class PhotoOut(Schema):
    id: int
    kind: str
    src: str
    variants: list[PhotoVariant]
    width: int
    height: int
    alt: str
    caption: str | None
    credit: str
    focal_x: float
    focal_y: float
    taken_label: str | None = None
    source_url: str | None = None

    @field_validator("source_url")
    @classmethod
    def _http_only(cls, v: str | None) -> str | None:
        return v if v and re.match(r"^https?://", v, re.I) else None


class CategoryRef(Schema):
    slug: str
    group: Group
    name_en: str
    name_te: str | None


class CategoryOut(CategoryRef):
    place_count: int


class HoursRow(Schema):
    label: str
    value: str


class Offering(Schema):
    title: str
    description: str | None = None
    items: list[str] = []
    photo_id: int | None = None


class NextOpen(Schema):
    in_days: int
    weekday: int  # Monday = 0
    time: str


class OpenStatus(Schema):
    is_open: bool
    closes: str | None
    next_open: NextOpen | None


class Festival(BaseModel):
    name_en: str = Field(min_length=2, max_length=120)
    name_te: str | None = Field(default=None, max_length=120)
    when: str | None = Field(default=None, max_length=120)  # e.g. "February–March (Maha Shivaratri)"


class TravelSource(BaseModel):
    title: str = Field(min_length=2, max_length=300)
    url: HttpUrl | None = None


class TravelInfo(BaseModel):
    """Extra details for places to visit. Timings and fees are deliberately left out: they change
    often, so pages link to the temple's own site instead."""

    deity_en: str | None = Field(default=None, max_length=200)
    deity_te: str | None = Field(default=None, max_length=200)
    district: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=60)
    highlights_en: list[str] = []
    highlights_te: list[str] = []
    festivals: list[Festival] = []
    tips_en: list[str] = []
    tips_te: list[str] = []
    # Daily pujas and sevas for town temples, e.g. "Abhishekam: 6:00 am daily"
    rituals_en: list[str] = []
    rituals_te: list[str] = []
    official_url: HttpUrl | None = None
    # Where the opening hours came from and when they were checked, shown under the hours.
    timings_source: TravelSource | None = None
    timings_checked: date | None = None
    timings_official: bool = False  # True only when taken from the temple's own site or notice
    timings_told: bool = False  # told to us by the people who run it, and checked by a call
    timings_note_en: str | None = Field(default=None, max_length=300)
    timings_note_te: str | None = Field(default=None, max_length=300)
    road_km: int | None = Field(default=None, ge=1, le=2000)  # checked road distance from Pattikonda
    sources: list[TravelSource] = []


class PlaceCard(Schema):
    slug: str
    name_en: str
    name_te: str | None
    category: CategoryRef
    landmark: str | None
    locality: str | None
    summary: str | None
    summary_te: str | None = None
    cover: PhotoOut | None
    is_fictional: bool
    verified: bool
    open_status: OpenStatus | None = None
    latitude: float | None = None
    longitude: float | None = None
    distance_km: float | None = None
    # Straight-line distance from the centre of Pattikonda (approximate).
    town_km: float | None = None
    road_km: float | None = None  # places to visit: by road from the town, where two route planners agree
    featured: bool = False
    id: int | None = None  # used to count taps on Call / WhatsApp for the shop's report
    area: dict | None = None  # {slug, name_en, name_te}: the village or city area it's in
    delivers_to: list[dict] = []  # other published villages or areas it delivers to, same shape


class ScreeningOut(Schema):
    id: int
    film_title: str
    language: str
    starts_at: datetime
    theatre_slug: str
    theatre_name_en: str
    theatre_name_te: str | None


class FieldCheck(BaseModel):
    field: str
    state: str
    source: str | None
    date: date | None


class NearStation(Schema):
    slug: str
    name_en: str
    name_te: str | None


class SampleText(Schema):
    summary: str
    description: str
    landmark: str
    address: str
    offerings: list[Offering]


class PlaceDetail(PlaceCard):
    in_telugu: SampleText | None = None  # the sample shop only (app/sample_shop.py)
    field_checks: list[FieldCheck] = []
    alt_names: list[str]
    description: str | None
    address: str | None
    directions_url: str | None
    phone: str | None
    whatsapp: str | None
    website: str | None
    hours: list[HoursRow]
    opening_hours_spec: str | None = None
    offerings: list[Offering]
    travel: TravelInfo | None = None
    photos: list[PhotoOut]
    residents_fix_phone: bool = False  # residents can correct the number (app/routers/autofill.py)
    source: str | None
    last_checked: date | None
    upcoming_screenings: list[ScreeningOut] = []
    upi_id: str | None = None
    takes_enquiries: bool = False
    stock_pilot: bool = False  # lists its items and takes reservation requests
    upi_link: str | None = None
    confirmed_by_residents: bool = False
    phone_checked_on: date | None = None  # police stations: the day an editor called the number (app/police.py)
    other_stations: list[NearStation] = []  # police stations: the others of the town
    amenities: list[str] = []  # apartments: checked by an editor (models.AMENITIES)


class PlaceList(Schema):
    items: list[PlaceCard]
    total: int


class SlideOut(Schema):
    id: int
    title_en: str
    title_te: str | None
    locality: str | None
    caption: str | None
    action_label: str
    place_slug: str
    place_path: str
    photo: PhotoOut


class BusRouteOut(Schema):
    slug: str
    origin: str
    origin_te: str | None = None
    destination: str
    destination_te: str | None
    boarding_point: str
    boarding_notes: str | None
    operator: str
    booking_url: str | None
    confirmed_departures: list[str]
    last_checked: date | None
    times_source: str | None = None
    travel_minutes: int | None = None
    departures: list[dict] = []
    confirmed_by_residents: bool = False
    ask_confirm: bool = False


class SubmissionIn(BaseModel):
    kind: Literal["new_listing", "correction", "photo", "other"]
    place_slug: str | None = None
    message: str = Field(min_length=10, max_length=4000)
    reply_contact: str | None = Field(default=None, max_length=255)
    # Honeypot: humans never see this field.
    website: str | None = None


class SubmissionReceipt(BaseModel):
    reference: str


class HoursApplied(HoursRow):
    label: str = Field(max_length=80)
    value: str = Field(max_length=120)


class OfferingApplied(Offering):
    title: str = Field(max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    items: list[Annotated[str, Field(max_length=160)]] = Field(default=[], max_length=40)


class MerchantApplicationIn(BaseModel):
    owner_name: str = Field(min_length=2, max_length=160)
    owner_phone: str = Field(min_length=6, max_length=40)
    owner_email: str | None = Field(default=None, max_length=255)
    shop_name_en: str = Field(min_length=2, max_length=200)
    shop_name_te: str | None = Field(default=None, max_length=200)
    category_slug: str = Field(max_length=80)
    landmark: str = Field(min_length=2, max_length=200)
    address: str | None = Field(default=None, max_length=1000)
    phone: str | None = Field(default=None, max_length=40)
    whatsapp: str | None = Field(default=None, max_length=40)
    hours: list[HoursApplied] = Field(default=[], max_length=14)
    offerings: list[OfferingApplied] = Field(default=[], max_length=20)
    summary: str | None = Field(default=None, max_length=500)
    website: str | None = None  # honeypot


class MerchantDraftOut(BaseModel):
    preview_token: str
    status: str
    owner_approved: bool
    contact_verified: bool
    images_verified: bool
    price_paise: int
    currency: str
    term_months: int
    place: PlaceDetail


# ---------- admin ----------


class LoginIn(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(max_length=200)


class TokenOut(BaseModel):
    token: str | None = None
    name: str
    role: str = "editor"
    # When two-step sign-in is on, the password step returns a ticket instead of a token.
    two_step: bool = False
    ticket: str | None = None
    recovery_left: int | None = None


class TwoStepLoginIn(BaseModel):
    ticket: str = Field(max_length=1000)
    code: str = Field(min_length=6, max_length=20)


class CategoryIn(BaseModel):
    slug: str
    group: Group
    name_en: str
    name_te: str | None = None
    sort_order: int = 0

    @field_validator("slug")
    @classmethod
    def _slug(cls, v: str) -> str:
        if not SLUG_RE.match(v):
            raise ValueError("Use lowercase letters, numbers and hyphens.")
        return v


class CategoryAdminOut(CategoryIn):
    id: int
    status: Status
    place_count: int


class PlaceIn(BaseModel):
    slug: str
    category_slug: str
    town_slug: str | None = None  # village or city area (Whitefield…); empty = the main town
    delivery_area_slugs: list[str] = Field(default=[], max_length=80)  # only changed when sent
    name_en: str
    name_te: str | None = None
    alt_names: list[str] = []
    summary: str | None = None
    description: str | None = None
    address: str | None = None
    landmark: str | None = None
    locality: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    directions_url: str | None = None
    phone: str | None = None
    whatsapp: str | None = None
    website: str | None = None
    hours: list[HoursRow] = []
    opening_hours_spec: str | None = None
    offerings: list[Offering] = []
    source: str | None = None
    is_fictional: bool = False
    upi_id: str | None = None  # only changed when sent
    amenities: list[str] | None = Field(default=None, max_length=20)  # only changed when sent

    @field_validator("amenities")
    @classmethod
    def _amenities(cls, v: list[str] | None) -> list[str] | None:
        from .models import AMENITIES

        if v is None:
            return v
        bad = [a for a in v if a not in AMENITIES]
        if bad:
            raise ValueError(f"Unknown amenity: {bad[0]}")
        return [a for a in AMENITIES if a in v]

    @field_validator("website", "directions_url")
    @classmethod
    def _http_only(cls, v: str | None) -> str | None:
        # Blocks javascript: and data: links, which could run code when clicked.
        if v and not re.match(r"^https?://", v.strip(), re.I):
            raise ValueError("Links must start with https:// or http://")
        return v.strip() if v else v

    @field_validator("upi_id")
    @classmethod
    def _upi(cls, v: str | None) -> str | None:
        from .routers.owner import UPI_RE
        if v and not UPI_RE.match(v.strip()):
            raise ValueError("A UPI ID looks like name@bank, for example ramstores@okaxis.")
        return v.strip() if v else None

    @field_validator("slug")
    @classmethod
    def _slug(cls, v: str) -> str:
        if not SLUG_RE.match(v):
            raise ValueError("Use lowercase letters, numbers and hyphens.")
        return v


class ListingTermOut(Schema):
    id: int
    price_paise: int
    currency: str
    payment_reference: str
    payment_confirmed_at: datetime
    starts_on: date
    expires_on: date


class MerchantOut(Schema):
    id: int
    name: str
    phone: str
    email: str | None


class PlaceAdminOut(BaseModel):
    id: int
    status: Status
    town_slug: str | None = None  # its village or city area, even while that area is a draft
    delivery_area_slugs: list[str] = []  # drafts included
    verified_at: date | None
    owner: MerchantOut | None
    contact_verified_at: datetime | None
    images_verified_at: datetime | None
    owner_approved_at: datetime | None
    preview_token: str | None
    terms: list[ListingTermOut]
    raw_hours: list[HoursRow] = []  # free-text rows as stored (public.hours may be generated from opening hours)
    public: PlaceDetail


class PaymentIn(BaseModel):
    payment_reference: str = Field(min_length=3, max_length=120)
    price_paise: int | None = Field(default=None, ge=0)
    currency: str = "INR"


class PaymentResult(BaseModel):
    created: bool
    published: bool
    term: ListingTermOut
    public_url: str
    renewal_date: date


class PhotoAdminOut(PhotoOut):
    place_slug: str | None
    permission_note: str | None
    permission_recorded: bool
    sort_order: int
    status: Status
    is_static: bool = False
    now_photo_id: int | None = None


class PhotoPatch(BaseModel):
    caption: str | None = None
    alt_text: str | None = None
    credit: str | None = None
    permission_note: str | None = None
    permission_recorded: bool | None = None
    focal_x: float | None = Field(default=None, ge=0, le=1)
    focal_y: float | None = Field(default=None, ge=0, le=1)
    kind: Literal["landmark", "storefront", "product", "archive"] | None = None
    taken_label: str | None = Field(default=None, max_length=60)
    source_url: str | None = None
    status: Status | None = None
    now_photo_id: int | None = None


class SlideIn(BaseModel):
    photo_id: int
    place_slug: str
    title_en: str
    title_te: str | None = None
    caption: str | None = None
    action_label: str = "View place"


class SlideAdminOut(SlideOut):
    status: Status
    sort_order: int
    permission_recorded: bool


class ReorderIn(BaseModel):
    ids: list[int]


class ScreeningIn(BaseModel):
    theatre_slug: str
    film_title: str
    language: str
    starts_at: datetime
    source: str | None = None

    @field_validator("starts_at")
    @classmethod
    def _aware(cls, v: datetime) -> datetime:
        if v.tzinfo is None:
            raise ValueError("Include a time zone offset, e.g. +05:30.")
        return v


class BusRouteIn(BaseModel):
    slug: str
    origin: str = "Pattikonda"
    origin_te: str | None = "పత్తికొండ"
    destination: str
    destination_te: str | None = None
    boarding_point: str
    boarding_notes: str | None = None
    operator: str
    booking_url: HttpUrl | None = None
    travel_minutes: int | None = Field(default=None, ge=5, le=24 * 60)
    confirmed_departures: list[str] = []
    last_checked: date | None = None

    @field_validator("confirmed_departures")
    @classmethod
    def _times(cls, v: list[str]) -> list[str]:
        for t in v:
            if not re.match(r"^([01]\d|2[0-3]):[0-5]\d$", t):
                raise ValueError(f"{t!r} is not HH:MM.")
        return sorted(v)


class BusRouteAdminOut(BusRouteOut):
    status: Status


class ListingRef(BaseModel):
    slug: str
    name_en: str
    name_te: str | None = None
    status: str


class TownRef(Schema):
    slug: str
    name_en: str
    name_te: str | None = None
    second_lang: str


class SubmissionAdminOut(Schema):
    town: TownRef | None = None  # only in the list of every town's messages
    photo: PhotoOut | None = None
    # "Suggest a listing" messages that name a listing already on the site, in any spelling or script.
    possibly_listed: list[ListingRef] = []
    id: int
    reference: str
    kind: str
    place_slug: str | None
    message: str
    reply_contact: str | None
    status: str
    editor_note: str | None
    public_reply: str | None = None
    created_at: datetime
    reviewed_at: datetime | None


class SubmissionPatch(BaseModel):
    status: Literal["new", "in_review", "resolved", "rejected"]
    editor_note: str | None = None
    public_reply: str | None = Field(default=None, max_length=300)  # only changed when sent


# ---------- history ----------

Confidence = Literal["recorded", "reported", "tradition"]


class HistorySource(BaseModel):
    title: str = Field(min_length=2, max_length=300)
    url: HttpUrl | None = None
    note: str | None = Field(default=None, max_length=500)


class HistoryEntryOut(BaseModel):
    id: int
    section: Literal["name", "timeline", "story"]
    period_label: str | None
    title_en: str
    title_te: str | None
    body_en: str
    body_te: str | None
    confidence: Confidence
    sources: list[HistorySource]
    photo: PhotoOut | None


class ThenNowOut(BaseModel):
    then: PhotoOut
    now: PhotoOut


class HistoryOut(BaseModel):
    name: list[HistoryEntryOut]
    timeline: list[HistoryEntryOut]
    archive_photos: list[PhotoOut]
    then_now: list[ThenNowOut] = []
    stories: list[HistoryEntryOut] = []


class HistoryIn(BaseModel):
    section: Literal["name", "timeline", "story"] = "timeline"
    period_label: str | None = Field(default=None, max_length=60)
    title_en: str = Field(min_length=2, max_length=200)
    title_te: str | None = Field(default=None, max_length=200)
    body_en: str = Field(min_length=10)
    body_te: str | None = None
    confidence: Confidence = "reported"
    sources: list[HistorySource] = []
    photo_id: int | None = None
    sort_order: int = 0


class HistoryAdminOut(HistoryEntryOut):
    status: Status
    sort_order: int


# ---------- market prices ----------


class MarketPriceOut(BaseModel):
    price_date: date
    min_rupees: float
    max_rupees: float
    modal_rupees: float | None
    note: str | None
    source: str | None


class MarketPricesOut(BaseModel):
    market: str
    commodity: str
    unit: Literal["kg", "quintal"] = "kg"
    latest: MarketPriceOut | None
    previous: MarketPriceOut | None
    history: list[MarketPriceOut]  # oldest first


class MarketPriceIn(BaseModel):
    min_rupees: float = Field(ge=0, le=10_000)
    max_rupees: float = Field(ge=0, le=10_000)
    modal_rupees: float | None = Field(default=None, ge=0, le=10_000)
    note: str | None = Field(default=None, max_length=500)
    source: str | None = Field(default=None, max_length=300)
    commodity: str = "tomato"
    market: str = "Pattikonda"


class PhotoContributionReceipt(BaseModel):
    reference: str


# ---------- news & learn ----------

NewsSection = Literal["cricket", "cinema", "trending", "tirumala", "tech", "jobs", "agri", "health"]


class NewsItemOut(Schema):
    id: int
    title: str
    summary: str | None
    url: str
    source_name: str | None
    language: str
    published_at: datetime


class BigStory(BaseModel):
    label: str
    sources: int
    items: list[NewsItemOut]


class NewsOut(BaseModel):
    section: NewsSection
    items: list[NewsItemOut]
    updated_at: datetime | None
    big_story: BigStory | None = None
    town_items: list[NewsItemOut] = []  # headlines that name this town or its district


class NewsItemAdminOut(NewsItemOut):
    section: str
    hidden: bool
    feed_name: str


class FeedIn(BaseModel):
    section: NewsSection
    name: str = Field(min_length=2, max_length=120)
    url: HttpUrl
    language: Literal["en", "te"] = "en"
    enabled: bool = True


class FeedOut(Schema):
    id: int
    section: str
    name: str
    url: str
    language: str
    enabled: bool
    last_fetched_at: datetime | None
    last_error: str | None
    item_count: int = 0


class ArticleCard(BaseModel):
    slug: str
    topic: str | None
    title_en: str
    title_te: str | None
    summary_en: str
    summary_te: str | None
    reading_minutes: int
    published_at: datetime | None


class ArticleOut(ArticleCard):
    body_en: str
    body_te: str | None
    sources: list[HistorySource]


class ArticleIn(BaseModel):
    slug: str
    topic: str | None = Field(default=None, max_length=60)
    title_en: str = Field(min_length=2, max_length=200)
    title_te: str | None = Field(default=None, max_length=200)
    summary_en: str = Field(min_length=10, max_length=500)
    summary_te: str | None = Field(default=None, max_length=500)
    body_en: str = Field(min_length=50)
    body_te: str | None = None
    sources: list[HistorySource] = []
    reading_minutes: int = Field(default=3, ge=1, le=60)
    sort_order: int = 0

    @field_validator("slug")
    @classmethod
    def _slug(cls, v: str) -> str:
        if not SLUG_RE.match(v):
            raise ValueError("Use lowercase letters, numbers and hyphens.")
        return v


class ArticleAdminOut(ArticleOut):
    id: int
    status: Status
    sort_order: int


# ---------- trips ----------


class TripBus(BaseModel):
    """A published bus route from this town that gets you to (or near) a stop."""
    slug: str
    destination: str
    destination_te: str | None
    km_to_stop: float | None  # straight line from where the bus ends to the stop; None when the bus goes to the stop itself


class TripLeg(BaseModel):
    place: PlaceCard
    km_from_previous: float | None  # straight line; the first stop is measured from the town
    road_km: float | None = None  # by road, where two route planners agree (trip_roads.py)
    buses: list[TripBus] = []


class TripOut(BaseModel):
    slug: str
    title_en: str
    title_te: str | None
    summary_en: str
    summary_te: str | None
    days: int
    notes_en: str | None
    notes_te: str | None
    stops: list[TripLeg]
    total_km: float | None  # straight line, town → stops → back
    road_total_km: int | None = None
    heading_en: str | None = None  # "Anantapur to Kasapuram trip", with the town it starts from
    heading_te: str | None = None
    page_title_en: str | None = None
    page_title_te: str | None = None
    day_plan: bool = False  # its days, times and roads are in data/city-days (city_days.py)
    road_en: str | None = None  # the legs by road, as one sentence
    road_te: str | None = None
    other_towns: list[dict] = []  # the same trip from other towns (one trip's own page only)
    maps_url: str | None


class TripIn(BaseModel):
    slug: str
    title_en: str = Field(min_length=3, max_length=200)
    title_te: str | None = Field(default=None, max_length=200)
    summary_en: str = Field(min_length=10)
    summary_te: str | None = None
    days: int = Field(default=1, ge=1, le=14)
    stops: list[str] = Field(min_length=1, max_length=12)
    notes_en: str | None = None
    notes_te: str | None = None
    sort_order: int = 0

    @field_validator("slug")
    @classmethod
    def _slug(cls, v: str) -> str:
        if not SLUG_RE.match(v):
            raise ValueError("Use lowercase letters, numbers and hyphens.")
        return v


class TripAdminOut(BaseModel):
    id: int
    slug: str
    title_en: str
    title_te: str | None
    summary_en: str
    days: int
    stops: list[str]
    status: Status
    sort_order: int
