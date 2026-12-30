"""Opening hours, map positions and Kannada names for places to visit, each with where it was read.

Hours are from the place's own site or a government tourism site, never from travel guides. Left out on purpose: the
Bugga Ramalingeswara temple (the government page gives an impossible closing time, "11:30 PM" for the morning) and exact
positions for Dolphin's Nose, Kambalakonda and Urukunda (none found that can be trusted)."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

INDIA = "https://www.incredibleindia.gov.in/en/"


def _india(spec: str, page: str, checked: str = "2026-12-26", **more) -> dict:
    return dict(spec=spec, checked=checked, source=dict(title="Incredible India (Government of India)", url=INDIA + page), **more)


NEW = "2026-12-27"
HOURS: dict[str, dict] = {
    "kanaka-durga-vijayawada": dict(
        spec="Daily 05:00-11:45, 12:30-17:45, 18:30-22:00", official=True, checked="2026-12-26", official_url="https://kanakadurgamma.org/",
        source=dict(title="Kanaka Durga temple (official site)", url="https://kanakadurgamma.org/")),
    "kambalakonda": dict(
        spec="Daily 09:00-16:30", checked="2026-12-26",
        source=dict(title="Visakhapatnam district website", url="https://visakhapatnam.ap.gov.in/eco-tourism/")),
    "simhachalam": _india("Daily 07:00-16:00, 18:00-21:00", "andhra-pradesh/visakhapatnam/varaha-lakshmi-narasimha-temple"),
    "visakha-museum": _india("Tue-Sun 10:00-19:00", "andhra-pradesh/visakhapatnam/visakha-museum",
                             note_en="Also closed on national holidays.", note_te="జాతీయ సెలవు రోజుల్లో కూడా మూసి ఉంటుంది."),
    "submarine-museum": _india("Tue-Sun 14:00-21:00", "andhra-pradesh/visakhapatnam/kursura-submarine-museum"),
    "tu-142-aircraft-museum": _india("Mon-Fri 14:00-20:00; Sat-Sun 10:00-20:30", "andhra-pradesh/visakhapatnam/aircraft-museum"),
    "visakhapatnam-zoo": _india("Tue-Sun 09:00-17:00", "andhra-pradesh/visakhapatnam/indira-gandhi-zoological-gardens"),
    "kailasagiri": _india("Daily 10:00-20:00", "andhra-pradesh/visakhapatnam/kailasagiri"),
    "bavikonda": _india("Daily 09:00-17:00", "andhra-pradesh/visakhapatnam/bavikonda-buddhist-complex"),
    "undavalli-caves": _india("Daily 09:00-18:00", "andhra-pradesh/amaravati/undavalli-caves"),
    "kondapalli-fort": _india("Daily 10:30-17:00", "andhra-pradesh/guntur/kondapalli-fort"),
    "tipu-sultan-summer-palace": _india("Mon-Sat 10:00-18:00; Sun 08:30-17:00", "karnataka/bengaluru/tipu-sultan-palace"),
    "ghati-subramanya": _india("Daily 06:00-20:00", "karnataka/bengaluru/ghati-subramanya-temple", NEW),
    "lepakshi": _india("Daily 06:00-18:00", "andhra-pradesh/anantapur/lepakshi-temple", NEW,
                       note_en="Some travel guides say it shuts for a few hours in the afternoon. Going in the morning is safer.",
                       note_te="మధ్యాహ్నం కొన్ని గంటలు మూస్తారని కొన్ని ట్రావెల్ గైడ్‌లు చెబుతున్నాయి. ఉదయం వెళ్లడం మంచిది."),
    "tadipatri-chintalarayaswami": _india("Daily 06:00-11:00, 17:00-20:00", "andhra-pradesh/anantapur/chintala-venkataramana-swamy-temple", NEW),
    "konda-reddy-fort": _india("Daily 06:30-18:30", "andhra-pradesh/kurnool/konda-reddy-fort", NEW),
    "museo-camera": dict(spec="Tue-Sun 11:00-19:00", official=True, checked="2026-12-29", official_url="https://www.museocamera.org/visits",
                         source=dict(title="Museo Camera (official site)", url="https://www.museocamera.org/visits")),
    # Its ticket page says 10 am, its "getting there" page 11 am: open is said only from 11, and the note says why.
    "heritage-transport-museum": dict(spec="Tue-Sun 11:00-19:00", official=True, checked="2026-12-29", official_url="https://heritagetransportmuseum.org/",
                                      note_en="The museum's own website gives both 10 am and 11 am as its opening time. Check with the museum if you want to go before 11.",
                                      source=dict(title="Heritage Transport Museum (official site)", url="https://heritagetransportmuseum.org/")),
    # These two had hours from travel guides. "was" and "replaces" name them, so an editor's own hours are never changed.
    "gooty-fort": _india("Daily 09:00-18:00", "andhra-pradesh/anantapur/gooty-fort", NEW, was="Daily 06:00-18:00",
                         replaces="https://www.gosahin.com/places-to-visit/gooty-fort",
                         note_en="Listed entry fees differ between sources, so we don't show one.",
                         note_te="ప్రవేశ రుసుము వివిధ ఆధారాల్లో వేరుగా ఉంది, కాబట్టి చూపించడం లేదు."),
    "srisailam": _india("Daily 06:00-15:30, 18:00-22:00", "andhra-pradesh/kurnool/srisailam-temple", NEW, was="Daily 04:30-15:30, 18:00-21:00",
                        replaces="https://trawell.in/andhra/srisailam/mallikarjuna-swamy-temple", official_url="https://www.srisailadevasthanam.org/",
                        note_en="The temple has recently revised some darshan slots, including Sparsha Darshan. Check the official site before you go.",
                        note_te="స్పర్శ దర్శనం సహా కొన్ని దర్శన సమయాలను ఆలయం ఇటీవల మార్చింది. వెళ్ళే ముందు అధికారిక సైట్ చూడండి."),
}

# slug: latitude, longitude, where it is from
POINTS: dict[str, tuple[float, float, str]] = {
    "bengaluru-palace": (12.9987, 77.592, "Wikipedia"),
    "konda-reddy-fort": (15.83374, 78.04862, "Wikipedia"),
    "tadipatri-chintalarayaswami": (14.91131, 78.01057, "Overture Maps"),
    "mogalrajapuram-caves": (16.50611, 80.64694, "Wikipedia"),
    "rushikonda-beach": (17.7815, 83.38503, "OpenStreetMap"),
    "yarada-beach": (17.65226, 83.26395, "OpenStreetMap"),
    "visakha-museum": (17.72071, 83.33383, "OpenStreetMap"),
    "tu-142-aircraft-museum": (17.718, 83.32981, "OpenStreetMap"),
    "victory-at-sea-memorial": (17.71864, 83.33228, "OpenStreetMap"),
}

# For the trip planner in Kannada, where the Telugu towns' lists have no Kannada name. To be checked by a native speaker.
KANNADA: dict[str, str] = {
    "ahobilam": "ಅಹೋಬಿಲಂ", "akkanna-madanna-caves": "ಅಕ್ಕಣ್ಣ ಮಾದಣ್ಣ ಗುಹೆಗಳು", "bavikonda": "ಬಾವಿಕೊಂಡ ಬೌದ್ಧ ವಿಹಾರ",
    "tadipatri-bugga-ramalingeswara": "ಬುಗ್ಗ ರಾಮಲಿಂಗೇಶ್ವರ ದೇವಸ್ಥಾನ, ತಾಡಿಪತ್ರಿ", "tadipatri-chintalarayaswami": "ಚಿಂತಲ ವೆಂಕಟರಮಣ ದೇವಸ್ಥಾನ, ತಾಡಿಪತ್ರಿ",
    "dolphins-nose": "ಡಾಲ್ಫಿನ್ಸ್ ನೋಸ್", "erra-matti-dibbalu": "ಕೆಂಪು ಮರಳು ದಿಬ್ಬಗಳು", "gooty-fort": "ಗುತ್ತಿ ಕೋಟೆ",
    "submarine-museum": "ಐಎನ್‌ಎಸ್ ಕುರ್ಸುರಾ ಜಲಾಂತರ್ಗಾಮಿ ವಸ್ತುಸಂಗ್ರಹಾಲಯ", "visakhapatnam-zoo": "ವಿಶಾಖಪಟ್ಟಣ ಮೃಗಾಲಯ",
    "jogulamba-alampur": "ಜೋಗುಳಾಂಬ ದೇವಸ್ಥಾನ, ಆಲಂಪುರ", "kailasagiri": "ಕೈಲಾಸಗಿರಿ", "kambalakonda": "ಕಂಬಲಕೊಂಡ ಇಕೋ ಪಾರ್ಕ್",
    "kanaka-durga-vijayawada": "ಕನಕದುರ್ಗಾ ದೇವಸ್ಥಾನ, ವಿಜಯವಾಡ", "kasapuram": "ಕಸಾಪುರಂ (ನೆಟ್ಟಿಕಂಟಿ ಆಂಜನೇಯ ಸ್ವಾಮಿ)", "konda-reddy-fort": "ಕೊಂಡಾರೆಡ್ಡಿ ಕೋಟೆ",
    "lepakshi": "ಲೇಪಾಕ್ಷಿ ವೀರಭದ್ರ ದೇವಾಲಯ",
    "kondapalli-fort": "ಕೊಂಡಪಲ್ಲಿ ಕೋಟೆ", "mangalagiri-lakshmi-narasimha-temple": "ಲಕ್ಷ್ಮೀ ನರಸಿಂಹ ದೇವಸ್ಥಾನ, ಮಂಗಳಗಿರಿ", "mahanandi": "ಮಹಾನಂದಿ",
    "mantralayam": "ಮಂತ್ರಾಲಯ", "mogalrajapuram-caves": "ಮೊಗಲ್ರಾಜಪುರಂ ಗುಹೆಗಳು", "mudasarlova-park": "ಮುಡಸರ್ಲೋವ ಪಾರ್ಕ್", "ramakrishna-beach": "ಆರ್‌ಕೆ ಬೀಚ್",
    "ross-hill": "ರಾಸ್ ಹಿಲ್ ಚರ್ಚ್", "rushikonda-beach": "ರುಷಿಕೊಂಡ ಬೀಚ್", "adoni-lakshmamma-avva": "ಶ್ರೀ ಮಹಾಯೋಗಿ ಲಕ್ಷ್ಮಮ್ಮ ಅವ್ವ, ಆದೋನಿ",
    "annavaram-satyanarayana": "ಸತ್ಯನಾರಾಯಣ ಸ್ವಾಮಿ ದೇವಸ್ಥಾನ, ಅನ್ನವರಂ", "srisailam": "ಶ್ರೀಶೈಲ", "tu-142-aircraft-museum": "ಟಿಯು 142 ವಿಮಾನ ವಸ್ತುಸಂಗ್ರಹಾಲಯ",
    "thotlakonda": "ತೊಟ್ಲಕೊಂಡ ಬೌದ್ಧ ವಿಹಾರ", "undavalli-caves": "ಉಂಡವಲ್ಲಿ ಗುಹೆಗಳು", "urukunda-eranna-swamy": "ಉರುಕುಂದ ಈರಣ್ಣ ಸ್ವಾಮಿ ದೇವಸ್ಥಾನ",
    "vuda-park": "ವುಡಾ ಪಾರ್ಕ್", "simhachalam": "ವರಾಹ ಲಕ್ಷ್ಮೀ ನರಸಿಂಹ ದೇವಸ್ಥಾನ, ಸಿಂಹಾಚಲಂ", "victory-at-sea-memorial": "ವಿಕ್ಟರಿ ಅಟ್ ಸೀ ಯುದ್ಧ ಸ್ಮಾರಕ",
    "visakha-museum": "ವಿಶಾಖ ವಸ್ತುಸಂಗ್ರಹಾಲಯ", "yaganti": "ಯಾಗಂಟಿ", "yarada-beach": "ಯಾರಾಡ ಬೀಚ್",
}


def from_government(url: str | None) -> bool:
    """A government site (.gov.in), such as Incredible India or a district's own."""
    from urllib.parse import urlsplit

    return (urlsplit(url or "").hostname or "").endswith(".gov.in")


def seed(db: Session) -> None:
    """In every town, put a place without a map position where POINTS says. A position somebody set is never moved."""
    from . import locations
    from .models import Place

    for town in locations.everywhere():
        with locations.using(town):
            for p in db.scalars(select(Place).where(Place.slug.in_(POINTS), Place.latitude.is_(None), Place.longitude.is_(None))):
                lat, lng, source = POINTS[p.slug]
                p.latitude, p.longitude = lat, lng
                if "location:" not in (p.source or ""):
                    p.source = f"{p.source}; location: {source}" if p.source else f"location: {source}"
            db.flush()
    db.commit()
