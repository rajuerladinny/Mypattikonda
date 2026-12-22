"""Tells the person who reported a local issue what an editor or an office did with it. The text shows on a locked screen, so
it never names the place or the problem."""

from __future__ import annotations

from sqlalchemy import select

from . import push
from .models import CivicAlert, CivicIssue
from .stock_alerts import _background, _send

TITLES = {
    "published": {"en": "Your report is on the site", "te": "మీ నివేదిక సైట్‌లో కనిపిస్తోంది", "kn": "ನಿಮ್ಮ ವರದಿ ಸೈಟ್‌ನಲ್ಲಿದೆ"},
    "returned": {"en": "An editor has a question about your report", "te": "మీ నివేదికపై ఎడిటర్ ఒక ప్రశ్న అడిగారు", "kn": "ನಿಮ್ಮ ವರದಿ ಬಗ್ಗೆ ಸಂಪಾದಕರು ಪ್ರಶ್ನೆ ಕೇಳಿದ್ದಾರೆ"},
    "office": {"en": "An office's reply was added to your report", "te": "మీ నివేదికకు కార్యాలయ సమాధానం చేర్చారు", "kn": "ನಿಮ್ಮ ವರದಿಗೆ ಕಚೇರಿಯ ಉತ್ತರ ಸೇರಿಸಲಾಗಿದೆ"},
    "editor": {"en": "An editor added an update to your report", "te": "మీ నివేదికకు ఎడిటర్ కొత్త సమాచారం చేర్చారు", "kn": "ನಿಮ್ಮ ವರದಿಗೆ ಸಂಪಾದಕರು ಹೊಸ ಮಾಹಿತಿ ಸೇರಿಸಿದ್ದಾರೆ"},
    "fixed": {"en": "Your report was marked fixed", "te": "మీరు తెలిపిన సమస్య సరైందని గుర్తించారు", "kn": "ನೀವು ತಿಳಿಸಿದ ಸಮಸ್ಯೆ ಸರಿಯಾಗಿದೆ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ"},
    "help": {"en": "A help day was set for your report", "te": "మీరు తెలిపిన సమస్య కోసం సహాయ దినం పెట్టారు", "kn": "ನಿಮ್ಮ ವರದಿಗಾಗಿ ಸಹಾಯ ದಿನ ನಿಗದಿಯಾಗಿದೆ"},
}
BODY = {"en": "Tap to see it under My reports.", "te": "\"నేను తెలిపినవి\"లో చూడటానికి నొక్కండి.", "kn": "\"ನನ್ನ ವರದಿಗಳು\"ನಲ್ಲಿ ನೋಡಲು ಒತ್ತಿ."}


@_background
def tell_sender(db, iid: int, what: str) -> None:
    if not db.get(CivicIssue, iid):  # withdrawn meanwhile
        return
    rows = db.scalars(select(CivicAlert).where(CivicAlert.issue_id == iid)).all()
    _send(db, rows, TITLES[what], BODY, "/issues/mine", f"issue-{iid}", push.MAX_TTL)
