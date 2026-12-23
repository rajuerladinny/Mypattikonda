"""Last dates read from official pages on 23 December 2026, added once as drafts. Nothing shows to visitors
until an editor opens the official page, sees the same date and publishes it. One an editor deletes stays
deleted, and one already past is never added.

Left out on purpose: the National Means-cum-Merit Scholarship. Its portal page still took applications
until 31 December, but schools could verify them only until 30 November.
"""

from __future__ import annotations

from datetime import date

from sqlalchemy import null, select
from sqlalchemy.orm import Session

NSP = "https://scholarships.gov.in/All-Scholarships"
_NSP_BODY = ("Apply on the National Scholarship Portal. Your college must verify the application by 15 January 2027.",
             "నేషనల్ స్కాలర్‌షిప్ పోర్టల్‌లో దరఖాస్తు చేయండి. మీ కళాశాల 15 జనవరి 2027 లోపు దరఖాస్తును ధృవీకరించాలి.",
             "ರಾಷ್ಟ್ರೀಯ ವಿದ್ಯಾರ್ಥಿವೇತನ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ. ನಿಮ್ಮ ಕಾಲೇಜು 15 ಜನವರಿ 2027ರ ಒಳಗೆ ಅರ್ಜಿಯನ್ನು ಪರಿಶೀಲಿಸಬೇಕು.")

# key, kind, opens, last day, page, titles (English, Telugu, Kannada), texts (same), state (None = all of India)
ROWS = [
    ("itr-belated-2026-27", "tax", None, date(2026, 12, 31),
     "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/%20income%20tax%20returns-faq",
     ("Late income tax return for 2025-26 income (assessment year 2026-27)",
      "2025-26 ఆదాయానికి ఆలస్యపు ఆదాయ పన్ను రిటర్న్ (అసెస్‌మెంట్ సంవత్సరం 2026-27)",
      "2025-26ರ ಆದಾಯಕ್ಕೆ ತಡವಾದ ಆದಾಯ ತೆರಿಗೆ ರಿಟರ್ನ್ (ಮೌಲ್ಯಮಾಪನ ವರ್ಷ 2026-27)"),
     ("For people who missed the first due date. Money earned from April 2025 to March 2026.",
      "మొదటి గడువులోపు రిటర్న్ వేయని వారికి. ఏప్రిల్ 2025 నుండి మార్చి 2026 వరకు వచ్చిన ఆదాయానికి.",
      "ಮೊದಲ ಗಡುವಿನೊಳಗೆ ರಿಟರ್ನ್ ಸಲ್ಲಿಸದವರಿಗೆ. ಏಪ್ರಿಲ್ 2025ರಿಂದ ಮಾರ್ಚ್ 2026ರವರೆಗಿನ ಆದಾಯಕ್ಕೆ."), None),
    ("nsp-csss-2026-27", "scheme", date(2026, 6, 2), date(2026, 12, 31), NSP,
     ("Scholarship for college and university students (PM-USP, CSSS)",
      "కళాశాల, విశ్వవిద్యాలయ విద్యార్థులకు స్కాలర్‌షిప్ (PM-USP, CSSS)",
      "ಕಾಲೇಜು, ವಿಶ್ವವಿದ್ಯಾಲಯ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ವಿದ್ಯಾರ್ಥಿವೇತನ (PM-USP, CSSS)"), _NSP_BODY, None),
    ("nsp-aicte-2026-27", "scheme", date(2026, 6, 1), date(2026, 12, 31), NSP,
     ("AICTE scholarships for technical degree and diploma: Pragati (girls), Saksham (students with disabilities)",
      "టెక్నికల్ డిగ్రీ, డిప్లొమాకు AICTE స్కాలర్‌షిప్‌లు: ప్రగతి (బాలికలు), సక్షమ్ (దివ్యాంగ విద్యార్థులు)",
      "ತಾಂತ್ರಿಕ ಪದವಿ, ಡಿಪ್ಲೊಮಾಗೆ AICTE ವಿದ್ಯಾರ್ಥಿವೇತನ: ಪ್ರಗತಿ (ವಿದ್ಯಾರ್ಥಿನಿಯರು), ಸಕ್ಷಮ್ (ವಿಶೇಷಚೇತನ ವಿದ್ಯಾರ್ಥಿಗಳು)"),
     _NSP_BODY, None),
    ("nsp-disability-post-matric-2026-27", "scheme", date(2026, 7, 25), date(2026, 12, 31), NSP,
     ("Post-matric scholarship for students with disabilities",
      "దివ్యాంగ విద్యార్థులకు పోస్ట్ మెట్రిక్ స్కాలర్‌షిప్",
      "ವಿಶೇಷಚೇತನ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಮೆಟ್ರಿಕ್ ನಂತರದ ವಿದ್ಯಾರ್ಥಿವೇತನ"), _NSP_BODY, None),
    ("nsp-beedi-post-matric-2026-27", "scheme", date(2026, 6, 1), date(2026, 12, 31), NSP,
     ("Post-matric help for children of beedi, cinema and mine workers",
      "బీడీ, సినిమా, గని కార్మికుల పిల్లలకు పోస్ట్ మెట్రిక్ విద్యా సహాయం",
      "ಬೀಡಿ, ಸಿನಿಮಾ, ಗಣಿ ಕಾರ್ಮಿಕರ ಮಕ್ಕಳಿಗೆ ಮೆಟ್ರಿಕ್ ನಂತರದ ಶಿಕ್ಷಣ ನೆರವು"), _NSP_BODY, None),
    ("nsp-pg-2026-27", "scheme", date(2026, 9, 16), date(2026, 12, 31), NSP,
     ("National Scholarship for postgraduate studies (UGC)",
      "పీజీ విద్యార్థులకు నేషనల్ స్కాలర్‌షిప్ (UGC)",
      "ಸ್ನಾತಕೋತ್ತರ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ರಾಷ್ಟ್ರೀಯ ವಿದ್ಯಾರ್ಥಿವೇತನ (UGC)"), _NSP_BODY, None),
    ("cuet-pg-2027", "admission", date(2026, 12, 21), date(2027, 1, 11), "https://nta.gov.in/exams/cuet-pg/",
     ("CUET (PG) 2027: entrance test for MA, MSc and other PG courses in central universities",
      "CUET (PG) 2027: కేంద్ర విశ్వవిద్యాలయాల్లో MA, MSc వంటి పీజీ కోర్సుల ప్రవేశ పరీక్ష",
      "CUET (PG) 2027: ಕೇಂದ್ರೀಯ ವಿಶ್ವವಿದ್ಯಾಲಯಗಳ MA, MSc ಮುಂತಾದ ಸ್ನಾತಕೋತ್ತರ ಕೋರ್ಸ್‌ಗಳ ಪ್ರವೇಶ ಪರೀಕ್ಷೆ"),
     ("Pay the fee by the same day. With a ₹500 late fee: 12 to 15 January 2027. The exam starts on 2 March 2027.",
      "ఫీజు కూడా అదే రోజులోపు చెల్లించాలి. ₹500 ఆలస్య రుసుముతో: 12 నుండి 15 జనవరి 2027. పరీక్ష 2 మార్చి 2027 నుండి.",
      "ಶುಲ್ಕವನ್ನೂ ಅದೇ ದಿನದೊಳಗೆ ಪಾವತಿಸಿ. ₹500 ತಡ ಶುಲ್ಕದೊಂದಿಗೆ: 12ರಿಂದ 15 ಜನವರಿ 2027. ಪರೀಕ್ಷೆ 2 ಮಾರ್ಚ್ 2027ರಿಂದ."), None),
    ("jee-main-2027-session-2", "admission", date(2027, 1, 5), date(2027, 2, 3),
     "https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2026/10/202610241890224107.pdf",
     ("JEE (Main) 2027, second session (April)", "JEE (మెయిన్) 2027, రెండో సెషన్ (ఏప్రిల్)", "JEE (ಮೇನ್) 2027, ಎರಡನೇ ಸೆಷನ್ (ಏಪ್ರಿಲ್)"),
     ("Passed class 12 in 2025 or 2026, or writing it in 2027. With a ₹500 late fee: 4 to 7 February 2027. "
      "The exam is from 2 to 7 April 2027.",
      "12వ తరగతి (ఇంటర్) 2025 లేదా 2026లో పాసైనవారు, 2027లో రాస్తున్నవారు. ₹500 ఆలస్య రుసుముతో: 4 నుండి 7 ఫిబ్రవరి 2027. "
      "పరీక్ష 2 నుండి 7 ఏప్రిల్ 2027 వరకు.",
      "12ನೇ ತರಗತಿ (ಪಿಯುಸಿ) 2025 ಅಥವಾ 2026ರಲ್ಲಿ ಪಾಸಾದವರು, 2027ರಲ್ಲಿ ಬರೆಯುವವರು. ₹500 ತಡ ಶುಲ್ಕದೊಂದಿಗೆ: 4ರಿಂದ 7 ಫೆಬ್ರವರಿ 2027. "
      "ಪರೀಕ್ಷೆ 2ರಿಂದ 7 ಏಪ್ರಿಲ್ 2027ರವರೆಗೆ."), None),
    ("aprcet-2025-26", "admission", date(2026, 11, 19), date(2027, 1, 15),
     "https://cets.apsche.ap.gov.in/RCET/RCETHomePages/ImportantDates",
     ("APRCET 2025-26: entrance test for research (PhD) in Andhra Pradesh universities",
      "APRCET 2025-26: ఆంధ్రప్రదేశ్ విశ్వవిద్యాలయాల్లో పరిశోధన (PhD) ప్రవేశ పరీక్ష", None),
     ("With a ₹2,000 late fee: 16 to 21 January 2027. The exam is from 8 to 11 February 2027.",
      "₹2,000 ఆలస్య రుసుముతో: 16 నుండి 21 జనవరి 2027. పరీక్ష 8 నుండి 11 ఫిబ్రవరి 2027 వరకు.", None), "Andhra Pradesh"),
]
MARK = "last_dates_added"


def seed(db: Session, today: date | None = None) -> int:
    from . import services as svc
    from .models import Deadline, SiteSetting

    today = today or svc.local_today()
    mark = db.get(SiteSetting, MARK)
    done = set(mark.value.get("keys", [])) if mark else set()
    new = [r for r in ROWS if r[0] not in done and r[3] >= today]
    if not new:
        return 0
    have = set(db.execute(select(Deadline.source_url, Deadline.title_en).execution_options(all_locations=True)).all())
    for _, kind, opens, last, url, title, body, state in new:
        if (url, title[0]) not in have:
            db.add(Deadline(kind=kind, opens_on=opens, last_day=last, source_url=url, status="draft",
                            title_en=title[0], title_te=title[1], title_kn=title[2],
                            body_en=body[0], body_te=body[1], body_kn=body[2], state=state or null()))
    value = {"keys": sorted(done | {r[0] for r in new})}
    if mark:
        mark.value = value
    else:
        db.add(SiteSetting(key=MARK, value=value))
    db.commit()
    return len(new)
