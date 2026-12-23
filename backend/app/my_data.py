"""Everything kept under one phone number: finds it and deletes it, for the "Delete my data" page.

Numbers are stored in three ways: as typed, encrypted next to a keyed hash, or encrypted only. Each source below says
which. A new table that takes a phone number needs a line here; tests/test_data_requests.py fails until it has one.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from sqlalchemy import Text, and_, cast, delete, func, null, or_, select, update
from sqlalchemy.orm import Session

from .models import (AuditLog, BloodDonor, BloodRequest, CivicIssue, Classified, Doctor, Enquiry, Feedback, Greeting,
                     InstaPost, Job, LocalNews, Memory, Merchant, MissingAlert, Notice, Photo, Place, PlaceClaim, Property,
                     PropertyDealer, ServiceBooking, ServiceWorker, ShopReservation, Society, SocietyMember, Submission, TimingReport,
                     VolunteerApplication)
from .retention_people import SENT_IN
from .security import lookup_hash, unseal


@dataclass(frozen=True)
class Source:
    label: str                    # shown to the editor (frontend/src/pages/admin/adminLang.ts has the translations)
    model: type
    phone: str | None = None      # a column with the number as typed
    contact: str | None = None    # a column with free text: a number, an email, a name
    hashed: str | None = None     # a column with the keyed hash of the number
    sealed: str | None = None     # an encrypted column without a hash: each row is opened and compared
    only: object = None           # a further condition
    clear: dict | None = None     # empty these columns and keep the row; otherwise the row is deleted
    files: str | None = None      # "photo" or "photos", as in app/retention.py, or "submission"


_b, _c = ServiceBooking.__table__.c, PlaceClaim.__table__.c

SOURCES: tuple[Source, ...] = (
    Source("Messages and corrections", Submission, contact="reply_contact", files="submission"),
    Source("Feedback", Feedback, phone="contact_phone"),
    Source("Board posts", Classified, phone="contact_phone"),
    Source("Property posts", Property, phone="contact_phone", files="photos"),
    Source("Property dealer account", PropertyDealer, phone="phone"),
    Source("Job posts", Job, phone="contact_phone"),
    Source("Wishes and condolences", Greeting, phone="contact_phone", files="photo"),
    Source("Local news stories", LocalNews, phone="contact_phone", files="photo"),
    Source("90s memories", Memory, phone="contact_phone", files="photo"),
    Source("Missing alerts", MissingAlert, phone="contact_phone", files="photo"),
    Source("Blood donor", BloodDonor, hashed="phone_hash"),
    Source("Blood requests", BloodRequest, sealed="contact_sealed"),
    Source("Home service bookings", ServiceBooking, phone="phone", only=_b.stars.is_(None)),
    Source("Home service bookings with a review (the review stays, without the name)", ServiceBooking, phone="phone", only=_b.stars.is_not(None),
           clear={"name": "", "phone": "", "area": None, "address": None, "problem": "", "worker_note": None, "resident_hash": ""}),
    Source("Home service worker", ServiceWorker, phone="phone", files="photo"),
    Source("Enquiries to shops", Enquiry, sealed="phone_sealed"),
    Source("Shop reservations", ShopReservation, hashed="phone_hash"),
    Source("Shop claims", PlaceClaim, hashed="phone_hash", only=_c.status != "approved"),
    Source("Approved shop claims (the shop stays listed)", PlaceClaim, hashed="phone_hash", only=_c.status == "approved",
           clear={"name": "", "phone_sealed": "", "phone_hash": "", "note": None}),
    Source("Timings sent by a temple or clinic", TimingReport, hashed="phone_hash"),
    Source("Editor applications", VolunteerApplication, phone="phone"),
    Source("Apartment member", SocietyMember, hashed="phone_hash"),
    Source("Contact on a local issue (the issue stays)", CivicIssue, sealed="contact_sealed", clear={"contact_sealed": None}),
    Source("Contact on a notice (the notice stays)", Notice, contact="reporter_contact", clear={"reporter_contact": None}),
    Source("Contact on an Instagram link (the link stays)", InstaPost, contact="submitter_contact", clear={"submitter_contact": None}),
)

# Deleting these would take down a shop, a clinic or a whole association: the editor settles them on the same call.
BY_HAND: tuple[Source, ...] = (
    Source("Shop owner's contact", Merchant, phone="phone"),
    Source("Listing that shows this number", Place, phone="phone"),
    Source("Listing that shows this WhatsApp number", Place, phone="whatsapp"),
    Source("Doctor that shows this number", Doctor, phone="phone"),
    Source("Contact person of an association", Society, sealed="phone_sealed"),
)


def _digits(column):
    return func.regexp_replace(func.coalesce(column, ""), r"\D", "", "g")


def _where(src: Source, phone: str, town: int | None):
    t = src.model.__table__
    parts = []
    if src.phone:
        parts.append(func.right(_digits(t.c[src.phone]), 10) == phone)
    if src.contact:
        parts.append(_digits(t.c[src.contact]).contains(phone))
    if src.hashed:
        parts.append(t.c[src.hashed] == lookup_hash(phone))
    if src.sealed:
        parts.append(func.coalesce(t.c[src.sealed], "") != "")
    if src.model is Property:  # a dealer's posts go with the dealer
        d = PropertyDealer.__table__
        parts = [or_(*parts, t.c.dealer_id.in_(select(d.c.id).where(func.right(_digits(d.c.phone), 10) == phone)))]
    if src.only is not None:
        parts.append(src.only)
    if town is not None:
        parts.append(t.c.location_id == town)
    return and_(*parts)


def ids(db: Session, src: Source, phone: str, town: int | None) -> list[int]:
    t = src.model.__table__
    if not src.sealed:
        return list(db.scalars(select(t.c.id).where(_where(src, phone, town))))
    return [i for i, box in db.execute(select(t.c.id, t.c[src.sealed]).where(_where(src, phone, town)))
            if phone in re.sub(r"\D", "", unseal(box))]


def find(db: Session, phone: str, town: int | None, sources: tuple[Source, ...] = SOURCES) -> dict[str, int]:
    """How much there is, by kind. `town` None looks in every town."""
    counts = {s.label: len(ids(db, s, phone, town)) for s in sources}
    return {k: n for k, n in counts.items() if n}


def by_hand(db: Session, phone: str, town: int | None) -> list[dict]:
    """The shops, clinics and associations this number belongs to, by name."""
    out = []
    for s in BY_HAND:
        t = s.model.__table__
        name = t.c.name_en if "name_en" in t.c else t.c.name
        out += [{"what": s.label, "name": n} for n in db.scalars(select(name).where(t.c.id.in_(ids(db, s, phone, town))).order_by(name))]
    return out


def erase(db: Session, phone: str, town: int | None) -> tuple[dict[str, int], list[tuple[str, list]]]:
    """Deletes it, with the copies in the activity log. Returns the counts, and the photo files to remove after the commit."""
    done: dict[str, int] = {}
    files: list[tuple[str, list]] = []
    copies = []
    # Found first, deleted after: a dealer's posts are found through the dealer.
    for src, found in [(s, ids(db, s, phone, town)) for s in SOURCES]:
        if not found:
            continue
        t = src.model.__table__
        mine = t.c.id.in_(found)
        if src.files == "photo":
            files += [(k, v) for k, v in db.execute(select(t.c.photo_key, t.c.photo_variants).where(mine, t.c.photo_key.is_not(None)))]
        elif src.files == "photos":
            files += [(p["key"], p.get("variants")) for photos in db.scalars(select(t.c.photos).where(mine)) for p in photos or []]
        elif src.files == "submission":
            ph = Photo.__table__
            sent = list(db.scalars(select(ph.c.id).where(ph.c.id.in_(select(t.c.photo_id).where(mine)), ph.c.status != "published",
                                                         ph.c.is_static.is_(False))))
            copies.append(and_(AuditLog.entity == "photos", AuditLog.entity_id.in_(sent)))
            files += [(k, v) for k, v in db.execute(delete(ph).where(ph.c.id.in_(sent)).returning(ph.c.storage_key, ph.c.variants))]
        copies.append(and_(AuditLog.entity == t.name, AuditLog.entity_id.in_(found)))
        db.execute(update(t).where(mine).values(src.clear) if src.clear else delete(t).where(mine))
        done[src.label] = len(found)
    # Copies of things that were deleted earlier hold the number too.
    log = AuditLog.__table__
    number = and_(log.c.entity.in_(list(SENT_IN)), or_(*(_digits(cast(c, Text)).contains(phone) for c in (log.c.before, log.c.after))))
    if town is not None:
        number = and_(number, log.c.location_id == town)
    db.execute(update(log).where(or_(number, *copies)).values(before=null(), after=null(), label=None))
    return done, files
