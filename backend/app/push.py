"""Web push notifications (power cuts, water timings, market prices, festival reminders).

Keys: set VAPID_PRIVATE_KEY (PEM) to use your own key pair. Otherwise a pair is generated the first
time it's needed and kept in the `site_settings` table, so a fresh deployment works with no setup.
Keep the same key for the life of the site: changing it silently ends every existing subscription.
"""

from __future__ import annotations

import base64
import json
import logging
import re
from datetime import datetime, timezone
from urllib.parse import urlparse

from cryptography.hazmat.primitives import serialization
from py_vapid import Vapid02
from pywebpush import WebPushException, webpush
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .db import SessionLocal
from . import locations
from .models import PUSH_TOPICS, PushSubscription, SiteSetting

log = logging.getLogger(__name__)

# Only browser push services. Subscriptions pointing anywhere else are refused, so the server can't be
# used to send requests to arbitrary addresses.
PUSH_HOSTS = ("fcm.googleapis.com", "updates.push.services.mozilla.com", "push.services.mozilla.com",
              "web.push.apple.com", "notify.windows.com", "push.apple.com")

TOPIC_LABELS = {
    "week": ("Your week in town: one message on Sunday evening", "ఈ వారం మీ ఊర్లో: ఆదివారం సాయంత్రం ఒకే సందేశం"),
    "notices": ("Power cuts, water timings and town notices", "కరెంట్ కోతలు, నీటి సమయాలు, పట్టణ ప్రకటనలు"),
    "prices": ("Today's tomato price, and the week's prices every Sunday evening", "నేటి టమాటా ధర, ప్రతి ఆదివారం సాయంత్రం వారపు ధరలు"),
    "rentals": ("New rentals in your area, once in the evening", "మీ ప్రాంతంలో కొత్త అద్దె ప్రకటనలు, సాయంత్రం ఒక్కసారి"),
    "event_eve": ("Tomorrow’s events, from 6 pm", "రేపటి కార్యక్రమాలు, సాయంత్రం 6 నుంచి"),
    "events": ("Festivals and events", "పండుగలు, కార్యక్రమాలు"),
    "exams": ("Exam dates, hall tickets and results", "పరీక్ష తేదీలు, హాల్ టికెట్లు, ఫలితాలు"),
    "morning": ("Good morning card at 7 am: prices, weather, notices", "ఉదయం 7 గంటలకు శుభోదయం కార్డు: ధరలు, వాతావరణం, ప్రకటనలు"),
    "missing": ("Missing person or animal near your town", "మీ ఊరి దగ్గర తప్పిపోయిన వ్యక్తి లేదా పశువు"),
    "tirumala": ("Tirumala: the evening before TTD opens ticket booking", "తిరుమల: టీటీడీ టికెట్ బుకింగ్ తెరిచే ముందు రోజు సాయంత్రం"),
    "deadlines": ("Last dates: 3 days and 1 day before an application closes", "చివరి తేదీలు: దరఖాస్తు ముగియడానికి 3 రోజులు, 1 రోజు ముందు"),
    "weather": ("Heat and heavy rain warnings, the evening before", "ఎండ, భారీ వర్షం హెచ్చరికలు, ముందు రోజు సాయంత్రం"),
    "games": ("Daily game reminder at 6:30 pm: today's word and the weekly quiz", "రోజువారీ ఆట గుర్తు సాయంత్రం 6:30కు: నేటి పదం, వారపు క్విజ్"),
    "tithi": ("Ekadashi, Purnima and Amavasya, the evening before", "ఏకాదశి, పౌర్ణమి, అమావాస్య, ముందు రోజు సాయంత్రం"),
}
assert set(TOPIC_LABELS) == set(PUSH_TOPICS)


def allowed_endpoint(endpoint: str) -> bool:
    u = urlparse(endpoint)
    host = (u.hostname or "").lower()
    return u.scheme == "https" and any(host == h or host.endswith("." + h) for h in PUSH_HOSTS)


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _vapid(db: Session) -> Vapid02:
    pem = get_settings().vapid_private_key
    if not pem:
        row = db.get(SiteSetting, "vapid")
        if row and row.value.get("private_pem"):
            pem = row.value["private_pem"]
        else:
            v = Vapid02()
            v.generate_keys()
            pem = v.private_pem().decode()
            db.merge(SiteSetting(key="vapid", value={"private_pem": pem}))
            db.commit()
    return Vapid02.from_pem(pem.encode() if isinstance(pem, str) else pem)


def public_key(db: Session) -> str:
    """The application server key browsers need to subscribe (base64url, uncompressed point)."""
    raw = _vapid(db).public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return _b64(raw)


def _subject() -> str:
    s = get_settings()
    if s.vapid_subject:
        return s.vapid_subject
    return s.site_url if s.site_url.startswith("https://") else "mailto:admin@localhost"


MAX_TTL = 12 * 3600  # how long the push service keeps trying a phone that is off


def _deliver(sub: PushSubscription, vapid, subject: str, payload: dict, ttl: int = MAX_TTL) -> str:
    """Send one notification. Returns "sent", "gone" (subscription expired) or "failed"."""
    try:
        webpush({"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                data=json.dumps(payload, ensure_ascii=False), vapid_private_key=vapid,
                vapid_claims={"sub": subject}, ttl=ttl, timeout=10)
        return "sent"
    except WebPushException as exc:
        if getattr(exc.response, "status_code", None) in (404, 410):
            return "gone"
        log.warning("push to %s failed: %s", urlparse(sub.endpoint).hostname, exc)
        return "failed"
    except Exception as exc:  # noqa: BLE001
        log.warning("push to %s failed: %s", urlparse(sub.endpoint).hostname, exc)
        return "failed"


_TELUGU = re.compile(r"[\u0C00-\u0C7F]")


def text_for(texts: dict[str, str | None], lang: str) -> str | None:
    """A message in the subscriber's language. "te" holds the town's own language (Telugu, or Kannada in
    Bengaluru, as in the database); a Kannada phone never gets Telugu text, falling back to English."""
    if lang == "kn":
        local = texts.get("kn") or texts.get("te")
        return local if local and not _TELUGU.search(local) else texts.get("en")
    return texts.get(lang) or texts.get("en")


def phone_lang(sub: PushSubscription) -> str:
    """"en", or the subscriber's town language ("te"/"kn") if they chose it."""
    if sub.lang not in ("te", "kn"):
        return "en"
    town = locations.by_id(sub.location_id)
    if town is not None and town.second_lang not in ("te", "kn"):
        return "en"  # no messages in Hindi yet
    return town.second_lang if town is not None else sub.lang


def town_icon(location_id: int | None) -> str:
    """The subscriber's own town's app icon, so an Adoni alert shows Adoni's emblem."""
    from .routers.brand import version

    town = locations.by_id(location_id) or locations.default()
    return f"/api/brand/{town.slug}/icon-192.png?v={version(town)}"


def send_one(db: Session, sub: PushSubscription, title: str, body: str, url: str, tag: str, town=None) -> str:
    """`town`: whose page the tap opens, when it isn't the phone's own town."""
    result = _deliver(sub, _vapid(db), _subject(), {"title": title, "body": body, "url": locations.path(url if url.startswith("/") else "/", town or locations.by_id(sub.location_id)), "tag": tag,
                                                    "icon": town_icon(sub.location_id)})
    if result == "gone":
        db.delete(sub)
    elif result == "sent":
        sub.last_sent_at = datetime.now(timezone.utc)
    db.commit()
    return result


def send_topic(db: Session, topic: str, title: dict[str, str | None], body: dict[str, str | None],
               url: str = "/", tag: str | None = None, area_id: int | None = None, ttl: int | None = None) -> dict:
    """Send to every subscriber of `topic`, in their language. Gone subscriptions are deleted.

    In a city, something for one area (`area_id`) goes only to phones that chose that area: a water cut
    in Whitefield is noise in Jayanagar. In a town every phone gets everything, villages included.
    `ttl`: seconds the news stays useful, so a phone switched on later isn't told about a power cut that is over."""
    if topic not in PUSH_TOPICS:
        raise ValueError("Unknown topic")
    vapid = _vapid(db)
    subject = _subject()
    q = select(PushSubscription).where(PushSubscription.topics.contains([topic]))
    if area_id is not None and locations.here().kind == "city":
        q = q.where(PushSubscription.area_id == area_id)
    subs = db.scalars(q).all()
    sent = removed = failed = 0
    now = datetime.now(timezone.utc)
    for sub in subs:
        lang = phone_lang(sub)
        payload = {
            "title": text_for(title, lang) or "Mana Ooru",
            "body": text_for(body, lang) or "",
            # Each subscriber's own town (/adoni/today), since the phone may have joined from another town.
            "url": locations.path(url if url.startswith("/") else "/", locations.by_id(sub.location_id)),
            "tag": tag or topic,
            "icon": town_icon(sub.location_id),
        }
        result = _deliver(sub, vapid, subject, payload, max(60, min(ttl or MAX_TTL, MAX_TTL)))
        if result == "sent":
            sub.last_sent_at = now
            sent += 1
        elif result == "gone":
            db.delete(sub)
            removed += 1
        else:
            failed += 1
    db.commit()
    return {"sent": sent, "removed": removed, "failed": failed}


def send_in_background(topic: str, title: dict, body: dict, url: str = "/", tag: str | None = None,
                       area_id: int | None = None, ttl: int | None = None) -> None:
    """For FastAPI BackgroundTasks: uses its own database session."""
    with SessionLocal() as db:
        try:
            send_topic(db, topic, title, body, url, tag, area_id, ttl)
        except Exception:  # noqa: BLE001
            log.exception("push send failed")
