"""Milestone 4: big local needs.

Weddings: function halls with a booked-dates calendar kept by the hall owner (from their private
shop link) or an editor, wedding services (caterers, tent houses, photographers, purohits, band,
bridal makeup), and a "send enquiry" form. An enquiry's phone number is sealed; only the business
and editors can read it.

Farmer corner: advice worked out from the weather forecast (spraying, heat, rain, sowing), the
minimum support prices (MSP) and procurement centre dates, which editors keep up to date.
"""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from .. import locations
from .. import services as svc
from ..weather import cache_key as weather_key
from ..auth import require_editor
from ..db import get_db
from ..models import WEDDING_CATEGORIES, Category, Enquiry, HallDate, Place, SiteSetting
from ..ratelimit import limit
from ..stock_alerts import tell_enquiry
from ..security import INDIAN_MOBILE, normalise_phone, seal, unseal
from .owner import _place_for_key

router = APIRouter(prefix="/api", tags=["m4"])
editor = Depends(require_editor)
HALLS = "function-halls"
CAL_MONTHS = 12
MAX_A_DAY = 40  # enquiries to one business


# ======================= weddings =======================

@router.get("/weddings")
def weddings(db: Session = Depends(get_db)):
    """Every wedding service listing, grouped by kind, function halls first."""
    q = svc.public_places_query().where(Category.slug.in_(WEDDING_CATEGORIES))
    places = db.scalars(q.order_by(func.coalesce(Place.featured_until >= svc.local_today(), False).desc(), Place.name_en)).all()
    cats = db.scalars(select(Category).where(Category.slug.in_(WEDDING_CATEGORIES))).all()
    order = {slug: i for i, slug in enumerate(WEDDING_CATEGORIES)}
    groups = []
    for c in sorted(cats, key=lambda c: order[c.slug]):
        items = [svc.place_card(p).model_dump(mode="json") for p in places if p.category_id == c.id]
        groups.append({"slug": c.slug, "name_en": c.name_en, "name_te": c.name_te, "places": items})
    return {"groups": groups}


def _hall(db: Session, slug: str) -> Place:
    p = db.scalar(select(Place).join(Place.category).where(Place.slug == slug, Category.slug == HALLS, Place.status == "published"))
    if not p:
        raise HTTPException(404, "Function hall not found.")
    return p


def _calendar(db: Session, place_id: int) -> list[dict]:
    today = svc.local_today()
    rows = db.scalars(select(HallDate).where(HallDate.place_id == place_id, HallDate.day >= today,
                                             HallDate.day <= today + timedelta(days=CAL_MONTHS * 31)).order_by(HallDate.day)).all()
    return [{"day": r.day, "status": r.status} for r in rows]


@router.get("/halls/{slug}/calendar")
def hall_calendar(slug: str, db: Session = Depends(get_db)):
    """Booked and provisionally held days for the next 12 months. Other days are free."""
    return {"days": _calendar(db, _hall(db, slug).id)}


class DayIn(BaseModel):
    day: date
    status: str | None = Field(default=None, pattern=r"^(booked|tentative)$")  # None = free

    @field_validator("day")
    @classmethod
    def _future(cls, v: date) -> date:
        today = svc.local_today()
        if v < today or v > today + timedelta(days=CAL_MONTHS * 31):
            raise ValueError("Choose a day in the next 12 months.")
        return v


def _set_day(db: Session, place_id: int, data: DayIn) -> list[dict]:
    if data.status is None:
        db.execute(HallDate.__table__.delete().where(HallDate.place_id == place_id, HallDate.day == data.day))
    else:
        stmt = insert(HallDate).values(place_id=place_id, day=data.day, status=data.status)
        db.execute(stmt.on_conflict_do_update(constraint="uq_hall_day", set_={"status": data.status}))
    db.commit()
    return _calendar(db, place_id)


def _owner_hall(db: Session, key: str | None) -> Place:
    p = _place_for_key(db, key)
    if p.category.slug != HALLS:
        raise HTTPException(404, "Only function halls have a bookings calendar.")
    return p


@router.get("/owner/calendar", dependencies=[Depends(limit("owner", 60, 3600))])
def owner_calendar(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    return {"days": _calendar(db, _owner_hall(db, x_owner_key).id)}


@router.post("/owner/calendar", dependencies=[Depends(limit("owner-cal", 300, 3600))])
def owner_set_day(data: DayIn, x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    """The hall owner marks a day booked, held (tentative) or free. Goes live straight away: dates
    aren't risky the way a changed phone number is."""
    return {"days": _set_day(db, _owner_hall(db, x_owner_key).id, data)}


@router.post("/admin/halls/{slug}/calendar", dependencies=[editor])
def admin_set_day(slug: str, data: DayIn, db: Session = Depends(get_db)):
    return {"days": _set_day(db, _hall(db, slug).id, data)}


# ---------- enquiries ----------

class EnquiryIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(max_length=20)
    event_date: date | None = None
    guests: int | None = Field(default=None, ge=1, le=20_000)
    message: str | None = Field(default=None, max_length=800)
    website: str | None = None  # honeypot

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        v = normalise_phone(v)
        if not INDIAN_MOBILE.match(v):
            raise ValueError("Enter a 10-digit mobile number so they can call you back.")
        return v


@router.post("/places/{slug}/enquiry", status_code=201, dependencies=[Depends(limit("enquiry", 8, 3600))])
def send_enquiry(slug: str, data: EnquiryIn, later: BackgroundTasks, db: Session = Depends(get_db)):
    """Send an enquiry to a wedding service, or to a shop whose owner takes enquiries. The business sees it on its
    private page; if a wedding service has no private page yet, our editors pass it on."""
    p = db.scalar(select(Place).where(Place.slug == slug, Place.status == "published"))
    if not p or not svc.takes_enquiries(p):
        raise HTTPException(404, "This place doesn't take enquiries here.")
    if data.website:
        return {"ok": True}
    if data.event_date and data.event_date < svc.local_today():
        raise HTTPException(422, "The event date has already passed.")
    recent = db.scalar(select(func.count()).select_from(Enquiry).where(Enquiry.place_id == p.id, Enquiry.created_at >= func.now() - timedelta(days=1)))
    if recent >= MAX_A_DAY:
        raise HTTPException(429, "This business has many enquiries today. Please call them, or try tomorrow.")
    db.add(Enquiry(place_id=p.id, name=data.name.strip(), phone_sealed=seal(data.phone), event_date=data.event_date,
                   guests=data.guests, message=(data.message or "").strip() or None))
    p.first_enquiry_on = p.first_enquiry_on or svc.local_today()
    db.commit()
    if p.owner_key_hash:
        later.add_task(tell_enquiry, p.id)
    return {"ok": True, "direct": bool(p.owner_key_hash)}


def enquiry_out(e: Enquiry, with_place: bool = False) -> dict:
    out = {"id": e.id, "name": e.name, "phone": unseal(e.phone_sealed), "event_date": e.event_date, "guests": e.guests,
           "message": e.message, "status": e.status, "created_at": e.created_at}
    if with_place:
        out["place"] = {"slug": e.place.slug, "name_en": e.place.name_en, "has_owner_link": bool(e.place.owner_key_hash),
                        "phone": e.place.phone, "whatsapp": e.place.whatsapp}
    return out


@router.get("/owner/enquiries", dependencies=[Depends(limit("owner", 60, 3600))])
def owner_enquiries(x_owner_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    p = _place_for_key(db, x_owner_key)
    rows = db.scalars(select(Enquiry).where(Enquiry.place_id == p.id)
                      .order_by((Enquiry.status == "closed"), Enquiry.created_at.desc()).limit(100)).all()
    out = [enquiry_out(e) for e in rows]
    for e in rows:  # the owner has now seen them
        if e.status == "new":
            e.status = "seen"
    db.commit()
    return {"enquiries": out}


@router.get("/admin/enquiries", dependencies=[editor])
def admin_enquiries(status_filter: str | None = None, db: Session = Depends(get_db)):
    q = select(Enquiry).options(selectinload(Enquiry.place))
    if status_filter:
        q = q.where(Enquiry.status == status_filter)
    return [enquiry_out(e, True) for e in db.scalars(q.order_by(Enquiry.created_at.desc()).limit(200)).all()]


@router.post("/admin/enquiries/{eid}/status/{value}", dependencies=[editor])
def enquiry_status(eid: int, value: str, db: Session = Depends(get_db)):
    e = db.get(Enquiry, eid)
    if not e:
        raise HTTPException(404, "Not found.")
    if value not in ("new", "seen", "forwarded", "closed"):
        raise HTTPException(422, "Unknown status.")
    e.status = value
    db.commit()
    return {"status": e.status}


def count_unforwarded(db: Session) -> int:
    """New enquiries to businesses without their own private page: editors must pass them on."""
    return db.scalar(select(func.count()).select_from(Enquiry).join(Enquiry.place)
                     .where(Enquiry.status == "new", Place.owner_key_hash.is_(None))) or 0


# ======================= farmer corner =======================

FARM_KEY = "farm_info"
# Minimum support prices as announced by the Government of India for Kharif 2025-26 (₹ per quintal).
# Editors replace these when a new season's prices are announced (Editor → Farmers).
DEFAULT_MSP = {
    "season": "Kharif 2025-26",
    "source_url": "https://pib.gov.in",
    "msp": [
        {"crop_en": "Paddy (common)", "crop_te": "వరి (సాధారణ)", "price": 2369},
        {"crop_en": "Jowar (hybrid)", "crop_te": "జొన్న (హైబ్రిడ్)", "price": 3699},
        {"crop_en": "Maize", "crop_te": "మొక్కజొన్న", "price": 2400},
        {"crop_en": "Tur (red gram)", "crop_te": "కంది", "price": 8000},
        {"crop_en": "Moong (green gram)", "crop_te": "పెసర", "price": 8768},
        {"crop_en": "Urad (black gram)", "crop_te": "మినుము", "price": 7800},
        {"crop_en": "Groundnut", "crop_te": "వేరుశనగ", "price": 7263},
        {"crop_en": "Sunflower seed", "crop_te": "పొద్దుతిరుగుడు", "price": 7721},
        {"crop_en": "Cotton (medium staple)", "crop_te": "పత్తి (మీడియం)", "price": 7710},
        {"crop_en": "Cotton (long staple)", "crop_te": "పత్తి (లాంగ్ స్టేపుల్)", "price": 8110},
    ],
    "procurement": [],
}


def advice(weather: dict | None) -> list[dict]:
    """Plain advice from the forecast. Levels: go (good to do), wait (be careful), stop (don't)."""
    if not weather or not weather.get("days"):
        return []
    days = weather["days"]
    today, tomorrow = days[0], days[1] if len(days) > 1 else {}
    wind = (weather.get("current") or {}).get("wind_kmh") or 0
    rain_2 = today.get("rain_mm", 0) + tomorrow.get("rain_mm", 0)
    rain_3 = sum(d.get("rain_mm", 0) for d in days[:3])
    rain_7 = sum(d.get("rain_mm", 0) for d in days[:7])
    hot = max((d.get("max_c") or 0) for d in days[:3])
    cool = min((d.get("min_c") or 99) for d in days[:3])
    out = []
    if today.get("rain_mm", 0) >= 2 or (today.get("rain_prob") or 0) >= 60 or tomorrow.get("rain_mm", 0) >= 5:
        out.append({"key": "spray", "level": "stop", "en": "Don't spray pesticide today: rain is likely within a day and would wash it off.",
                    "te": "ఈరోజు పురుగుమందు పిచికారీ చేయకండి: ఒక రోజులో వర్షం వచ్చి కొట్టుకుపోయే అవకాశం ఉంది."})
    elif wind >= 15:
        out.append({"key": "spray", "level": "wait", "en": f"Too windy to spray now ({wind} km/h). Spray early in the morning when it is calm.",
                    "te": f"ఇప్పుడు గాలి ఎక్కువగా ఉంది ({wind} కి.మీ/గం). గాలి తక్కువగా ఉండే తెల్లవారుజామున పిచికారీ చేయండి."})
    else:
        out.append({"key": "spray", "level": "go", "en": "Good day for spraying: no rain expected. Spray in the early morning or evening, not in the midday heat.",
                    "te": "పిచికారీకి అనుకూలమైన రోజు: వర్షం సూచన లేదు. ఉదయం లేదా సాయంత్రం చేయండి, మధ్యాహ్నం ఎండలో వద్దు."})
    if rain_2 >= 5:
        out.append({"key": "harvest", "level": "wait", "en": f"Rain coming ({rain_2:.0f} mm in 2 days): cover harvested crop and keep drying produce under shelter.",
                    "te": f"వర్షం రానుంది (2 రోజుల్లో {rain_2:.0f} మి.మీ): కోసిన పంటను కప్పండి, ఆరబెట్టే దిగుబడిని నీడలో ఉంచండి."})
    if rain_3 >= 20:
        out.append({"key": "sowing", "level": "go", "en": f"Good rain expected ({rain_3:.0f} mm in 3 days): get seed and land ready to sow once the soil is moist.",
                    "te": f"మంచి వర్షం సూచన (3 రోజుల్లో {rain_3:.0f} మి.మీ): నేల తడిసిన తర్వాత విత్తడానికి విత్తనాలు, పొలం సిద్ధం చేసుకోండి."})
    elif rain_7 < 2 and hot >= 35:
        out.append({"key": "sowing", "level": "wait", "en": "Dry, hot week ahead: plan irrigation and avoid sowing rain-fed crops for now.",
                    "te": "పొడి, వేడి వారం: నీటి పారుదల ప్రణాళిక చేసుకోండి, వర్షాధార పంటల విత్తనం ఇప్పుడే వద్దు."})
    if hot >= 38:
        out.append({"key": "heat", "level": "wait", "en": f"Very hot (up to {hot:.0f}°C): water crops in the early morning or evening; give cattle shade and plenty of water.",
                    "te": f"తీవ్ర వేడి ({hot:.0f}°C వరకు): ఉదయం లేదా సాయంత్రం నీరు పెట్టండి; పశువులకు నీడ, సరిపడా నీరు ఇవ్వండి."})
    if cool <= 15:
        out.append({"key": "cold", "level": "wait", "en": f"Cool nights (down to {cool:.0f}°C): watch tomato and chilli for blight; avoid watering late in the evening.",
                    "te": f"చల్లని రాత్రులు ({cool:.0f}°C వరకు): టమాటా, మిరపకు ఆకుమచ్చ తెగులు గమనించండి; సాయంత్రం ఆలస్యంగా నీరు పెట్టవద్దు."})
    return out


def farm_info(db: Session) -> dict:
    row = db.get(SiteSetting, locations.key(FARM_KEY))
    return {**DEFAULT_MSP, **((row.value if row else {}) or {})}


@router.get("/farmers")
def farmers(db: Session = Depends(get_db)):
    row = db.get(SiteSetting, weather_key())
    weather = row.value if row else None
    today = svc.local_today()
    info = farm_info(db)
    procurement = [p for p in info.get("procurement", []) if not p.get("ends_on") or p["ends_on"] >= today.isoformat()]
    return {"advice": advice(weather), "weather_days": (weather or {}).get("days", [])[:5],
            "msp": info["msp"], "season": info["season"], "source_url": info.get("source_url"), "procurement": procurement}


class MspRow(BaseModel):
    crop_en: str = Field(min_length=2, max_length=60)
    crop_te: str | None = Field(default=None, max_length=80)
    price: int = Field(ge=1, le=100_000)


class ProcurementRow(BaseModel):
    title_en: str = Field(min_length=3, max_length=140)
    title_te: str | None = Field(default=None, max_length=200)
    place: str | None = Field(default=None, max_length=140)
    starts_on: date | None = None
    ends_on: date | None = None


class FarmInfoIn(BaseModel):
    season: str = Field(min_length=3, max_length=60)
    source_url: str | None = Field(default=None, max_length=300, pattern=r"^$|^https://")
    msp: list[MspRow] = Field(max_length=40)
    procurement: list[ProcurementRow] = Field(default=[], max_length=20)


@router.put("/admin/farmers", dependencies=[editor])
def set_farm_info(data: FarmInfoIn, db: Session = Depends(get_db)):
    db.merge(SiteSetting(key=locations.key(FARM_KEY), value=data.model_dump(mode="json")))
    db.commit()
    return farm_info(db)


@router.get("/admin/farmers", dependencies=[editor])
def get_farm_info(db: Session = Depends(get_db)):
    return farm_info(db)
