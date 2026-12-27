"""How long Mana Ooru keeps data people send, and the job that deletes it when that time is up.

Each rule names a table, what it holds, why it is kept, and when a row goes. ``run`` deletes what is due in every
town; it runs at start-up (app.bootstrap) and every few hours inside the web process (app.main). The Privacy page
shows these same rules (GET /api/privacy/retention), so what the page says is what the code does.

Add a rule here whenever a feature starts storing something about a person (a position, a vote, a phone or
connection hash) that is only needed for a while.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Callable

from sqlalchemy import ColumnElement, delete, func, or_, select, update
from sqlalchemy.orm import Session
from sqlalchemy.dialects.postgresql import insert

from . import services as svc
from .models import CivicIssue, Invite, Enquiry, PulseTotal, PoolInterest, PoolQuote, NeighbourNeed, AreaPlace, AreaPlaceCheck, AreaPlaceGone, AreaRequest, OutageAnswer, Photo, PinLink, ShopPositionTip, ShopReservation, StockAlert, Submission

log = logging.getLogger(__name__)
EVERY_HOURS = 6


@dataclass(frozen=True)
class Part:
    """Rows of one table that are due: deleted, or with `clear` only these columns emptied."""
    table: type
    due: Callable[[date], ColumnElement[bool]]
    clear: dict | None = None
    files: str | None = None  # "photo" (photo_key + photo_variants), "photos" (a list) or "submission" (its unpublished photo)


@dataclass(frozen=True)
class Rule:
    key: str
    days: int
    what_en: str
    what_kn: str
    why_en: str
    why_kn: str
    what_te: str
    why_te: str
    table: type | None = None
    due: Callable[[date], ColumnElement[bool]] | None = None  # rows to delete, given today
    parts: tuple[Part, ...] = ()  # for a rule over several tables, in this order

    def steps(self) -> tuple[Part, ...]:
        return self.parts or (Part(self.table, self.due, files="photo" if self.table is CivicIssue else None),)


REQUEST_DAYS = 180  # "Bring Mana Ooru to my area" counts recent demand
_ap = AreaPlace.__table__
VOTE_DAYS = 365  # an answer on an apartment nobody else has checked in a year is stale
ENQUIRY_DAYS = 180
CIVIC_DAYS = 180  # a fixed local issue, with its history
INVITE_DAYS = 180
TIP_DAYS = 30  # routers/positions.WINDOW_DAYS: two phones must agree within this many days

RULES: tuple[Rule, ...] = (
    Rule("im-here", TIP_DAYS,
         "\"I'm here\" readings: the GPS position of a shop a resident stood at (rounded to about 11 m), the date, "
         "and one-way hashes of the phone and connection. No name, phone number or time of day.",
         "\"ನಾನು ಇಲ್ಲಿದ್ದೇನೆ\" ಮಾಹಿತಿ: ನಿವಾಸಿ ನಿಂತಿದ್ದ ಅಂಗಡಿಯ GPS ಸ್ಥಾನ (ಸುಮಾರು 11 ಮೀ.ಗೆ ಸುತ್ತಿದ), ದಿನಾಂಕ, ಮತ್ತು ಫೋನ್ "
         "ಹಾಗೂ ಸಂಪರ್ಕದ ಒಮ್ಮುಖ ಹ್ಯಾಶ್‌ಗಳು. ಹೆಸರು, ಫೋನ್ ಸಂಖ್ಯೆ ಅಥವಾ ಸಮಯ ಇಲ್ಲ.",
         "To wait for a second phone to agree before a shop's position is saved. Deleted as soon as it has been used, "
         f"and in any case after {TIP_DAYS} days.",
         f"ಅಂಗಡಿಯ ಸ್ಥಾನ ಉಳಿಸುವ ಮೊದಲು ಇನ್ನೊಂದು ಫೋನ್ ಒಪ್ಪುವವರೆಗೆ ಕಾಯಲು. ಬಳಸಿದ ತಕ್ಷಣ, ಇಲ್ಲವೇ {TIP_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "\"నేను ఇక్కడ ఉన్నాను\" సమాచారం: నివాసి నిలబడిన దుకాణం GPS స్థానం (సుమారు 11 మీ.కు గుండ్రంగా), తేదీ, ఫోన్ మరియు "
         "కనెక్షన్ యొక్క ఒకవైపు హ్యాష్‌లు. పేరు, ఫోన్ నంబర్ లేదా సమయం ఉండదు.",
         f"దుకాణం స్థానాన్ని సేవ్ చేసే ముందు మరో ఫోన్ ఒప్పుకునే వరకు వేచి ఉండటానికి. ఉపయోగించిన వెంటనే, లేదా {TIP_DAYS} రోజుల తర్వాత తొలగిస్తాం.",
         ShopPositionTip,
         lambda today: or_(ShopPositionTip.used_on.is_not(None), ShopPositionTip.day < today - timedelta(days=TIP_DAYS))),
    Rule("pin-links", 30,
         "Owner pin links: a fingerprint of the one-time link an editor sent a shop owner, and which shop it was for.",
         "ಮಾಲೀಕರ ಪಿನ್ ಲಿಂಕ್‌ಗಳು: ಸಂಪಾದಕರು ಅಂಗಡಿ ಮಾಲೀಕರಿಗೆ ಕಳುಹಿಸಿದ ಒಂದು ಬಾರಿಯ ಲಿಂಕ್‌ನ ಗುರುತು, ಮತ್ತು ಯಾವ ಅಂಗಡಿಗೆ.",
         "To accept the link once. Deleted 30 days after it was used or ran out.",
         "ಲಿಂಕ್ ಅನ್ನು ಒಮ್ಮೆ ಸ್ವೀಕರಿಸಲು. ಬಳಸಿದ ಅಥವಾ ಅವಧಿ ಮುಗಿದ 30 ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "యజమాని పిన్ లింకులు: ఎడిటర్ దుకాణ యజమానికి పంపిన ఒకసారి లింక్ గుర్తు, అది ఏ దుకాణానికో.",
         "లింక్‌ను ఒక్కసారి అంగీకరించడానికి. ఉపయోగించిన లేదా గడువు ముగిసిన 30 రోజుల తర్వాత తొలగిస్తాం.",
         PinLink,
         lambda today: func.coalesce(PinLink.used_on, PinLink.expires_on) < today - timedelta(days=30)),
    Rule("apartment-checks", VOTE_DAYS,
         "Answers on \"Is this an apartment?\": yes or no, the date, and one-way hashes of the phone and connection.",
         "\"ಇದು ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹೌದೇ?\" ಉತ್ತರಗಳು: ಹೌದು ಅಥವಾ ಇಲ್ಲ, ದಿನಾಂಕ, ಮತ್ತು ಫೋನ್ ಹಾಗೂ ಸಂಪರ್ಕದ ಒಮ್ಮುಖ ಹ್ಯಾಶ್‌ಗಳು.",
         "To count three different phones before an apartment is added or hidden. Deleted as soon as it is decided, "
         f"and after {VOTE_DAYS} days if it never is.",
         f"ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸೇರಿಸುವ ಅಥವಾ ಮರೆಮಾಡುವ ಮೊದಲು ಮೂರು ಫೋನ್‌ಗಳನ್ನು ಎಣಿಸಲು. ತೀರ್ಮಾನವಾದ ತಕ್ಷಣ, ಇಲ್ಲವೇ {VOTE_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "\"ఇది అపార్ట్‌మెంటేనా?\" సమాధానాలు: అవును లేదా కాదు, తేదీ, ఫోన్ మరియు కనెక్షన్ యొక్క ఒకవైపు హ్యాష్‌లు.",
         f"అపార్ట్‌మెంట్‌ను చేర్చే లేదా దాచే ముందు మూడు ఫోన్లను లెక్కించడానికి. నిర్ణయం అయిన వెంటనే, లేదా {VOTE_DAYS} రోజుల తర్వాత తొలగిస్తాం.",
         AreaPlaceCheck,
         # raw table: an ORM select would be narrowed to the current town, and the clean-up covers every town
         lambda today: or_(AreaPlaceCheck.area_place_id.in_(select(_ap.c.id).where(_ap.c.decided.is_not(None))),
                           AreaPlaceCheck.day < today - timedelta(days=VOTE_DAYS))),
    Rule("closed-reports", VOTE_DAYS,
         "\"Not here / closed\" reports: closed or moved, the date, and one-way hashes of the phone and connection.",
         "\"ಇಲ್ಲಿಲ್ಲ / ಮುಚ್ಚಿದೆ\" ವರದಿಗಳು: ಮುಚ್ಚಿದೆ ಅಥವಾ ಸ್ಥಳಾಂತರ, ದಿನಾಂಕ, ಮತ್ತು ಫೋನ್ ಹಾಗೂ ಸಂಪರ್ಕದ ಒಮ್ಮುಖ ಹ್ಯಾಶ್‌ಗಳು.",
         "To count three different phones before a place is hidden. Deleted as soon as it is hidden, "
         f"and after {VOTE_DAYS} days if it never is.",
         f"ಸ್ಥಳವನ್ನು ಮರೆಮಾಡುವ ಮೊದಲು ಮೂರು ಫೋನ್‌ಗಳನ್ನು ಎಣಿಸಲು. ಮರೆಮಾಡಿದ ತಕ್ಷಣ, ಇಲ್ಲವೇ {VOTE_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "\"ఇక్కడ లేదు / మూసేశారు\" నివేదికలు: మూసేశారు లేదా మారింది, తేదీ, ఫోన్ మరియు కనెక్షన్ యొక్క ఒకవైపు హ్యాష్‌లు.",
         f"ఒక స్థలాన్ని దాచే ముందు మూడు ఫోన్లను లెక్కించడానికి. దాచిన వెంటనే, లేదా {VOTE_DAYS} రోజుల తర్వాత తొలగిస్తాం.",
         AreaPlaceGone,
         lambda today: or_(AreaPlaceGone.area_place_id.in_(select(_ap.c.id).where(_ap.c.gone_on.is_not(None))),
                           AreaPlaceGone.day < today - timedelta(days=VOTE_DAYS))),
    Rule("area-requests", REQUEST_DAYS,
         "\"Bring Mana Ooru to my area\": the area name you typed and a one-way hash of the phone, so it counts once. No location.",
         "\"ನನ್ನ ಪ್ರದೇಶಕ್ಕೆ ನಮ್ಮ ಊರು ತನ್ನಿ\": ನೀವು ಬರೆದ ಪ್ರದೇಶದ ಹೆಸರು ಮತ್ತು ಒಮ್ಮೆ ಮಾತ್ರ ಎಣಿಸಲು ಫೋನ್‌ನ ಒಮ್ಮುಖ ಹ್ಯಾಶ್. ಸ್ಥಳ ಇಲ್ಲ.",
         f"To see which areas people want next. Deleted after {REQUEST_DAYS} days, so the counts show recent demand.",
         f"ಮುಂದೆ ಯಾವ ಪ್ರದೇಶ ಬೇಕು ಎಂದು ನೋಡಲು. {REQUEST_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ, ಆದ್ದರಿಂದ ಎಣಿಕೆ ಇತ್ತೀಚಿನ ಬೇಡಿಕೆ ತೋರಿಸುತ್ತದೆ.",
         "\"నా ప్రాంతానికి మన ఊరు తీసుకురండి\": మీరు రాసిన ప్రాంతం పేరు, ఒక్కసారే లెక్కించడానికి ఫోన్ యొక్క ఒకవైపు హ్యాష్. స్థానం ఉండదు.",
         f"తర్వాత ఏ ప్రాంతాలు కావాలో చూడటానికి. {REQUEST_DAYS} రోజుల తర్వాత తొలగిస్తాం, కాబట్టి లెక్కలు ఇటీవలి డిమాండ్‌ను చూపిస్తాయి.",
         AreaRequest,
         lambda today: AreaRequest.day < today - timedelta(days=REQUEST_DAYS)),
    Rule("outage-answers", 7,
         "Answers on a power or water cut: out too or back, the time, and one-way hashes of the phone and connection. No location.",
         "ವಿದ್ಯುತ್ ಅಥವಾ ನೀರಿನ ವ್ಯತ್ಯಯದ ಉತ್ತರಗಳು: ನಮಗೂ ಇಲ್ಲ ಅಥವಾ ಬಂದಿದೆ, ಸಮಯ, ಮತ್ತು ಫೋನ್ ಹಾಗೂ ಸಂಪರ್ಕದ ಒಮ್ಮುಖ ಹ್ಯಾಶ್‌ಗಳು. ಸ್ಥಳ ಇಲ್ಲ.",
         "To count each phone once and show when a cut is over. Deleted after 7 days.",
         "ಪ್ರತಿ ಫೋನ್ ಅನ್ನು ಒಮ್ಮೆ ಎಣಿಸಲು ಮತ್ತು ವ್ಯತ್ಯಯ ಮುಗಿದಾಗ ತೋರಿಸಲು. 7 ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "కరెంట్ లేదా నీటి కోతపై సమాధానాలు: మాకూ లేదు లేదా వచ్చింది, సమయం, ఫోన్ మరియు కనెక్షన్ యొక్క ఒకవైపు హ్యాష్‌లు. స్థానం ఉండదు.",
         "ప్రతి ఫోన్‌ను ఒక్కసారే లెక్కించడానికి, కోత ముగిసినప్పుడు చూపించడానికి. 7 రోజుల తర్వాత తొలగిస్తాం.",
         OutageAnswer, lambda today: func.date(OutageAnswer.at) < today - timedelta(days=7)),
    Rule("local-issues", CIVIC_DAYS,
         "Local issues you report: your words, the photo and spot if you added them, your contact (stored encrypted, editors only), "
         "an official complaint number if you gave one (encrypted), your phone's alert address if you asked for alerts, and one-way hashes of the phones that answered or offered help.",
         "ನೀವು ತಿಳಿಸಿದ ಸ್ಥಳೀಯ ಸಮಸ್ಯೆಗಳು: ನಿಮ್ಮ ಮಾತು, ನೀವು ಸೇರಿಸಿದ ಫೋಟೋ ಮತ್ತು ಸ್ಥಳ, ನಿಮ್ಮ ಸಂಪರ್ಕ (ಎನ್‌ಕ್ರಿಪ್ಟ್, ಸಂಪಾದಕರಿಗೆ ಮಾತ್ರ), "
         "ನೀವು ಕೊಟ್ಟ ಅಧಿಕೃತ ದೂರು ಸಂಖ್ಯೆ (ಎನ್‌ಕ್ರಿಪ್ಟ್), ನೀವು ಕೇಳಿದ್ದರೆ ನಿಮ್ಮ ಫೋನ್‌ನ ಎಚ್ಚರಿಕೆ ವಿಳಾಸ, ಮತ್ತು ಉತ್ತರಿಸಿದ ಫೋನ್‌ಗಳ ಒಮ್ಮುಖ ಹ್ಯಾಶ್‌ಗಳು.",
         "To show what is broken and what happened. Your contact goes when it is fixed. You can withdraw a report at any time, which deletes "
         f"all of it. Otherwise it goes {CIVIC_DAYS} days after it is fixed, 30 days after it was sent back, or a year after anyone last spoke of it.",
         "ಏನು ಹಾಳಾಗಿದೆ ಮತ್ತು ಏನಾಯಿತು ಎಂದು ತೋರಿಸಲು. ಸರಿಯಾದಾಗ ನಿಮ್ಮ ಸಂಪರ್ಕ ಅಳಿಸಲಾಗುತ್ತದೆ. ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ವರದಿ ಹಿಂಪಡೆದರೆ ಎಲ್ಲವೂ ಅಳಿಸಲಾಗುತ್ತದೆ. "
         f"ಇಲ್ಲವೇ ಸರಿಯಾದ {CIVIC_DAYS} ದಿನಗಳ ನಂತರ, ಹಿಂತಿರುಗಿಸಿದ 30 ದಿನಗಳ ನಂತರ, ಅಥವಾ ಕೊನೆಯ ಮಾಹಿತಿಯ ಒಂದು ವರ್ಷದ ನಂತರ.",
         "మీరు తెలిపిన స్థానిక సమస్యలు: మీ మాటలు, మీరు జోడించిన ఫోటో, స్థానం, మీ ఫోన్ (ఎన్‌క్రిప్ట్ చేసి, ఎడిటర్లకు మాత్రమే), "
         "మీరు ఇచ్చిన అధికారిక ఫిర్యాదు నంబర్ (ఎన్‌క్రిప్ట్), మీరు కోరితే మీ ఫోన్ అలర్ట్ చిరునామా, సమాధానం ఇచ్చిన ఫోన్ల ఒకవైపు హ్యాష్‌లు.",
         "ఏది పాడైంది, ఏం జరిగింది అని చూపించడానికి. సమస్య తీరగానే మీ ఫోన్ తొలగిస్తాం. మీరు ఎప్పుడైనా వెనక్కి తీసుకోవచ్చు, అప్పుడు అంతా తొలగిస్తాం. "
         f"లేదా తీరిన {CIVIC_DAYS} రోజుల తర్వాత, తిరిగి పంపిన 30 రోజుల తర్వాత, లేదా చివరి సమాచారం వచ్చిన ఏడాది తర్వాత.",
         CivicIssue,
         lambda today: or_((CivicIssue.status == "fixed") & (func.date(CivicIssue.closed_at) < today - timedelta(days=CIVIC_DAYS)),
                           (CivicIssue.status == "returned") & (func.date(CivicIssue.closed_at) < today - timedelta(days=30)),
                           func.date(CivicIssue.active_at) < today - timedelta(days=365))),
    Rule("enquiries", ENQUIRY_DAYS,
         "Enquiries you send to a shop or wedding service: your name, phone number (stored encrypted) and message. That business and our editors can read them.",
         "ಅಂಗಡಿ ಅಥವಾ ಮದುವೆ ಸೇವೆಗೆ ನೀವು ಕಳುಹಿಸುವ ವಿಚಾರಣೆಗಳು: ನಿಮ್ಮ ಹೆಸರು, ಫೋನ್ ಸಂಖ್ಯೆ (ಎನ್‌ಕ್ರಿಪ್ಟ್) ಮತ್ತು ಸಂದೇಶ. ಆ ವ್ಯಾಪಾರ ಮತ್ತು ನಮ್ಮ ಸಂಪಾದಕರು ಓದಬಹುದು.",
         f"So the business can answer you. Deleted {ENQUIRY_DAYS} days after you sent it, or after the function date if that is later. The business can delete it sooner.",
         f"ವ್ಯಾಪಾರ ನಿಮಗೆ ಉತ್ತರಿಸಲು. ಕಳುಹಿಸಿದ {ENQUIRY_DAYS} ದಿನಗಳ ನಂತರ, ಅಥವಾ ಕಾರ್ಯಕ್ರಮದ ದಿನಾಂಕ ನಂತರವಿದ್ದರೆ ಅದರ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ. ವ್ಯಾಪಾರ ಮೊದಲೇ ಅಳಿಸಬಹುದು.",
         "దుకాణానికి లేదా పెళ్లి సేవకు మీరు పంపే ఎంక్వైరీలు: మీ పేరు, ఫోన్ నంబర్ (ఎన్‌క్రిప్ట్), సందేశం. ఆ వ్యాపారం, మా ఎడిటర్లు చదవగలరు.",
         f"వ్యాపారం మీకు జవాబు ఇవ్వడానికి. పంపిన {ENQUIRY_DAYS} రోజుల తర్వాత, లేదా కార్యక్రమం తేదీ అంతకంటే తర్వాత ఉంటే దాని తర్వాత తొలగిస్తాం. వ్యాపారం ముందే తొలగించవచ్చు.",
         Enquiry,
         lambda today: (func.date(Enquiry.created_at) < today - timedelta(days=ENQUIRY_DAYS)) & or_(Enquiry.event_date.is_(None), Enquiry.event_date < today)),
    Rule("shop-reservations", 30,
         "Reservation requests to a shop: the item, your name and your phone number (stored encrypted, shown only to that shop).",
         "ಅಂಗಡಿಗೆ ಕಾಯ್ದಿರಿಸುವ ವಿನಂತಿಗಳು: ವಸ್ತು, ನಿಮ್ಮ ಹೆಸರು ಮತ್ತು ಫೋನ್ ಸಂಖ್ಯೆ (ಎನ್‌ಕ್ರಿಪ್ಟ್ ಆಗಿ ಉಳಿಸಲಾಗುತ್ತದೆ, ಆ ಅಂಗಡಿಗೆ ಮಾತ್ರ ಕಾಣುತ್ತದೆ).",
         "So the shop can keep the item aside and reach you. Deleted 30 days after the request.",
         "ಅಂಗಡಿ ವಸ್ತುವನ್ನು ಎತ್ತಿಡಲು ಮತ್ತು ನಿಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸಲು. ವಿನಂತಿಯ 30 ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "దుకాణానికి పంపిన రిజర్వేషన్ అభ్యర్థనలు: వస్తువు, మీ పేరు, ఫోన్ నంబర్ (ఎన్‌క్రిప్ట్ చేసి ఉంచుతాం, ఆ దుకాణానికే కనిపిస్తుంది).",
         "దుకాణం వస్తువును పక్కన పెట్టి మిమ్మల్ని సంప్రదించడానికి. అభ్యర్థన తర్వాత 30 రోజులకు తొలగిస్తాం.",
         ShopReservation, lambda today: func.date(ShopReservation.created_at) < today - timedelta(days=30)),
    Rule("stock-price-alerts", 90,
         "Price alerts for a shop's item: the item, your price and this phone's alert address. No name or number.",
         "ಅಂಗಡಿಯ ವಸ್ತುವಿನ ಬೆಲೆ ಎಚ್ಚರಿಕೆಗಳು: ವಸ್ತು, ನಿಮ್ಮ ಬೆಲೆ ಮತ್ತು ಈ ಫೋನ್‌ನ ಎಚ್ಚರಿಕೆ ವಿಳಾಸ. ಹೆಸರು ಅಥವಾ ಸಂಖ್ಯೆ ಇಲ್ಲ.",
         "To tell you once when the price comes down. Deleted when the alert is sent, or after 90 days.",
         "ಬೆಲೆ ಇಳಿದಾಗ ಒಮ್ಮೆ ತಿಳಿಸಲು. ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಿದಾಗ ಅಥವಾ 90 ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "దుకాణంలోని వస్తువు ధర అలర్ట్‌లు: వస్తువు, మీ ధర, ఈ ఫోన్ అలర్ట్ చిరునామా. పేరు, నంబర్ ఉండవు.",
         "ధర తగ్గినప్పుడు ఒకసారి చెప్పడానికి. అలర్ట్ పంపగానే, లేదా 90 రోజుల తర్వాత తొలగిస్తాం.",
         StockAlert, lambda today: (StockAlert.kind == "price") & (func.date(StockAlert.created_at) < today - timedelta(days=90))),
    Rule("invites", INVITE_DAYS,
         "An invite link you make: its code, a one-way hash of the key on your phone, and how many phones used it. Not who made it or who opened it.",
         "ನೀವು ಮಾಡುವ ಆಹ್ವಾನ ಲಿಂಕ್: ಅದರ ಕೋಡ್, ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲಿರುವ ಕೀಲಿಯ ಒಮ್ಮುಖ ಹ್ಯಾಶ್, ಮತ್ತು ಎಷ್ಟು ಫೋನ್‌ಗಳು ಬಳಸಿದವು. ಯಾರು ಮಾಡಿದರು, ಯಾರು ತೆರೆದರು ಎಂಬುದು ಇಲ್ಲ.",
         f"To show you the count. You can delete the link at any time; otherwise it goes {INVITE_DAYS} days after it was last used.",
         f"ನಿಮಗೆ ಸಂಖ್ಯೆ ತೋರಿಸಲು. ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಲಿಂಕ್ ಅಳಿಸಬಹುದು; ಇಲ್ಲವೇ ಕೊನೆಯ ಬಳಕೆಯ {INVITE_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "మీరు చేసే ఆహ్వాన లింక్: దాని కోడ్, మీ ఫోన్‌లోని కీ యొక్క ఒకవైపు హ్యాష్, ఎన్ని ఫోన్లు వాడాయి. ఎవరు చేశారు, ఎవరు తెరిచారు అనేది ఉండదు.",
         f"మీకు సంఖ్య చూపించడానికి. లింక్‌ను ఎప్పుడైనా తొలగించవచ్చు; లేదంటే చివరిగా వాడిన {INVITE_DAYS} రోజుల తర్వాత తొలగిస్తాం.",
         Invite, lambda today: Invite.last_on < today - timedelta(days=INVITE_DAYS)),
    Rule("neighbour-needs", 7,
         "Weekly category, chosen radius and a hash of a random browser key.",
         "ವಾರದ ವಿಭಾಗ, ವ್ಯಾಪ್ತಿ ಮತ್ತು ಯಾದೃಚ್ಛಿಕ ಕೀಲಿಯ ಹ್ಯಾಶ್.",
         "Count one request per browser key. Keys cleared after the week ends. Public totals of 3 or more stay for eight completed weeks.",
         "ಪ್ರತಿ ಕೀಲಿಗೆ ಒಂದು ಆಯ್ಕೆ. ವಾರ ಮುಗಿದಾಗ ಕೀ ಅಳಿಸಲಾಗುತ್ತದೆ. 3 ಅಥವಾ ಹೆಚ್ಚಿನ ವಿನಂತಿಗಳ ಒಟ್ಟು ಎಂಟು ವಾರ ಉಳಿಯುತ್ತದೆ.",
         "వారపు విభాగం, దూరం, బ్రౌజర్ కీ హ్యాష్.",
         "కీకి ఒక ఓటు. వారం తర్వాత కీ తొలగిస్తాం. 3 లేదా ఎక్కువ ఓట్ల మొత్తాలు ఎనిమిది వారాలు ఉంటాయి.",
         NeighbourNeed, lambda today: NeighbourNeed.week <= today - timedelta(days=7)),
    Rule("pool-interest", 7, "Member grocery quantities.", "ಸದಸ್ಯರ ದಿನಸಿ ಪ್ರಮಾಣ.",
         "Combine quantities until Sunday. Delete after the week ends.", "ವಾರದ ಬಳಿಕ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "సభ్యుల సరుకు పరిమాణం.", "వారం తర్వాత తొలగిస్తాం.",
         PoolInterest, lambda today: PoolInterest.week <= today - timedelta(days=7)),
    Rule("pool-quotes", 7, "Association price and minimum quantity.", "ಸಂಘದ ಬೆಲೆ ಮತ್ತು ಕನಿಷ್ಠ ಪ್ರಮಾಣ.",
         "Show this week's volume price. Delete after the week ends.", "ವಾರದ ಬಳಿಕ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "సంఘం ధర, కనీస పరిమాణం.", "వారం తర్వాత తొలగిస్తాం.",
         PoolQuote, lambda today: PoolQuote.week <= today - timedelta(days=7)),
)

from .retention_people import RULES as PEOPLE_RULES  # noqa: E402  (needs Rule and Part from above)

RULES += PEOPLE_RULES

last_run: dict[str, object] = {}


def due_count(db: Session, rule: Rule, today: date | None = None) -> int:
    today = today or svc.local_today()
    return sum(db.execute(select(func.count()).select_from(p.table.__table__).where(p.due(today))).scalar_one() for p in rule.steps())


def _files(db: Session, part: Part, today: date) -> list[tuple[str, list]]:
    """The stored photos (key, sizes) of the rows this part is about to delete."""
    t = part.table.__table__
    if part.files == "photo":
        return [(k, v) for k, v in db.execute(select(t.c.photo_key, t.c.photo_variants).where(t.c.photo_key.is_not(None), part.due(today)))]
    if part.files == "photos":
        return [(ph["key"], ph.get("variants")) for photos in db.scalars(select(t.c.photos).where(part.due(today))) for ph in photos or []]
    if part.files == "submission":  # a photo sent for the site that was never published goes with its message
        ph = Photo.__table__
        return [(k, v) for k, v in db.execute(delete(ph).where(
            ph.c.id.in_(select(Submission.__table__.c.photo_id).where(part.due(today))), ph.c.status != "published",
            ph.c.is_static.is_(False)).returning(ph.c.storage_key, ph.c.variants))]
    return []


def run(db: Session, today: date | None = None) -> dict[str, int]:
    """Delete what each rule says is due, in every town (core statements, so the per-town filter doesn't apply)."""
    today = today or svc.local_today()
    # Snapshot and delete in one transaction. Core tables keep scheduled cleanup
    # independent of the request's town. Concurrent workers can safely retry.
    week = today - timedelta(days=today.weekday())
    cutoff = week - timedelta(weeks=8)
    raw, history = NeighbourNeed.__table__, PulseTotal.__table__
    c = raw.c
    group = (c.location_id, c.week, c.radius, c.category)
    published = (select(*group, func.count()).where(c.week >= cutoff, c.week < week)
                 .group_by(*group).having(func.count() >= 3))
    db.execute(insert(history).from_select(
        ["location_id", "week", "radius", "category", "requests"], published
    ).on_conflict_do_nothing(constraint="uq_pulse_total"))
    db.execute(delete(history).where(history.c.week < cutoff))
    done = {}
    files: list[tuple[str, list]] = []
    for rule in RULES:
        n = 0
        for part in rule.steps():
            files += _files(db, part, today)
            t = part.table.__table__
            if part.clear:  # not an edit: "last changed", which starts other clocks, stays as it is
                same = {"updated_at": t.c.updated_at} if "updated_at" in t.c else {}
                stmt = update(t).where(part.due(today)).values({**part.clear, **same})
            else:
                stmt = delete(t).where(part.due(today))
            n += db.execute(stmt).rowcount or 0
        done[rule.key] = n
    db.commit()
    if files:  # the files go with their rows
        from .routers.community2 import _drop_photo
        for key, variants in files:
            _drop_photo(key, variants)
    from . import locations
    from .routers import contest
    for town in locations.published():  # contest photos that did not win, also in towns where nobody sends one now
        with locations.using(town):
            contest._clean_up(db, today)
            db.commit()
    last_run.update({"on": today.isoformat(), "deleted": done})
    return done


def describe() -> list[dict]:
    return [{"key": r.key, "days": r.days, "what_en": r.what_en, "what_kn": r.what_kn, "why_en": r.why_en, "why_kn": r.why_kn,
             "what_te": r.what_te, "why_te": r.why_te,
             # True: the days start when the item ends (closed, expired…), so it isn't "within" that many days of sending it
             "after": bool(r.parts)}
            for r in RULES]


def _run_once() -> None:
    from .db import SessionLocal
    with SessionLocal() as db:
        done = run(db)
    if any(done.values()):
        log.info("retention: deleted %s", done)


async def loop(every_hours: int = EVERY_HOURS) -> None:
    from .runtime_health import tracked

    while True:
        try:
            await asyncio.to_thread(tracked("cleanup", _run_once))
        except Exception:  # a failed clean-up must never stop the site; it tries again next time
            log.exception("retention run failed")
        await asyncio.sleep(every_hours * 3600)
