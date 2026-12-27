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
from ..visit_checked import from_government
from ..visit_content import DESTINATIONS, TIMINGS, TIMINGS_CHECKED

router = APIRouter(prefix="/api", tags=["temple-plan"])
VISIT = {d["slug"]: d for d in DESTINATIONS}

# "rooms": an official page about rooms, only when one is known. "notes" are shown on every plan.
# "timings": hours for a temple whose town listing has none; "by" says whose page they come from.
# srikalahasthitemple.com, which Wikipedia gives as official, reads like a travel guide now: not linked.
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
    "mahanandi": dict(
        name=("Mahanandi", "మహానంది", "ಮಹಾನಂದಿ"), page="/visit/mahanandi",
        official="https://tms.ap.gov.in/MSMHND/cnt/index", rooms=None, phone="08514 234726", notes=[]),
    "ahobilam": dict(
        name=("Ahobilam", "అహోబిలం", "ಅಹೋಬಿಲಂ"), page="/visit/ahobilam",
        official="https://tms.ap.gov.in/LNAHBM/cnt/about-temple", rooms="https://ahobilamutt.org/visit-ahobilam/",
        notes=[("Upper Ahobilam closes an hour before Lower Ahobilam. The nine Narasimha shrines are spread through the forest, and some are reached only on foot: allow a day or more to see them all.",
                "ఎగువ అహోబిలం, దిగువ అహోబిలం కంటే గంట ముందే మూస్తారు. తొమ్మిది నరసింహ క్షేత్రాలు అడవిలో విస్తరించి ఉన్నాయి, కొన్నింటికి నడిచే వెళ్లాలి: అన్నీ చూడటానికి ఒక రోజు లేదా ఎక్కువ కేటాయించండి.",
                "ಮೇಲಿನ ಅಹೋಬಿಲಂ, ಕೆಳಗಿನ ಅಹೋಬಿಲಂಗಿಂತ ಒಂದು ಗಂಟೆ ಮೊದಲೇ ಮುಚ್ಚುತ್ತದೆ. ಒಂಬತ್ತು ನರಸಿಂಹ ಕ್ಷೇತ್ರಗಳು ಕಾಡಿನಲ್ಲಿ ಹರಡಿವೆ, ಕೆಲವಕ್ಕೆ ನಡೆದೇ ಹೋಗಬೇಕು: ಎಲ್ಲವನ್ನೂ ನೋಡಲು ಒಂದು ದಿನ ಅಥವಾ ಹೆಚ್ಚು ಬೇಕು.")]),
    "lepakshi": dict(
        name=("Lepakshi", "లేపాక్షి", "ಲೇಪಾಕ್ಷಿ"), lat=13.8018, lng=77.6095, page="/visit/lepakshi",
        official="https://www.incredibleindia.gov.in/en/andhra-pradesh/anantapur/lepakshi-temple", rooms=None,
        timings=dict(spec="Daily 06:00-18:00", by="tourism", checked="2026-12-22",
                     title="Incredible India (Government of India)", url="https://www.incredibleindia.gov.in/en/andhra-pradesh/anantapur/lepakshi-temple"),
        notes=[("Some travel guides say the temple shuts for a few hours in the afternoon. Going in the morning is safer.",
                "మధ్యాహ్నం కొన్ని గంటలు ఆలయం మూస్తారని కొన్ని ట్రావెల్ గైడ్‌లు చెబుతున్నాయి. ఉదయం వెళ్లడం మంచిది.",
                "ಮಧ್ಯಾಹ್ನ ಕೆಲವು ಗಂಟೆ ದೇವಸ್ಥಾನ ಮುಚ್ಚುತ್ತದೆ ಎಂದು ಕೆಲವು ಪ್ರವಾಸ ಮಾರ್ಗದರ್ಶಿಗಳು ಹೇಳುತ್ತವೆ. ಬೆಳಿಗ್ಗೆ ಹೋಗುವುದು ಒಳ್ಳೆಯದು.")]),
    # Kanipakam and Srikalahasti: the only official hours found are from 2021, and guides disagree. None are shown.
    "kanipakam": dict(
        name=("Kanipakam", "కాణిపాకం", "ಕಾಣಿಪಾಕಂ"), lat=13.2770, lng=79.0336, page=None,
        official="https://tms.ap.gov.in/VVSKPK/cnt/index", rooms="https://tms.ap.gov.in/VVSKPK/cnt/index", notes=[]),
    "srikalahasti": dict(
        name=("Srikalahasti", "శ్రీకాళహస్తి", "ಶ್ರೀಕಾಳಹಸ್ತಿ"), lat=13.7494, lng=79.6983, page=None,
        official="https://tms.ap.gov.in/SRIKHT/cnt/about-temple", rooms=None, phone="08578 222240",
        notes=[("Coming for the Rahu-Ketu puja? Ask the temple for that day's puja times before you set out.",
                "రాహు-కేతు పూజ కోసం వెళ్తున్నారా? బయలుదేరే ముందు ఆ రోజు పూజ సమయాలను ఆలయాన్ని అడగండి.",
                "ರಾಹು-ಕೇತು ಪೂಜೆಗೆ ಹೋಗುತ್ತಿದ್ದೀರಾ? ಹೊರಡುವ ಮುನ್ನ ಆ ದಿನದ ಪೂಜೆಯ ಸಮಯವನ್ನು ದೇವಸ್ಥಾನದಲ್ಲಿ ಕೇಳಿ.")]),
    "arunachalam": dict(
        name=("Arunachalam (Tiruvannamalai)", "అరుణాచలం (తిరువణ్ణామలై)", "ಅರುಣಾಚಲಂ (ತಿರುವಣ್ಣಾಮಲೈ)"), lat=12.2316, lng=79.0672, page=None,
        official="https://annamalaiyar.hrce.tn.gov.in/", rooms=None, phone="04175 252438",
        timings=dict(spec="Daily 05:30-20:00", by="temple", checked="2026-12-22",
                     title="Arunachaleswarar Temple (official site)", url="https://annamalaiyar.hrce.tn.gov.in/"),
        notes=[("Entry can stop by 7:30 pm on weekends, full-moon days, holidays and busy days. The temple's own pages differ a little on closing time.",
                "శని, ఆదివారాలు, పౌర్ణమి, సెలవులు, రద్దీ రోజుల్లో రాత్రి 7:30కే ప్రవేశం ఆపవచ్చు. మూసే సమయం ఆలయ పేజీల్లోనే కొంచెం తేడాగా ఉంది.",
                "ಶನಿವಾರ, ಭಾನುವಾರ, ಹುಣ್ಣಿಮೆ, ರಜೆ ಮತ್ತು ಜನದಟ್ಟಣೆಯ ದಿನಗಳಲ್ಲಿ ರಾತ್ರಿ 7:30ಕ್ಕೇ ಪ್ರವೇಶ ನಿಲ್ಲಬಹುದು. ಮುಚ್ಚುವ ಸಮಯ ದೇವಸ್ಥಾನದ ಪುಟಗಳಲ್ಲೇ ಸ್ವಲ್ಪ ಬೇರೆ ಇದೆ."),
               ("Giri pradakshina, the walk around the hill, is about 14 km and usually done barefoot. Full-moon days draw very large crowds.",
                "గిరి ప్రదక్షిణ సుమారు 14 కి.మీ, సాధారణంగా చెప్పులు లేకుండా నడుస్తారు. పౌర్ణమి రోజుల్లో చాలా ఎక్కువ రద్దీ ఉంటుంది.",
                "ಗಿರಿ ಪ್ರದಕ್ಷಿಣೆ ಸುಮಾರು 14 ಕಿ.ಮೀ, ಸಾಮಾನ್ಯವಾಗಿ ಬರಿಗಾಲಿನಲ್ಲಿ ನಡೆಯುತ್ತಾರೆ. ಹುಣ್ಣಿಮೆಯಂದು ತುಂಬಾ ಜನದಟ್ಟಣೆ ಇರುತ್ತದೆ.")]),
}


def _l(t: tuple[str, str, str]) -> dict:
    return dict(zip(("en", "te", "kn"), t))


def open_windows(t: dict, today: date) -> list[dict]:
    """Festival days still running or ahead; one is dropped once its last day is over in India."""
    return [{"name": _l(w["name"]), "first": w["first"], "last": w["last"], "page": w["page"]}
            for w in t.get("windows", []) if w["last"] >= today]


def _built_in(spec: str, rows: list | None, title: str, url: str, checked: str, by: str) -> dict:
    rules = hours.parse_spec(spec)
    return {"rules": rules, "rows": rows or hours.display_rows(rules), "source": title, "url": url, "checked": checked,
            "official": by == "temple", "tourism": by == "tourism"}


def _timings(slug: str, place: Place | None) -> dict | None:
    """The town's own listing first (an editor may have corrected it), else the list the site was built with."""
    if place is not None and place.opening_hours:
        tr = place.travel or {}
        src = tr.get("timings_source") or {}
        return {"rules": place.opening_hours, "rows": place.hours or hours.display_rows(place.opening_hours),
                "source": src.get("title"), "url": src.get("url"), "checked": tr.get("timings_checked"),
                "official": bool(tr.get("timings_official")),
                "tourism": not tr.get("timings_official") and from_government(src.get("url"))}
    if place is None and slug in TIMINGS:
        t = TIMINGS[slug]
        return _built_in(t["spec"], t.get("rows"), t["source"]["title"], t["source"]["url"], t.get("checked", TIMINGS_CHECKED),
                         "temple" if t.get("official") else "tourism" if from_government(t["source"]["url"]) else "guide")
    own = TEMPLES[slug].get("timings")
    return _built_in(own["spec"], None, own["title"], own["url"], own["checked"], own["by"]) if own else None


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
        "timings": _timings(slug, place), "official": t["official"], "rooms": t["rooms"], "phone": t.get("phone"),
        "notes": [_l(n) for n in t["notes"]], "windows": open_windows(t, today.date()),
        "weather": {"days": [d for d in forecast["days"] if d["date"] >= today.date().isoformat()], "stale": forecast["stale"],
                    "attribution": weather.ATTRIBUTION} if forecast else None,
    }
