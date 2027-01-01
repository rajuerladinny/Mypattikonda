"""Database models for the Pattikonda website.

Public responses are built from these via ``app.schemas`` — never serialise a model
directly, so merchant, billing and reply-contact fields cannot leak by accident.
"""

from __future__ import annotations

from datetime import date, datetime, time

from sqlalchemy import (
    BigInteger,
    LargeBinary,
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Table,
    Text,
    Time,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from .db import Base, LocationScoped, StateScoped

PUBLICATION_STATUSES = ("draft", "published", "archived")
CATEGORY_GROUPS = ("shops", "education", "movies", "landmarks", "services", "visit")
SUBMISSION_KINDS = ("new_listing", "correction", "photo", "other")
SUBMISSION_STATUSES = ("new", "in_review", "resolved", "rejected")
# How well a history entry is supported:
#   recorded  - official records, gazetteers or government notifications
#   reported  - secondary sources (encyclopaedias, news) not yet checked against primary records
#   tradition - oral history / local accounts
HISTORY_CONFIDENCE = ("recorded", "reported", "tradition")
HISTORY_SECTIONS = ("name", "timeline", "story")


def _in(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


LOCATION_STATUSES = ("draft", "published")
LOCATION_KINDS = ("town", "city")
SECOND_LANGUAGES = ("te", "kn", "hi")  # Telugu, Kannada; Hindi for names only (its pages are in English)


class Location(TimestampMixin, Base):
    """A town served by the Mana Ooru app (Pattikonda, Adoni…), each with its own content, editors and
    settings. Not to be confused with Town: the villages and mandal centres listed inside one location.

    A draft location is reachable (editors fill it in) but not listed on the town picker or in search
    engines until an admin publishes it."""

    __tablename__ = "locations"
    __table_args__ = (CheckConstraint(_in("status", LOCATION_STATUSES), name="location_status"),
                      CheckConstraint(_in("kind", LOCATION_KINDS), name="location_kind"),
                      CheckConstraint(_in("second_lang", SECOND_LANGUAGES), name="location_second_lang"),
                      CheckConstraint("slug ~ '^[a-z][a-z0-9-]{1,39}$'", name="location_slug_format"))

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(40), unique=True)  # used in addresses: /adoni/...
    name_en: Mapped[str] = mapped_column(String(80))
    name_te: Mapped[str] = mapped_column(String(80))
    district: Mapped[str] = mapped_column(String(80))
    district_te: Mapped[str | None] = mapped_column(String(80))
    state: Mapped[str] = mapped_column(String(80), default="Andhra Pradesh")
    latitude: Mapped[float] = mapped_column(Float)  # town centre, for weather and distances
    longitude: Mapped[float] = mapped_column(Float)
    mandi_market: Mapped[str] = mapped_column(String(80))  # market name in the price data (see app.mandi)
    mandi_district: Mapped[str | None] = mapped_column(String(80))  # district name in the Agmarknet data
    # A city (Bengaluru) is organised in areas rather than nearby villages.
    kind: Mapped[str] = mapped_column(String(10), default="town", server_default="town")
    # The town's own language besides English. Text fields named *_te hold this language: Telugu for
    # Andhra towns, Kannada for Bengaluru (one column per town, not one per language).
    second_lang: Mapped[str] = mapped_column(String(2), default="te", server_default="te")
    status: Mapped[str] = mapped_column(String(20), default="draft", server_default="draft")
    sort_order: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    # The town's emblem, when an admin chose one: {"motif": "cotton", "colour": "#2F6690"} (see app.logos).
    logo: Mapped[dict | None] = mapped_column(JSONB)


class AdminUser(TimestampMixin, Base):
    __tablename__ = "admin_users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # "admin" can manage editors and undo changes; "editor" edits content.
    role: Mapped[str] = mapped_column(String(20), default="editor", server_default="editor")
    # Town editors (role "town") can only manage notices, events, local news and board posts of this town.
    town_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"))
    town: Mapped["Town | None"] = relationship(foreign_keys=[town_id], lazy="joined")
    # Mana Ooru: the town (location) an editor works for. Empty for admins, who can work on every town.
    location_id: Mapped[int | None] = mapped_column(ForeignKey("locations.id", ondelete="RESTRICT", name="fk_admin_users_location"),
                                                    index=True)
    # Two-step sign-in (authenticator app). totp_secret is set once it's switched on.
    totp_secret: Mapped[str | None] = mapped_column(String(64))
    totp_pending: Mapped[str | None] = mapped_column(String(64))  # during setup, until the first code is confirmed
    totp_last_step: Mapped[int | None] = mapped_column(BigInteger)  # stops a code being used twice
    recovery_codes: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default="[]")  # SHA-256 hashes
    # Raised on password change, "sign out everywhere" and two-step changes: older tokens stop working.
    token_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    # Lock-out after repeated wrong passwords (per account, on top of the per-IP rate limit).
    failed_logins: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Closed for good: the name, email and password are gone, the row stays so the records of changes and payments still add up.
    closed_on: Mapped[date | None] = mapped_column(Date)


class Category(TimestampMixin, Base):
    __tablename__ = "categories"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="category_status"),
        CheckConstraint(_in("group_key", CATEGORY_GROUPS), name="category_group"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    group_key: Mapped[str] = mapped_column(String(20))
    name_en: Mapped[str] = mapped_column(String(160))
    name_te: Mapped[str | None] = mapped_column(String(160))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")

    places: Mapped[list[Place]] = relationship(back_populates="category")


class Merchant(LocationScoped, TimestampMixin, Base):
    """Shop owner. Owner-only contact details — never exposed publicly."""

    __tablename__ = "merchants"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    phone: Mapped[str] = mapped_column(String(40))
    email: Mapped[str | None] = mapped_column(String(255))

    places: Mapped[list[Place]] = relationship(back_populates="owner")


# The villages or city areas a shop delivers to, besides the one it is in (editors set these).
place_delivery_areas = Table(
    "place_delivery_areas", Base.metadata,
    Column("place_id", ForeignKey("places.id", ondelete="CASCADE"), primary_key=True),
    Column("town_id", ForeignKey("towns.id", ondelete="CASCADE"), primary_key=True, index=True),
)


class Place(LocationScoped, TimestampMixin, Base):
    __tablename__ = "places"
    __table_args__ = (UniqueConstraint("location_id", "slug", name="uq_places_location_slug"),
                      UniqueConstraint("location_id", "import_key", name="uq_place_import_key"),
                      # City imports leave thousands of drafts here; public pages read only the few published places.
                      Index("ix_places_published", "location_id", "category_id", postgresql_where=text("status = 'published'")),
                      CheckConstraint(_in("status", PUBLICATION_STATUSES), name="place_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    import_key: Mapped[str | None] = mapped_column(String(64))
    field_reviews: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    slug: Mapped[str] = mapped_column(String(160))
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))

    name_en: Mapped[str] = mapped_column(String(200))
    name_te: Mapped[str | None] = mapped_column(String(200))
    alt_names: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    summary: Mapped[str | None] = mapped_column(Text)
    description: Mapped[str | None] = mapped_column(Text)

    address: Mapped[str | None] = mapped_column(Text)
    landmark: Mapped[str | None] = mapped_column(String(200))
    locality: Mapped[str | None] = mapped_column(String(120))
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    directions_url: Mapped[str | None] = mapped_column(Text)

    # Public business contact only.
    phone: Mapped[str | None] = mapped_column(String(40))
    whatsapp: Mapped[str | None] = mapped_column(String(40))
    website: Mapped[str | None] = mapped_column(Text)

    # Free-text display rows: [{"label": "Mon–Sat", "value": "9:30 am – 8:30 pm"}]
    hours: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    # Structured rules used for "open now": see app.hours
    opening_hours: Mapped[list[dict]] = mapped_column(JSONB, default=list, server_default="[]")
    # [{"title": "Cotton sarees", "description": "...", "items": ["..."]}]
    offerings: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    # Places to visit: deity, district, highlights, festivals, tips, official site, road distance,
    # sources. See schemas.TravelInfo.
    travel: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")

    source: Mapped[str | None] = mapped_column(Text)
    verified_at: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    is_fictional: Mapped[bool] = mapped_column(Boolean, default=False)

    # Merchant workflow
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("merchants.id"))
    preview_token: Mapped[str | None] = mapped_column(String(64), unique=True)
    contact_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    images_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    owner_approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Pay by UPI: shown as a "Pay" button and QR code. Changes by the owner need an editor's approval.
    upi_id: Mapped[str | None] = mapped_column(String(100))
    # Owner self-service: SHA-256 of the owner's private edit link (the link itself is shown once).
    owner_key_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    # Changes the owner asked for, waiting for an editor: {"phone": "...", "upi_id": "...", ...}
    owner_pending: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    owner_pending_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    stock_pilot: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))  # may list items and take reservations
    enquiries_on: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))  # the owner takes customers' enquiries
    enquiries_asked_on: Mapped[date | None] = mapped_column(Date)  # the day the owner answered "do you want enquiries?"
    first_enquiry_on: Mapped[date | None] = mapped_column(Date)  # stays when the enquiry itself is deleted
    # The village (towns) or area (cities, e.g. Whitefield) the place is in; empty = the main town.
    town_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"), index=True)
    town: Mapped["Town | None"] = relationship(foreign_keys=[town_id], lazy="selectin")
    delivery_areas: Mapped[list["Town"]] = relationship(secondary=place_delivery_areas, lazy="selectin",
                                                         order_by="Town.name_en")
    # Paid "featured" listing: shown first in Shop Listings with a star until this date.
    featured_until: Mapped[date | None] = mapped_column(Date)
    # Apartments: amenities an editor checked (keys in AMENITIES), shown on the public overview.
    amenities: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list, server_default="{}")

    category: Mapped[Category] = relationship(back_populates="places")
    owner: Mapped[Merchant | None] = relationship(back_populates="places")
    photos: Mapped[list[Photo]] = relationship(
        back_populates="place", order_by="Photo.sort_order", cascade="all, delete-orphan"
    )
    terms: Mapped[list[ListingTerm]] = relationship(
        back_populates="place", order_by="ListingTerm.expires_on", cascade="all, delete-orphan"
    )
    screenings: Mapped[list[Screening]] = relationship(
        back_populates="theatre", order_by="Screening.starts_at", cascade="all, delete-orphan"
    )


class ListingTerm(LocationScoped, Base):
    """A paid period for a merchant page. Billing data — never exposed publicly."""

    __tablename__ = "listing_terms"
    __table_args__ = (
        UniqueConstraint("payment_reference", name="uq_listing_terms_payment_reference"),
        CheckConstraint("price_paise >= 0", name="term_price_non_negative"),
        CheckConstraint("expires_on > starts_on", name="term_dates_ordered"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"))
    price_paise: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="INR")
    payment_reference: Mapped[str] = mapped_column(String(120))
    payment_confirmed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    recorded_by_id: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id"))
    starts_on: Mapped[date] = mapped_column(Date)
    expires_on: Mapped[date] = mapped_column(Date)

    place: Mapped[Place] = relationship(back_populates="terms")


class Photo(LocationScoped, TimestampMixin, Base):
    __tablename__ = "photos"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="photo_status"),
        CheckConstraint("focal_x BETWEEN 0 AND 1 AND focal_y BETWEEN 0 AND 1", name="photo_focal"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int | None] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(20), default="landmark")  # landmark | storefront | product | archive
    # For archive photos: when it was taken, as known ("1972", "c. 1960s"), and where the original is held.
    taken_label: Mapped[str | None] = mapped_column(String(60))
    source_url: Mapped[str | None] = mapped_column(Text)
    storage_key: Mapped[str] = mapped_column(String(255))
    # True for photos kept in the repository (frontend/public/assets/photos, listed in photos.json):
    # keys are site paths like "assets/photos/srisailam/gopuram.jpg", served with the website.
    is_static: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    # [{"width": 480, "height": 360, "key": "photos/abc-480.webp"}]
    variants: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)

    caption: Mapped[str | None] = mapped_column(Text)
    alt_text: Mapped[str] = mapped_column(Text)
    credit: Mapped[str] = mapped_column(String(200))
    permission_note: Mapped[str | None] = mapped_column(Text)
    permission_recorded: Mapped[bool] = mapped_column(Boolean, default=False)
    focal_x: Mapped[float] = mapped_column(Float, default=0.5)
    focal_y: Mapped[float] = mapped_column(Float, default=0.5)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    # Then-and-now: on an old (archive) photo, the present-day photo taken from the same spot.
    now_photo_id: Mapped[int | None] = mapped_column(ForeignKey("photos.id", ondelete="SET NULL"))

    place: Mapped[Place | None] = relationship(back_populates="photos")
    now_photo: Mapped["Photo | None"] = relationship(remote_side=[id], foreign_keys=[now_photo_id])


class Slide(LocationScoped, TimestampMixin, Base):
    __tablename__ = "slides"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="slide_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    photo_id: Mapped[int] = mapped_column(ForeignKey("photos.id", ondelete="CASCADE"))
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"))
    title_en: Mapped[str] = mapped_column(String(200))
    title_te: Mapped[str | None] = mapped_column(String(200))
    caption: Mapped[str | None] = mapped_column(Text)
    action_label: Mapped[str] = mapped_column(String(60), default="View place")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")

    photo: Mapped[Photo] = relationship()
    place: Mapped[Place] = relationship()


class Screening(LocationScoped, TimestampMixin, Base):
    __tablename__ = "screenings"

    id: Mapped[int] = mapped_column(primary_key=True)
    theatre_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"))
    film_title: Mapped[str] = mapped_column(String(200))
    language: Mapped[str] = mapped_column(String(40))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    source: Mapped[str | None] = mapped_column(Text)

    theatre: Mapped[Place] = relationship(back_populates="screenings")


class BusRoute(LocationScoped, TimestampMixin, Base):
    __tablename__ = "bus_routes"
    __table_args__ = (UniqueConstraint("location_id", "slug", name="uq_bus_routes_location_slug"), CheckConstraint(_in("status", PUBLICATION_STATUSES), name="bus_route_status"),
                      CheckConstraint("times_source IN ('board', 'counter', 'operator')", name="bus_route_source"))

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(160))
    origin: Mapped[str] = mapped_column(String(120))
    origin_te: Mapped[str | None] = mapped_column(String(120), server_default="పత్తికొండ")
    destination: Mapped[str] = mapped_column(String(120))
    destination_te: Mapped[str | None] = mapped_column(String(120))
    boarding_point: Mapped[str] = mapped_column(String(200))
    boarding_notes: Mapped[str | None] = mapped_column(Text)
    operator: Mapped[str] = mapped_column(String(120))
    booking_url: Mapped[str | None] = mapped_column(Text)
    # Departure times confirmed locally ("06:30"). Empty means travellers must pick a
    # date on the booking provider's site.
    confirmed_departures: Mapped[list[str]] = mapped_column(ARRAY(String(5)), default=list)
    last_checked: Mapped[date | None] = mapped_column(Date)
    # Where the times were read ("board": the timetable at the bus stand); None when not recorded.
    times_source: Mapped[str | None] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(20), default="draft")

    # Usual journey time to the destination, so the site can estimate arrival ("reaches Gooty ~10:15").
    travel_minutes: Mapped[int | None] = mapped_column(Integer)

    departures: Mapped[list[BusDeparture]] = relationship(
        back_populates="route", order_by="BusDeparture.departs", cascade="all, delete-orphan")


BUS_SOURCES = ("board", "counter", "operator")
BUS_TYPES = ("pv", "upv", "exp", "dlx", "sl", "ac", "nonstop", "other")


class BusDeparture(LocationScoped, Base):
    """One timetabled departure from Pattikonda bus station on a route (e.g. 05:30 Palle Velugu to
    Gooty via Tuggali). `days` lists weekdays (Monday = 0); empty means every day."""

    __tablename__ = "bus_departures"
    __table_args__ = (CheckConstraint(_in("bus_type", BUS_TYPES), name="bus_departure_type"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    route_id: Mapped[int] = mapped_column(ForeignKey("bus_routes.id", ondelete="CASCADE"), index=True)
    departs: Mapped[time] = mapped_column(Time)
    bus_type: Mapped[str] = mapped_column(String(10), default="other")
    via: Mapped[str | None] = mapped_column(String(120))
    service_no: Mapped[str | None] = mapped_column(String(20))
    days: Mapped[list[int]] = mapped_column(ARRAY(Integer), default=list)
    note: Mapped[str | None] = mapped_column(String(200))

    route: Mapped[BusRoute] = relationship(back_populates="departures")


class Submission(LocationScoped, TimestampMixin, Base):
    """Private review item. Never changes a listing by itself."""

    __tablename__ = "submissions"
    __table_args__ = (
        CheckConstraint(_in("kind", SUBMISSION_KINDS), name="submission_kind"),
        CheckConstraint(_in("status", SUBMISSION_STATUSES), name="submission_status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    kind: Mapped[str] = mapped_column(String(20))
    place_id: Mapped[int | None] = mapped_column(ForeignKey("places.id", ondelete="SET NULL"))
    message: Mapped[str] = mapped_column(Text)
    reply_contact: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(20), default="new")
    photo_id: Mapped[int | None] = mapped_column(ForeignKey("photos.id", ondelete="SET NULL"))
    editor_note: Mapped[str | None] = mapped_column(Text)  # private, for editors
    # Shown to the person who sent it when they look up their reference ("Phone number corrected").
    public_reply: Mapped[str | None] = mapped_column(String(300))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    place: Mapped[Place | None] = relationship()
    photo: Mapped[Photo | None] = relationship()


class HistoryEntry(LocationScoped, TimestampMixin, Base):
    """A sourced statement about Pattikonda's history, shown on About Us."""

    __tablename__ = "history_entries"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="history_status"),
        CheckConstraint(_in("confidence", HISTORY_CONFIDENCE), name="history_confidence"),
        CheckConstraint(_in("section", HISTORY_SECTIONS), name="history_section"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    section: Mapped[str] = mapped_column(String(20), default="timeline")
    period_label: Mapped[str | None] = mapped_column(String(60))  # "14th century", "1858", "4 April 2022"
    title_en: Mapped[str] = mapped_column(String(200))
    title_te: Mapped[str | None] = mapped_column(String(200))
    body_en: Mapped[str] = mapped_column(Text)
    body_te: Mapped[str | None] = mapped_column(Text)
    confidence: Mapped[str] = mapped_column(String(20), default="reported")
    # [{"title": "...", "url": "...", "note": "..."}] — at least one required to publish
    sources: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    photo_id: Mapped[int | None] = mapped_column(ForeignKey("photos.id", ondelete="SET NULL"))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")

    photo: Mapped[Photo | None] = relationship()


class MarketImport(Base):
    __tablename__ = "market_imports"

    area: Mapped[str] = mapped_column(String(100), primary_key=True)
    requested: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    succeeded: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    report: Mapped[dict] = mapped_column(JSONB)


class MarketPrice(TimestampMixin, Base):
    """Daily wholesale price range at a market, entered by an editor. Rupees per kg, stored in paise."""

    __tablename__ = "market_prices"
    __table_args__ = (
        UniqueConstraint("market", "commodity", "price_date", name="uq_market_price_day"),
        CheckConstraint("min_paise >= 0 AND max_paise >= min_paise", name="price_range"),
        CheckConstraint("modal_paise IS NULL OR (modal_paise BETWEEN min_paise AND max_paise)", name="price_modal"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    market: Mapped[str] = mapped_column(String(80), default="Pattikonda")
    commodity: Mapped[str] = mapped_column(String(40), default="tomato")
    price_date: Mapped[date] = mapped_column(Date)
    min_paise: Mapped[int] = mapped_column(Integer)
    max_paise: Mapped[int] = mapped_column(Integer)
    modal_paise: Mapped[int | None] = mapped_column(Integer)
    observations: Mapped[list[dict] | None] = mapped_column(JSONB)
    note: Mapped[str | None] = mapped_column(Text)
    source: Mapped[str | None] = mapped_column(Text)
    entered_by_id: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id"))


NEWS_SECTIONS = ("cricket", "cinema", "trending", "tirumala", "tech", "jobs", "agri", "health")
ARTICLE_SECTIONS = ("learn",)


class NewsFeed(StateScoped, TimestampMixin, Base):
    """An RSS/Atom feed whose headlines are shown, linking back to the publisher. Its state limits where
    the headlines show (Telugu cinema in Andhra towns, Kannada cinema in Bengaluru); empty = everywhere."""

    __tablename__ = "news_feeds"
    __table_args__ = (CheckConstraint(_in("section", NEWS_SECTIONS), name="feed_section"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    section: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(120))
    url: Mapped[str] = mapped_column(Text, unique=True)
    language: Mapped[str] = mapped_column(String(5), default="en")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    last_fetched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(Text)


class NewsItem(Base):
    """A headline from a feed: title, short plain-text summary and a link. Never the full article."""

    __tablename__ = "news_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    feed_id: Mapped[int] = mapped_column(ForeignKey("news_feeds.id", ondelete="CASCADE"))
    section: Mapped[str] = mapped_column(String(20), index=True)
    title: Mapped[str] = mapped_column(Text)
    summary: Mapped[str | None] = mapped_column(Text)
    url: Mapped[str] = mapped_column(Text, unique=True)
    source_name: Mapped[str | None] = mapped_column(String(160))
    language: Mapped[str] = mapped_column(String(5), default="en")
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    hidden: Mapped[bool] = mapped_column(Boolean, default=False)
    # Place in the feed the last time it was fetched (0 = top) and when that was. Google orders its top stories by
    # importance, so Trending keeps that order instead of re-sorting by time (which buried big stories).
    rank: Mapped[int | None] = mapped_column(Integer)
    seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    feed: Mapped[NewsFeed] = relationship()


class Article(LocationScoped, TimestampMixin, Base):
    """Original editor-written article (the Learn section)."""

    __tablename__ = "articles"
    __table_args__ = (UniqueConstraint("location_id", "slug", name="uq_articles_location_slug"), 
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="article_status"),
        CheckConstraint(_in("section", ARTICLE_SECTIONS), name="article_section"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    section: Mapped[str] = mapped_column(String(20), default="learn")
    slug: Mapped[str] = mapped_column(String(160))
    topic: Mapped[str | None] = mapped_column(String(60))  # e.g. "AI", "Online safety"
    title_en: Mapped[str] = mapped_column(String(200))
    title_te: Mapped[str | None] = mapped_column(String(200))
    summary_en: Mapped[str] = mapped_column(Text)
    summary_te: Mapped[str | None] = mapped_column(Text)
    # Plain text: paragraphs separated by blank lines; lines starting with "## " are headings, "- " are list items.
    body_en: Mapped[str] = mapped_column(Text)
    body_te: Mapped[str | None] = mapped_column(Text)
    sources: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    reading_minutes: Mapped[int] = mapped_column(Integer, default=3)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ---------- Phase 1: audit log & privacy-friendly statistics ----------


class AuditLog(Base):
    """Every editor change: who, what, before and after. Used for the activity log and undo."""

    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id", ondelete="SET NULL"))
    action: Mapped[str] = mapped_column(String(10))  # create | update | delete
    entity: Mapped[str] = mapped_column(String(40))  # table name
    entity_id: Mapped[int | None] = mapped_column(Integer)
    label: Mapped[str | None] = mapped_column(String(200))
    before: Mapped[dict | None] = mapped_column(JSONB)
    after: Mapped[dict | None] = mapped_column(JSONB)
    undone_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # The town the change was made in. Editors see their own town's changes only: a change holds a full copy of the
    # item, and that can be what a resident sent in. Empty on rows from before this was recorded: admins only.
    location_id: Mapped[int | None] = mapped_column(ForeignKey("locations.id", ondelete="CASCADE", name="fk_audit_log_location"), index=True)

    user: Mapped[AdminUser | None] = relationship()


class PageStat(LocationScoped, Base):
    """Daily page-view counts. No IP addresses, cookies or user identifiers are stored."""

    __tablename__ = "page_stats"
    __table_args__ = (UniqueConstraint("location_id", "day", "path", name="uq_page_stat"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    path: Mapped[str] = mapped_column(String(200))
    views: Mapped[int] = mapped_column(Integer, default=0)


class Arrival(LocationScoped, Base):
    """How many page openings a day came from a search engine or an app, by name only (app/found.py)."""

    __tablename__ = "arrivals"
    __table_args__ = (UniqueConstraint("location_id", "day", "source", "path", name="uq_arrival"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    source: Mapped[str] = mapped_column(String(12))
    path: Mapped[str] = mapped_column(String(200))
    people: Mapped[int] = mapped_column(Integer)


class SearchRead(Base):
    """A page of any town that Google or Bing has read, and what it was answered last (app/found.py)."""

    __tablename__ = "search_reads"

    bot: Mapped[str] = mapped_column(String(10), primary_key=True)
    page: Mapped[str] = mapped_column(String(300), primary_key=True)
    reads: Mapped[int] = mapped_column(Integer)
    first_read: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_read: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[int] = mapped_column(SmallInteger)


class ToldBing(Base):
    """A page Bing was told about, and the day that page had changed then (app/tell_bing.py)."""

    __tablename__ = "told_bing"

    page: Mapped[str] = mapped_column(String(300), primary_key=True)
    changed: Mapped[str | None] = mapped_column(String(10))
    told_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class SearchStat(LocationScoped, Base):
    """Daily search counts, to show editors what residents look for (and don't find)."""

    __tablename__ = "search_stats"
    __table_args__ = (UniqueConstraint("location_id", "day", "query", name="uq_search_stat"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    query: Mapped[str] = mapped_column(String(80))
    searches: Mapped[int] = mapped_column(Integer, default=0)
    results: Mapped[int] = mapped_column(Integer, default=0)


# ---------- Phase 2: everyday information ----------


class EssentialNumber(LocationScoped, TimestampMixin, Base):
    """Emergency and helpline numbers shown as tap-to-call buttons."""

    __tablename__ = "essential_numbers"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="number_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    label_en: Mapped[str] = mapped_column(String(120))
    label_te: Mapped[str | None] = mapped_column(String(120))
    number: Mapped[str] = mapped_column(String(30))
    note_en: Mapped[str | None] = mapped_column(Text)
    note_te: Mapped[str | None] = mapped_column(Text)
    scope: Mapped[str] = mapped_column(String(20), default="national")  # national | state | local
    is_emergency: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    # The day an editor last called the number and it answered.
    checked_on: Mapped[date | None] = mapped_column(Date)


NOTICE_KINDS = ("power", "water", "road", "health", "general", "exam")


class Notice(LocationScoped, TimestampMixin, Base):
    """Town notice (power cut, water timing, road closure). Disappears after it ends."""

    __tablename__ = "notices"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="notice_status"),
        CheckConstraint(_in("kind", NOTICE_KINDS), name="notice_kind"),
        CheckConstraint("ends_at IS NULL OR ends_at > starts_at", name="notice_dates"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20), default="general")
    title_en: Mapped[str] = mapped_column(String(200))
    title_te: Mapped[str | None] = mapped_column(String(200))
    body_en: Mapped[str | None] = mapped_column(Text)
    body_te: Mapped[str | None] = mapped_column(Text)
    area: Mapped[str | None] = mapped_column(String(200))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    source: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    # A resident's report (POST /api/notices/report): their phone or email for a follow-up. Editors only.
    reporter_contact: Mapped[str | None] = mapped_column(String(120))
    # When its phone alert went out. Set once, so publishing it again never alerts twice.
    alerted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # The town this belongs to (Tuggali, Maddikera…); empty means Pattikonda itself.
    town_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"), index=True)
    town: Mapped["Town | None"] = relationship(foreign_keys=[town_id], lazy="joined")
    # Posted by an approved residents' association from its private page (see app.routers.societies).
    society_id: Mapped[int | None] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True)
    society: Mapped["Society | None"] = relationship(lazy="joined")


OUTAGE_ANSWERS = ("out", "back")


class OutageAnswer(LocationScoped, Base):
    """A resident's latest answer on a power or water notice: mine is out too, or it's back (see app.area_updates).
    Only keyed hashes of the phone's random id and of the connection are kept, and only for a week."""

    __tablename__ = "outage_answers"
    __table_args__ = (UniqueConstraint("notice_id", "voter_hash", name="uq_outage_answers_voter"),
                      CheckConstraint(_in("answer", OUTAGE_ANSWERS), name="outage_answer"))

    id: Mapped[int] = mapped_column(primary_key=True)
    notice_id: Mapped[int] = mapped_column(ForeignKey("notices.id", ondelete="CASCADE"), index=True)
    answer: Mapped[str] = mapped_column(String(4))
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


EVENT_KINDS = ("festival", "school", "market", "sports", "community", "other")


class Event(LocationScoped, TimestampMixin, Base):
    """Dated event, or a weekly one (weekly_weekday set, Monday = 0)."""

    __tablename__ = "events"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="event_status"),
        CheckConstraint(_in("kind", EVENT_KINDS), name="event_kind"),
        CheckConstraint("weekly_weekday IS NULL OR weekly_weekday BETWEEN 0 AND 6", name="event_weekday"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20), default="other")
    title_en: Mapped[str] = mapped_column(String(200))
    title_te: Mapped[str | None] = mapped_column(String(200))
    description_en: Mapped[str | None] = mapped_column(Text)
    description_te: Mapped[str | None] = mapped_column(Text)
    venue: Mapped[str | None] = mapped_column(String(200))
    place_id: Mapped[int | None] = mapped_column(ForeignKey("places.id", ondelete="SET NULL"))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    all_day: Mapped[bool] = mapped_column(Boolean, default=False)
    weekly_weekday: Mapped[int | None] = mapped_column(Integer)
    source: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    # The town this belongs to (Tuggali, Maddikera…); empty means Pattikonda itself.
    town_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"), index=True)
    town: Mapped["Town | None"] = relationship(foreign_keys=[town_id], lazy="joined")

    place: Mapped[Place | None] = relationship()


class Job(LocationScoped, TimestampMixin, Base):
    """Local job post. Anyone can submit; editors approve before it is shown."""

    __tablename__ = "jobs"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="job_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(160))
    employer: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text)
    location: Mapped[str | None] = mapped_column(String(200))
    pay: Mapped[str | None] = mapped_column(String(120))
    job_type: Mapped[str | None] = mapped_column(String(40))  # full-time, part-time, daily wage
    # Shown publicly once approved: the employer chooses to publish it.
    contact_phone: Mapped[str] = mapped_column(String(40))
    expires_on: Mapped[date] = mapped_column(Date)
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    # Paid highlight: shown first with a star until this date (the poster pays; an editor confirms).
    boosted_until: Mapped[date | None] = mapped_column(Date)
    boost_ref: Mapped[str | None] = mapped_column(String(60))  # UPI reference the poster typed
    boost_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ---------- advertising ----------

AD_PLACEMENTS = ("home", "news", "shops", "learn", "listing", "visit", "property")


class Ad(LocationScoped, TimestampMixin, Base):
    """A sponsored banner sold directly to a local business. Always labelled "Sponsored"."""

    __tablename__ = "ads"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="ad_status"),
        CheckConstraint("ends_on >= starts_on", name="ad_dates"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    advertiser: Mapped[str] = mapped_column(String(160))
    title: Mapped[str] = mapped_column(String(160))  # shown as text under the banner
    alt_text: Mapped[str] = mapped_column(Text)
    link_url: Mapped[str] = mapped_column(Text)
    placements: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list)
    storage_key: Mapped[str] = mapped_column(String(255))
    variants: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)
    starts_on: Mapped[date] = mapped_column(Date)
    ends_on: Mapped[date] = mapped_column(Date)
    price_note: Mapped[str | None] = mapped_column(String(200))  # private: what the advertiser paid
    status: Mapped[str] = mapped_column(String(20), default="draft")
    # Same value on every town's copy when one advertiser runs in several towns (see routers/campaigns.py).
    campaign: Mapped[str | None] = mapped_column(String(32), index=True)
    # SHA-256 of the advertiser's private report link (the link itself is shown once to the admin).
    report_hash: Mapped[str | None] = mapped_column(String(64), unique=True)


class AdStat(LocationScoped, Base):
    """Daily view and click counts per ad. No visitor data is stored."""

    __tablename__ = "ad_stats"
    __table_args__ = (UniqueConstraint("ad_id", "day", name="uq_ad_stat"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    ad_id: Mapped[int] = mapped_column(ForeignKey("ads.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date)
    views: Mapped[int] = mapped_column(Integer, default=0)
    clicks: Mapped[int] = mapped_column(Integer, default=0)


class HealthDay(Base):
    """One India day of totals about the site itself, for admins (app/health_history.py). Nothing about a person."""

    __tablename__ = "health_days"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    requests: Mapped[int] = mapped_column(Integer, server_default="0")
    errors: Mapped[int] = mapped_column(Integer, server_default="0")
    speeds: Mapped[list[int]] = mapped_column(ARRAY(Integer))  # answers per runtime_health.SPEEDS_MS limit
    job_failures: Mapped[int] = mapped_column(Integer, server_default="0")
    connections_peak: Mapped[int] = mapped_column(Integer, server_default="0")
    db_bytes: Mapped[int | None] = mapped_column(BigInteger)
    backup_bytes: Mapped[int | None] = mapped_column(BigInteger)
    transfer: Mapped[list[int] | None] = mapped_column(ARRAY(BigInteger))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SiteSetting(Base):
    """Small key/value settings editable by admins (e.g. Google AdSense)."""

    __tablename__ = "site_settings"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[dict] = mapped_column(JSONB, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class TripPlan(LocationScoped, TimestampMixin, Base):
    """A suggested trip (e.g. a temple circuit): an ordered list of places to visit."""

    __tablename__ = "trip_plans"
    __table_args__ = (UniqueConstraint("location_id", "slug", name="uq_trip_plans_location_slug"), CheckConstraint(_in("status", PUBLICATION_STATUSES), name="trip_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(160))
    title_en: Mapped[str] = mapped_column(String(200))
    title_te: Mapped[str | None] = mapped_column(String(200))
    summary_en: Mapped[str] = mapped_column(Text)
    summary_te: Mapped[str | None] = mapped_column(Text)
    days: Mapped[int] = mapped_column(Integer, default=1)
    stops: Mapped[list[str]] = mapped_column(ARRAY(String(160)), default=list)  # place slugs, in order
    notes_en: Mapped[str | None] = mapped_column(Text)
    notes_te: Mapped[str | None] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")


class Doctor(LocationScoped, TimestampMixin, Base):
    """A doctor and their OPD (outpatient) timings. Only public practice details are stored."""

    __tablename__ = "doctors"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="doctor_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    name_te: Mapped[str | None] = mapped_column(String(160))
    qualification: Mapped[str | None] = mapped_column(String(160))  # e.g. "MBBS, MD (General Medicine)"
    specialty: Mapped[str] = mapped_column(String(40), default="general")
    place_id: Mapped[int | None] = mapped_column(ForeignKey("places.id", ondelete="SET NULL"))  # hospital or clinic
    clinic_text: Mapped[str | None] = mapped_column(String(200))  # when the clinic isn't a listing
    opd_hours: Mapped[list[dict]] = mapped_column(JSONB, default=list)  # app.hours rules
    phone: Mapped[str | None] = mapped_column(String(40))  # clinic/appointment number, public
    languages: Mapped[str | None] = mapped_column(String(120))
    notes_en: Mapped[str | None] = mapped_column(Text)
    notes_te: Mapped[str | None] = mapped_column(Text)
    verified_at: Mapped[date | None] = mapped_column(Date)
    is_fictional: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    # Today's clinic token, updated by the clinic from a private link (only its hash is stored here).
    token_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    token_day: Mapped[date | None] = mapped_column(Date)
    token_now: Mapped[int | None] = mapped_column(Integer)
    token_state: Mapped[str | None] = mapped_column(String(10))  # running / paused / closed
    token_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    place: Mapped[Place | None] = relationship()


PUSH_TOPICS = ("week", "event_eve", "rentals", "notices", "prices", "events", "exams", "morning", "missing", "tirumala", "deadlines", "weather", "tithi", "games")


class PushSubscription(LocationScoped, Base):
    """A browser that asked for notifications. Holds no personal data, only the push service address."""

    __tablename__ = "push_subscriptions"
    __table_args__ = (UniqueConstraint("location_id", "endpoint", name="uq_push_subscriptions_location_endpoint"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    endpoint: Mapped[str] = mapped_column(Text)
    p256dh: Mapped[str] = mapped_column(String(200))
    auth: Mapped[str] = mapped_column(String(100))
    topics: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list)
    lang: Mapped[str] = mapped_column(String(2), default="en")
    # In a city: the area this phone chose (Whitefield…). Notices for an area reach only that area's phones.
    area_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PriceAlert(Base):
    """"Tell me when tomato at Pattikonda goes above ₹20/kg" — sent to one push subscription."""

    __tablename__ = "price_alerts"
    __table_args__ = (CheckConstraint("direction IN ('above', 'below')", name="price_alert_direction"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    subscription_id: Mapped[int] = mapped_column(ForeignKey("push_subscriptions.id", ondelete="CASCADE"), index=True)
    commodity: Mapped[str] = mapped_column(String(40))
    market: Mapped[str] = mapped_column(String(80), default="Pattikonda")
    direction: Mapped[str] = mapped_column(String(10))
    once_available: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    threshold_paise: Mapped[int] = mapped_column(Integer)  # per kg (for quintal crops: rupees per quintal)
    last_sent_on: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    subscription: Mapped[PushSubscription] = relationship()


# ---------- round 8: community board, blood donors, schemes, towns ----------

CLASSIFIED_KINDS = ("lost", "found", "sell", "buy", "rent", "notice", "hire", "work")
# Farm equipment for hire, and farm work (labour available / needed): the "Farm hire" page.
HIRE_ITEMS = ("tractor", "harvester", "sprayer", "rotavator", "cultivator", "trolley", "jcb", "drone", "other")
WORK_ITEMS = ("available", "needed")
RENT_ITEMS = ("house", "room", "pg", "shop", "other")  # "to rent" posts: what is offered
RENT_FOR = ("family", "men", "women", "any")
PRICE_UNITS = ("hour", "acre", "day", "trip")


class Classified(LocationScoped, TimestampMixin, Base):
    """Lost and found, buy and sell, and residents' notices. Editors approve every post first."""

    __tablename__ = "classifieds"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="classified_status"),
        CheckConstraint(_in("kind", CLASSIFIED_KINDS), name="classified_kind"),
        CheckConstraint("price_rupees IS NULL OR price_rupees >= 0", name="classified_price"),
        CheckConstraint("deposit_rupees IS NULL OR deposit_rupees >= 0", name="classified_deposit"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(10))
    title: Mapped[str] = mapped_column(String(140))
    description: Mapped[str] = mapped_column(Text)
    area: Mapped[str | None] = mapped_column(String(120))
    price_rupees: Mapped[int | None] = mapped_column(Integer)
    subtype: Mapped[str | None] = mapped_column(String(20))  # hire: tractor…; work: available / needed
    price_unit: Mapped[str | None] = mapped_column(String(10))  # "per hour", "per acre"…
    # "To rent" posts (price_rupees is the monthly rent): deposit, bedrooms, who it's for, owner or broker.
    deposit_rupees: Mapped[int | None] = mapped_column(Integer)
    bedrooms: Mapped[int | None] = mapped_column(SmallInteger)
    for_whom: Mapped[str | None] = mapped_column(String(10))
    by_owner: Mapped[bool | None] = mapped_column(Boolean)
    # Shown publicly once approved, because the poster asked for it to be shown.
    contact_name: Mapped[str] = mapped_column(String(80))
    contact_phone: Mapped[str] = mapped_column(String(20))
    lang: Mapped[str] = mapped_column(String(2), default="en")
    expires_on: Mapped[date] = mapped_column(Date)
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    # SHA-256 of the poster's private key, used to mark the post resolved or remove it.
    manage_hash: Mapped[str] = mapped_column(String(64))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(20), default="draft")
    # Paid highlight: shown first with a star until this date (the poster pays; an editor confirms).
    boosted_until: Mapped[date | None] = mapped_column(Date)
    boost_ref: Mapped[str | None] = mapped_column(String(60))  # UPI reference the poster typed
    boost_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # The town this belongs to (Tuggali, Maddikera…); empty means Pattikonda itself.
    town_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"), index=True)
    town: Mapped["Town | None"] = relationship(foreign_keys=[town_id], lazy="joined")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    editor_note: Mapped[str | None] = mapped_column(Text)


BLOOD_GROUPS = ("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")


class BloodDonor(LocationScoped, TimestampMixin, Base):
    """Volunteer blood donor. NEVER shown publicly: only editors see this, to call donors when a
    patient needs blood. Name and phone are encrypted at rest (app.security.seal)."""

    __tablename__ = "blood_donors"
    __table_args__ = (UniqueConstraint("location_id", "phone_hash", name="uq_blood_donors_location_phone_hash"), CheckConstraint(_in("blood_group", BLOOD_GROUPS), name="donor_group"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    blood_group: Mapped[str] = mapped_column(String(3), index=True)
    name_sealed: Mapped[str] = mapped_column(Text)
    phone_sealed: Mapped[str] = mapped_column(Text)
    phone_hash: Mapped[str] = mapped_column(String(64))  # finds a donor who wants to leave, without decrypting
    area: Mapped[str | None] = mapped_column(String(120))
    last_donated_on: Mapped[date | None] = mapped_column(Date)
    available: Mapped[bool] = mapped_column(Boolean, default=True)
    consent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_contacted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class BloodRequest(LocationScoped, TimestampMixin, Base):
    """Someone needs blood. Private: editors call matching donors and pass on the number."""

    __tablename__ = "blood_requests"
    __table_args__ = (
        CheckConstraint(_in("blood_group", BLOOD_GROUPS), name="blood_request_group"),
        CheckConstraint("status IN ('new', 'helping', 'done', 'closed')", name="blood_request_status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    blood_group: Mapped[str] = mapped_column(String(3))
    units: Mapped[int] = mapped_column(Integer, default=1)
    hospital: Mapped[str] = mapped_column(String(160))
    needed_by: Mapped[date] = mapped_column(Date)
    contact_sealed: Mapped[str] = mapped_column(Text)  # name and phone of the person asking, encrypted
    status: Mapped[str] = mapped_column(String(10), default="new")


SCHEME_LEVELS = ("central", "state")
SCHEME_TOPICS = ("farmers", "women", "students", "health", "housing", "pensions", "jobs", "other")


class Scheme(StateScoped, TimestampMixin, Base):
    """A government scheme explained in plain English and Telugu, with the official source."""

    __tablename__ = "schemes"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="scheme_status"),
        CheckConstraint(_in("level", SCHEME_LEVELS), name="scheme_level"),
        CheckConstraint(_in("topic", SCHEME_TOPICS), name="scheme_topic"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    level: Mapped[str] = mapped_column(String(10))
    topic: Mapped[str] = mapped_column(String(20))
    name_en: Mapped[str] = mapped_column(String(200))
    name_te: Mapped[str | None] = mapped_column(String(200))
    benefit_en: Mapped[str] = mapped_column(Text)
    benefit_te: Mapped[str | None] = mapped_column(Text)
    who_en: Mapped[str] = mapped_column(Text)
    who_te: Mapped[str | None] = mapped_column(Text)
    how_en: Mapped[str] = mapped_column(Text)
    how_te: Mapped[str | None] = mapped_column(Text)
    documents: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    official_url: Mapped[str] = mapped_column(Text)
    checked_on: Mapped[date] = mapped_column(Date)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")


HOLIDAY_KINDS = ("public", "optional", "bank", "festival")


class Holiday(StateScoped, TimestampMixin, Base):
    """A public holiday, optional holiday, bank holiday or festival day, from a list an editor names
    (state government order, RBI bank holiday list). Each row belongs to one state; name_te is in that
    state's language."""

    __tablename__ = "holidays"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="holiday_status"),
        CheckConstraint(_in("kind", HOLIDAY_KINDS), name="holiday_kind"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    name_en: Mapped[str] = mapped_column(String(160))
    name_te: Mapped[str | None] = mapped_column(String(160))  # the state's own language (Telugu, Kannada)
    kind: Mapped[str] = mapped_column(String(10), default="public")
    source: Mapped[str] = mapped_column(String(300))
    status: Mapped[str] = mapped_column(String(20), default="draft")


class Town(LocationScoped, TimestampMixin, Base):
    """A nearby town or mandal centre the site covers, besides Pattikonda itself."""

    __tablename__ = "towns"
    __table_args__ = (UniqueConstraint("location_id", "slug", name="uq_towns_location_slug"), CheckConstraint(_in("status", PUBLICATION_STATUSES), name="town_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(80))
    name_en: Mapped[str] = mapped_column(String(120))
    name_te: Mapped[str | None] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(20), default="mandal")  # mandal centre, village, town; "area" in a city
    mandal: Mapped[str | None] = mapped_column(String(120))
    summary_en: Mapped[str | None] = mapped_column(Text)
    summary_te: Mapped[str | None] = mapped_column(Text)
    road_km: Mapped[float | None] = mapped_column(Float)  # by road from Pattikonda, when checked
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    source: Mapped[str | None] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")


class ContentReport(LocationScoped, Base):
    """A visitor flagged a community board post or job as a scam or unsuitable. Stores only a keyed hash
    of the visitor's address (to stop one person reporting many times), never the address itself."""

    __tablename__ = "content_reports"
    __table_args__ = (
        UniqueConstraint("target_kind", "target_id", "reporter_hash", name="uq_content_report"),
        CheckConstraint("target_kind IN ('board', 'job', 'wish', 'news', 'question', 'answer', 'property', 'notice', 'memory', 'contest', 'review', 'member')", name="content_report_kind"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    target_kind: Mapped[str] = mapped_column(String(10))
    target_id: Mapped[int] = mapped_column(Integer, index=True)
    reason: Mapped[str] = mapped_column(String(20))
    detail: Mapped[str | None] = mapped_column(String(500))
    reporter_hash: Mapped[str] = mapped_column(String(64))
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class VisitStat(LocationScoped, Base):
    """Daily visitor totals. Each browser keeps only its own first-visit date (on the phone) and says
    once a day whether it is new or returning; no identifiers, cookies or IP addresses are stored."""

    __tablename__ = "visit_stats"
    __table_args__ = (UniqueConstraint("location_id", "day", name="uq_visit_stat"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[date] = mapped_column(Date)
    visitors: Mapped[int] = mapped_column(Integer, default=0)
    returning: Mapped[int] = mapped_column(Integer, default=0)


GREETING_KINDS = ("birthday", "wedding", "anniversary", "achievement", "wish", "condolence")


class Greeting(LocationScoped, TimestampMixin, Base):
    """Wishes (birthday, wedding, anniversary, achievement) and condolences (శ్రద్ధాంజలి), posted by
    families and friends. An editor approves each one; it drops off after its end date. The poster's
    phone stays private. "Featured" (highlighted at the top) is set by an editor, e.g. after a UPI payment."""

    __tablename__ = "greetings"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="greeting_status"),
        CheckConstraint(_in("kind", GREETING_KINDS), name="greeting_kind"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(15))
    person_name: Mapped[str] = mapped_column(String(120))
    message: Mapped[str] = mapped_column(Text)
    from_text: Mapped[str | None] = mapped_column(String(200))  # "With love from the Reddy family"
    event_date: Mapped[date | None] = mapped_column(Date)       # birthday, wedding day, date of passing
    age: Mapped[int | None] = mapped_column(Integer)            # condolences
    place: Mapped[str | None] = mapped_column(String(120))
    details: Mapped[str | None] = mapped_column(Text)           # e.g. dates of rituals, for condolences
    photo_key: Mapped[str | None] = mapped_column(String(255))
    photo_variants: Mapped[list[dict]] = mapped_column(JSONB, default=list, server_default="[]")
    photo_width: Mapped[int | None] = mapped_column(Integer)
    photo_height: Mapped[int | None] = mapped_column(Integer)
    contact_phone: Mapped[str] = mapped_column(String(20))      # private, for the editors
    lang: Mapped[str] = mapped_column(String(2), default="te")
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    manage_hash: Mapped[str] = mapped_column(String(64))
    expires_on: Mapped[date] = mapped_column(Date)
    featured: Mapped[bool] = mapped_column(Boolean, default=False)
    payment_ref: Mapped[str | None] = mapped_column(String(60))  # UPI reference the poster entered, for editors to check
    status: Mapped[str] = mapped_column(String(20), default="draft")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    editor_note: Mapped[str | None] = mapped_column(Text)


BUS_STATUSES = ("left", "late", "cancelled", "crowded")


class BusReport(LocationScoped, Base):
    """A passenger's report on today's run of a timetabled bus ("left", "late 20 min", "cancelled",
    "crowded"). One report per person per bus per day (a later one replaces it). No identity is
    stored: only a keyed hash of the internet address, to count each person once."""

    __tablename__ = "bus_reports"
    __table_args__ = (
        UniqueConstraint("departure_id", "day", "reporter_hash", name="uq_bus_report"),
        CheckConstraint(_in("status", BUS_STATUSES), name="bus_report_status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    departure_id: Mapped[int] = mapped_column(ForeignKey("bus_departures.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    status: Mapped[str] = mapped_column(String(10))
    late_minutes: Mapped[int | None] = mapped_column(Integer)
    reporter_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


NEWS_CATEGORIES = ("town", "school", "sports", "health", "farming", "heritage", "other")


class LocalNews(LocationScoped, TimestampMixin, Base):
    """News sent in by residents (road works, school achievements, events). An editor checks and
    publishes each item. The sender's phone stays private; their name is shown only if they want."""

    __tablename__ = "local_news"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="local_news_status"),
        CheckConstraint(_in("category", NEWS_CATEGORIES), name="local_news_category"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    category: Mapped[str] = mapped_column(String(10), default="town")
    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(Text)
    place: Mapped[str | None] = mapped_column(String(120))
    reporter_name: Mapped[str | None] = mapped_column(String(80))  # shown as "Sent by", only if given
    contact_phone: Mapped[str] = mapped_column(String(20))           # private
    lang: Mapped[str] = mapped_column(String(2), default="te")
    photo_key: Mapped[str | None] = mapped_column(String(255))
    photo_variants: Mapped[list[dict]] = mapped_column(JSONB, default=list, server_default="[]")
    photo_width: Mapped[int | None] = mapped_column(Integer)
    photo_height: Mapped[int | None] = mapped_column(Integer)
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    manage_hash: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(20), default="draft")
    # The town this belongs to (Tuggali, Maddikera…); empty means Pattikonda itself.
    town_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"), index=True)
    town: Mapped["Town | None"] = relationship(foreign_keys=[town_id], lazy="joined")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    editor_note: Mapped[str | None] = mapped_column(Text)


SPORTS = ("cricket", "kabaddi", "volleyball", "kho-kho", "other")
MATCH_STATUSES = ("upcoming", "live", "finished", "abandoned")


class Tournament(LocationScoped, TimestampMixin, Base):
    """A local tournament. Editors create it; the organiser can get a private link to add matches and
    update scores (like shop owner links, only a hash of the key is stored)."""

    __tablename__ = "tournaments"
    __table_args__ = (UniqueConstraint("location_id", "slug", name="uq_tournaments_location_slug"), 
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="tournament_status"),
        CheckConstraint(_in("sport", SPORTS), name="tournament_sport"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120))
    name: Mapped[str] = mapped_column(String(160))
    name_te: Mapped[str | None] = mapped_column(String(160))
    sport: Mapped[str] = mapped_column(String(15), default="cricket")
    place: Mapped[str | None] = mapped_column(String(160))
    organiser: Mapped[str | None] = mapped_column(String(160))
    starts_on: Mapped[date | None] = mapped_column(Date)
    ends_on: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(Text)
    organiser_key_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    status: Mapped[str] = mapped_column(String(20), default="draft")

    matches: Mapped[list[Match]] = relationship(back_populates="tournament", order_by="Match.starts_at", cascade="all, delete-orphan")


class Match(LocationScoped, TimestampMixin, Base):
    __tablename__ = "matches"
    __table_args__ = (CheckConstraint(_in("status", MATCH_STATUSES), name="match_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    tournament_id: Mapped[int] = mapped_column(ForeignKey("tournaments.id", ondelete="CASCADE"), index=True)
    team_a: Mapped[str] = mapped_column(String(80))
    team_b: Mapped[str] = mapped_column(String(80))
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    stage: Mapped[str | None] = mapped_column(String(40))   # "League", "Semi-final", "Final"
    score_a: Mapped[str | None] = mapped_column(String(40))  # "142/6 (15)" or "38"
    score_b: Mapped[str | None] = mapped_column(String(40))
    result: Mapped[str | None] = mapped_column(String(200))  # "Pattikonda XI won by 23 runs"
    status: Mapped[str] = mapped_column(String(10), default="upcoming")

    tournament: Mapped[Tournament] = relationship(back_populates="matches")


# ---------- Milestone 3: first income ----------

class ShopOffer(LocationScoped, TimestampMixin, Base):
    """An offer from a listed shop ("Diwali sale, 20% off"), sent from the owner's private link or
    added by an editor. Shown in the live feed, on /offers and on the shop page once an editor
    publishes it (normally after the small fee is paid)."""

    __tablename__ = "shop_offers"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="offer_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    title_te: Mapped[str | None] = mapped_column(String(160))
    details: Mapped[str | None] = mapped_column(Text)
    starts_on: Mapped[date] = mapped_column(Date)
    ends_on: Mapped[date] = mapped_column(Date)
    payment_ref: Mapped[str | None] = mapped_column(String(60))  # UPI reference the owner typed
    status: Mapped[str] = mapped_column(String(20), default="draft")
    in_plan: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")  # covered by the shop's monthly plan
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    editor_note: Mapped[str | None] = mapped_column(Text)

    place: Mapped[Place] = relationship()


class Sponsorship(LocationScoped, TimestampMixin, Base):
    """ "Sponsored by" line on the daily morning card, for a day or a week."""

    __tablename__ = "sponsorships"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="sponsorship_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    sponsor_name: Mapped[str] = mapped_column(String(80))
    sponsor_name_te: Mapped[str | None] = mapped_column(String(120))
    tagline: Mapped[str | None] = mapped_column(String(80))   # "Gold and silver since 1985"
    tagline_te: Mapped[str | None] = mapped_column(String(120))
    place_id: Mapped[int | None] = mapped_column(ForeignKey("places.id", ondelete="SET NULL"))
    starts_on: Mapped[date] = mapped_column(Date)
    ends_on: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    campaign: Mapped[str | None] = mapped_column(String(32), index=True)

    place: Mapped[Place | None] = relationship()


PAYMENT_KINDS = ("offer", "sponsor", "featured", "wish", "listing", "ad", "plan", "highlight", "other")


class Payment(LocationScoped, Base):
    """Money received, recorded by an editor (the site never handles money itself: people pay the
    site's UPI ID and an editor checks the bank app). Powers Editor → Income."""

    __tablename__ = "payments"
    __table_args__ = (CheckConstraint(_in("kind", PAYMENT_KINDS), name="payment_kind"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(10))
    amount_rupees: Mapped[int] = mapped_column(Integer)
    payer: Mapped[str] = mapped_column(String(160))
    reference: Mapped[str | None] = mapped_column(String(60))
    note: Mapped[str | None] = mapped_column(String(300))
    received_on: Mapped[date] = mapped_column(Date)
    recorded_by_id: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # The local editor's share of this sale, in percent, fixed when it was recorded (the town's rate that
    # day). Empty when an admin recorded it or the town has no revenue share. See app/routers/earnings.py.
    share_pct: Mapped[int | None] = mapped_column(Integer)


class EditorPayout(LocationScoped, Base):
    """Money paid to a local editor for their share of a month's sales, with the UPI reference."""

    __tablename__ = "editor_payouts"

    id: Mapped[int] = mapped_column(primary_key=True)
    editor_id: Mapped[int] = mapped_column(ForeignKey("admin_users.id", ondelete="RESTRICT"), index=True)
    month: Mapped[str] = mapped_column(String(7))  # "2026-12"
    amount_rupees: Mapped[int] = mapped_column(Integer)
    reference: Mapped[str] = mapped_column(String(60))
    paid_on: Mapped[date] = mapped_column(Date)
    paid_by_id: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


# ---------- Milestone 4: weddings and farmers ----------

WEDDING_CATEGORIES = ("function-halls", "caterers", "tent-houses", "photographers", "purohits", "band-dj", "beauty-mehendi")
# Besides every shop, the services whose owner may choose to take enquiries. Nothing medical, financial or official: people
# would write private things in the message.
ENQUIRY_SERVICES = ("agri-services", "auto-repair", "gyms-yoga", "pet-care", "salons")
HALL_DAY_STATUSES = ("booked", "tentative")


class HallDate(LocationScoped, Base):
    """A function hall's booked (or provisionally held) day, kept by the hall owner from their private
    link, or by an editor. Days not listed are shown as free."""

    __tablename__ = "hall_dates"
    __table_args__ = (UniqueConstraint("place_id", "day", name="uq_hall_day"),
                      CheckConstraint(_in("status", HALL_DAY_STATUSES), name="hall_day_status"))

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(10), default="booked")


ENQUIRY_STATUSES = ("new", "seen", "forwarded", "closed")


class Enquiry(LocationScoped, Base):
    """ "Send enquiry" to a wedding service (hall, caterer, photographer…), or to a shop whose owner takes enquiries. The phone number is sealed
    (encrypted); only the business (from its private link) and editors can read it."""

    __tablename__ = "enquiries"
    __table_args__ = (CheckConstraint(_in("status", ENQUIRY_STATUSES), name="enquiry_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    phone_sealed: Mapped[str] = mapped_column(Text)
    event_date: Mapped[date | None] = mapped_column(Date)
    guests: Mapped[int | None] = mapped_column(Integer)
    message: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="new")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    place: Mapped[Place] = relationship()


# ---------- Banks and IFSC codes ----------

class BankBranch(LocationScoped, TimestampMixin, Base):
    """A bank branch in or near Pattikonda with its IFSC and MICR codes, from RBI's IFSC list and
    checked by editors. Shown on /banks (people often need the IFSC for a money transfer)."""

    __tablename__ = "bank_branches"
    __table_args__ = (UniqueConstraint("location_id", "ifsc", name="uq_bank_branches_location_ifsc"), CheckConstraint(_in("status", PUBLICATION_STATUSES), name="bank_branch_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    ifsc: Mapped[str] = mapped_column(String(11))
    bank: Mapped[str] = mapped_column(String(120))
    bank_te: Mapped[str | None] = mapped_column(String(160))
    branch: Mapped[str] = mapped_column(String(120))
    area: Mapped[str] = mapped_column(String(80), default="Pattikonda")  # town the branch is in
    address: Mapped[str | None] = mapped_column(Text)
    phone: Mapped[str | None] = mapped_column(String(40))
    micr: Mapped[str | None] = mapped_column(String(9))
    swift: Mapped[str | None] = mapped_column(String(11))
    neft: Mapped[bool] = mapped_column(Boolean, default=True)
    rtgs: Mapped[bool] = mapped_column(Boolean, default=True)
    imps: Mapped[bool] = mapped_column(Boolean, default=True)
    upi: Mapped[bool] = mapped_column(Boolean, default=True)
    has_atm: Mapped[bool | None] = mapped_column(Boolean)  # None = not checked yet
    note: Mapped[str | None] = mapped_column(Text)
    source: Mapped[str | None] = mapped_column(Text)
    checked_on: Mapped[date | None] = mapped_column(Date)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")


# ---------- Milestone 7: how-to guides for certificates and documents ----------

class Guide(StateScoped, TimestampMixin, Base):
    """ "How to get an income certificate" and similar: where to apply, what to bring, steps and the
    official website. Kept short and checked by editors; rules change, so every guide says to confirm
    at the village/ward secretariat."""

    __tablename__ = "guides"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="guide_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    icon: Mapped[str] = mapped_column(String(8), default="📄")
    title_en: Mapped[str] = mapped_column(String(160))
    title_te: Mapped[str | None] = mapped_column(String(200))
    summary_en: Mapped[str] = mapped_column(Text)
    summary_te: Mapped[str | None] = mapped_column(Text)
    where_en: Mapped[str] = mapped_column(Text)
    where_te: Mapped[str | None] = mapped_column(Text)
    documents: Mapped[list[dict]] = mapped_column(JSONB, default=list)  # [{"en": ..., "te": ...}]
    steps: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    tips_en: Mapped[str | None] = mapped_column(Text)
    tips_te: Mapped[str | None] = mapped_column(Text)
    online_url: Mapped[str | None] = mapped_column(Text)
    online_label: Mapped[str | None] = mapped_column(String(120))
    directory_category: Mapped[str | None] = mapped_column(String(120))  # where to go, e.g. "sachivalayam"
    checked_on: Mapped[date | None] = mapped_column(Date)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")


# ---------- Milestone 8: Ask the town ----------

QUESTION_TOPICS = ("health", "education", "government", "farming", "shopping", "transport", "other")


class Question(LocationScoped, TimestampMixin, Base):
    """A resident's question to the town ("Which doctor sees children on Sunday?"). Shown after an
    editor checks it; anyone can answer, editors' answers are marked."""

    __tablename__ = "questions"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="question_status"),
                      CheckConstraint(_in("topic", QUESTION_TOPICS), name="question_topic"))

    id: Mapped[int] = mapped_column(primary_key=True)
    topic: Mapped[str] = mapped_column(String(12), default="other")
    title: Mapped[str] = mapped_column(String(200))
    details: Mapped[str | None] = mapped_column(Text)
    asker_name: Mapped[str | None] = mapped_column(String(80))
    sender_hash: Mapped[str | None] = mapped_column(String(64))  # keyed hash of the phone's random id, so a reader can hide this person's posts
    lang: Mapped[str] = mapped_column(String(2), default="te")
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    manage_hash: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(20), default="draft")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    town_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"), index=True)
    town: Mapped["Town | None"] = relationship(foreign_keys=[town_id], lazy="joined")

    answers: Mapped[list["Answer"]] = relationship(back_populates="question", order_by="Answer.id", cascade="all, delete-orphan")


class Answer(LocationScoped, Base):
    __tablename__ = "answers"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="answer_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"), index=True)
    body: Mapped[str] = mapped_column(Text)
    name: Mapped[str | None] = mapped_column(String(80))
    sender_hash: Mapped[str | None] = mapped_column(String(64))  # as on Question
    by_editor: Mapped[bool] = mapped_column(Boolean, default=False)
    helpful: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    question: Mapped[Question] = relationship(back_populates="answers")


class AnswerVote(LocationScoped, Base):
    """One "this helped" per person per answer."""

    __tablename__ = "answer_votes"
    __table_args__ = (UniqueConstraint("answer_id", "voter_hash", name="uq_answer_vote"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    answer_id: Mapped[int] = mapped_column(ForeignKey("answers.id", ondelete="CASCADE"))
    voter_hash: Mapped[str] = mapped_column(String(64))


MISSING_KINDS = ("person", "animal")


class MissingAlert(LocationScoped, TimestampMixin, Base):
    """A missing person or animal. An editor calls the family before publishing (and, for a person,
    asks whether the police have been told); published alerts go to phones that chose "missing"."""

    __tablename__ = "missing_alerts"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="missing_status"),
                      CheckConstraint(_in("kind", MISSING_KINDS), name="missing_kind"))

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(10), default="person")
    name: Mapped[str] = mapped_column(String(120))  # person's name, or "Brown buffalo" for an animal
    age: Mapped[int | None] = mapped_column(Integer)
    description: Mapped[str] = mapped_column(Text)  # what they look like, clothes, marks
    last_seen_place: Mapped[str] = mapped_column(String(200))
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    contact_name: Mapped[str] = mapped_column(String(80))
    contact_phone: Mapped[str] = mapped_column(String(20))  # shown publicly, with the family's consent
    police_station: Mapped[str | None] = mapped_column(String(160))
    photo_key: Mapped[str | None] = mapped_column(String(255))
    photo_variants: Mapped[list[dict]] = mapped_column(JSONB, default=list, server_default="[]")
    photo_width: Mapped[int | None] = mapped_column(Integer)
    photo_height: Mapped[int | None] = mapped_column(Integer)
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    manage_hash: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(20), default="draft")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    found_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_on: Mapped[date] = mapped_column(Date)


class Poll(LocationScoped, TimestampMixin, Base):
    """A simple town poll ("Which road needs repair first?"), made by editors. One vote per person."""

    __tablename__ = "polls"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="poll_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    question_en: Mapped[str] = mapped_column(String(200))
    question_te: Mapped[str | None] = mapped_column(String(300))
    options: Mapped[list[dict]] = mapped_column(JSONB, default=list)  # [{"en": .., "te": ..}]
    closes_on: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PollVote(LocationScoped, Base):
    __tablename__ = "poll_votes"
    __table_args__ = (UniqueConstraint("poll_id", "voter_hash", name="uq_poll_vote"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    poll_id: Mapped[int] = mapped_column(ForeignKey("polls.id", ondelete="CASCADE"), index=True)
    option: Mapped[int] = mapped_column(Integer)
    voter_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


# ---------- Milestone 9: steady income ----------

SHOP_PLANS = ("plus", "premium")


class ShopPlan(LocationScoped, TimestampMixin, Base):
    """A shop's monthly plan: featured in Shop Listings, plus a number of offers each month included
    (and, for Premium, a morning card sponsor day each month, scheduled by editors)."""

    __tablename__ = "shop_plans"
    __table_args__ = (CheckConstraint(_in("plan", SHOP_PLANS), name="shop_plan_kind"),
                      CheckConstraint(_in("status", PUBLICATION_STATUSES), name="shop_plan_status"))

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    plan: Mapped[str] = mapped_column(String(10))
    starts_on: Mapped[date] = mapped_column(Date)
    ends_on: Mapped[date] = mapped_column(Date)
    offers_per_month: Mapped[int] = mapped_column(Integer)
    monthly_rupees: Mapped[int] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(String(300))
    status: Mapped[str] = mapped_column(String(20), default="published")

    place: Mapped[Place] = relationship()


PLAN_WANTS = (*SHOP_PLANS, "stop")
TRIAL_PRICES = (0, 199, 499, 999)  # rupees a month; docs/KODIGEHALLI_PILOT.md, section 8. A question, not a price list.


class ShopPlanAsk(LocationScoped, Base):
    """What an owner asked for on their private page: to start (or extend) a plan, or to stop it. An editor calls them and
    does it. One open request per shop."""

    __tablename__ = "shop_plan_asks"
    __table_args__ = (CheckConstraint(_in("want", PLAN_WANTS), name="shop_plan_ask_want"),
                      CheckConstraint("months BETWEEN 1 AND 12", name="shop_plan_ask_months"))

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), unique=True)
    want: Mapped[str] = mapped_column(String(10))
    months: Mapped[int] = mapped_column(Integer, default=1)
    asked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    place: Mapped[Place] = relationship()


class ShopPriceAnswer(LocationScoped, Base):
    """What an owner said they would pay each month, before anything new is sold. One answer per shop; they can change it.
    Editors see only totals."""

    __tablename__ = "shop_price_answers"
    __table_args__ = (CheckConstraint("rupees IN (0, 199, 499, 999)", name="shop_price_answer_rupees"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), unique=True)
    rupees: Mapped[int] = mapped_column(Integer)
    answered_on: Mapped[date] = mapped_column(Date)


# "card" and "message": visits to a shop's page from its printed QR code, or from a message the owner shared.
# "invite": visits to "Is this yours?" pages from an invitation; target 1 is a printed card, 2 a WhatsApp message.
PROMO_KINDS = ("offer", "sponsor", "featured", "place", "board", "job", "share", "card", "message", "invite")


class PromoStat(LocationScoped, Base):
    """Daily views and taps (call, WhatsApp, link) for paid placements and shop pages, for the
    reports shown to sponsors and shop owners. Counts only: no visitor details are stored."""

    __tablename__ = "promo_stats"
    __table_args__ = (UniqueConstraint("location_id", "kind", "target_id", "day", name="uq_promo_stat"),
                      CheckConstraint(_in("kind", PROMO_KINDS), name="promo_kind"))

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(10))
    target_id: Mapped[int] = mapped_column(Integer)
    day: Mapped[date] = mapped_column(Date, index=True)
    views: Mapped[int] = mapped_column(Integer, default=0)
    clicks: Mapped[int] = mapped_column(Integer, default=0)


class WeeklyDigest(LocationScoped, TimestampMixin, Base):
    """"This week in <town>" at /this-week, ready to forward on WhatsApp. The site writes and refreshes it from what is
    published (app/week_page.py, by_site) until an editor saves their own text. text_te is in the town's local
    language (Kannada for Karnataka towns)."""

    __tablename__ = "weekly_digests"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="digest_status"),
        UniqueConstraint("location_id", "week_start", name="digest_week"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    week_start: Mapped[date] = mapped_column(Date)  # a Monday
    text_en: Mapped[str] = mapped_column(Text)
    text_te: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    by_site: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))


class Train(LocationScoped, TimestampMixin, Base):
    """A train that stops at the town's railway station, entered by an editor from the Indian Railways
    timetable (the source is named). `days` are the weekdays it is at THIS station (Monday = 0; empty
    means daily). `arrives` is empty where the train starts here, `departs` where it ends here."""

    __tablename__ = "trains"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="train_status"),
                      CheckConstraint("arrives IS NOT NULL OR departs IS NOT NULL", name="train_time"))

    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(String(10))
    name: Mapped[str] = mapped_column(String(120))
    name_te: Mapped[str | None] = mapped_column(String(160))
    origin: Mapped[str] = mapped_column(String(80))
    destination: Mapped[str] = mapped_column(String(80))
    arrives: Mapped[time | None] = mapped_column(Time)
    departs: Mapped[time | None] = mapped_column(Time)
    days: Mapped[list[int]] = mapped_column(ARRAY(Integer), default=list)
    platform: Mapped[str | None] = mapped_column(String(10))
    # Main places after this station: [{"place": "Hyderabad", "at": "23:55", "day": 0}], day 1 is the next day
    calls: Mapped[list[dict]] = mapped_column(JSONB, default=list, server_default="[]")
    station: Mapped[str | None] = mapped_column(String(8))  # its code, in a town with more than one
    note: Mapped[str | None] = mapped_column(String(200))
    source: Mapped[str] = mapped_column(String(300))
    verified_at: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="draft")


SOCIETY_STATUSES = ("pending", "approved", "suspended")


class Society(LocationScoped, TimestampMixin, Base):
    """An apartment or residents' association that posts notices for its own building or area (water
    tanker, power shutdown, AGM). It asks to join; an editor calls the contact, approves it and sends a
    private link. Its notices then go live at once, marked with its name; editors can remove any of them
    or suspend the association. The contact's phone is sealed (encrypted)."""

    __tablename__ = "societies"
    __table_args__ = (CheckConstraint(_in("status", SOCIETY_STATUSES), name="society_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    area_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"), index=True)
    address: Mapped[str | None] = mapped_column(String(200))
    homes: Mapped[int | None] = mapped_column(Integer)
    contact_name: Mapped[str] = mapped_column(String(80))
    phone_sealed: Mapped[str] = mapped_column(Text)
    message: Mapped[str | None] = mapped_column(Text)
    key_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    status: Mapped[str] = mapped_column(String(10), default="pending")
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    editor_note: Mapped[str | None] = mapped_column(String(300))
    # The association turns on its members-only space itself (pilot M8); off until it does.
    members_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")

    area: Mapped["Town | None"] = relationship(lazy="joined")


# ---------- Tirumala: when TTD opens ticket bookings ----------

TTD_KINDS = ("special_entry", "srivani", "seniors", "seva_dip", "seva", "angapradakshinam", "rooms", "other")


class TtdRelease(TimestampMixin, Base):
    """When TTD opens online booking for a month (₹300 darshan, sevas, rooms…), copied by an editor from
    TTD's own announcement. The same for every town. Drafts until an editor has checked the source."""

    __tablename__ = "ttd_releases"
    __table_args__ = (CheckConstraint(_in("kind", TTD_KINDS), name="ttd_kind"),
                      CheckConstraint(_in("status", PUBLICATION_STATUSES), name="ttd_status"))

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20))
    title_en: Mapped[str] = mapped_column(String(160))
    title_te: Mapped[str | None] = mapped_column(String(200))
    for_month: Mapped[date | None] = mapped_column(Date)  # the month of darshan, as its first day
    opens_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    note: Mapped[str | None] = mapped_column(String(300))
    source: Mapped[str] = mapped_column(String(300))  # e.g. the news.tirumala.org press note
    status: Mapped[str] = mapped_column(String(10), default="draft")


# ---------- Tirumala: fees, each tied to an official TTD page that is re-read every day ----------

TTD_FEE_CATEGORIES = ("darshan", "seva", "prasadam", "donation", "rooms", "other")


class TtdFee(TimestampMixin, Base):
    """A TTD fee (₹300 darshan, ₹50 laddu…) as an editor read it on an official TTD page. The page is
    re-read daily (see TtdPage); if the prices on it change, the fee is flagged until checked again."""

    __tablename__ = "ttd_fees"
    __table_args__ = (CheckConstraint(_in("category", TTD_FEE_CATEGORIES), name="ttd_fee_category"),
                      CheckConstraint(_in("status", PUBLICATION_STATUSES), name="ttd_fee_status"))

    id: Mapped[int] = mapped_column(primary_key=True)
    category: Mapped[str] = mapped_column(String(20))
    name_en: Mapped[str] = mapped_column(String(160))
    name_te: Mapped[str | None] = mapped_column(String(200))
    amount: Mapped[int] = mapped_column(Integer)  # rupees
    unit_en: Mapped[str | None] = mapped_column(String(80))  # "per person"
    unit_te: Mapped[str | None] = mapped_column(String(100))
    note: Mapped[str | None] = mapped_column(String(300))
    source_url: Mapped[str] = mapped_column(Text)  # an official TTD page
    verified_at: Mapped[date | None] = mapped_column(Date)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(10), default="draft")


class TtdPage(Base):
    """What the daily check last saw on an official TTD page: the rupee amounts on it, and when they changed."""

    __tablename__ = "ttd_pages"

    url: Mapped[str] = mapped_column(Text, primary_key=True)
    amounts: Mapped[list[int]] = mapped_column(JSONB, default=list)
    text_hash: Mapped[str | None] = mapped_column(String(64))
    checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error: Mapped[str | None] = mapped_column(Text)


DEADLINE_KINDS = ("exam", "admission", "scheme", "documents", "tax", "other")


class Deadline(StateScoped, TimestampMixin, Base):
    """A last date people must not miss: an exam application, a school or college admission, a scheme
    application, a document drive (ration card e-KYC, Aadhaar linking) or a tax filing. Each names the
    official page it was read from and stays a draft until an editor has checked it there. Empty state =
    applies in every state (central exams such as NEET, income tax)."""

    __tablename__ = "deadlines"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="deadline_status"),
        CheckConstraint(_in("kind", DEADLINE_KINDS), name="deadline_kind"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(12), default="exam")
    title_en: Mapped[str] = mapped_column(String(200))
    title_te: Mapped[str | None] = mapped_column(String(240))  # the state's own language (Telugu, Kannada)
    body_en: Mapped[str | None] = mapped_column(Text)  # who it is for, what to keep ready, fee
    body_te: Mapped[str | None] = mapped_column(Text)
    title_kn: Mapped[str | None] = mapped_column(String(240))  # Kannada, for rows that apply in every state
    body_kn: Mapped[str | None] = mapped_column(Text)
    opens_on: Mapped[date | None] = mapped_column(Date)
    last_day: Mapped[date] = mapped_column(Date, index=True)
    source_url: Mapped[str] = mapped_column(Text)
    checked_on: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="draft")


class GameResult(LocationScoped, Base):
    """One anonymous finish of a daily game (no name, phone or device id): only for "312 played today" and
    "faster than 68% of the town". Kept 90 days (see app/routers/games.py)."""

    __tablename__ = "game_results"

    id: Mapped[int] = mapped_column(primary_key=True)
    game: Mapped[str] = mapped_column(String(20))
    day: Mapped[date] = mapped_column(Date)
    seconds: Mapped[int] = mapped_column(Integer)
    hints: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ContestEntry(LocationScoped, Base):
    """A photo sent for the town's weekly photo contest (see app/routers/contest.py). Shown only after an
    editor approves it; rejected entries are deleted with their files."""

    __tablename__ = "contest_entries"
    __table_args__ = (CheckConstraint("status in ('pending', 'approved')", name="contest_entry_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    week: Mapped[date] = mapped_column(Date, index=True)  # the Monday the contest week starts
    name: Mapped[str] = mapped_column(String(60))
    caption: Mapped[str | None] = mapped_column(String(200))
    storage_key: Mapped[str] = mapped_column(String(255))
    variants: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    sender_hash: Mapped[str] = mapped_column(String(64))  # keyed hash of the phone's random id, to allow 2 a week
    send_id: Mapped[str | None] = mapped_column(String(36))  # the same each time a phone tries again, so a photo is kept once
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ContestVote(LocationScoped, Base):
    """One phone's vote in one contest week (it can move its vote). Only keyed hashes are kept."""

    __tablename__ = "contest_votes"
    __table_args__ = (UniqueConstraint("location_id", "week", "voter_hash", name="uq_contest_votes_voter"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    week: Mapped[date] = mapped_column(Date)
    entry_id: Mapped[int] = mapped_column(ForeignKey("contest_entries.id", ondelete="CASCADE"), index=True)
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PlaceConfirm(LocationScoped, Base):
    """A resident tapped "✅ Still right" on a listing. Three different phones (from at least two
    connections) since the last check renew its last-checked date; see app/routers/confirm.py.
    Only keyed hashes of the phone's random id and of the connection are kept."""

    __tablename__ = "place_confirms"
    __table_args__ = (UniqueConstraint("place_id", "voter_hash", name="uq_place_confirms_voter"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    day: Mapped[date] = mapped_column(Date)


CONFIRM_KINDS = ("bus", "number")


class RecordConfirm(LocationScoped, Base):
    """A resident tapped "✅ Still right" on a bus route's timings or a local phone number. Same rule as
    PlaceConfirm: three different phones (from at least two connections) since the last check renew the
    record's last-checked date. `record_id` is the route's or number's id (no foreign key, so one table
    serves both; rows for a deleted record are simply never read)."""

    __tablename__ = "record_confirms"
    __table_args__ = (UniqueConstraint("kind", "record_id", "voter_hash", name="uq_record_confirms_voter"),
                      CheckConstraint(_in("kind", CONFIRM_KINDS), name="record_confirm_kind"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(10))
    record_id: Mapped[int] = mapped_column(Integer, index=True)
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    day: Mapped[date] = mapped_column(Date)


# ---------- Towns that fill themselves in (residents check, no editor needed) ----------

PLACE_CHECK_ANSWERS = ("yes", "no")


class PlaceCheck(LocationScoped, Base):
    """A resident's answer on a draft place imported from OpenStreetMap: is it really there and open?
    Three different phones from at least two connections agreeing publish it (or hide it); see
    app/routers/autofill.py. Only keyed hashes of the phone's random id and of the connection are kept."""

    __tablename__ = "place_checks"
    __table_args__ = (UniqueConstraint("place_id", "voter_hash", name="uq_place_checks_voter"),
                      CheckConstraint(_in("answer", PLACE_CHECK_ANSWERS), name="place_check_answer"))

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    answer: Mapped[str] = mapped_column(String(3))
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    day: Mapped[date] = mapped_column(Date)


class BusTimeTip(LocationScoped, Base):
    """A resident says a bus leaves for a place at a time. When three different phones (two connections)
    give the same place and time (to 5 minutes) within 30 days, the departure is added to the timetable,
    marked as reported by residents."""

    __tablename__ = "bus_time_tips"
    __table_args__ = (UniqueConstraint("location_id", "destination_key", "departs", "voter_hash", name="uq_bus_time_tip"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    destination_key: Mapped[str] = mapped_column(String(120), index=True)
    departs: Mapped[time] = mapped_column(Time)
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    day: Mapped[date] = mapped_column(Date)
    added_departure_id: Mapped[int | None] = mapped_column(ForeignKey("bus_departures.id", ondelete="SET NULL"))


class PhoneTip(LocationScoped, Base):
    """A resident says a shop's phone number is wrong: here is the right one (or, phone empty: it doesn't work).
    Three different phones (two connections) giving the same answer within 60 days change the listing;
    the number it replaced is kept on the tips (previous_phone) so an editor can put it back."""

    __tablename__ = "phone_tips"
    __table_args__ = (UniqueConstraint("place_id", "voter_hash", name="uq_phone_tips_voter"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    phone: Mapped[str | None] = mapped_column(String(15))  # 10 digits; None = "this number doesn't work"
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    day: Mapped[date] = mapped_column(Date)
    applied_on: Mapped[date | None] = mapped_column(Date)
    previous_phone: Mapped[str | None] = mapped_column(String(40))


VOLUNTEER_STATUSES = ("new", "contacted", "accepted", "declined")


class VolunteerApplication(LocationScoped, TimestampMixin, Base):
    """Someone offers to be their town's editor ("Become your town's editor"). Admins see the offers from
    every town, call the person and, if it fits, add them from the Users tab while in that town. Offers not
    taken up are deleted 90 days after they were closed (or 180 days after they came in)."""

    __tablename__ = "volunteer_applications"
    __table_args__ = (CheckConstraint(_in("status", VOLUNTEER_STATUSES), name="volunteer_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(15))
    email: Mapped[str | None] = mapped_column(String(255))
    languages: Mapped[str] = mapped_column(String(40))  # "te,en" etc.
    hours: Mapped[str] = mapped_column(String(20))  # "1-2" | "3-5" | "6+" hours a week
    about: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(12), default="new")
    closed_on: Mapped[date | None] = mapped_column(Date)


class MetalRate(LocationScoped, TimestampMixin, Base):
    """A jeweller's gold and silver rate for one day, entered by the shop itself through its private
    owner link (no editor work). One row per shop per day; a later entry the same day replaces it.
    Rupees, as the shop quotes them: 22K and 24K gold per gram, silver per kilogram."""

    __tablename__ = "metal_rates"
    __table_args__ = (UniqueConstraint("place_id", "day", name="uq_metal_rate_place_day"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    gold22: Mapped[int | None] = mapped_column(Integer)
    gold24: Mapped[int | None] = mapped_column(Integer)
    silver: Mapped[int | None] = mapped_column(Integer)
    place: Mapped["Place"] = relationship()


# ---------- property: houses, rooms, PGs and shops to rent; houses, plots, land and shops for sale ----------

PROPERTY_DEALS = ("rent", "sale")
PROPERTY_KINDS = ("house", "plot", "land", "commercial", "room", "pg", "other")  # "other": old rental posts only
RENT_KINDS = ("house", "room", "pg", "commercial")
SALE_KINDS = ("house", "plot", "land", "commercial")
PROPERTY_POSTERS = ("owner", "broker", "builder")
SIZE_UNITS = ("sqft", "sqyd", "acre", "cent")
FACINGS = ("east", "west", "north", "south", "ne", "nw", "se", "sw")


class PropertyDealer(LocationScoped, TimestampMixin, Base):
    """A broker or layout builder on the paid monthly plan: more listings at once, a badge with their
    firm's name, and one private link to post and manage all of them."""

    __tablename__ = "property_dealers"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="property_dealer_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    firm: Mapped[str | None] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20))
    is_builder: Mapped[bool] = mapped_column(Boolean, default=False)
    key_hash: Mapped[str | None] = mapped_column(String(64), unique=True)  # SHA-256 of the private link's key
    plan_until: Mapped[date] = mapped_column(Date)
    max_listings: Mapped[int] = mapped_column(SmallInteger, default=15)
    note: Mapped[str | None] = mapped_column(String(300))
    status: Mapped[str] = mapped_column(String(20), default="published")


class Property(LocationScoped, TimestampMixin, Base):
    """One house, room, plot, piece of land or shop to rent or for sale. Goes on the site at once when it
    passes the automatic checks (sensible price, limits per phone, no links, no repeats); three reports from
    different people hide it until an editor looks."""

    __tablename__ = "properties"
    __table_args__ = (
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="property_status"),
        CheckConstraint(_in("deal", PROPERTY_DEALS), name="property_deal"),
        CheckConstraint(_in("kind", PROPERTY_KINDS), name="property_kind"),
        CheckConstraint(_in("poster_type", PROPERTY_POSTERS), name="property_poster"),
        CheckConstraint("price_rupees >= 0", name="property_price"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    deal: Mapped[str] = mapped_column(String(4), index=True)
    kind: Mapped[str] = mapped_column(String(12), index=True)
    title: Mapped[str] = mapped_column(String(140))
    description: Mapped[str] = mapped_column(Text)
    locality: Mapped[str | None] = mapped_column(String(120))  # street, colony or landmark
    # The village or city area (empty: the town itself).
    town_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"), index=True)
    town: Mapped["Town | None"] = relationship(foreign_keys=[town_id], lazy="joined")
    price_rupees: Mapped[int] = mapped_column(BigInteger)  # rent: a month; sale: the full price
    negotiable: Mapped[bool] = mapped_column(Boolean, default=False)
    deposit_rupees: Mapped[int | None] = mapped_column(Integer)  # rent only
    size_value: Mapped[float | None] = mapped_column(Float)
    size_unit: Mapped[str | None] = mapped_column(String(5))
    bedrooms: Mapped[int | None] = mapped_column(SmallInteger)
    for_whom: Mapped[str | None] = mapped_column(String(10))  # rooms and PGs
    facing: Mapped[str | None] = mapped_column(String(5))
    approval_note: Mapped[str | None] = mapped_column(String(80))  # "DTCP LP 12/2024", as the seller gives it
    poster_type: Mapped[str] = mapped_column(String(8), default="owner")
    dealer_id: Mapped[int | None] = mapped_column(ForeignKey("property_dealers.id", ondelete="SET NULL"), index=True)
    dealer: Mapped[PropertyDealer | None] = relationship(lazy="joined")
    contact_name: Mapped[str] = mapped_column(String(80))
    contact_phone: Mapped[str] = mapped_column(String(20), index=True)
    photos: Mapped[list[dict]] = mapped_column(JSONB, default=list)  # [{key, variants, width, height}]
    lang: Mapped[str] = mapped_column(String(2), default="en")
    expires_on: Mapped[date] = mapped_column(Date)
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    manage_hash: Mapped[str] = mapped_column(String(64))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # rented out or sold
    status: Mapped[str] = mapped_column(String(20), default="published")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    editor_note: Mapped[str | None] = mapped_column(Text)
    boosted_until: Mapped[date | None] = mapped_column(Date)
    boost_ref: Mapped[str | None] = mapped_column(String(60))
    boost_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    views: Mapped[int] = mapped_column(Integer, default=0)
    calls: Mapped[int] = mapped_column(Integer, default=0)


class InstaPost(LocationScoped, TimestampMixin, Base):
    """An Instagram post about the town, shown on the site as a link and (when the visitor taps "Show")
    Instagram's own embed. Only the post's address is kept, never its photo or text, so the post stays
    the creator's. Editors add posts directly; residents suggest them and an editor approves."""

    __tablename__ = "insta_posts"
    __table_args__ = (
        UniqueConstraint("location_id", "shortcode", name="uq_insta_posts_location_shortcode"),
        CheckConstraint(_in("status", PUBLICATION_STATUSES), name="insta_post_status"),
        CheckConstraint(_in("source", ("editor", "resident")), name="insta_post_source"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    shortcode: Mapped[str] = mapped_column(String(40))  # the code in instagram.com/p/<code>/
    kind: Mapped[str] = mapped_column(String(8), default="p")  # "p" (post) or "reel"
    handle: Mapped[str | None] = mapped_column(String(40))  # the creator's @name, without the @
    note: Mapped[str | None] = mapped_column(String(300))  # one line about the post, in our words
    source: Mapped[str] = mapped_column(String(10), default="editor")
    submitter_contact: Mapped[str | None] = mapped_column(String(120))  # private: only editors see it
    status: Mapped[str] = mapped_column(String(20), default="draft")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ---------- 90s Memories ----------

class MemoryVote(LocationScoped, Base):
    """One "I remember!" tap on a 90s card, at most one per device (hashed IP) per card. Only counts are shown."""

    __tablename__ = "memory_votes"
    __table_args__ = (UniqueConstraint("card", "voter_hash", name="uq_memory_vote"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    card: Mapped[str] = mapped_column(String(40), index=True)
    voter_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Memory(LocationScoped, TimestampMixin, Base):
    """A resident's memory of the town in the old days, with an optional old photo. An editor approves each one;
    the sender's phone stays private."""

    __tablename__ = "memories"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="memory_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    body: Mapped[str] = mapped_column(Text)
    place: Mapped[str | None] = mapped_column(String(120))
    year_text: Mapped[str | None] = mapped_column(String(40))      # "around 1994", as the sender wrote it
    name: Mapped[str | None] = mapped_column(String(80))           # shown, if given
    photo_key: Mapped[str | None] = mapped_column(String(255))
    photo_variants: Mapped[list[dict]] = mapped_column(JSONB, default=list, server_default="[]")
    photo_width: Mapped[int | None] = mapped_column(Integer)
    photo_height: Mapped[int | None] = mapped_column(Integer)
    contact_phone: Mapped[str] = mapped_column(String(20))         # private, for the editors
    lang: Mapped[str] = mapped_column(String(2), default="te")
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ---------- Feedback ----------

FEEDBACK_WANTS = ("prices", "doctors", "buses", "jobs", "shops", "news", "alerts", "other")


class Feedback(LocationScoped, Base):
    """What a visitor thinks of the site: a 1-4 emoji rating, what they want added, and an optional note.
    Only editors see it. Name and phone are optional (asked only if they want a reply)."""

    __tablename__ = "feedback"
    __table_args__ = (CheckConstraint("rating BETWEEN 1 AND 4", name="feedback_rating"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    rating: Mapped[int] = mapped_column(Integer)                    # 1 🙁 · 2 😐 · 3 🙂 · 4 😍
    wants: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list, server_default="{}")
    body: Mapped[str | None] = mapped_column(Text)
    page: Mapped[str | None] = mapped_column(String(120))          # where they were when they sent it
    name: Mapped[str | None] = mapped_column(String(80))
    contact_phone: Mapped[str | None] = mapped_column(String(20))   # private, only if they want a reply
    lang: Mapped[str] = mapped_column(String(2), default="te")
    done: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    done_on: Mapped[date | None] = mapped_column(Date)  # deleted 180 days later (app/retention_people.py)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)


# ---------- Home services (plumbers, electricians and others, booked by time slot) ----------

HOME_SERVICE_SKILLS = ("plumber", "mechanic", "electrician", "carpenter", "painter", "mason", "ac-repair", "appliance-repair",
                       "borewell-motor", "welder", "house-cleaning", "pest-control", "beautician", "mehendi", "cook",
                       "driver", "tailor")
HOME_SERVICE_SLOTS = ("08-11", "11-14", "14-17", "17-20")
BOOKING_STATUSES = ("requested", "accepted", "declined", "cancelled", "done")
OPEN_BOOKING_STATUSES = ("requested", "accepted")


class ServiceWorker(LocationScoped, TimestampMixin, Base):
    """A local worker (plumber, electrician, beautician...) residents can book by time slot. Workers sign up
    themselves; nothing shows until an editor approves them. They manage bookings with a private link."""

    __tablename__ = "service_workers"
    __table_args__ = (CheckConstraint(_in("status", PUBLICATION_STATUSES), name="service_worker_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(20), index=True)
    skills: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default="[]")
    area: Mapped[str | None] = mapped_column(String(120))             # where they work, as they wrote it
    about: Mapped[str | None] = mapped_column(Text)
    charges: Mapped[str | None] = mapped_column(String(160))          # "Visit ₹150, then by the job"
    years: Mapped[int | None] = mapped_column(Integer)
    photo_key: Mapped[str | None] = mapped_column(String(255))
    photo_variants: Mapped[list[dict]] = mapped_column(JSONB, default=list, server_default="[]")
    photo_width: Mapped[int | None] = mapped_column(Integer)
    photo_height: Mapped[int | None] = mapped_column(Integer)
    off_days: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default="[]")  # ISO dates they can't work
    verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")  # an editor saw their ID
    lang: Mapped[str] = mapped_column(String(2), default="te")
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    manage_hash: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(20), default="draft")
    rating_sum: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    rating_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    jobs_done: Mapped[int] = mapped_column(Integer, default=0, server_default="0")


class ServiceBooking(LocationScoped, TimestampMixin, Base):
    """A resident's booking of one worker for one slot on one day. One open booking per worker per slot."""

    __tablename__ = "service_bookings"
    __table_args__ = (
        CheckConstraint(_in("status", BOOKING_STATUSES), name="service_booking_status"),
        CheckConstraint(_in("slot", HOME_SERVICE_SLOTS), name="service_booking_slot"),
        Index("uq_service_booking_open_slot", "worker_id", "day", "slot", unique=True,
              postgresql_where=text("status IN ('requested', 'accepted')")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    worker_id: Mapped[int] = mapped_column(ForeignKey("service_workers.id", ondelete="CASCADE"), index=True)
    skill: Mapped[str] = mapped_column(String(40))
    day: Mapped[date] = mapped_column(Date, index=True)
    slot: Mapped[str] = mapped_column(String(5))
    name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(20))                    # shown only to the booked worker
    area: Mapped[str | None] = mapped_column(String(120))
    address: Mapped[str | None] = mapped_column(String(240))          # shown to the worker once they accept
    problem: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="requested")
    worker_note: Mapped[str | None] = mapped_column(String(240))      # "Bring the tap", "Can't come, try Ravi"
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    resident_hash: Mapped[str] = mapped_column(String(64))
    stars: Mapped[int | None] = mapped_column(Integer)
    review: Mapped[str | None] = mapped_column(Text)
    review_hidden: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))  # after reports; the stars still count
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


CLAIM_STATUSES = ("pending", "approved", "rejected")
CLAIM_ROLES = ("owner", "manager", "family", "staff")


INVITE_MARKS = ("invited", "refused", "closed")


class OwnerInvite(LocationScoped, Base):
    """What an editor noted about a place of the map list (area_places.ref_id) while inviting owners: invited, not
    interested, or closed for good. About the place only: nothing about the owner is kept."""

    __tablename__ = "owner_invites"
    __table_args__ = (UniqueConstraint("location_id", "ref_id", name="uq_owner_invite"),
                      CheckConstraint(_in("mark", INVITE_MARKS), name="owner_invite_mark"))

    id: Mapped[int] = mapped_column(primary_key=True)
    ref_id: Mapped[str] = mapped_column(String(64))
    mark: Mapped[str] = mapped_column(String(10))
    marked_on: Mapped[date] = mapped_column(Date)


SPECIALTIES = ("general", "paediatrics", "gynaecology", "orthopaedics", "dental", "eye", "ent", "skin", "cardiology", "surgery", "psychiatry", "ayush")
TIMING_ROLES = ("priest", "committee", "doctor", "staff")


class TimingReport(LocationScoped, Base):
    """Timings a temple, church, mosque or clinic sent about itself (routers/send_timings.py). It waits here until an
    editor has called the sealed phone, and is deleted when they decide."""

    __tablename__ = "timing_reports"
    __table_args__ = (CheckConstraint("kind IN ('worship', 'clinic')", name="timing_report_kind"),
                      CheckConstraint(_in("role", TIMING_ROLES), name="timing_report_role"))

    id: Mapped[int] = mapped_column(primary_key=True)
    place: Mapped[str] = mapped_column(String(160))  # a page's slug, or the map list's ref_id
    name: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(10))
    hours: Mapped[list[dict]] = mapped_column(JSONB, default=list)  # app.hours rules
    note: Mapped[str | None] = mapped_column(String(300))
    role: Mapped[str] = mapped_column(String(10))
    phone_sealed: Mapped[str] = mapped_column(Text)
    phone_hash: Mapped[str] = mapped_column(String(64), index=True)
    doctor: Mapped[str | None] = mapped_column(String(160))
    qualification: Mapped[str | None] = mapped_column(String(160))
    specialty: Mapped[str | None] = mapped_column(String(40))
    public_phone: Mapped[str | None] = mapped_column(String(40))  # the clinic's own number, to show on the site
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PlaceClaim(LocationScoped, Base):
    """A business owner asks to manage their listing ("Is this your business?"). An editor calls them on the
    sealed phone, checks they really run it, then approves: that makes the private owner link (owner.py),
    shown once to the editor to send. Rejected claims keep the editor's note. Nothing public changes here."""

    __tablename__ = "place_claims"
    __table_args__ = (CheckConstraint(_in("status", CLAIM_STATUSES), name="place_claim_status"),
                      CheckConstraint("place_id IS NOT NULL OR ref_id IS NOT NULL", name="place_claim_target"),
                      CheckConstraint(_in("role", CLAIM_ROLES), name="place_claim_role"))

    id: Mapped[int] = mapped_column(primary_key=True)
    # Empty while a claim on an open map place (ref_id, area_places) waits: approving makes its listing.
    place_id: Mapped[int | None] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    ref_id: Mapped[str | None] = mapped_column(String(64))
    name: Mapped[str] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(10), default="owner")
    phone_sealed: Mapped[str] = mapped_column(Text)
    phone_hash: Mapped[str] = mapped_column(String(64), index=True)
    note: Mapped[str | None] = mapped_column(String(500))
    status: Mapped[str] = mapped_column(String(10), default="pending")
    editor_note: Mapped[str | None] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    place: Mapped["Place | None"] = relationship(lazy="joined")


MEMBER_STATUSES = ("pending", "approved", "removed")
SPACE_POST_KINDS = ("announcement", "maintenance", "event", "buy-sell", "discussion")


class SocietyMember(LocationScoped, Base):
    """A resident asking to join their association's members-only space. The association (not the site's
    editors) approves them and sends a private member link. Name and sealed phone only: no flat numbers."""

    __tablename__ = "society_members"
    __table_args__ = (CheckConstraint(_in("status", MEMBER_STATUSES), name="society_member_status"),
                      UniqueConstraint("society_id", "phone_hash", name="uq_society_members_phone"))

    id: Mapped[int] = mapped_column(primary_key=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    phone_sealed: Mapped[str] = mapped_column(Text)
    phone_hash: Mapped[str] = mapped_column(String(64))
    note: Mapped[str | None] = mapped_column(String(300))
    status: Mapped[str] = mapped_column(String(10), default="pending")
    key_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    removed_on: Mapped[date | None] = mapped_column(Date)  # deleted 90 days later (app/retention_people.py)


class SocietyPost(LocationScoped, Base):
    """A post in an association's members-only space. Never public: not in notices, search, the sitemap,
    the feed or assistant answers. member_id is empty when the association itself posted."""

    __tablename__ = "society_posts"
    __table_args__ = (CheckConstraint(_in("kind", SPACE_POST_KINDS), name="society_post_kind"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"), index=True)
    member_id: Mapped[int | None] = mapped_column(ForeignKey("society_members.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(14), default="discussion")
    body: Mapped[str] = mapped_column(Text)
    removed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    market: Mapped[dict | None] = mapped_column(JSONB)
    market_photo: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    member: Mapped["SocietyMember | None"] = relationship(lazy="joined")


# ---------- Neighbourhood pilot fieldwork (docs/KODIGEHALLI_PILOT.md) ----------

# Apartment amenities editors can tick. Keys only; labels live in the frontend.
AMENITIES = ("lift", "power-backup", "security", "cctv", "parking", "visitor-parking", "water-24h", "borewell",
             "rainwater", "gym", "pool", "clubhouse", "play-area", "garden", "ev-charging", "intercom")

LEAD_STATUSES = ("needs_review", "confirmed", "rejected", "added")


class FieldLead(LocationScoped, TimestampMixin, Base):
    """A research lead for the pilot (a row of the KRP review sheet). Never public. A map reference is a
    lead only: a reviewer visits, records the entrance pin, address and PIN, then an editor adds it as a
    draft listing."""

    __tablename__ = "field_leads"
    __table_args__ = (UniqueConstraint("location_id", "ref", name="uq_field_leads_ref"),
                      CheckConstraint(_in("status", LEAD_STATUSES), name="field_lead_status"))

    id: Mapped[int] = mapped_column(primary_key=True)
    ref: Mapped[str] = mapped_column(String(20))
    category_hint: Mapped[str] = mapped_column(String(60))
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(200))
    area_hint: Mapped[str | None] = mapped_column(String(120))
    pin_lead: Mapped[str | None] = mapped_column(String(6))
    source_url: Mapped[str | None] = mapped_column(Text)
    extra_source: Mapped[str | None] = mapped_column(Text)
    research_date: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(14), default="needs_review")
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    address: Mapped[str | None] = mapped_column(Text)
    pin: Mapped[str | None] = mapped_column(String(6))
    reviewer: Mapped[str | None] = mapped_column(String(80))
    checked_on: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(Text)
    place_id: Mapped[int | None] = mapped_column(ForeignKey("places.id", ondelete="SET NULL"))
    category: Mapped["Category | None"] = relationship(lazy="joined")
    place: Mapped["Place | None"] = relationship(lazy="joined")


STREET_STATUSES = ("todo", "in_progress", "done")
STREET_ZONES = ("unknown", "core", "extended", "outside")


class SurveyStreet(LocationScoped, TimestampMixin, Base):
    """A street or block in the pilot and how far its survey has got."""

    __tablename__ = "survey_streets"
    __table_args__ = (UniqueConstraint("location_id", "name", name="uq_survey_streets_name"),
                      CheckConstraint(_in("status", STREET_STATUSES), name="survey_street_status"),
                      CheckConstraint(_in("zone", STREET_ZONES), name="survey_street_zone"))

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    zone: Mapped[str] = mapped_column(String(10), default="unknown")
    status: Mapped[str] = mapped_column(String(12), default="todo")
    reviewer: Mapped[str | None] = mapped_column(String(80))
    categories: Mapped[str | None] = mapped_column(String(300))  # what to survey there, free text
    surveyed_on: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(Text)


class MarketEnquiry(LocationScoped, Base):
    """The two parties are the asker and the author of the linked post."""
    __tablename__ = "market_enquiries"
    __table_args__ = (Index("uq_market_pending", "post_id", "asker_id", unique=True,
                            postgresql_where=text("reply IS NULL")),)

    id: Mapped[int] = mapped_column(primary_key=True)
    post_id: Mapped[int] = mapped_column(ForeignKey("society_posts.id", ondelete="CASCADE"), index=True)
    asker_id: Mapped[int] = mapped_column(ForeignKey("society_members.id", ondelete="CASCADE"), index=True)
    question: Mapped[str] = mapped_column(String(16))
    reply: Mapped[str | None] = mapped_column(String(16))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class MarketPickup(LocationScoped, Base):
    __tablename__ = "market_pickups"

    post_id: Mapped[int] = mapped_column(ForeignKey("society_posts.id", ondelete="CASCADE"), primary_key=True)
    enquiry_id: Mapped[int] = mapped_column(ForeignKey("market_enquiries.id", ondelete="CASCADE"), unique=True)
    version: Mapped[str] = mapped_column(String(32))
    area: Mapped[str] = mapped_column(String(16))
    start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    author_done: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    asker_done: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")


class ShopPositionTip(LocationScoped, Base):
    """A resident standing at a shop from the Kodigehalli local list says "I'm here": the phone's own GPS fix.
    Only our own reports are kept; nothing comes from Google. See routers/positions.py for when it counts."""

    __tablename__ = "shop_position_tips"
    __table_args__ = (UniqueConstraint("location_id", "ref_id", "voter_hash", name="uq_shop_position_tips_voter"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    ref_id: Mapped[str] = mapped_column(String(64), index=True)  # the local list's id (osm-…, ChIJ…, resident-…)
    lat: Mapped[float] = mapped_column(Float)
    lon: Mapped[float] = mapped_column(Float)
    accuracy: Mapped[int] = mapped_column(Integer)  # metres, as the phone reported it
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    day: Mapped[date] = mapped_column(Date)
    used_on: Mapped[date | None] = mapped_column(Date)


class ShopPosition(LocationScoped, Base):
    """The accepted position of a local-list place: two phones agreeing on the spot, or an editor standing there."""

    __tablename__ = "shop_positions"
    __table_args__ = (UniqueConstraint("location_id", "ref_id", name="uq_shop_positions_ref"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    ref_id: Mapped[str] = mapped_column(String(64))
    lat: Mapped[float] = mapped_column(Float)
    lon: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(20))  # "editor", "photo" (an editor's photo of the board) or "residents"
    saved_on: Mapped[date] = mapped_column(Date)
    saved_by: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id", ondelete="SET NULL"))


class AreaPlace(LocationScoped, Base):
    """One place from an area's reference list (data/places/<area>.json), loaded at start-up by app.area_places.
    The file says where its position came from (pos_source) and how far off it may be (pos_accuracy, metres);
    a saved ShopPosition (editor or residents standing there) beats it. Rows dropped from the file are kept, inactive."""

    __tablename__ = "area_places"
    __table_args__ = (UniqueConstraint("location_id", "area", "ref_id", name="uq_area_places_area_ref"),  # a place can be in two nearby areas
                      Index("ix_area_places_geo", "location_id", "lat", "lon"),  # /api/nearby
                      Index("ix_area_places_cat_geo", "location_id", "category", "lat", "lon"),  # one category nearby
                      Index("ix_area_places_ref", "location_id", "ref_id"))  # places with a saved position

    id: Mapped[int] = mapped_column(primary_key=True)
    ref_id: Mapped[str] = mapped_column(String(64))
    area: Mapped[str] = mapped_column(String(64), index=True)
    list: Mapped[str] = mapped_column(String(20))  # retail, places or education (which site list shows it)
    name: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(40))
    type: Mapped[str] = mapped_column(String(40))
    locality: Mapped[str] = mapped_column(String(200))
    band: Mapped[int] = mapped_column(Integer)  # metres from the area's anchor, rounded up
    lat: Mapped[float | None] = mapped_column(Float)
    lon: Mapped[float | None] = mapped_column(Float)
    pos_source: Mapped[str | None] = mapped_column(String(20))  # pilot, osm, overture or estimate
    pos_accuracy: Mapped[int | None] = mapped_column(Integer)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    # "check": found only by its name in the map data (scripts/area_import.py --rescue); shown once residents or an
    # editor confirm it. decided: "confirmed" or "hidden", set by those answers and never by the file sync.
    check: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    decided: Mapped[str | None] = mapped_column(String(10))
    decided_on: Mapped[date | None] = mapped_column(Date)
    # Hidden because three phones (two connections) said it's closed or not at that spot, or an editor did.
    # Kept, not deleted, so an editor can restore it; the file sync never touches these.
    gone_on: Mapped[date | None] = mapped_column(Date)
    gone_by: Mapped[str | None] = mapped_column(String(10))  # residents or editor
    # The name as it sounds (app/soundkey.py), for city search. Set with the name; bulk writes go through area_places.fill_keys.
    name_key: Mapped[str | None] = mapped_column(Text)

    @validates("name")
    def _sound(self, _attr, name):
        from .soundkey import key

        self.name_key = key(name or "")
        return name


class AreaName(LocationScoped, Base):
    """A city area's name in the city's own language, checked or corrected by an editor who reads it (app.city_check).
    Used instead of the name that came with the map data. ``name`` is the area's English name in the city list."""

    __tablename__ = "area_names"
    __table_args__ = (UniqueConstraint("location_id", "name", name="uq_area_names_name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    name_local: Mapped[str] = mapped_column(String(120))
    checked_by_id: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id", ondelete="SET NULL"))
    checked_on: Mapped[date] = mapped_column(Date)


AREA_CHECK_ANSWERS = ("yes", "no")


class AreaPlaceCheck(LocationScoped, Base):
    """A resident's answer on an area place marked "check": is this really an apartment, here? Three phones from at
    least two connections agreeing confirm it (or hide it); an editor's answer decides at once. Only keyed hashes of
    the phone's random id and of the connection are kept."""

    __tablename__ = "area_place_checks"
    __table_args__ = (UniqueConstraint("area_place_id", "voter_hash", name="uq_area_place_checks_voter"),
                      CheckConstraint(_in("answer", AREA_CHECK_ANSWERS), name="area_place_check_answer"))

    id: Mapped[int] = mapped_column(primary_key=True)
    area_place_id: Mapped[int] = mapped_column(ForeignKey("area_places.id", ondelete="CASCADE"), index=True)
    answer: Mapped[str] = mapped_column(String(3))
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    day: Mapped[date] = mapped_column(Date)


class PinLink(LocationScoped, Base):
    """A one-time link an editor sends a shop owner (WhatsApp): opened at the shop, one tap saves its position.
    Only the SHA-256 of the key is kept; the key travels after "#" so it never reaches server logs."""

    __tablename__ = "pin_links"

    id: Mapped[int] = mapped_column(primary_key=True)
    key_hash: Mapped[str] = mapped_column(String(64), unique=True)
    ref_id: Mapped[str] = mapped_column(String(64), index=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id", ondelete="SET NULL"))
    created_on: Mapped[date] = mapped_column(Date)
    expires_on: Mapped[date] = mapped_column(Date)
    used_on: Mapped[date | None] = mapped_column(Date)


AREA_GONE_REASONS = ("closed", "moved")


class AreaPlaceGone(LocationScoped, Base):
    """A resident's "Not here / closed" on a listed place: closed for good, or not at the spot shown. Three phones
    from at least two connections hide the place; an editor hides or restores at once. Only keyed hashes of the
    phone's random id and of the connection are kept."""

    __tablename__ = "area_place_gone"
    __table_args__ = (UniqueConstraint("area_place_id", "voter_hash", name="uq_area_place_gone_voter"),
                      CheckConstraint(_in("reason", AREA_GONE_REASONS), name="area_place_gone_reason"))

    id: Mapped[int] = mapped_column(primary_key=True)
    area_place_id: Mapped[int] = mapped_column(ForeignKey("area_places.id", ondelete="CASCADE"), index=True)
    reason: Mapped[str] = mapped_column(String(8))
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    day: Mapped[date] = mapped_column(Date)


class AreaRequest(LocationScoped, Base):
    """"Bring Mana Ooru to my area": a resident outside the covered areas names theirs. Only the area's name and a
    keyed hash of the phone's random id (so one phone counts once per area) are kept; never a position. Deleted
    after app/retention.REQUEST_DAYS."""

    __tablename__ = "area_requests"
    __table_args__ = (UniqueConstraint("area_key", "voter_hash", name="uq_area_requests_voter"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    area_key: Mapped[str] = mapped_column(String(80), index=True)  # the name reduced for counting ("hsr layout" ~ "HSR Layout")
    area_name: Mapped[str] = mapped_column(String(80))  # as typed
    voter_hash: Mapped[str] = mapped_column(String(64))
    day: Mapped[date] = mapped_column(Date)


class RetailQuote(LocationScoped, Base):
    """Most recent checked pack price at a Kodigehalli shop, stored in paise."""
    __tablename__ = "retail_quotes"
    __table_args__ = (UniqueConstraint("location_id", "area_place_id", "product", name="uq_retail_quote"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    area_place_id: Mapped[int] = mapped_column(ForeignKey("area_places.id", ondelete="CASCADE"))
    product: Mapped[str] = mapped_column(String(24))
    paise: Mapped[int] = mapped_column(Integer)
    grams: Mapped[int] = mapped_column(Integer)
    checked_on: Mapped[date] = mapped_column(Date)


class NeighbourNeed(LocationScoped, Base):
    """One opt-in category per browser key per weekly Kodigehalli poll."""
    __tablename__ = "neighbour_needs"
    __table_args__ = (UniqueConstraint("location_id", "week", "token_hash", name="uq_neighbour_need"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    week: Mapped[date] = mapped_column(Date)
    token_hash: Mapped[str] = mapped_column(String(64))
    category: Mapped[str] = mapped_column(String(32))
    radius: Mapped[int] = mapped_column(Integer)


class PoolInterest(LocationScoped, Base):
    __tablename__ = "pool_interests"
    __table_args__ = (UniqueConstraint("location_id", "member_id", "week", "product", name="uq_pool_interest"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    member_id: Mapped[int] = mapped_column(ForeignKey("society_members.id", ondelete="CASCADE"))
    week: Mapped[date] = mapped_column(Date)
    product: Mapped[str] = mapped_column(String(24))
    kg: Mapped[int] = mapped_column(Integer)


class PoolQuote(LocationScoped, Base):
    __tablename__ = "pool_quotes"
    __table_args__ = (UniqueConstraint("location_id", "society_id", "week", "product", name="uq_pool_quote"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    society_id: Mapped[int] = mapped_column(ForeignKey("societies.id", ondelete="CASCADE"))
    week: Mapped[date] = mapped_column(Date)
    product: Mapped[str] = mapped_column(String(24))
    minimum_kg: Mapped[int] = mapped_column(Integer)
    paise_per_kg: Mapped[int] = mapped_column(Integer)


class PulseTotal(LocationScoped, Base):
    """Completed weeks only. No individual keys or sub-threshold totals."""
    __tablename__ = "pulse_totals"
    __table_args__ = (
        UniqueConstraint("location_id", "week", "radius", "category", name="uq_pulse_total"),
        CheckConstraint("requests >= 3", name="pulse_public_minimum"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    week: Mapped[date] = mapped_column(Date)
    radius: Mapped[int] = mapped_column(Integer)
    category: Mapped[str] = mapped_column(String(32))
    requests: Mapped[int] = mapped_column(Integer)


ITEM_UNITS = ("g", "kg", "ml", "l", "pc")
ITEM_STOCK = ("in", "low", "out")
RESERVATION_STATUSES = ("requested", "accepted", "declined", "cancelled", "collected")


class ShopItem(LocationScoped, Base):
    """One pack a pilot shop sells: its size, price and whether it is there. The owner keeps it up to date from the
    private owner page. `confirmed_at` is when they last said it is right; after app/stock.FRESH_HOURS the site no
    longer calls it in stock and it can't be reserved until they confirm it again."""

    __tablename__ = "shop_items"
    __table_args__ = (CheckConstraint(_in("unit", ITEM_UNITS), name="shop_item_unit"), CheckConstraint(_in("stock", ITEM_STOCK), name="shop_item_stock"),
                      CheckConstraint("qty > 0 AND paise > 0", name="shop_item_positive"),
                      CheckConstraint("offer_paise IS NULL OR (offer_paise > 0 AND offer_paise < paise)", name="shop_item_offer"))

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    qty: Mapped[int] = mapped_column(Integer)  # pack size in `unit`; half a kilo is 500 g
    unit: Mapped[str] = mapped_column(String(2))
    paise: Mapped[int] = mapped_column(Integer)
    offer_paise: Mapped[int | None] = mapped_column(Integer)
    offer_until: Mapped[date | None] = mapped_column(Date)
    stock: Mapped[str] = mapped_column(String(3), default="in")
    confirmed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ShopReservation(LocationScoped, Base):
    """A resident asks a pilot shop to keep an item aside. It is only a request until the shop accepts it. The item,
    pack and price are copied, so a later edit can't change what was agreed. The phone number is sealed."""

    __tablename__ = "shop_reservations"
    __table_args__ = (CheckConstraint(_in("status", RESERVATION_STATUSES), name="shop_reservation_status"),
                      CheckConstraint("count BETWEEN 1 AND 10", name="shop_reservation_count"))

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    item_id: Mapped[int | None] = mapped_column(ForeignKey("shop_items.id", ondelete="SET NULL"))
    item: Mapped[str] = mapped_column(String(120))  # "Toor dal, 500 g"
    paise: Mapped[int] = mapped_column(Integer)  # for one pack
    count: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(60))
    phone_sealed: Mapped[str] = mapped_column(Text)
    phone_hash: Mapped[str] = mapped_column(String(64), index=True)
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    resident_hash: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(10), default="requested")
    shop_note: Mapped[str | None] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    hold_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # set when the shop accepts


STOCK_ALERT_KINDS = ("shop", "reservation", "price")


class StockAlert(LocationScoped, Base):
    """A phone that asked to be told about one thing at a pilot shop: a shop's new requests ("shop"), the shop's answer to
    one request ("reservation"), or an item coming down to a price ("price", sent once and then deleted).
    Kept apart from PushSubscription, so nobody has to take the town's alerts to get these."""

    __tablename__ = "stock_alerts"
    __table_args__ = (CheckConstraint(_in("kind", STOCK_ALERT_KINDS), name="stock_alert_kind"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(11))
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"), index=True)
    reservation_id: Mapped[int | None] = mapped_column(ForeignKey("shop_reservations.id", ondelete="CASCADE"), index=True)
    item_id: Mapped[int | None] = mapped_column(ForeignKey("shop_items.id", ondelete="CASCADE"), index=True)
    below_paise: Mapped[int | None] = mapped_column(Integer)
    owner_key_hash: Mapped[str | None] = mapped_column(String(64))  # the owner link it was set with; a new link ends it
    endpoint: Mapped[str] = mapped_column(Text)
    p256dh: Mapped[str] = mapped_column(String(200))
    auth: Mapped[str] = mapped_column(String(100))
    lang: Mapped[str] = mapped_column(String(2))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


CIVIC_KINDS = ("streetlight", "garbage", "road", "drain", "water", "footpath", "tree", "other")
CIVIC_STATUSES = ("review", "published", "fixed", "returned")
CIVIC_BY = ("resident", "editor", "office")
CIVIC_UPDATE_KINDS = ("published", "corrected", "complaint", "note", "fixed", "reopened")


class CivicIssue(LocationScoped, TimestampMixin, Base):
    """Something in the town that stays broken (a streetlight, garbage, a drain), reported by a resident and checked by an
    editor before it shows. The sender keeps a reference and a private code (only its hash is stored) to correct it, say it
    is fixed, or withdraw it, which deletes the row. Short power and water cuts are Notices instead."""

    __tablename__ = "civic_issues"
    __table_args__ = (CheckConstraint(_in("kind", CIVIC_KINDS), name="civic_issue_kind"),
                      CheckConstraint(_in("status", CIVIC_STATUSES), name="civic_issue_status"))

    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    manage_hash: Mapped[str] = mapped_column(String(64))
    reporter_hash: Mapped[str] = mapped_column(String(64))  # so the sender isn't also counted as a neighbour
    kind: Mapped[str] = mapped_column(String(12))
    place: Mapped[str] = mapped_column(String(160))
    details: Mapped[str] = mapped_column(Text)
    lang: Mapped[str] = mapped_column(String(2))
    town_id: Mapped[int | None] = mapped_column(ForeignKey("towns.id", ondelete="SET NULL"), index=True)
    town: Mapped["Town | None"] = relationship(lazy="joined")
    # Only if the sender chose to add the spot, rounded to about 100 m.
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    photo_key: Mapped[str | None] = mapped_column(String(300))
    photo_variants: Mapped[list | None] = mapped_column(JSONB)
    photo_width: Mapped[int | None] = mapped_column(Integer)
    photo_height: Mapped[int | None] = mapped_column(Integer)
    contact_sealed: Mapped[str | None] = mapped_column(Text)  # editors only; erased once the issue is fixed
    complaint_sealed: Mapped[str | None] = mapped_column(Text)  # the office's complaint number: the sender and editors only
    status: Mapped[str] = mapped_column(String(10), default="review", index=True)
    editor_note: Mapped[str | None] = mapped_column(String(300))  # why it was sent back; only the sender sees it
    rev: Mapped[int] = mapped_column(Integer, default=1)  # goes up with each correction, so an editor publishes what they read
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    active_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))  # last time anyone said something about it
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # fixed, or sent back
    updates: Mapped[list["CivicUpdate"]] = relationship(cascade="all, delete-orphan", passive_deletes=True,
                                                        order_by="CivicUpdate.id")
    help_day: Mapped["CivicHelpDay | None"] = relationship(cascade="all, delete-orphan", passive_deletes=True)


class CivicUpdate(LocationScoped, Base):
    """One line of an issue's history. ``by`` keeps a resident's word, an editor's and an office's apart; an office's
    always names where it was said."""

    __tablename__ = "civic_updates"
    __table_args__ = (CheckConstraint(_in("by", CIVIC_BY), name="civic_update_by"),
                      CheckConstraint(_in("kind", CIVIC_UPDATE_KINDS), name="civic_update_kind"),
                      CheckConstraint("by <> 'office' OR source IS NOT NULL", name="civic_update_source"))

    id: Mapped[int] = mapped_column(primary_key=True)
    issue_id: Mapped[int] = mapped_column(ForeignKey("civic_issues.id", ondelete="CASCADE"), index=True)
    by: Mapped[str] = mapped_column(String(10))
    kind: Mapped[str] = mapped_column(String(10))
    office: Mapped[str | None] = mapped_column(String(20))  # which official channel a complaint went to
    body: Mapped[str | None] = mapped_column(String(600))
    source: Mapped[str | None] = mapped_column(String(200))
    source_url: Mapped[str | None] = mapped_column(String(400))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class CivicAnswer(LocationScoped, Base):
    """A neighbour's "I see it too" or "it's fixed". One per phone; only keyed hashes are kept."""

    __tablename__ = "civic_answers"
    __table_args__ = (UniqueConstraint("issue_id", "voter_hash", name="uq_civic_answers_voter"),
                      CheckConstraint("answer IN ('same', 'fixed')", name="civic_answer"))

    id: Mapped[int] = mapped_column(primary_key=True)
    issue_id: Mapped[int] = mapped_column(ForeignKey("civic_issues.id", ondelete="CASCADE"), index=True)
    answer: Mapped[str] = mapped_column(String(5))
    voter_hash: Mapped[str] = mapped_column(String(64))
    ip_hash: Mapped[str] = mapped_column(String(64))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class CivicAlert(LocationScoped, Base):
    """The phone that asked to hear what editors and offices do with its own report. One per report; it goes with the report."""

    __tablename__ = "civic_alerts"

    id: Mapped[int] = mapped_column(primary_key=True)
    issue_id: Mapped[int] = mapped_column(ForeignKey("civic_issues.id", ondelete="CASCADE"), unique=True)
    endpoint: Mapped[str] = mapped_column(Text)
    p256dh: Mapped[str] = mapped_column(String(200))
    auth: Mapped[str] = mapped_column(String(100))
    lang: Mapped[str] = mapped_column(String(2))


class CivicHelpDay(LocationScoped, Base):
    """A day an editor sets for neighbours to help with an issue that is safe to help with, such as clearing litter."""

    __tablename__ = "civic_help_days"

    id: Mapped[int] = mapped_column(primary_key=True)
    issue_id: Mapped[int] = mapped_column(ForeignKey("civic_issues.id", ondelete="CASCADE"), unique=True)
    on_date: Mapped[date] = mapped_column(Date)
    start: Mapped[time] = mapped_column(Time)
    meet: Mapped[str] = mapped_column(String(160))
    note: Mapped[str | None] = mapped_column(String(400))
    cancelled: Mapped[bool] = mapped_column(Boolean, default=False)
    helpers: Mapped[list["CivicHelper"]] = relationship(cascade="all, delete-orphan", passive_deletes=True)


class CivicHelper(LocationScoped, Base):
    """"I'll come" from one phone. Only a keyed hash, so nobody can see who is coming."""

    __tablename__ = "civic_helpers"
    __table_args__ = (UniqueConstraint("day_id", "voter_hash", name="uq_civic_helpers_voter"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    day_id: Mapped[int] = mapped_column(ForeignKey("civic_help_days.id", ondelete="CASCADE"))
    voter_hash: Mapped[str] = mapped_column(String(64))


class Invite(LocationScoped, Base):
    """A link a resident chose to make to invite neighbours. Only a code, a one-way hash of the key kept on their phone
    and how many phones used it: never who made or opened it. Deleted by them, or app/retention.INVITE_DAYS after its last use."""

    __tablename__ = "invites"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(12), unique=True)
    key_hash: Mapped[str] = mapped_column(String(64))
    used: Mapped[int] = mapped_column(Integer, default=0)
    created_on: Mapped[date] = mapped_column(Date)
    last_on: Mapped[date] = mapped_column(Date)


class DataRequest(LocationScoped, Base):
    """ "Delete my data": someone asks us to delete everything kept under their phone number. An editor calls the number to
    check it is theirs, then deletes. The number is encrypted, and wiped once the request is closed."""

    __tablename__ = "data_requests"
    __table_args__ = (CheckConstraint("status IN ('open', 'done', 'refused')", name="data_request_status"),
                      Index("uq_data_requests_open", "location_id", "phone_hash", unique=True, postgresql_where=text("status = 'open'")))

    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str] = mapped_column(String(12), unique=True)
    phone_sealed: Mapped[str] = mapped_column(Text)
    phone_hash: Mapped[str] = mapped_column(String(64))
    note: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="open")
    needs_admin: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")  # something is left in another town
    removed: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")  # how many of what, no details
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    closed_on: Mapped[date | None] = mapped_column(Date)
    closed_by_id: Mapped[int | None] = mapped_column(ForeignKey("admin_users.id", ondelete="SET NULL"))
