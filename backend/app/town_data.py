"""Facts and bank branches for towns other than Pattikonda, each copied from a named public source.
Anything the source gets wrong or leaves unclear starts hidden (draft) for the town's editors to check.

Adoni: every branch in RBI's list of bank branch IFSC codes with Adoni as its centre (via
github.com/razorpay/ifsc, 2 Dec 2026). Codes are copied exactly; addresses only tidied for reading.
Hidden until checked: two codes RBI lists with addresses outside Adoni, a co-operative bank whose name
RBI cuts short, and the APGB codes RBI lists under Union Bank (as for Pattikonda). SBI's currency
administration cell is left out (not a customer branch). Head-office phone numbers are left out.
Adoni's PIN (518301) and STD code (08512) are taken from the same list's branch addresses and phones.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

RBI = "RBI list of bank branch IFSC codes (via github.com/razorpay/ifsc), 2 Dec 2026"

BANKS: dict[str, list[dict]] = {
    "adoni": [
        dict(ifsc='APBL0013002', bank='Andhra Pradesh State Co-operative Bank', bank_te='ఆంధ్రప్రదేశ్ రాష్ట్ర సహకార బ్యాంక్', branch='Adoni', area='Adoni', address='H No 21 142 16 Opp', micr='518823202', phone='+918512253377', sort_order=10, status='published'),
        dict(ifsc='UTIB0001512', bank='Axis Bank', bank_te='యాక్సిస్ బ్యాంక్', branch='Adoni', area='Adoni', address='D.No.21/170/1, 170/2, 21/170, 170/3, 170/4, 170/5, 170/6, Adoni, Dist. Kurnool , Andhra Pradesh, Pin 518301', micr='518211202', sort_order=20, status='published'),
        dict(ifsc='UTIB0SAVB01', bank='Axis Bank', bank_te='యాక్సిస్ బ్యాంక్', branch='Sree Mahayogi Lakshmamma Co-op Bank', area='Adoni', micr='518833202', phone='+918512252922', sort_order=30, status='draft', note="A co-operative bank's code issued through Axis Bank; the bank's full name is cut short in RBI's list. Confirm at the bank."),
        dict(ifsc='UTIB0SPUCB1', bank='Axis Bank', bank_te='యాక్సిస్ బ్యాంక్', branch='Priyadarshini Urban Co-op Bank', area='Adoni', phone='+918512250730', sort_order=40, status='draft', note="RBI's list gives this code an address outside Andhra Pradesh. Confirm at the bank before using it."),
        dict(ifsc='BARB0ADONIX', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='Adoni', area='Adoni', address='Bank Of Baroda,Behind Area Hospital,Adoni,Andhra Pradesh 518 031', micr='518012202', sort_order=50, status='published'),
        dict(ifsc='BARB0VJADON', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='Adoni', area='Adoni', micr='518012010', sort_order=60, status='draft', note="RBI's list gives this Adoni code an address in Hyderabad. Confirm at the branch before using it."),
        dict(ifsc='BKID0005716', bank='Bank of India', bank_te='బ్యాంక్ ఆఫ్ ఇండియా', branch='Adoni', area='Adoni', address='Ward No 21 Ground Floor Opp Royal Functiadoni Kurnool Dist Andhra Pradesh', micr='518013202', phone='+917283233119', sort_order=70, status='published'),
        dict(ifsc='MAHB0002588', bank='Bank of Maharashtra', bank_te='బ్యాంక్ ఆఫ్ మహారాష్ట్ర', branch='Adoni', area='Adoni', address='D.No. 1-188, New Chaitanya Colony, Opposite Mandigiri Panchayat Office, Adoni, District- Kurnool, Andhra Pradesh-518301', micr='518014004', phone='+919052022588', sort_order=80, status='published'),
        dict(ifsc='CNRB0000601', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Adoni', area='Adoni', address='PB No.59, XV,463 Govt-Workers, Children Hospital Road,, Adoni 518301', micr='518015202', phone='+918512251030', sort_order=90, status='published'),
        dict(ifsc='CNRB0013373', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Adoni II', area='Adoni', address='317 / 18 Pandit Nehru Road Adoni Kurnool 518 301', micr='518015019', sort_order=100, status='published'),
        dict(ifsc='CBIN0280844', bank='Central Bank of India', bank_te='సెంట్రల్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Adoni', area='Adoni', address='Hotel Rajshri Complex, Railway Station Road, Adoni - 518301 Dist Kurnool Andhra Pradesh', micr='518016286', sort_order=110, status='published'),
        dict(ifsc='CIUB0000340', bank='City Union Bank', bank_te='సిటీ యూనియన్ బ్యాంక్', branch='Adoni', area='Adoni', address='Sy No 79 / 1A,ESI Hospital Road,Behind NTR Statue,Adoni 518 301 Kurnool Dist', micr='518054202', phone='+919393098158', sort_order=120, status='published'),
        dict(ifsc='DBSS0IN0103', bank='DBS Bank India', bank_te='డీబీఎస్ బ్యాంక్', branch='Adoni', area='Adoni', address='450, Ward No 20, Main Road, Adoni, Opp. 2 Town Police Station, 518301', micr='518641003', phone='+918512252427', sort_order=130, status='published'),
        dict(ifsc='ESFB0004038', bank='Equitas Small Finance Bank', bank_te='ఈక్విటాస్ స్మాల్ ఫైనాన్స్ బ్యాంక్', branch='Adoni-A', area='Adoni', address='D.No1/256,Plot No 4,Sadasiva Nagar,Near Ayyappa Swamy Temple,Aspari Main Road Adoni,Pin 518301', micr='518756004', sort_order=140, status='published'),
        dict(ifsc='HDFC0001933', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Adoni', area='Adoni', address='Adoni No.15-461, B.Sri Vaishanava Devi Nilayam Behind Govt Area Hospital Adoni Andhra Pradesh', micr='518240202', phone='+919949493333', swift='HDFCINBB', sort_order=150, status='published'),
        dict(ifsc='HDFC0008960', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Adoni', area='Adoni', address='Grd And 1St Floor 1 541 C 4 B Hanamantaraya Harijan Colony Revenue Ward No 16 Adoni Adoni Andhra Pradesh 518301', micr='518240017', phone='1800 202 6161', swift='HDFCINBB', sort_order=160, status='published'),
        dict(ifsc='ICIC0000687', bank='ICICI Bank', bank_te='ఐసీఐసీఐ బ్యాంక్', branch='Adoni', area='Adoni', address='ICICI Bank Ltd., 21/173/A, Besides Sai Baba Temple, Saibaba Nagar, Main Road, Adoni.518301', micr='518229202', phone='+919154039507', sort_order=170, status='published'),
        dict(ifsc='IBKL0001680', bank='IDBI Bank', bank_te='ఐడీబీఐ బ్యాంక్', branch='Adoni', area='Adoni', address='1 / 541 / 20 / A Arts College Road Adoni 518301', micr='518259202', phone='+919703330270', sort_order=180, status='published'),
        dict(ifsc='IDIB000A001', bank='Indian Bank', bank_te='ఇండియన్ బ్యాంక్', branch='Adoni', area='Adoni', address='15/1631St Floor Balaji Complex Gosha Hospital Road Adoni Adoni Pin 518301', micr='518019003', phone='+918512253224', sort_order=190, status='published'),
        dict(ifsc='IOBA0002601', bank='Indian Overseas Bank', bank_te='ఇండియన్ ఓవర్సీస్ బ్యాంక్', branch='Adoni', area='Adoni', address='Opp.Arts And Science College,1By677 7,Yemmiganur Road,Adoni 518301', sort_order=200, status='published'),
        dict(ifsc='KARB0000020', bank='Karnataka Bank', bank_te='కర్ణాటక బ్యాంక్', branch='Adoni', area='Adoni', address='Door No. 19/418-2,I Floor Rawjees Complex,Muncipal Main Road,Adoni, Pin - 518301', micr='518052202', phone='+918512252038', sort_order=210, status='published'),
        dict(ifsc='KVBL0001457', bank='Karur Vysya Bank', bank_te='కరూర్ వైశ్యా బ్యాంక్', branch='Adoni', area='Adoni', address='Dno15168Ground Floor Ghosha Hospital Road Adoni518 301', micr='518053202', sort_order=220, status='published'),
        dict(ifsc='KKBK0007809', bank='Kotak Mahindra Bank', bank_te='కోటక్ మహీంద్రా బ్యాంక్', branch='Adoni', area='Adoni', address='412 412 1 And 413 Hately Complex Municipal Main Road GLF Road Adoni 518301', micr='518485202', sort_order=230, status='published'),
        dict(ifsc='PUNB0934300', bank='Punjab National Bank', bank_te='పంజాబ్ నేషనల్ బ్యాంక్', branch='Adoni', area='Adoni', address='PNB Shop No 3 Sri Rajayogi Prasanna Complex Victoria Pet Adoni AP Adoni', sort_order=240, status='published'),
        dict(ifsc='SBIN0000801', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Adoni', area='Adoni', address='Rly. Stn. Rd., Adoni-518301, A.P.', micr='518002202', sort_order=250, status='published'),
        dict(ifsc='SBIN0003709', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Market Yard', area='Adoni', address='Agricultural Market,Yard Premises,Adoni,Kurnool,AP', micr='518002015', sort_order=260, status='published'),
        dict(ifsc='SBIN0012908', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='A S College Road, Adoni', area='Adoni', address='Adoni,Plot No 16 C,Door No 1 / 541 17,First Floor,Arts College Road,Adoni', micr='518002097', sort_order=270, status='published'),
        dict(ifsc='SBIN0040461', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Adoni', area='Adoni', address='467 Ghosha Hospital Rd Adoni,AP', micr='518002205', phone='+918512252903', sort_order=280, status='published'),
        dict(ifsc='UBIN0800023', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Adoni', area='Adoni', address='19/1 Opp Municipal Office PB No 65Gotty Local Fund Road Adoni,Kurnool', sort_order=300, status='published'),
        dict(ifsc='UBIN0900427', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Adoni', area='Adoni', address='D.No.186418, Municipal Main Road, PB No.25, Adoni 518301', phone='+918512253550', sort_order=310, status='published'),
        dict(ifsc='UBIN0904121', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Sadapuram Arekal', area='Adoni', address='Adoni Arts Science College Campus,Yemmiganur Rd,Adoni 518302', phone='+918512231174', sort_order=320, status='published'),
        dict(ifsc='UBIN0CG5685', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Adoni', area='Adoni', phone='+919490158122', sort_order=330, status='draft', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.'),
        dict(ifsc='UBIN0CG5723', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Adoni Mosque Street', area='Adoni', phone='+919490158450', sort_order=340, status='draft', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.'),
        dict(ifsc='UBIN0CG5743', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Adoni Aluru Bus Stand', area='Adoni', phone='+917382261418', sort_order=350, status='draft', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.'),
    ],
}

FACTS: dict[str, list[dict]] = {
    "adoni": [
        {"key": "pin", "label_en": "PIN code", "label_te": "పిన్ కోడ్", "value": "518301",
         "source": RBI + ": branch addresses in Adoni"},
        {"key": "std", "label_en": "Phone (STD) code", "label_te": "ఫోన్ (STD) కోడ్", "value": "08512",
         "source": RBI + ": branch phone numbers in Adoni"},
        {"key": "district", "label_en": "District", "label_te": "జిల్లా", "value": "Kurnool", "value_te": "కర్నూలు", "source": RBI},
        {"key": "state", "label_en": "State", "label_te": "రాష్ట్రం", "value": "Andhra Pradesh", "value_te": "ఆంధ్రప్రదేశ్", "source": RBI},
    ],
}


# City helplines, added as DRAFTS: numbers as the agencies publish them on their own sites, but an editor
# must call each one and publish it only once it answers. label_te holds the town's own language (Kannada).
NUMBERS = {
    "bengaluru": [
        {"label_en": "BBMP helpline (garbage, roads, streetlights)", "label_te": "ಬಿಬಿಎಂಪಿ ಸಹಾಯವಾಣಿ (ಕಸ, ರಸ್ತೆ, ಬೀದಿ ದೀಪ)", "number": "1533",
         "note_en": "Draft: call to confirm before publishing. Source: bbmp.gov.in"},
        {"label_en": "BESCOM power complaints", "label_te": "ಬೆಸ್ಕಾಂ ವಿದ್ಯುತ್ ದೂರು", "number": "1912",
         "note_en": "Draft: call to confirm before publishing. Source: bescom.karnataka.gov.in"},
        {"label_en": "BWSSB water and sewage complaints", "label_te": "ಜಲಮಂಡಳಿ ನೀರು, ಒಳಚರಂಡಿ ದೂರು", "number": "1916",
         "note_en": "Draft: call to confirm before publishing. Source: bwssb.karnataka.gov.in"},
        {"label_en": "BMTC bus helpline", "label_te": "ಬಿಎಂಟಿಸಿ ಬಸ್ ಸಹಾಯವಾಣಿ", "number": "1800 425 1663",
         "note_en": "Draft: call to confirm before publishing. Source: mybmtc.karnataka.gov.in"},
        {"label_en": "Namma Metro (BMRCL) helpline", "label_te": "ನಮ್ಮ ಮೆಟ್ರೋ ಸಹಾಯವಾಣಿ", "number": "1800 425 12345",
         "note_en": "Draft: call to confirm before publishing. Source: english.bmrc.co.in"},
    ],
}


# Numbers that work in every Indian town, published from the first day: the same ones Pattikonda has had (app/seed.py),
# except the electricity line, which belongs to one power company. Kannada labels for towns in Karnataka.
KANNADA = {
    "112": "ತುರ್ತು ಸೇವೆಗಳು (ಪೊಲೀಸ್, ಅಗ್ನಿಶಾಮಕ, ಆಂಬ್ಯುಲೆನ್ಸ್)", "108": "ಆಂಬ್ಯುಲೆನ್ಸ್", "100": "ಪೊಲೀಸ್", "101": "ಅಗ್ನಿಶಾಮಕ",
    "181": "ಮಹಿಳಾ ಸಹಾಯವಾಣಿ", "1098": "ಮಕ್ಕಳ ಸಹಾಯವಾಣಿ", "1930": "ಸೈಬರ್ ಅಪರಾಧ, ಆನ್‌ಲೈನ್ ವಂಚನೆ",
}
KANNADA_NOTES = {
    "112": "ದೇಶದಾದ್ಯಂತ ಒಂದೇ ತುರ್ತು ಸಂಖ್ಯೆ.",
    "1930": "ಆನ್‌ಲೈನ್ ಪಾವತಿ ವಂಚನೆಯನ್ನು ತಕ್ಷಣ ತಿಳಿಸಿ. cybercrime.gov.in ನಲ್ಲೂ ದೂರು ನೀಡಬಹುದು.",
}


def seed_emergency(db: Session) -> None:
    """Every town gets 112, 108, 100, 101 and the national helplines. A number a town already has, in any status, is left alone."""
    from . import locations
    from .models import EssentialNumber, Location
    from .seed import NUMBERS as STANDARD

    for slug in db.scalars(select(Location.slug)).all():
        town = locations.get(slug)
        if town is None:
            continue
        kannada = town.second_lang == "kn"
        with locations.using(town):
            have = set(db.scalars(select(EssentialNumber.number)).all())
            for en, te, number, note_en, note_te, scope, emergency, order in STANDARD:
                if number in KANNADA and number not in have:
                    db.add(EssentialNumber(
                        label_en=en, label_te=KANNADA[number] if kannada else te if town.second_lang == "te" else None, number=number, note_en=note_en,
                        note_te=KANNADA_NOTES.get(number) if kannada else note_te if town.second_lang == "te" else None,
                        scope=scope, is_emergency=emergency, sort_order=order, status="published"))
            db.flush()


def seed(db: Session) -> None:
    """Add these towns' bank branches, offices, draft helplines and facts if missing (never overwrites editors' changes)."""
    from . import locations, town_anantapur, town_gurugram, town_hyderabad, town_kurnool, town_vijayawada, town_visakhapatnam
    from . import town_facts
    from .models import BankBranch, Category, EssentialNumber, Place, SiteSetting

    seed_emergency(db)
    for slug in town_facts.TOWNS:
        if town := locations.get(slug):
            with locations.using(town):
                town_facts.seed_history(db)
                db.flush()
    modules = {"kurnool": town_kurnool, "vijayawada": town_vijayawada, "visakhapatnam": town_visakhapatnam,
               "hyderabad": town_hyderabad, "gurugram": town_gurugram, **town_anantapur.TOWNS}
    for slug, rows in (BANKS | {t: m.BANKS for t, m in modules.items()}).items():
        town = locations.get(slug)
        if town is None:
            continue
        with locations.using(town):
            have = set(db.scalars(select(BankBranch.ifsc)).all())
            for data in rows:
                if data["ifsc"] not in have:
                    db.add(BankBranch(**data))
            db.flush()
    for slug, m in modules.items():
        if (town := locations.get(slug)) is None:
            continue
        with locations.using(town):
            have = set(db.scalars(select(Place.slug)).all())
            cats = {c.slug: c for c in db.scalars(select(Category))}
            for data in m.PLACES:
                if data["slug"] not in have:
                    db.add(Place(status="published", **{**data, "category": cats[data["category"]]}))
            db.flush()
    for slug, rows in (NUMBERS | {t: m.NUMBERS for t, m in modules.items()}).items():
        town = locations.get(slug)
        if town is None:
            continue
        with locations.using(town):
            have = set(db.scalars(select(EssentialNumber.number)).all())
            for i, data in enumerate(rows):
                if data["number"] not in have:
                    db.add(EssentialNumber(**data, scope="local", is_emergency=False, sort_order=100 + i, status="draft"))
            db.flush()
    for slug, facts in (FACTS | {t: m.FACTS for t, m in modules.items()}).items():
        key = f"town_facts@{slug}"
        if locations.get(slug) is not None and db.get(SiteSetting, key) is None:
            db.add(SiteSetting(key=key, value={"facts": facts}))
    db.commit()
    town_gurugram.seed(db)
