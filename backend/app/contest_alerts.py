"""Alerts for the photo contest.

- Sankranti week opens: one message per town on the Monday at 10 am, to phones that chose "Festivals and events". Not
  in a town whose admin switched the contest off. The wording was approved by the site's owner.
- Photos waiting: to admins' phones that asked for it (Admin -> Photo contest), at noon and 7 pm, only when a photo is
  waiting in some town. One message covers every town.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import locations, push, sankranti
from .auto_alerts import claim
from .models import ContestEntry, PushSubscription

OPEN_HOURS = range(10, 20)  # 10 am; later the same day if the site was restarting then
CHECK_HOURS = {12: "noon", 13: "noon", 19: "evening", 20: "evening"}
CHECKERS = "photo_check"  # kept beside a phone's own topics, but only an admin can add it


def send_open(db: Session, now: datetime) -> int:
    from .routers.contest import state

    if now.date() != sankranti.WEEK or now.hour not in OPEN_HOURS or not state(db)["on"]:
        return 0
    tag = f"sankranti-contest-{sankranti.WEEK}"  # the same in every town, so a phone in two towns shows it once
    if not claim(db, tag):
        return 0
    kn = locations.here().second_lang == "kn"
    title = {"en": f"🌸 {'Rangoli' if kn else 'Muggulu'} photo contest is open",
             "te": "🌸 ముగ్గుల ఫోటో పోటీ మొదలైంది", "kn": "🌸 ರಂಗೋಲಿ ಫೋಟೋ ಸ್ಪರ್ಧೆ ಆರಂಭ"}
    body = {"en": f"Send a photo of the {'rangoli' if kn else 'muggu'} at your door and vote for your favourite. Until Sunday.",
            "te": "మీ ఇంటి ముందు వేసిన ముగ్గు ఫోటో పంపండి, నచ్చిన దానికి ఓటు వేయండి. ఆదివారం వరకు.",
            "kn": "ನಿಮ್ಮ ಮನೆ ಮುಂದಿನ ರಂಗೋಲಿಯ ಫೋಟೋ ಕಳುಹಿಸಿ, ಇಷ್ಟವಾದದ್ದಕ್ಕೆ ಮತ ಹಾಕಿ. ಭಾನುವಾರದವರೆಗೆ."}
    push.send_topic(db, "events", title, body, url="/sankranti", tag=tag)
    return 1


def waiting(db: Session, today) -> list[tuple]:
    """(town, photos waiting) from this week and last (sent late on Sunday), the most first. Every published town."""
    from .routers.contest import week_of

    with locations.all_towns():
        n = dict(db.execute(select(ContestEntry.location_id, func.count()).where(
            ContestEntry.week >= week_of(today) - timedelta(weeks=1), ContestEntry.status == "pending").group_by(ContestEntry.location_id)).all())
    return sorted(((t, n[t.id]) for t in locations.published() if n.get(t.id)), key=lambda x: -x[1])


def remind(db: Session, now: datetime) -> int:
    part = CHECK_HOURS.get(now.hour)
    towns = waiting(db, now.date()) if part else []
    if not towns:
        return 0
    with locations.all_towns():
        rows = db.scalars(select(PushSubscription).where(PushSubscription.topics.contains([CHECKERS])).order_by(PushSubscription.id)).all()
        phones = list({s.endpoint: s for s in rows}.values())
        if not phones or not claim(db, f"photo-check-{now.date()}-{part}"):
            return 0
        total = sum(n for _, n in towns)
        title = {"en": f"📸 {total} {'photo' if total == 1 else 'photos'} waiting for you",
                 "te": f"📸 {total} ఫోటోలు మీ పరిశీలన కోసం ఉన్నాయి" if total > 1 else "📸 ఒక ఫోటో మీ పరిశీలన కోసం ఉంది",
                 "kn": f"📸 {total} ಫೋಟೋ ನಿಮ್ಮ ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿದೆ"}
        for sub in phones:
            lang = push.phone_lang(sub)
            names = " · ".join(f"{(t.name_te if lang == t.second_lang and t.name_te else t.name_en)} {n}" for t, n in towns)
            push.send_one(db, sub, title[lang], names, "/admin?tab=Photo%20contest", "photo-check", town=towns[0][0])
    return len(phones)
