"""What the temple trip planner needs to know about one temple, from the town being viewed.

Distances are straight lines and the page says so. Darshan hours come with their source and the day they
were checked. A bus is listed only when the town has a published route that gets there. A festival notice
stops being sent when its last day ends in India. Anything unknown is left empty for the page to say so.
"""

from __future__ import annotations

from datetime import date, datetime
from types import SimpleNamespace

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import hours, weather
from .. import services as svc
from ..db import get_db
from ..models import Place
from ..visit_content import DESTINATIONS, TIMINGS, TIMINGS_CHECKED

router = APIRouter(prefix="/api", tags=["temple-plan"])
VISIT = {d["slug"]: d for d in DESTINATIONS}

# "rooms": the temple's own booking site, only when one is known. "notes" are shown on every plan.
TEMPLES: dict[str, dict] = {
    "tirumala": dict(
        name=("Tirumala", "తిరుమల", "ತಿರುಮಲ"), lat=13.6833, lng=79.3474, page="/tirumala",
        official="https://ttdevasthanams.ap.gov.in", rooms="https://ttdevasthanams.ap.gov.in",
        windows=[dict(first=date(2026, 12, 20), last=date(2026, 12, 29), page="/tirumala",
                      name=("Vaikunta Ekadasi darshan days", "వైకుంఠ ఏకాదశి దర్శన రోజులు", "ವೈಕುಂಠ ಏಕಾದಶಿ ದರ್ಶನದ ದಿನಗಳು"))],
        notes=[("Darshan times depend on your ticket or token. Book only on TTD's own site.",
                "దర్శన సమయం మీ టికెట్ లేదా టోకెన్‌పై ఆధారపడి ఉంటుంది. టీటీడీ సొంత సైట్‌లోనే బుక్ చేసుకోండి.",
                "ದರ್ಶನದ ಸಮಯ ನಿಮ್ಮ ಟಿಕೆಟ್ ಅಥವಾ ಟೋಕನ್ ಮೇಲೆ ಅವಲಂಬಿತ. ಟಿಟಿಡಿಯ ಸ್ವಂತ ಸೈಟ್‌ನಲ್ಲಿ ಮಾತ್ರ ಬುಕ್ ಮಾಡಿ.")]),
    "srisailam": dict(
        name=("Srisailam", "శ్రీశైలం", "ಶ್ರೀಶೈಲ"), page="/visit/srisailam",
        official="https://www.srisailadevasthanam.org/", rooms="https://www.aptemples.ap.gov.in/",
        notes=[("The road goes through the Nallamala tiger reserve and can be closed at night. Plan to arrive and leave in daylight, and ask about the road before you go.",
                "దారి నల్లమల పులుల అభయారణ్యం గుండా వెళ్తుంది, రాత్రి మూసివేయవచ్చు. పగటిపూట చేరి, పగటిపూట బయలుదేరండి; వెళ్లే ముందు దారి గురించి అడగండి.",
                "ದಾರಿ ನಲ್ಲಮಲ ಹುಲಿ ಮೀಸಲು ಅರಣ್ಯದ ಮೂಲಕ ಹೋಗುತ್ತದೆ, ರಾತ್ರಿ ಮುಚ್ಚಿರಬಹುದು. ಹಗಲಿನಲ್ಲಿ ತಲುಪಿ, ಹಗಲಿನಲ್ಲಿ ಹೊರಡಿ; ಹೊರಡುವ ಮುನ್ನ ರಸ್ತೆ ಬಗ್ಗೆ ವಿಚಾರಿಸಿ."),
               ("Officials have warned of fake websites selling rooms and darshan. Pay only on the temple's or the Endowments Department's site.",
                "గదులు, దర్శనం అమ్మే నకిలీ వెబ్‌సైట్ల గురించి అధికారులు హెచ్చరించారు. ఆలయం లేదా దేవాదాయ శాఖ సైట్‌లోనే డబ్బు కట్టండి.",
                "ಕೊಠಡಿ, ದರ್ಶನ ಮಾರುವ ನಕಲಿ ಸೈಟ್‌ಗಳ ಬಗ್ಗೆ ಅಧಿಕಾರಿಗಳು ಎಚ್ಚರಿಸಿದ್ದಾರೆ. ದೇವಸ್ಥಾನ ಅಥವಾ ದತ್ತಿ ಇಲಾಖೆಯ ಸೈಟ್‌ನಲ್ಲಿ ಮಾತ್ರ ಪಾವತಿಸಿ.")]),
    "mantralayam": dict(
        name=("Mantralayam", "మంత్రాలయం", "ಮಂತ್ರಾಲಯ"), page="/visit/mantralayam",
        official="https://www.srsmatha.org/", rooms="https://www.srsmatha.org/", notes=[]),
    "yaganti": dict(
        name=("Yaganti", "యాగంటి", "ಯಾಗಂಟಿ"), page="/visit/yaganti",
        official="https://nandyal.ap.gov.in/places-of-interest/", rooms=None,
        notes=[("Some caves are reached by steep steps.", "కొన్ని గుహలకు నిటారు మెట్లు ఉన్నాయి.", "ಕೆಲವು ಗುಹೆಗಳಿಗೆ ಕಡಿದಾದ ಮೆಟ್ಟಿಲುಗಳಿವೆ.")]),
}


def _l(t: tuple[str, str, str]) -> dict:
    return dict(zip(("en", "te", "kn"), t))


def open_windows(t: dict, today: date) -> list[dict]:
    """Festival days still running or ahead; one is dropped once its last day is over in India."""
    return [{"name": _l(w["name"]), "first": w["first"], "last": w["last"], "page": w["page"]}
            for w in t.get("windows", []) if w["last"] >= today]


def _timings(slug: str, place: Place | None) -> dict | None:
    """The town's own listing first (an editor may have corrected it), else the list the site was built with."""
    if place is not None and place.opening_hours:
        tr = place.travel or {}
        src = tr.get("timings_source") or {}
        return {"rules": place.opening_hours, "rows": place.hours or hours.display_rows(place.opening_hours),
                "source": src.get("title"), "url": src.get("url"), "checked": tr.get("timings_checked"),
                "official": bool(tr.get("timings_official"))}
    if place is None and slug in TIMINGS:
        t = TIMINGS[slug]
        rules = hours.parse_spec(t["spec"])
        return {"rules": rules, "rows": hours.display_rows(rules), "source": t["source"]["title"], "url": t["source"]["url"],
                "checked": TIMINGS_CHECKED, "official": bool(t.get("official"))}
    return None


@router.get("/temple-plan/{slug}")
def temple_plan(slug: str, response: Response, db: Session = Depends(get_db)):
    t = TEMPLES.get(slug)
    if not t:
        raise HTTPException(404, "We don't have a planner for this temple yet.")
    place = db.scalar(svc.public_places_query().where(Place.slug == slug))
    base = VISIT.get(slug, {})
    lat = place.latitude if place is not None and place.latitude is not None else t.get("lat", base.get("latitude"))
    lng = place.longitude if place is not None and place.longitude is not None else t.get("lng", base.get("longitude"))
    spot = SimpleNamespace(name_en=t["name"][0], slug=slug, latitude=lat, longitude=lng)
    forecast = weather.point_forecast(db, lat, lng)
    today: datetime = svc.local_now()
    response.headers["Cache-Control"] = "public, max-age=600"
    return {
        "slug": slug, "name": _l(t["name"]), "page": t["page"] if slug == "tirumala" or place is not None else None,
        "km": svc.town_km(spot), "road_km": (place.travel or {}).get("road_km") if place is not None else None,
        "buses": svc.buses_to(spot, svc._bus_ends(db)),
        "timings": _timings(slug, place), "official": t["official"], "rooms": t["rooms"],
        "notes": [_l(n) for n in t["notes"]], "windows": open_windows(t, today.date()),
        "weather": {"days": [d for d in forecast["days"] if d["date"] >= today.date().isoformat()], "stale": forecast["stale"],
                    "attribution": weather.ATTRIBUTION} if forecast else None,
    }
