"""Somebody wrote to us: one place that knows every way people contact the site, for every town.

- ``waiting``: what is still unanswered, by town (Admin -> Inbox shows it to an admin).
- ``send_new``: a message on admins' phones that asked for it (Admin -> Inbox), within about 15 minutes, 7 am to 9 pm;
  what comes at night is told in the morning. It names the town only, never the sender or what they wrote.
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta

from sqlalchemy import func, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from . import locations, push
from .models import DataRequest, Feedback, Place, PlaceClaim, PushSubscription, ShopPlanAsk, SiteSetting, Submission, VolunteerApplication

READERS = "message_check"  # kept beside a phone's own topics, but only an admin can add it
KEY = "message_alerts"     # {"since": everything up to here has been told}
AWAKE = range(7, 21)
SETTLE = timedelta(minutes=1)  # a message being saved right now is told next time, not missed

# kind: (when it came, still unanswered, the admin tab). A rating without a word or a number isn't somebody writing to us.
KINDS = {
    "messages": (Submission.created_at, Submission.status == "new", "Inbox"),
    "feedback": (Feedback.created_at, Feedback.done.is_(False) & or_(Feedback.body.is_not(None), Feedback.contact_phone.is_not(None)), "Feedback"),
    "claims": (PlaceClaim.created_at, PlaceClaim.status == "pending", "Pilot"),
    "shops": (Place.created_at, (Place.status == "draft") & (Place.source == "Owner application"), "Listings"),
    "plans": (ShopPlanAsk.asked_at, True, "Income"),
    "delete": (DataRequest.created_at, DataRequest.status == "open", "Delete requests"),
    "editors": (VolunteerApplication.created_at, VolunteerApplication.status == "new", "Mana Ooru towns"),
}


def waiting(db: Session, after: datetime | None = None, until: datetime | None = None) -> list[tuple]:
    """(town, kind, how many), in the order of the towns. ``after``/``until``: only what came between the two."""
    found = []
    with locations.all_towns():
        for kind, (came, still, _) in KINDS.items():
            model = came.class_
            q = select(model.location_id, func.count()).where(still).group_by(model.location_id)
            if after is not None:
                q = q.where(came > after)
            if until is not None:
                q = q.where(came <= until)
            found += [(locations.by_id(town), kind, n) for town, n in db.execute(q)]
    order = {t.id: i for i, t in enumerate(locations.everywhere())}
    return sorted((f for f in found if f[0] is not None), key=lambda f: order.get(f[0].id, 99))


def start(db: Session, now: datetime) -> None:
    """The first phone asked: tell what comes from now on. What is already waiting is in the Inbox."""
    value = {"since": now.isoformat()}
    db.execute(insert(SiteSetting).values(key=KEY, value=value).on_conflict_do_update(index_elements=["key"], set_={"value": value}))
    db.commit()


def phones(db: Session) -> list[PushSubscription]:
    with locations.all_towns():
        rows = db.scalars(select(PushSubscription).where(PushSubscription.topics.contains([READERS])).order_by(PushSubscription.id)).all()
    return list({s.endpoint: s for s in rows}.values())


def _move(db: Session, old: dict, new: dict) -> bool:
    """True only for the one process that moved the mark."""
    done = db.execute(update(SiteSetting).where(SiteSetting.key == KEY, SiteSetting.value == old).values(value=new)
                      .execution_options(synchronize_session=False)).rowcount
    db.commit()
    return bool(done)


def send_new(db: Session, now: datetime) -> int:
    """Phones told. If none could be reached, the same messages are tried again next time."""
    if now.hour not in AWAKE:
        return 0
    to = phones(db)
    if not to:
        return 0
    old = db.scalar(select(SiteSetting.value).where(SiteSetting.key == KEY))
    if not old:
        start(db, now)
        return 0
    until = now - SETTLE
    new = {"since": until.isoformat()}
    came = waiting(db, datetime.fromisoformat(old["since"]), until)
    if not came or not _move(db, old, new):
        return 0
    per_town = Counter()
    for town, _, n in came:
        per_town[town] += n
    total = sum(per_town.values())
    told = 0
    with locations.all_towns():
        for sub in to:
            lang = push.phone_lang(sub)
            name = lambda t: t.name_te if lang == t.second_lang and t.name_te else t.name_en  # noqa: B023, E731
            if total == 1:
                title = {"en": "✉️ New message", "te": "✉️ కొత్త సందేశం", "kn": "✉️ ಹೊಸ ಸಂದೇಶ"}[lang] + f" · {name(next(iter(per_town)))}"
                body = {"en": "Tap to read it.", "te": "చదవడానికి నొక్కండి.", "kn": "ಓದಲು ಒತ್ತಿ."}[lang]
            else:
                title = {"en": f"✉️ {total} new messages", "te": f"✉️ {total} కొత్త సందేశాలు", "kn": f"✉️ {total} ಹೊಸ ಸಂದೇಶಗಳು"}[lang]
                body = " · ".join(f"{name(t)} {n}" for t, n in per_town.most_common())
            told += push.send_one(db, sub, title, body, "/admin?tab=Inbox", "new-message", town=locations.default()) == "sent"
    if not told:
        _move(db, new, old)
    return told


def say_on(db: Session, sub: PushSubscription) -> None:
    """Sent the moment it is turned on, so the admin sees that it works."""
    text = {"en": ("✉️ Message alerts are on", "You'll hear when someone writes from any town."),
            "te": ("✉️ సందేశాల అలర్ట్ ఆన్ అయింది", "ఏ ఊరి నుంచి ఎవరు రాసినా ఈ ఫోన్‌కు తెలుస్తుంది."),
            "kn": ("✉️ ಸಂದೇಶಗಳ ಅಲರ್ಟ್ ಆನ್ ಆಗಿದೆ", "ಯಾವುದೇ ಊರಿನಿಂದ ಯಾರಾದರೂ ಬರೆದರೆ ಈ ಫೋನ್‌ಗೆ ತಿಳಿಯುತ್ತದೆ.")}[push.phone_lang(sub)]
    push.send_one(db, sub, *text, "/admin?tab=Inbox", "new-message", town=locations.default())
