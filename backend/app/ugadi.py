"""Ugadi 2027, the first day of the year Plavanga (confirmed by the site's owner; the same as app/panchang.py gives).

For next year, change DAY and YEAR here, the date in frontend/src/pages/ugadi/day.ts and the year's name on the page
(a test compares them)."""

from __future__ import annotations

from datetime import date, timedelta
from html import escape as e

from sqlalchemy.orm import Session

from . import locations, shivaratri

DAY = date(2027, 4, 7)
YEAR = ("Plavanga", "ప్లవంగ", "ಪ್ಲವಂಗ")
LISTED_UNTIL = DAY + timedelta(days=14)  # in the sitemap until then
TORANAM = (("Mango leaves at the door", "గుమ్మానికి మామిడి తోరణం", "ಬಾಗಿಲಿಗೆ ಮಾವಿನ ತೋರಣ"),
           ("The house is cleaned, a rangoli is drawn and a toranam is tied.", "ఇల్లు శుభ్రం చేసి, ముగ్గు వేసి, తోరణం కడతారు.", "ಮನೆ ಸ್ವಚ್ಛಗೊಳಿಸಿ, ರಂಗೋಲಿ ಹಾಕಿ, ತೋರಣ ಕಟ್ಟುತ್ತಾರೆ."))
PACHADI = (("Ugadi pachadi", "ఉగాది పచ్చడి", "ಯುಗಾದಿ ಪಚ್ಚಡಿ"),
           ("Six tastes in one bowl: the year brings a little of everything.", "ఒకే గిన్నెలో ఆరు రుచులు: ఏడాదిలో అన్ని అనుభవాలూ ఉంటాయి.", "ಒಂದೇ ಬಟ್ಟಲಲ್ಲಿ ಆರು ರುಚಿಗಳು: ವರ್ಷದಲ್ಲಿ ಎಲ್ಲ ಅನುಭವಗಳೂ ಇರುತ್ತವೆ."))
BEVU_BELLA = (("Bevu-bella", "బేవు-బెల్ల", "ಬೇವು-ಬೆಲ್ಲ"),
              ("Neem and jaggery are eaten together: the year brings both bitter and sweet.", "వేప, బెల్లం కలిపి తింటారు: ఏడాదిలో చేదు, తీపి రెండూ ఉంటాయి.", "ಬೇವು ಮತ್ತು ಬೆಲ್ಲವನ್ನು ಜೊತೆಗೆ ತಿನ್ನುತ್ತಾರೆ: ವರ್ಷದಲ್ಲಿ ಕಹಿ, ಸಿಹಿ ಎರಡೂ ಇರುತ್ತವೆ."))
SRAVANAM = (("Listening to the panchangam", "పంచాంగ శ్రవణం", "ಪಂಚಾಂಗ ಶ್ರವಣ"),
            ("In many temples the new year's almanac is read aloud.", "చాలా గుళ్లలో కొత్త ఏడాది పంచాంగం చదివి వినిపిస్తారు.", "ಅನೇಕ ದೇವಸ್ಥಾನಗಳಲ್ಲಿ ಹೊಸ ವರ್ಷದ ಪಂಚಾಂಗ ಓದಿ ಕೇಳಿಸುತ್ತಾರೆ."))
TASTES = (
    (("Sweet", "తీపి", "ಸಿಹಿ"), ("Jaggery", "బెల్లం", "ಬೆಲ್ಲ")), (("Bitter", "చేదు", "ಕಹಿ"), ("Neem flowers", "వేప పువ్వు", "ಬೇವಿನ ಹೂವು")),
    (("Sour", "పులుపు", "ಹುಳಿ"), ("Tamarind", "చింతపండు", "ಹುಣಸೆ ಹಣ್ಣು")), (("Tangy", "వగరు", "ಒಗರು"), ("Raw mango", "పచ్చి మామిడి", "ಮಾವಿನಕಾಯಿ")),
    (("Salty", "ఉప్పన", "ಲವಣ"), ("Salt", "ఉప్పు", "ಉಪ್ಪು")), (("Hot", "కారం", "ಖಾರ"), ("Chilli or pepper", "మిరపకాయ లేదా మిరియాలు", "ಮೆಣಸಿನಕಾಯಿ ಅಥವಾ ಕಾಳುಮೆಣಸು")),
)


def text(db: Session, lang: str) -> str:
    """The page as plain text for search engines."""
    i = {"te": 1, "kn": 2}.get(lang, 0)
    out = [f"<h2>{('Ugadi: Wednesday, 7 April 2027', 'ఉగాది: 2027 ఏప్రిల్ 7, బుధవారం', 'ಯುಗಾದಿ: ಬುಧವಾರ, 7 ಏಪ್ರಿಲ್ 2027')[i]}</h2>"
           f"<p>{('New year: Sri Plavanga', 'శ్రీ ప్లవంగ నామ సంవత్సరం', 'ಶ್ರೀ ಪ್ಲವಂಗ ನಾಮ ಸಂವತ್ಸರ')[i]}</p>"]
    dish = BEVU_BELLA if locations.here().second_lang == "kn" else PACHADI
    out += [f"<h3>{e(name[i])}</h3><p>{e(about[i])}</p>" for name, about in (TORANAM, dish, SRAVANAM)]
    out.append(f"<h2>{('The six tastes of Ugadi pachadi', 'ఉగాది పచ్చడిలో ఆరు రుచులు', 'ಯುಗಾದಿ ಪಚ್ಚಡಿಯ ಆರು ರುಚಿಗಳು')[i]}</h2><ul>"
               + "".join(f"<li>{e(taste[i])}: {e(what[i])}</li>" for taste, what in TASTES) + "</ul>")
    out.append(shivaratri.temple_list(shivaratri.temples(db, None), i, ("Temples to visit", "దర్శించదగిన ఆలయాలు", "ದರ್ಶನಕ್ಕೆ ದೇವಾಲಯಗಳು")[i]))
    return "".join(out)
