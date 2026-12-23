"""How long names, phone numbers and other things people send about themselves are kept (agreed with the owner,
December 2026). Used by app/retention.py, which runs these with the shorter rules there.

A part either deletes rows or, where the item itself stays (a published story, a review), clears the private columns.
"""

from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import Text, and_, cast, exists, func, literal, null, or_, select

from .models import (Answer, AnswerVote, AuditLog, BloodRequest, BusReport, BusTimeTip, CivicAnswer, Classified, ContentReport,
                     ContestEntry, ContestVote, DataRequest, Feedback, Greeting, InstaPost, Job, LocalNews, Memory, MemoryVote, Merchant,
                     MissingAlert, Notice, Photo, PhoneTip, Place, PlaceCheck, PlaceClaim, PlaceConfirm, PollVote, Property,
                     PropertyDealer, Question, RecordConfirm, ServiceBooking, ServiceWorker, Society, SocietyMember,
                     Submission, TimingReport, VolunteerApplication)
from .retention import Part, Rule

MESSAGE_DAYS = 180   # a message, claim or application, after it was dealt with
UNANSWERED_DAYS = 365  # the same, when nobody dealt with it
POST_DAYS = 90       # a post, after it expired or was taken down
MISSING_DAYS = 30    # a missing-person alert, after it was closed
BLOOD_DAYS = 30
MARK_DAYS = 365      # one-way hashes that stop double votes
LOG_DAYS = 365       # the editors' activity log
UNDO_DAYS = 30       # a deleted item can be brought back from the log for this long


def _before(column, today: date, days: int):
    """The column's date is more than `days` days before today."""
    return func.date(column) < today - timedelta(days=days)


def _ended(model, today: date, days: int = POST_DAYS):
    """Expired, marked done or taken down more than `days` days ago."""
    parts = [and_(model.status == "archived", _before(model.updated_at, today, days))]
    if hasattr(model, "expires_on"):
        parts.append(model.expires_on < today - timedelta(days=days))
    for done in ("resolved_at", "found_at"):
        if hasattr(model, done):
            parts.append(_before(getattr(model, done), today, days))
    return or_(*parts)


def _taken_down(model, today: date):
    return and_(model.status == "archived", _before(model.updated_at, today, POST_DAYS))


def _gone(row_id):
    """A new random value for each row, so the old hash can't be matched to anyone but the total stays right."""
    return literal("gone:") + func.md5(cast(func.random(), Text) + cast(func.clock_timestamp(), Text) + cast(row_id, Text))


def _marks(model, when, connection: bool = True, column: str = "voter_hash") -> Part:
    clear = {column: _gone(model.id)}
    if connection:
        clear["ip_hash"] = _gone(model.id)
    return Part(model, lambda today: and_(when(today), getattr(model, column).not_like("gone:%")), clear=clear)


def _day(model, connection: bool = True, column: str = "voter_hash") -> Part:
    return _marks(model, lambda today: model.day < today - timedelta(days=MARK_DAYS), connection, column)


def _made(model, connection: bool = False, column: str = "voter_hash") -> Part:
    return _marks(model, lambda today: _before(model.created_at, today, MARK_DAYS), connection, column)


# ---------- the activity log ----------

# Logged tables that hold what residents sent in. Their copies in the log go early; the entry itself stays.
SENT_IN = {m.__tablename__: m for m in (Submission, Classified, Job, Notice)}
# Also cleared once the item itself has gone.
COPIED = {**SENT_IN, "photos": Photo}


def _old_copy(today: date):
    log = AuditLog
    item_gone = [and_(log.entity == name, ~exists(select(m.__table__.c.id).where(m.__table__.c.id == log.entity_id)))
                 for name, m in COPIED.items()]
    return and_(
        or_(func.jsonb_typeof(log.before) == "object", func.jsonb_typeof(log.after) == "object"),
        or_(and_(log.entity.in_(list(SENT_IN)), _before(log.at, today, POST_DAYS)),
            and_(_before(log.at, today, UNDO_DAYS), or_(*item_gone))))


NO_COPY = {"before": null(), "after": null(), "label": None}

# ---------- shops that were never listed, or were taken off the site ----------


def _unlisted(today: date):
    """The shop has been off the site for 180 days, so its owner's name and number are no longer needed."""
    return and_(Place.owner_id.is_not(None), Place.status == "archived", _before(Place.updated_at, today, MESSAGE_DAYS))


RULES: tuple[Rule, ...] = (
    Rule("messages", MESSAGE_DAYS,
         "Messages, corrections, problem reports and feedback you send us, with the phone number or email you give for a reply.",
         "ನೀವು ನಮಗೆ ಕಳುಹಿಸುವ ಸಂದೇಶ, ತಿದ್ದುಪಡಿ, ಸಮಸ್ಯೆಯ ವರದಿ ಮತ್ತು ಅಭಿಪ್ರಾಯ, ಉತ್ತರಕ್ಕಾಗಿ ಕೊಟ್ಟ ಫೋನ್ ಸಂಖ್ಯೆ ಅಥವಾ ಇಮೇಲ್ ಜೊತೆಗೆ.",
         f"To act on them and reply. Deleted {MESSAGE_DAYS} days after we close them, and after a year at most.",
         f"ಅವುಗಳ ಮೇಲೆ ಕ್ರಮ ಕೈಗೊಳ್ಳಲು ಮತ್ತು ಉತ್ತರಿಸಲು. ಮುಗಿಸಿದ {MESSAGE_DAYS} ದಿನಗಳ ನಂತರ, ಹೆಚ್ಚೆಂದರೆ ಒಂದು ವರ್ಷದ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "మీరు మాకు పంపే సందేశాలు, సవరణలు, సమస్యల సమాచారం, అభిప్రాయాలు, జవాబు కోసం ఇచ్చిన ఫోన్ నంబర్ లేదా ఈమెయిల్‌తో సహా.",
         f"వాటిపై చర్య తీసుకోవడానికి, జవాబు ఇవ్వడానికి. ముగించిన {MESSAGE_DAYS} రోజుల తర్వాత, ఎక్కువలో ఎక్కువ ఒక సంవత్సరం తర్వాత తొలగిస్తాం.",
         parts=(
             Part(Submission, lambda today: or_(
                 and_(Submission.status.in_(("resolved", "rejected")),
                      _before(func.coalesce(Submission.reviewed_at, Submission.updated_at), today, MESSAGE_DAYS)),
                 _before(Submission.created_at, today, UNANSWERED_DAYS)), files="submission"),
             Part(Feedback, lambda today: or_(Feedback.done_on < today - timedelta(days=MESSAGE_DAYS),
                                              _before(Feedback.created_at, today, UNANSWERED_DAYS))),
             Part(TimingReport, lambda today: _before(TimingReport.created_at, today, UNANSWERED_DAYS)),  # an answer an editor decides on is deleted at once
             # The number is wiped when a request is closed; its reference stays to show it was done.
             Part(DataRequest, lambda today: or_(DataRequest.closed_on < today - timedelta(days=MESSAGE_DAYS),
                                                 _before(DataRequest.created_at, today, UNANSWERED_DAYS))),
             Part(InstaPost, lambda today: and_(InstaPost.submitter_contact.is_not(None), or_(
                 and_(InstaPost.status != "draft", _before(InstaPost.updated_at, today, MESSAGE_DAYS)),
                 _before(InstaPost.created_at, today, UNANSWERED_DAYS))), clear={"submitter_contact": None}),
             Part(Notice, lambda today: and_(Notice.reporter_contact.is_not(None), or_(
                 and_(Notice.status != "draft", _before(Notice.updated_at, today, MESSAGE_DAYS)),
                 _before(Notice.created_at, today, UNANSWERED_DAYS))), clear={"reporter_contact": None}),
         )),
    Rule("posts", POST_DAYS,
         "Board, property and job posts, birthday wishes and condolences, with the name, phone number and photos in them. "
         "Also questions, stories and memories that were taken down.",
         "ಬೋರ್ಡ್, ಆಸ್ತಿ ಮತ್ತು ಉದ್ಯೋಗ ಪೋಸ್ಟ್‌ಗಳು, ಹುಟ್ಟುಹಬ್ಬದ ಶುಭಾಶಯ ಮತ್ತು ಸಂತಾಪ, ಅವುಗಳಲ್ಲಿನ ಹೆಸರು, ಫೋನ್ ಸಂಖ್ಯೆ ಮತ್ತು ಫೋಟೋಗಳ ಜೊತೆಗೆ. "
         "ತೆಗೆದುಹಾಕಿದ ಪ್ರಶ್ನೆ, ಸುದ್ದಿ ಮತ್ತು ನೆನಪುಗಳು ಕೂಡ.",
         f"To show them while they are current. Deleted {POST_DAYS} days after they expire or are taken down.",
         f"ಚಾಲ್ತಿಯಲ್ಲಿರುವಾಗ ತೋರಿಸಲು. ಅವಧಿ ಮುಗಿದ ಅಥವಾ ತೆಗೆದುಹಾಕಿದ {POST_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "బోర్డు, ఆస్తి, ఉద్యోగ పోస్టులు, పుట్టినరోజు శుభాకాంక్షలు, సంతాపాలు, వాటిలోని పేరు, ఫోన్ నంబర్, ఫోటోలతో సహా. "
         "తీసేసిన ప్రశ్నలు, వార్తలు, జ్ఞాపకాలు కూడా.",
         f"అవి అమల్లో ఉన్నంతకాలం చూపించడానికి. గడువు ముగిసిన లేదా తీసేసిన {POST_DAYS} రోజుల తర్వాత తొలగిస్తాం.",
         parts=(
             Part(Classified, lambda today: _ended(Classified, today)),
             Part(Property, lambda today: _ended(Property, today), files="photos"),
             Part(Job, lambda today: _ended(Job, today)),
             Part(Greeting, lambda today: _ended(Greeting, today), files="photo"),
             Part(LocalNews, lambda today: _taken_down(LocalNews, today), files="photo"),
             Part(Memory, lambda today: _taken_down(Memory, today), files="photo"),
             Part(Question, lambda today: _taken_down(Question, today)),
         )),
    Rule("story-phones", POST_DAYS,
         "The private phone number sent with a local news story or a 90s memory.",
         "ಸ್ಥಳೀಯ ಸುದ್ದಿ ಅಥವಾ 90ರ ದಶಕದ ನೆನಪಿನ ಜೊತೆ ಕಳುಹಿಸಿದ ಖಾಸಗಿ ಫೋನ್ ಸಂಖ್ಯೆ.",
         f"So an editor can call to check it. Deleted after {POST_DAYS} days. The story stays, with your name only if you chose to show it.",
         f"ಸಂಪಾದಕರು ಕರೆ ಮಾಡಿ ಪರಿಶೀಲಿಸಲು. {POST_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ. ಸುದ್ದಿ ಉಳಿಯುತ್ತದೆ; ನೀವು ಒಪ್ಪಿದ್ದರೆ ಮಾತ್ರ ಹೆಸರು ಇರುತ್ತದೆ.",
         "స్థానిక వార్త లేదా 90ల జ్ఞాపకంతో పంపిన ప్రైవేట్ ఫోన్ నంబర్.",
         f"ఎడిటర్ ఫోన్ చేసి సరిచూసుకోవడానికి. {POST_DAYS} రోజుల తర్వాత తొలగిస్తాం. వార్త ఉంటుంది; మీరు చూపించమంటేనే పేరు ఉంటుంది.",
         parts=tuple(Part(m, lambda today, m=m: and_(m.contact_phone != "", _before(m.created_at, today, POST_DAYS)),
                          clear={"contact_phone": ""}) for m in (LocalNews, Memory))),
    Rule("missing-alerts", MISSING_DAYS,
         "Missing person alerts: the name, description, photo and the family's phone number.",
         "ಕಾಣೆಯಾದವರ ಪ್ರಕಟಣೆ: ಹೆಸರು, ವಿವರಣೆ, ಫೋಟೋ ಮತ್ತು ಕುಟುಂಬದ ಫೋನ್ ಸಂಖ್ಯೆ.",
         f"To help find them. Deleted {MISSING_DAYS} days after they are found or the alert is closed, and after a year at most.",
         f"ಅವರನ್ನು ಹುಡುಕಲು ಸಹಾಯ ಮಾಡಲು. ಸಿಕ್ಕ ಅಥವಾ ಪ್ರಕಟಣೆ ಮುಚ್ಚಿದ {MISSING_DAYS} ದಿನಗಳ ನಂತರ, ಹೆಚ್ಚೆಂದರೆ ಒಂದು ವರ್ಷದ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "తప్పిపోయినవారి ప్రకటనలు: పేరు, వివరణ, ఫోటో, కుటుంబం ఫోన్ నంబర్.",
         f"వారిని కనుగొనడంలో సహాయానికి. దొరికిన లేదా ప్రకటన ముగిసిన {MISSING_DAYS} రోజుల తర్వాత, ఎక్కువలో ఎక్కువ ఒక సంవత్సరం తర్వాత తొలగిస్తాం.",
         parts=(Part(MissingAlert, lambda today: or_(_ended(MissingAlert, today, MISSING_DAYS),
                                                    _before(MissingAlert.created_at, today, UNANSWERED_DAYS)), files="photo"),)),
    Rule("blood-requests", BLOOD_DAYS,
         "Requests for blood: the hospital, and your name and phone number (stored encrypted, seen by our volunteers only).",
         "ರಕ್ತದ ವಿನಂತಿ: ಆಸ್ಪತ್ರೆ, ನಿಮ್ಮ ಹೆಸರು ಮತ್ತು ಫೋನ್ ಸಂಖ್ಯೆ (ಎನ್‌ಕ್ರಿಪ್ಟ್ ಮಾಡಿ ಇಡಲಾಗುತ್ತದೆ, ನಮ್ಮ ಸ್ವಯಂಸೇವಕರಿಗೆ ಮಾತ್ರ ಕಾಣುತ್ತದೆ).",
         f"To find a donor and call you. Deleted after {BLOOD_DAYS} days.",
         f"ದಾನಿಯನ್ನು ಹುಡುಕಿ ನಿಮಗೆ ಕರೆ ಮಾಡಲು. {BLOOD_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "రక్తం కోసం అభ్యర్థనలు: ఆసుపత్రి, మీ పేరు, ఫోన్ నంబర్ (ఎన్‌క్రిప్ట్ చేసి ఉంచుతాం, మా వాలంటీర్లకే కనిపిస్తాయి).",
         f"దాతను వెతికి మీకు ఫోన్ చేయడానికి. {BLOOD_DAYS} రోజుల తర్వాత తొలగిస్తాం.",
         parts=(Part(BloodRequest, lambda today: and_(_before(BloodRequest.created_at, today, BLOOD_DAYS), BloodRequest.needed_by < today)),)),
    Rule("home-bookings", POST_DAYS,
         "Home service bookings: your name, phone number, address and what needs fixing.",
         "ಮನೆ ಸೇವೆಯ ಬುಕಿಂಗ್: ನಿಮ್ಮ ಹೆಸರು, ಫೋನ್ ಸಂಖ್ಯೆ, ವಿಳಾಸ ಮತ್ತು ದುರಸ್ತಿಯ ವಿವರ.",
         f"For the worker you booked. Deleted {POST_DAYS} days after the visit. A review stays, without your name.",
         f"ನೀವು ಬುಕ್ ಮಾಡಿದ ಕೆಲಸಗಾರರಿಗಾಗಿ. ಭೇಟಿಯ {POST_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ. ವಿಮರ್ಶೆ ನಿಮ್ಮ ಹೆಸರಿಲ್ಲದೆ ಉಳಿಯುತ್ತದೆ.",
         "ఇంటి సేవల బుకింగ్‌లు: మీ పేరు, ఫోన్ నంబర్, చిరునామా, ఏం బాగుచేయాలో.",
         f"మీరు బుక్ చేసిన పనివారి కోసం. వచ్చిన {POST_DAYS} రోజుల తర్వాత తొలగిస్తాం. రివ్యూ మీ పేరు లేకుండా ఉంటుంది.",
         parts=(
             Part(ServiceBooking, lambda today: and_(ServiceBooking.day < today - timedelta(days=POST_DAYS), ServiceBooking.stars.is_(None))),
             Part(ServiceBooking, lambda today: and_(ServiceBooking.day < today - timedelta(days=POST_DAYS), ServiceBooking.phone != ""),
                  clear={"name": "", "phone": "", "area": None, "address": None, "problem": "", "worker_note": None, "resident_hash": ""}),
         )),
    Rule("claims", MESSAGE_DAYS,
         "Requests to manage a shop's listing or to become an editor, and the owner's details of a shop that is no longer listed: "
         "name, phone number, email and what you wrote.",
         "ಅಂಗಡಿಯ ಪಟ್ಟಿಯನ್ನು ನಿರ್ವಹಿಸಲು ಅಥವಾ ಸಂಪಾದಕರಾಗಲು ವಿನಂತಿ, ಮತ್ತು ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲದ ಅಂಗಡಿಯ ಮಾಲೀಕರ ವಿವರ: "
         "ಹೆಸರು, ಫೋನ್ ಸಂಖ್ಯೆ, ಇಮೇಲ್ ಮತ್ತು ನೀವು ಬರೆದದ್ದು.",
         f"To call you and decide. Deleted {MESSAGE_DAYS} days after the decision, and after a year at most.",
         f"ನಿಮಗೆ ಕರೆ ಮಾಡಿ ನಿರ್ಧರಿಸಲು. ನಿರ್ಧಾರದ {MESSAGE_DAYS} ದಿನಗಳ ನಂತರ, ಹೆಚ್ಚೆಂದರೆ ಒಂದು ವರ್ಷದ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ.",
         "దుకాణం జాబితాను నిర్వహించడానికి లేదా ఎడిటర్ కావడానికి అభ్యర్థనలు, జాబితాలో లేని దుకాణం యజమాని వివరాలు: "
         "పేరు, ఫోన్ నంబర్, ఈమెయిల్, మీరు రాసినది.",
         f"మీకు ఫోన్ చేసి నిర్ణయించడానికి. నిర్ణయం తర్వాత {MESSAGE_DAYS} రోజులకు, ఎక్కువలో ఎక్కువ ఒక సంవత్సరం తర్వాత తొలగిస్తాం.",
         parts=(
             Part(PlaceClaim, lambda today: or_(
                 and_(PlaceClaim.status == "rejected", _before(PlaceClaim.decided_at, today, MESSAGE_DAYS)),
                 and_(PlaceClaim.status == "pending", _before(PlaceClaim.created_at, today, UNANSWERED_DAYS)))),
             # The approval itself stays: it shows that the listing has a checked owner.
             Part(PlaceClaim, lambda today: and_(PlaceClaim.status == "approved", PlaceClaim.phone_hash != "",
                                                 _before(PlaceClaim.decided_at, today, MESSAGE_DAYS)),
                  clear={"name": "", "phone_sealed": "", "phone_hash": "", "note": None}),
             Part(VolunteerApplication, lambda today: or_(
                 VolunteerApplication.closed_on < today - timedelta(days=MESSAGE_DAYS),
                 and_(VolunteerApplication.closed_on.is_(None), _before(VolunteerApplication.created_at, today, MESSAGE_DAYS)))),
             Part(Place, _unlisted, clear={"owner_id": None, "owner_key_hash": None}),
             Part(Merchant, lambda today: and_(_before(Merchant.created_at, today, MESSAGE_DAYS),
                                               ~exists(select(Place.__table__.c.id).where(Place.__table__.c.owner_id == Merchant.id)))),
         )),
    Rule("removed-people", POST_DAYS,
         "Apartment associations, their members, home service workers and property dealers who were turned down or removed: name and phone number.",
         "ನಿರಾಕರಿಸಿದ ಅಥವಾ ತೆಗೆದುಹಾಕಿದ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸಂಘ, ಅದರ ಸದಸ್ಯರು, ಮನೆ ಸೇವೆಯ ಕೆಲಸಗಾರರು ಮತ್ತು ಆಸ್ತಿ ಡೀಲರ್‌ಗಳು: ಹೆಸರು ಮತ್ತು ಫೋನ್ ಸಂಖ್ಯೆ.",
         f"In case it was a mistake. Deleted after {POST_DAYS} days. A request nobody answered goes after a year.",
         f"ತಪ್ಪಾಗಿದ್ದರೆ ಸರಿಪಡಿಸಲು. {POST_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ. ಯಾರೂ ಉತ್ತರಿಸದ ವಿನಂತಿ ಒಂದು ವರ್ಷದ ನಂತರ ಹೋಗುತ್ತದೆ.",
         "తిరస్కరించిన లేదా తీసేసిన అపార్ట్‌మెంట్ సంఘాలు, వాటి సభ్యులు, ఇంటి సేవల పనివారు, ఆస్తి డీలర్లు: పేరు, ఫోన్ నంబర్.",
         f"పొరపాటు అయితే సరిదిద్దడానికి. {POST_DAYS} రోజుల తర్వాత తొలగిస్తాం. ఎవరూ జవాబివ్వని అభ్యర్థన ఒక సంవత్సరం తర్వాత పోతుంది.",
         parts=(
             Part(Society, lambda today: or_(and_(Society.status == "suspended", _before(Society.updated_at, today, POST_DAYS)),
                                             and_(Society.status == "pending", _before(Society.created_at, today, UNANSWERED_DAYS)))),
             Part(SocietyMember, lambda today: or_(SocietyMember.removed_on < today - timedelta(days=POST_DAYS),
                                                   and_(SocietyMember.status == "pending", _before(SocietyMember.created_at, today, UNANSWERED_DAYS)))),
             Part(ServiceWorker, lambda today: or_(_taken_down(ServiceWorker, today),
                                                   and_(ServiceWorker.status == "draft", _before(ServiceWorker.created_at, today, UNANSWERED_DAYS))),
                  files="photo"),
             Part(PropertyDealer, lambda today: _taken_down(PropertyDealer, today)),
         )),
    Rule("vote-marks", MARK_DAYS,
         "The mark that stops one phone voting twice (polls, contest, \"I remember\", place checks, bus and phone corrections, reports), or that groups one phone's questions and answers so a reader can hide them: "
         "a one-way code of the phone or connection. No name or number.",
         "ಒಂದು ಫೋನ್ ಎರಡು ಬಾರಿ ಮತ ಹಾಕದಂತೆ ತಡೆಯುವ ಗುರುತು (ಸಮೀಕ್ಷೆ, ಸ್ಪರ್ಧೆ, \"ನೆನಪಿದೆ\", ಸ್ಥಳ ಪರಿಶೀಲನೆ, ಬಸ್ ಮತ್ತು ಫೋನ್ ತಿದ್ದುಪಡಿ, ವರದಿ), ಅಥವಾ ಒಂದೇ ಫೋನ್‌ನ ಪ್ರಶ್ನೆ, ಉತ್ತರಗಳನ್ನು ಓದುಗರು ಮರೆಮಾಡಲು ಸೇರಿಸುವ ಗುರುತು: "
         "ಫೋನ್ ಅಥವಾ ಸಂಪರ್ಕದ ಒಮ್ಮುಖ ಕೋಡ್. ಹೆಸರು ಅಥವಾ ಸಂಖ್ಯೆ ಇಲ್ಲ.",
         "To count each phone once. The mark is wiped after a year; only the totals stay.",
         "ಪ್ರತಿ ಫೋನ್ ಅನ್ನು ಒಮ್ಮೆ ಮಾತ್ರ ಎಣಿಸಲು. ಒಂದು ವರ್ಷದ ನಂತರ ಗುರುತು ಅಳಿಸಲಾಗುತ್ತದೆ; ಒಟ್ಟು ಸಂಖ್ಯೆ ಮಾತ್ರ ಉಳಿಯುತ್ತದೆ.",
         "ఒకే ఫోన్ రెండుసార్లు ఓటు వేయకుండా ఆపే గుర్తు (పోల్స్, పోటీ, \"గుర్తుంది\", స్థలాల తనిఖీ, బస్సు, ఫోన్ సవరణలు, ఫిర్యాదులు), లేదా ఒకే ఫోన్ ప్రశ్నలు, జవాబులను పాఠకులు దాచేలా కలిపే గుర్తు: "
         "ఫోన్ లేదా కనెక్షన్ యొక్క ఒకవైపు కోడ్. పేరు, నంబర్ ఉండవు.",
         "ప్రతి ఫోన్‌ను ఒక్కసారే లెక్కించడానికి. సంవత్సరం తర్వాత గుర్తు చెరిపేస్తాం; మొత్తాలు మాత్రమే ఉంటాయి.",
         parts=(
             _day(PlaceConfirm), _day(RecordConfirm), _day(PlaceCheck), _day(BusTimeTip), _day(PhoneTip),
             _day(BusReport, False, "reporter_hash"), _made(ContentReport, False, "reporter_hash"),
             _made(Question, False, "sender_hash"), _made(Answer, False, "sender_hash"),
             _made(PollVote), _made(MemoryVote), _made(ContestVote, True), _made(ContestEntry, False, "sender_hash"),
             _marks(CivicAnswer, lambda today: _before(CivicAnswer.at, today, MARK_DAYS)),
             _marks(AnswerVote, lambda today: AnswerVote.answer_id.in_(
                 select(Answer.__table__.c.id).where(_before(Answer.__table__.c.created_at, today, MARK_DAYS))), False),
         )),
    Rule("activity-log", LOG_DAYS,
         "The log of what our editors changed: who, what and when, with a copy of the item before and after.",
         "ನಮ್ಮ ಸಂಪಾದಕರು ಮಾಡಿದ ಬದಲಾವಣೆಗಳ ದಾಖಲೆ: ಯಾರು, ಏನು, ಯಾವಾಗ, ಮತ್ತು ಬದಲಾವಣೆಯ ಮೊದಲು ಮತ್ತು ನಂತರದ ಪ್ರತಿ.",
         f"To undo mistakes and see who did what. Copies of things people sent go after {POST_DAYS} days, or {UNDO_DAYS} days after a change "
         "if the item itself has been deleted. The rest goes after a year.",
         f"ತಪ್ಪುಗಳನ್ನು ಸರಿಪಡಿಸಲು ಮತ್ತು ಯಾರು ಏನು ಮಾಡಿದರು ಎಂದು ನೋಡಲು. ಜನರು ಕಳುಹಿಸಿದವುಗಳ ಪ್ರತಿ {POST_DAYS} ದಿನಗಳ ನಂತರ, ಅಥವಾ ಮೂಲವೇ ಅಳಿಸಿದ್ದರೆ "
         f"ಬದಲಾವಣೆಯ {UNDO_DAYS} ದಿನಗಳ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ. ಉಳಿದದ್ದು ಒಂದು ವರ್ಷದ ನಂತರ.",
         "మా ఎడిటర్లు చేసిన మార్పుల రికార్డు: ఎవరు, ఏమిటి, ఎప్పుడు, మార్పుకు ముందు, తర్వాత కాపీతో.",
         f"పొరపాట్లు సరిదిద్దడానికి, ఎవరు ఏం చేశారో చూడటానికి. ప్రజలు పంపినవాటి కాపీలు {POST_DAYS} రోజుల తర్వాత, లేదా అసలుదే తొలగిస్తే "
         f"మార్పు జరిగిన {UNDO_DAYS} రోజుల తర్వాత పోతాయి. మిగతాది సంవత్సరం తర్వాత.",
         parts=(Part(AuditLog, lambda today: _before(AuditLog.at, today, LOG_DAYS)), Part(AuditLog, _old_copy, clear=NO_COPY))),
)

# Everything else that holds something about a person, and why it has no time limit. tests/test_retention.py fails when
# a table with a name, number, address or hash is in neither place, so a new feature has to decide.
KEPT = {
    "admin_users": "Editors' own accounts, until an admin closes the account.",
    "answers": "Shown with the question while it is on the site; the name is optional. Goes with the question.",
    "blood_donors": "Until the donor leaves the list on the Blood donors page. Name and number are encrypted.",
    "contest_entries": "The name and photo a person sent to be shown on the winners' page.",
    "questions": "Shown while the question is on the site; the name is optional.",
    "merchants": "The owner's contact while their shop is listed.",
    "doctors": "A clinic's public listing.",
    "places": "A shop's or service's public listing.",
    "bank_branches": "A bank's public number.",
    "field_leads": "Shops our own team found on the street, not residents.",
    "price_alerts": "Goes with the phone's alert sign-up.",
    "push_subscriptions": "Until the phone turns alerts off, or its alert address stops working.",
    "civic_alerts": "Goes with the local issue.",
    "civic_helpers": "Goes with the local issue.",
    "civic_updates": "Written by editors; goes with the local issue.",
    "market_enquiries": "Between two members of an association; goes with the post or the member.",
    "market_pickups": "Goes with the post.",
    "society_posts": "The members' own space; goes with the member or the association.",
    "payments": "Money records. No phone number.",
    "sponsorships": "A business's name, shown as sponsor.",
    "ads": "A business's advert; the hash is the advertiser's own report link.",
    "tournaments": "A public event; the hash is the organiser's own link.",
    "shop_positions": "Where a shop is, not a person.",
}
