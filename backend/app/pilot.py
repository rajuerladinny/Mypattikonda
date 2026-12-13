"""The Kodigehalli neighbourhood pilot (docs/KODIGEHALLI_PILOT.md): its centre, the 18 directory groups
and the milestone targets, and a coverage report that counts only real, reviewed records.

Nothing here creates listings. Counts come from what editors have published, so the report shows the true
state of the pilot, including the gaps.
"""
from __future__ import annotations

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

PILOT = {
    "slug": "kodigehalli",
    "area": "kodigehalli-kr-puram",
    # EMPRI–CLC Bengaluru East lake survey, water body 758 (Sadaramangala Lake), bund survey point.
    "lat": 13.00308333,
    "lng": 77.72952778,
    "core_km": 3,
    "max_km": 5,
}

# key, English, Kannada, Telugu, category slugs (see app/seed.py CATEGORIES)
GROUPS: list[tuple[str, str, str, str, tuple[str, ...]]] = [
    ("residential", "Apartments and PG stays", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಳು ಮತ್ತು ಪಿಜಿ", "అపార్ట్‌మెంట్లు, PG", ("apartments", "pg-stays")),
    ("groceries", "Groceries", "ದಿನಸಿ", "కిరాణా", ("kirana",)),
    ("personal-care", "Salons and beauty", "ಸಲೂನ್ ಮತ್ತು ಬ್ಯೂಟಿ", "సెలూన్లు, బ్యూటీ", ("salons", "beauty-mehendi")),
    ("automobile", "Mechanics and tyres", "ಮೆಕ್ಯಾನಿಕ್ ಮತ್ತು ಟೈರ್", "మెకానిక్‌లు, టైర్లు", ("auto-repair", "petrol-bunks")),
    ("education", "Schools and tuition", "ಶಾಲೆ ಮತ್ತು ಟ್ಯೂಷನ್", "పాఠశాలలు, ట్యూషన్", ("schools", "colleges", "tuition-preschools")),
    ("beverages", "Tea, juice and cafés", "ಟೀ, ಜ್ಯೂಸ್, ಕೆಫೆ", "టీ, జ్యూస్, కాఫీ", ("cafes-juice",)),
    ("shopping", "Clothes, gifts and stationery", "ಬಟ್ಟೆ, ಉಡುಗೊರೆ, ಸ್ಟೇಷನರಿ", "బట్టలు, గిఫ్ట్‌లు, స్టేషనరీ",
     ("clothing", "footwear", "stationery-gifts", "mobile-shops", "jewellers", "other-retailers")),
    ("fresh-produce", "Vegetables, fruit and flowers", "ತರಕಾರಿ, ಹಣ್ಣು, ಹೂವು", "కూరగాయలు, పండ్లు, పూలు", ("fruit-veg-flowers",)),
    ("food-stays", "Restaurants, bakeries and stays", "ಹೋಟೆಲ್, ಬೇಕರಿ, ವಸತಿ", "హోటళ్లు, బేకరీలు, బస",
     ("restaurants", "bakeries", "hotels-lodges")),
    ("worship", "Temples, churches and mosques", "ದೇವಾಲಯ, ಚರ್ಚ್, ಮಸೀದಿ", "దేవాలయాలు, చర్చిలు, మసీదులు",
     ("places-of-worship", "temples")),
    ("entertainment", "Malls and cinemas", "ಮಾಲ್ ಮತ್ತು ಸಿನಿಮಾ", "మాల్స్, సినిమాలు", ("malls-entertainment", "cinemas")),
    ("healthcare", "Hospitals, clinics and pharmacies", "ಆಸ್ಪತ್ರೆ, ಕ್ಲಿನಿಕ್, ಔಷಧ", "ఆసుపత్రులు, క్లినిక్‌లు, మందులు",
     ("hospitals", "pharmacies", "diagnostic-labs")),
    ("finance", "Banks, ATMs and insurance", "ಬ್ಯಾಂಕ್, ಎಟಿಎಂ, ವಿಮೆ", "బ్యాంకులు, ATMలు, బీమా", ("banks-atms", "insurance")),
    ("home-services", "Home services", "ಮನೆ ಸೇವೆಗಳು", "ఇంటి సేవలు", ()),  # workers, from home services
    ("fitness", "Gyms and yoga", "ಜಿಮ್ ಮತ್ತು ಯೋಗ", "జిమ్‌లు, యోగా", ("gyms-yoga",)),
    ("pets", "Vets and pet care", "ಪಶುವೈದ್ಯ ಮತ್ತು ಸಾಕುಪ್ರಾಣಿ", "పశువైద్యం, పెంపుడు జంతువులు", ("veterinary", "pet-care")),
    ("transport", "Bus stops, Metro and autos", "ಬಸ್ ನಿಲ್ದಾಣ, ಮೆಟ್ರೋ, ಆಟೋ", "బస్ స్టాప్‌లు, మెట్రో, ఆటోలు", ("transport-stops",)),
    ("public", "Parks and government offices", "ಉದ್ಯಾನ ಮತ್ತು ಸರ್ಕಾರಿ ಕಚೇರಿ", "పార్కులు, ప్రభుత్వ కార్యాలయాలు",
     ("parks", "government-offices", "post-offices", "police")),
]
GROUP_OF = {cat: key for key, *_, cats in GROUPS for cat in cats}
# Groups that are not businesses, for milestone M3 (local businesses).
NOT_BUSINESS = {"residential", "worship", "transport", "public", "home-services"}

STALE_DAYS = 180


def _targets() -> list[dict]:
    """The planning targets from the pilot brief, section 6. Fieldwork milestones are counted, never assumed."""
    return [
        {"key": "M2", "en": "Apartments", "target": 50},
        {"key": "M3", "en": "Local businesses", "target": 300},
        {"key": "M4", "en": "Education and healthcare", "target": 50},
        {"key": "M5", "en": "Service providers", "target": 50},
        {"key": "M6", "en": "Directory groups with at least one place", "target": len(GROUPS)},
        {"key": "M7", "en": "Owners with a claimed listing", "target": 50},
        {"key": "M8", "en": "Approved apartment associations", "target": 10},
    ]


def _km(lat: float, lng: float) -> float:
    from .services import haversine_km

    return haversine_km(PILOT["lat"], PILOT["lng"], lat, lng)


def coverage(db: Session) -> dict:
    """Pilot progress for editors. Counts published, verified, non-fictional places in this town by distance
    from the pilot centre: core (up to 3 km) and extended (over 3, up to 5 km)."""
    from . import services as svc
    from .models import Place, ServiceWorker, Society, SurveyStreet, Town
    from .routers.home_services import _area_labels, _area_parts

    today = svc.local_today()
    stale_before = today - timedelta(days=STALE_DAYS)
    groups = {key: {"key": key, "en": en, "kn": kn, "te": te, "core": 0, "extended": 0} for key, en, kn, te, _ in GROUPS}
    unpinned = stale = apartments = business = edu_health = owners = 0
    places = db.scalars(select(Place).where(Place.status == "published", Place.is_fictional.is_(False),
                                            Place.verified_at.is_not(None))).all()
    for p in places:
        key = GROUP_OF.get(p.category.slug)
        if p.latitude is None or p.longitude is None:
            unpinned += 1
            continue
        km = _km(p.latitude, p.longitude)
        if km > PILOT["max_km"]:
            continue
        if key:
            groups[key]["core" if km <= PILOT["core_km"] else "extended"] += 1
        if p.verified_at and p.verified_at < stale_before:
            stale += 1
        if p.category.slug == "apartments":
            apartments += 1
        if key and key not in NOT_BUSINESS:
            business += 1
        if key in ("education", "healthcare"):
            edu_health += 1
        if p.owner_key_hash or p.owner_approved_at:
            owners += 1

    town = db.scalar(select(Town).where(Town.slug == PILOT["area"], Town.kind == "area"))
    workers = 0
    if town:
        labels = _area_labels(town)
        workers = sum(1 for w in db.scalars(select(ServiceWorker).where(ServiceWorker.status == "published"))
                      if labels & _area_parts(w.area))
    groups["home-services"]["core"] = workers
    societies = 0
    if town:
        societies = len(db.scalars(select(Society.id).where(Society.area_id == town.id, Society.status == "approved")).all())

    streets = {"total": 0, "done": 0, "in_progress": 0}
    for st in db.scalars(select(SurveyStreet.status)).all():
        streets["total"] += 1
        if st in streets:
            streets[st] += 1

    have = {"M2": apartments, "M3": business, "M4": edu_health, "M5": workers,
            "M6": sum(1 for g in groups.values() if g["core"] + g["extended"] > 0),
            "M7": owners, "M8": societies}
    milestones = [{**t, "have": have[t["key"]], "done": have[t["key"]] >= t["target"]} for t in _targets()]
    return {
        "pilot": PILOT,
        "area_found": town is not None,
        "groups": list(groups.values()),
        "missing": [g["key"] for g in groups.values() if g["core"] + g["extended"] == 0],
        "milestones": milestones,
        "unpinned": unpinned,
        "stale": stale,
        "stale_days": STALE_DAYS,
        "streets": streets,
        "checked_on": today.isoformat(),
    }
