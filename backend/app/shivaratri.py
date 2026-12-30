"""Maha Shivaratri 2027: the date (confirmed by the site's owner) and the Shiva temples its page lists.

For next year, change DAY here and in frontend/src/pages/shivaratri/day.ts (a test compares them)."""

from __future__ import annotations

from datetime import date, timedelta
from html import escape as e

from sqlalchemy.orm import Session

from . import locations
from . import services as svc

DAY = date(2027, 3, 6)
LISTED_UNTIL = DAY + timedelta(days=14)  # in the sitemap until then
TEMPLES = ("srisailam", "mahanandi", "yaganti", "tadipatri-bugga-ramalingeswara", "lepakshi", "bhoga-nandeeshwara")
CUSTOMS = (
    (("Fast in the day", "పగలు ఉపవాసం", "ಹಗಲು ಉಪವಾಸ"),
     ("Many families fast until the evening or the next morning.", "చాలా కుటుంబాలు సాయంత్రం వరకు లేదా మరుసటి ఉదయం వరకు ఉపవాసం ఉంటాయి.", "ಅನೇಕ ಕುಟುಂಬಗಳು ಸಂಜೆಯವರೆಗೆ ಅಥವಾ ಮರುದಿನ ಬೆಳಿಗ್ಗೆಯವರೆಗೆ ಉಪವಾಸ ಇರುತ್ತವೆ.")),
    (("Abhishekam", "అభిషేకం", "ಅಭಿಷೇಕ"),
     ("Water, milk and bilva leaves are offered to Shiva.", "శివుడికి నీళ్లు, పాలు, మారేడు దళాలు సమర్పిస్తారు.", "ಶಿವನಿಗೆ ನೀರು, ಹಾಲು, ಬಿಲ್ವಪತ್ರೆ ಅರ್ಪಿಸುತ್ತಾರೆ.")),
    (("Awake all night", "రాత్రంతా జాగరణ", "ರಾತ್ರಿಯಿಡೀ ಜಾಗರಣೆ"),
     ("The night is spent in bhajans and prayer.", "భజనలు, పూజలతో రాత్రంతా మేలుకుంటారు.", "ಭಜನೆ, ಪೂಜೆಯೊಂದಿಗೆ ರಾತ್ರಿಯಿಡೀ ಎಚ್ಚರವಾಗಿರುತ್ತಾರೆ.")),
)


def temples(db: Session, only: tuple[str, ...] | None = TEMPLES) -> list[tuple[dict, int | None]]:
    """The four nearest of these temples, with the road distance estimated as the pages do it. None: every temple on our
    lists within 200 km (the Ugadi page)."""
    from .routers.trip_places import trip_places

    here = locations.here()
    rows = []
    for p in trip_places(db):
        if p["slug"] in only if only else p["kind"] == "temples":
            known = None not in (here.latitude, here.longitude, p["latitude"], p["longitude"])
            km = round(svc.haversine_km(here.latitude, here.longitude, p["latitude"], p["longitude"]) * 1.25) if known else None
            if only or km is None or km <= 200:
                rows.append((p, km))
    return sorted(rows, key=lambda x: 9999 if x[1] is None else x[1])[:4]


def temple_list(found: list[tuple[dict, int | None]], i: int, title: str) -> str:
    here = locations.here()
    rows = []
    for p, km in found:
        name = (p["name"], p["te"] or p["name"], p["kn"] or p["name"])[i]
        far = "" if km is None else (f": about {km} km from {here.name_en}", f": {here.name_te} నుంచి సుమారు {km} కి.మీ.", f": ದೂರ ಸುಮಾರು {km} ಕಿ.ಮೀ.")[i]
        rows.append(f'<li><a href="{e(p["page"])}">{e(name)}</a>{e(far)}</li>')
    return f"<h2>{title}</h2><ul>{''.join(rows)}</ul>" if rows else ""


def text(db: Session, lang: str) -> str:
    """The page as plain text for search engines."""
    i = {"te": 1, "kn": 2}.get(lang, 0)
    when = ("Maha Shivaratri: Saturday, 6 March 2027", "మహా శివరాత్రి: 2027 మార్చి 6, శనివారం", "ಮಹಾ ಶಿವರಾತ್ರಿ: ಶನಿವಾರ, 6 ಮಾರ್ಚ್ 2027")[i]
    out = [f"<h2>{when}</h2>"] + [f"<h3>{e(name[i])}</h3><p>{e(about[i])}</p>" for name, about in CUSTOMS]
    out.append(temple_list(temples(db), i, ('Shiva temples to visit', 'దర్శించదగిన శివాలయాలు', 'ದರ್ಶನಕ್ಕೆ ಶಿವ ದೇವಾಲಯಗಳು')[i]))
    return "".join(out)
