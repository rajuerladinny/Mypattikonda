"""Events read from the organisers' own pages on 23 December 2026, added once as drafts in the towns they are
near. Nothing shows to visitors until an editor opens the page, sees the same dates and publishes. One an editor
deletes stays deleted, and one already over is never added.

Only dates the organiser has announced. Festivals whose dates are still guesses from earlier years are left out.
"""

from __future__ import annotations

from datetime import date, datetime, time

from sqlalchemy import select
from sqlalchemy.orm import Session

HUBBA = "https://blrhubba.in/"
# key, towns, kind, first day, last day, hours (None = all day), page, venue, titles (English, Telugu, Kannada), texts (same)
ROWS = [
    ("blr-hubba-2027", ("bengaluru",), "festival", date(2027, 1, 15), date(2027, 1, 24), None, HUBBA, "30+ venues across Bengaluru",
     ("BLR Hubba 2027: ten days of arts and culture", "BLR హబ్బ 2027: పది రోజుల కళలు, సంస్కృతి ఉత్సవం", "BLR ಹಬ್ಬ 2027: ಹತ್ತು ದಿನಗಳ ಕಲೆ, ಸಂಸ್ಕೃತಿ ಉತ್ಸವ"),
     ("Music, theatre, dance, art, food and workshops for children. The timetable and booking are on blrhubba.in.",
      "సంగీతం, నాటకం, నృత్యం, కళ, ఆహారం, పిల్లల వర్క్‌షాప్‌లు. సమయాలు, బుకింగ్ blrhubba.in లో ఉన్నాయి.",
      "ಸಂಗೀತ, ನಾಟಕ, ನೃತ್ಯ, ಕಲೆ, ಆಹಾರ, ಮಕ್ಕಳ ಕಾರ್ಯಾಗಾರಗಳು. ವೇಳಾಪಟ್ಟಿ, ಬುಕಿಂಗ್ blrhubba.in ನಲ್ಲಿವೆ.")),
    ("mahadevpura-rasthe-hubba-2027", ("bengaluru",), "community", date(2027, 1, 23), date(2027, 1, 23), (time(12, 30), time(20, 30)),
     HUBBA, "Mahadevpura",
     ("Mahadevpura Rasthe Hubba: neighbourhood street festival", "మహదేవపుర రస్తే హబ్బ: వీధి ఉత్సవం", "ಮಹದೇವಪುರ ರಸ್ತೆ ಹಬ್ಬ: ಬೀದಿ ಉತ್ಸವ"),
     ("A neighbourhood block party, part of BLR Hubba. Check the exact street on blrhubba.in before you go.",
      "BLR హబ్బలో భాగంగా జరిగే వీధి వేడుక. వెళ్ళే ముందు ఏ వీధో blrhubba.in లో చూడండి.",
      "BLR ಹಬ್ಬದ ಭಾಗವಾಗಿ ನಡೆಯುವ ಬೀದಿ ಸಂಭ್ರಮ. ಹೋಗುವ ಮೊದಲು ಯಾವ ಬೀದಿ ಎಂದು blrhubba.in ನಲ್ಲಿ ನೋಡಿ.")),
    ("aero-india-2027", ("bengaluru",), "other", date(2027, 2, 8), date(2027, 2, 12), None,
     "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2305993", "Air Force Station, Yelahanka",
     ("Aero India 2027 air show", "ఏరో ఇండియా 2027 వైమానిక ప్రదర్శన", "ಏರೋ ಇಂಡಿಯಾ 2027 ವೈಮಾನಿಕ ಪ್ರದರ್ಶನ"),
     ("The 16th Aero India: a defence and aircraft exhibition with flying displays. Details for visitors are on aeroindia.gov.in.",
      "16వ ఏరో ఇండియా: రక్షణ, విమానాల ప్రదర్శన, గగనతల విన్యాసాలు. సందర్శకుల వివరాలు aeroindia.gov.in లో ఉన్నాయి.",
      "16ನೇ ಏರೋ ಇಂಡಿಯಾ: ರಕ್ಷಣಾ, ವಿಮಾನ ಪ್ರದರ್ಶನ, ಆಕಾಶದಲ್ಲಿ ಹಾರಾಟದ ಸಾಹಸಗಳು. ಭೇಟಿ ನೀಡುವವರಿಗೆ ವಿವರಗಳು aeroindia.gov.in ನಲ್ಲಿವೆ.")),
]
MARK = "official_events_added"


def seed(db: Session, today: date | None = None) -> int:
    from . import locations
    from . import services as svc
    from .models import Event, SiteSetting

    today = today or svc.local_today()
    tz = svc.local_now().tzinfo
    mark = db.get(SiteSetting, MARK)
    done = set(mark.value.get("keys", [])) if mark else set()
    new = [(f"{r[0]}@{town}", locations.get(town), r) for r in ROWS if r[4] >= today for town in r[1] if f"{r[0]}@{town}" not in done]
    new = [n for n in new if n[1] is not None]
    if not new:
        return 0
    for _, town, (_, _, kind, first, last, hours, page, venue, title, body) in new:
        i = 2 if town.second_lang == "kn" else 1
        with locations.using(town):
            if db.scalar(select(Event.id).where(Event.source == page, Event.title_en == title[0]).limit(1)):
                continue
            db.add(Event(kind=kind, title_en=title[0], title_te=title[i], description_en=body[0], description_te=body[i], venue=venue,
                         starts_at=datetime.combine(first, hours[0] if hours else time(0), tz), all_day=hours is None,
                         ends_at=datetime.combine(last, hours[1] if hours else time(23, 59), tz), source=page, status="draft"))
            db.flush()
    value = {"keys": sorted(done | {n[0] for n in new})}
    if mark:
        mark.value = value
    else:
        db.add(SiteSetting(key=MARK, value=value))
    db.commit()
    return len(new)
