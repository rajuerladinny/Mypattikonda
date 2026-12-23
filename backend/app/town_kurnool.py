"""Kurnool city: codes, offices and bank branches, each from an official source.

Offices, police stations and the hospital: the district's own website (kurnool.ap.gov.in), read on 23 Dec 2026.
Only those with an address there are published as places. Every phone number starts hidden (a draft in the Numbers
tab): someone must call it first. Officers' names and mobile numbers are left out, because officers are transferred.

Banks: branches in the city from RBI's list of bank branch IFSC codes (via github.com/razorpay/ifsc, 2 Dec 2026).
Codes are copied exactly; addresses only tidied for reading, without house numbers RBI's list runs together. Where the
list scrambles the whole address, none is shown. Hidden until checked: codes whose address is outside Kurnool or
unclear, and APGB's codes, which RBI lists under Union Bank. Left out: back offices, village branches, all phones.
"""

from .town_data import RBI

SITE = "https://kurnool.ap.gov.in"
_LIST = "Kurnool district website, district officers' list (kurnool.ap.gov.in/district-officers-contact-list)"

FACTS = [
    {"key": "pin", "label_en": "PIN codes", "label_te": "పిన్ కోడ్‌లు", "value": "518001, 518002, 518003, 518004",
     "source": RBI + ": branch addresses in Kurnool city"},
    {"key": "std", "label_en": "Phone (STD) code", "label_te": "ఫోన్ (STD) కోడ్", "value": "08518", "source": _LIST},
    {"key": "district", "label_en": "District", "label_te": "జిల్లా", "value": "Kurnool", "value_te": "కర్నూలు", "source": RBI},
    {"key": "state", "label_en": "State", "label_te": "రాష్ట్రం", "value": "Andhra Pradesh", "value_te": "ఆంధ్రప్రదేశ్", "source": RBI},
]


def _place(slug, category, name_en, name_te, address, page):
    return dict(slug=slug, category=category, name_en=name_en, name_te=name_te, address=address, locality="Kurnool",
                source=f"Kurnool district website: {SITE}{page}, read on 23 Dec 2026")


_POLICE = "/public-utility-category/police-stations/"
PLACES = [
    _place("kurnool-collectorate", "government-offices", "Collector's Office, Kurnool", "కలెక్టర్ కార్యాలయం, కర్నూలు",
           "Collectorate complex, Kurnool 518002", "/about-district/whos-who/"),
    _place("kurnool-apspdcl-circle-office", "government-offices", "APSPDCL Electricity Office (Operation Circle), Kurnool",
           "ఏపీఎస్‌పీడీసీఎల్ విద్యుత్ కార్యాలయం, కర్నూలు", "Near New Bus Stand, Ballari Road, Kurnool 518004", "/public-utility-category/electricity/"),
    _place("government-general-hospital-kurnool", "hospitals", "Government General Hospital, Kurnool", "ప్రభుత్వ సర్వజన ఆసుపత్రి, కర్నూలు",
           "Budhwarpet Road, Kurnool 518002", "/public-utility/government-general-hospital/"),
    _place("kurnool-1-town-police-station", "police", "I Town Police Station, Kurnool", "వన్ టౌన్ పోలీస్ స్టేషన్, కర్నూలు",
           "One Town Road, One Town Area, Kurnool 518001", _POLICE),
    _place("kurnool-2-town-police-station", "police", "II Town Police Station, Kurnool", "టూ టౌన్ పోలీస్ స్టేషన్, కర్నూలు",
           "Police Quarters, Kurnool 518001", _POLICE),
    _place("kurnool-3-town-police-station", "police", "III Town Police Station, Kurnool", "త్రీ టౌన్ పోలీస్ స్టేషన్, కర్నూలు",
           "46/28, Budhwarpet Road, Alluri Sitarama Raju Nagar, Kurnool 518002", _POLICE),
    _place("kurnool-4-town-police-station", "police", "IV Town Police Station, Kurnool", "ఫోర్ టౌన్ పోలీస్ స్టేషన్, కర్నూలు",
           "Bellary Chowrasta Road, Maddur Nagar, Kurnool 518003", _POLICE),
    _place("kurnool-taluk-police-station", "police", "Kurnool Taluk Police Station", "కర్నూలు తాలూకా పోలీస్ స్టేషన్",
           "Gosha Dawakhana Road, Kothapeta, Kurnool 518001", _POLICE),
]


def _number(label_en, label_te, number, source, extra=""):
    return {"label_en": label_en, "label_te": label_te, "number": number,
            "note_en": f"Draft: call to confirm before publishing.{extra} Source: {source}"}


_LIST_PAGE = "kurnool.ap.gov.in/district-officers-contact-list"
_POLICE_PAGE = "kurnool.ap.gov.in" + _POLICE
NUMBERS = [
    _number("Collector's Office, Kurnool", "కలెక్టర్ కార్యాలయం, కర్నూలు", "08518-220006", "kurnool.ap.gov.in/about-district/whos-who"),
    _number("Collectorate control room", "కలెక్టరేట్ కంట్రోల్ రూమ్", "08518-277305", "kurnool.ap.gov.in/helpline"),
    _number("Revenue Divisional Office (RDO), Kurnool", "రెవెన్యూ డివిజనల్ కార్యాలయం (ఆర్డీఓ), కర్నూలు", "08518-241380", _LIST_PAGE),
    _number("Kurnool Municipal Corporation", "కర్నూలు నగరపాలక సంస్థ", "08518-221847", _LIST_PAGE,
            " The same list gives this number to Nandikotkur's municipality too."),
    _number("District Registrar, Kurnool", "జిల్లా రిజిస్ట్రార్ కార్యాలయం, కర్నూలు", "08518-233442", _LIST_PAGE),
    _number("Transport office (RTO), Kurnool", "రవాణా కార్యాలయం (ఆర్టీఓ), కర్నూలు", "08518-270196", _LIST_PAGE),
    _number("Electricity (APSPDCL), Kurnool", "విద్యుత్ (ఏపీఎస్‌పీడీసీఎల్), కర్నూలు", "08518-257420", "kurnool.ap.gov.in/public-utility-category/electricity"),
    _number("Government General Hospital, Kurnool (superintendent's office)", "ప్రభుత్వ సర్వజన ఆసుపత్రి, కర్నూలు (సూపరింటెండెంట్ కార్యాలయం)",
            "08518-279030", _LIST_PAGE),
    _number("I Town Police Station, Kurnool", "వన్ టౌన్ పోలీస్ స్టేషన్, కర్నూలు", "9121101059", _POLICE_PAGE),
    _number("II Town Police Station, Kurnool", "టూ టౌన్ పోలీస్ స్టేషన్, కర్నూలు", "9121101060", _POLICE_PAGE),
    _number("III Town Police Station, Kurnool", "త్రీ టౌన్ పోలీస్ స్టేషన్, కర్నూలు", "9121101061", _POLICE_PAGE),
    _number("IV Town Police Station, Kurnool", "ఫోర్ టౌన్ పోలీస్ స్టేషన్, కర్నూలు", "9121101062", _POLICE_PAGE),
    _number("Kurnool Taluk Police Station", "కర్నూలు తాలూకా పోలీస్ స్టేషన్", "9121101064", _POLICE_PAGE),
]

BANKS = [
    dict(ifsc='AUBL0004358', bank='AU Small Finance Bank', bank_te='ఏయూ స్మాల్ ఫైనాన్స్ బ్యాంక్', branch='Kallur', area='Kurnool', address='1st Floor, No. 8-150, Parvathi Nagar, near MRO Office, Kallur, Kurnool', micr='518765002', sort_order=10, status='published'),
    dict(ifsc='APBL0013011', bank='Andhra Pradesh State Co-operative Bank', bank_te='ఆంధ్రప్రదేశ్ రాష్ట్ర సహకార బ్యాంక్', branch='Krishna Nagar', area='Kurnool', address='H.No. 79-109, Krishna Nagar, Kurnool', micr='518823002', sort_order=20, status='published'),
    dict(ifsc='APBL0013014', bank='Andhra Pradesh State Co-operative Bank', bank_te='ఆంధ్రప్రదేశ్ రాష్ట్ర సహకార బ్యాంక్', branch='Old Town', area='Kurnool', address='H.No. 57-9, Fort, Kurnool', micr='518823003', sort_order=30, status='published'),
    dict(ifsc='UTIB0000244', bank='Axis Bank', bank_te='యాక్సిస్ బ్యాంక్', branch='R S Road', area='Kurnool', address='40-581, S V Complex, R S Road, Kurnool', micr='518211002', sort_order=40, status='published'),
    dict(ifsc='UTIB0002874', bank='Axis Bank', bank_te='యాక్సిస్ బ్యాంక్', branch='Arora Nagar', area='Kurnool', address='Plot No. 23, Arora Nagar, Kurnool', micr='518211003', sort_order=50, status='published'),
    dict(ifsc='UTIB0005859', bank='Axis Bank', bank_te='యాక్సిస్ బ్యాంక్', branch='Venkata Ramana Colony', area='Kurnool', address='Survey No. 86, Road No. 4, Venkata Ramana Colony, Kurnool', micr='518211006', sort_order=60, status='published'),
    dict(ifsc='BDBL0002058', bank='Bandhan Bank', bank_te='బంధన్ బ్యాంక్', branch='Nandyal Road', area='Kurnool', address='Ground Floor, D.No. 87-454, N S Plaza, Srinagar Colony, Nandyal Road, Kurnool 518003', micr='518750002', sort_order=70, status='published'),
    dict(ifsc='BARB0KURNUL', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='R S Road', area='Kurnool', address='40/581-A, 581-A/1, S V Complex, R S Road, Kurnool', micr='518012002', sort_order=80, status='published'),
    dict(ifsc='BARB0DBKURN', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='N R Pet', area='Kurnool', address='N R Pet Main Road, Kurnool 518004', micr='518012005', sort_order=90, status='published'),
    dict(ifsc='BARB0VJKURN', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='Bellary Road', area='Kurnool', address='Bellary Road, Kurnool', sort_order=100, status='published'),
    dict(ifsc='BARB0VJMDNG', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='Madhava Nagar', area='Kurnool', address='Madhava Nagar, Nandyal Road, Kurnool 518002', micr='518012008', sort_order=110, status='published'),
    dict(ifsc='BKID0008645', bank='Bank of India', bank_te='బ్యాంక్ ఆఫ్ ఇండియా', branch='Bellary Road', area='Kurnool', address='Near New RTC Bus Stand, Bellary Road, Kurnool', micr='518013002', sort_order=120, status='published'),
    dict(ifsc='BKID0005730', bank='Bank of India', bank_te='బ్యాంక్ ఆఫ్ ఇండియా', branch='Kurnool Town', area='Kurnool', address='Plot No. 5, Gayatri Estates, Kurnool 518002', micr='518013003', sort_order=130, status='published'),
    dict(ifsc='MAHB0002021', bank='Bank of Maharashtra', bank_te='బ్యాంక్ ఆఫ్ మహారాష్ట్ర', branch='Venkata Ramana Colony', area='Kurnool', address='D.No. 45-203, A-55, Vishnu Sai Enclave, Venkata Ramana Colony Main Road, Kurnool', micr='518014002', sort_order=140, status='published'),
    dict(ifsc='CNRB0000661', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Park Road', area='Kurnool', address='Opp. Indira Park, Park Road, Kurnool 518001', micr='518015002', sort_order=150, status='published'),
    dict(ifsc='CNRB0004178', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Kallur', area='Kurnool', address='Nandyal Check Post, Kallur, Kurnool', micr='518015003', sort_order=160, status='published'),
    dict(ifsc='CNRB0013738', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Balaji Nagar', area='Kurnool', address='Road No. 1, Ramalingeshwar Nagar, Kurnool 518002', micr='518015011', sort_order=170, status='published'),
    dict(ifsc='CNRB0013370', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Bastian Road', area='Kurnool', address='52-172, Old Bus Stand Road, Fort, Kurnool 518001', micr='518015006', sort_order=180, status='published'),
    dict(ifsc='CNRB0013372', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Budhwarpet', area='Kurnool', address='1st Floor, Budhwarpet, Kurnool 518002', micr='518015007', sort_order=190, status='published'),
    dict(ifsc='CNRB0013737', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Housing Board Colony', area='Kurnool', address='Main Road, Housing Board Colony, Kurnool 518001', micr='518015012', sort_order=200, status='published'),
    dict(ifsc='CNRB0013395', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Rythu Bazar', area='Kurnool', address='Rythu Bazar, C Camp, Kurnool 518002', micr='518015009', sort_order=210, status='published'),
    dict(ifsc='CNRB0013394', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch="St Mary's High School", area='Kurnool', address="St Mary's High School, near Children's Park, Kurnool 518001", micr='518015008', sort_order=220, status='published'),
    dict(ifsc='CNRB0013733', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Mamidalapadu', area='Kurnool', address='Mamidalapadu, Kurnool 518004', micr='518015038', sort_order=230, status='published'),
    dict(ifsc='CNRB0013397', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Specialised SME Branch', area='Kurnool', address='Industrial Estate, Kallur, Kurnool', micr='518015010', sort_order=240, status='published'),
    dict(ifsc='CNRB0004491', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Stantanpuram', area='Kurnool', address='Plot No. 22, Main Road, Stantanpuram, Mamidalapadu, Kurnool', micr='518015004', sort_order=250, status='published'),
    dict(ifsc='CSBK0000653', bank='CSB Bank (Catholic Syrian Bank)', bank_te='సీఎస్\u200cబీ బ్యాంక్', branch='Venkata Ramana Colony', area='Kurnool', address='Upper Ground Floor, H.No. 45-203, A-62, Venkata Ramana Colony, Kurnool 518003', micr='518047002', sort_order=260, status='published'),
    dict(ifsc='CBIN0280843', bank='Central Bank of India', bank_te='సెంట్రల్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Bastin Road', area='Kurnool', address='52/187, Bastin Road, Kurnool 518001', micr='518016002', sort_order=270, status='published'),
    dict(ifsc='CBIN0283967', bank='Central Bank of India', bank_te='సెంట్రల్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Osmania College', area='Kurnool', address='Osmania College Campus, 11/9, Peta, Kurnool 518001', micr='518016003', sort_order=280, status='published'),
    dict(ifsc='CIUB0000141', bank='City Union Bank', bank_te='సిటీ యూనియన్ బ్యాంక్', branch='Bhagya Nagar', area='Kurnool', address='40-304, Bhagya Nagar, Mourya Inn, Kurnool 518004', micr='518054002', sort_order=290, status='published'),
    dict(ifsc='DCBL0000404', bank='DCB Bank', bank_te='డీసీబీ బ్యాంక్', branch='V R Colony', area='Kurnool', address='V R Colony Main Road, opp. HP Petrol Pump, Kurnool 518003', micr='518072002', sort_order=300, status='published'),
    dict(ifsc='DBSS0IN0394', bank='DBS Bank India', bank_te='డీబీఎస్ బ్యాంక్', branch='Bellary Road', area='Kurnool', address='D.No. 40/301-19, MCM Complex, Bellary Road, opp. Sri Rama Theatre, Kurnool 518004', micr='518641002', sort_order=310, status='published'),
    dict(ifsc='DLXB0000284', bank='Dhanlaxmi Bank', bank_te='ధనలక్ష్మి బ్యాంక్', branch='Vidya Nagar', area='Kurnool', address='D.No. 40/373, Ground Floor, Vidya Nagar, Kurnool 518001', sort_order=320, status='published'),
    dict(ifsc='FDRL0002298', bank='Federal Bank', bank_te='ఫెడరల్ బ్యాంక్', branch='Rajeshwari Nagar', area='Kurnool', address='Plot No. 14, Nagi Reddy Revenue Colony, Rajeshwari Nagar, Kurnool 518002', micr='518049002', sort_order=330, status='published'),
    dict(ifsc='HDFC0000742', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Bhagya Nagar', area='Kurnool', address='D.No. 40/304, Krishna Jyothsna Complex, Bhagya Nagar, Kurnool', micr='518240002', sort_order=340, status='published'),
    dict(ifsc='HDFC0006035', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Bellary Chowrastha', area='Kurnool', address='Ground Floor, Tula Estate, Bellary Road, Kurnool 518003', micr='518240012', sort_order=350, status='published'),
    dict(ifsc='HDFC0004159', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='C Camp Centre', area='Kurnool', address='D.No. 87-1139, Sai Durga Complex, Nagi Reddy Revenue Colony, Kurnool 518004', micr='518240003', sort_order=360, status='published'),
    dict(ifsc='HDFC0006667', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Coles College Road', area='Kurnool', address='Shops 37 and 38, Ground Floor, Skanda Shopping Mall, Coles College Road Lane, Kurnool 518001', micr='518240021', sort_order=370, status='published'),
    dict(ifsc='HDFC0008054', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Gayatri Estates', area='Kurnool', address='Ground Floor, Tagore Nagar, Kurnool 518002', micr='518240013', sort_order=380, status='published'),
    dict(ifsc='HDFC0006344', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Nehru Road', area='Kurnool', address='Ground Floor, H.No. 18-13, Nehru Road, Kurnool 518001', micr='518240006', sort_order=390, status='published'),
    dict(ifsc='HDFC0007492', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Nandikotkur Road', area='Kurnool', address='Plot No. 68, Chandra Sekhar Nagar, Nandikotkur Road, Kurnool 518002', micr='518240018', sort_order=400, status='published'),
    dict(ifsc='HDFC0005904', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='N R Pet', area='Kurnool', address='Ground Floor, Prakash Nagar Main Road, Kurnool 518001', micr='518240014', sort_order=410, status='published'),
    dict(ifsc='HDFC0007055', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Venkata Ramana Colony', area='Kurnool', address='Plot No. 34, Venkata Ramana Colony Main Road, Kurnool 518001', micr='518240007', sort_order=420, status='published'),
    dict(ifsc='ICIC0000279', bank='ICICI Bank', bank_te='ఐసీఐసీఐ బ్యాంక్', branch='Park Road', area='Kurnool', address='UCON Plaza, Navrang Theatre Complex, Park Road, Kurnool 518001', micr='518229002', sort_order=430, status='published'),
    dict(ifsc='ICIC0007567', bank='ICICI Bank', bank_te='ఐసీఐసీఐ బ్యాంక్', branch='C Camp', area='Kurnool', address='D.No. 54/487/A, Nandyal Road, near C Camp, Kurnool 518004', micr='518229009', sort_order=440, status='published'),
    dict(ifsc='ICIC0004653', bank='ICICI Bank', bank_te='ఐసీఐసీఐ బ్యాంక్', branch='Tilak Nagar', area='Kurnool', address='MLV Arcade, Tilak Nagar, Kurnool 518003', micr='518229011', sort_order=450, status='published'),
    dict(ifsc='IBKL0000214', bank='IDBI Bank', bank_te='ఐడీబీఐ బ్యాంక్', branch='Budhwarpet', area='Kurnool', address='Gowri Gopal Hospital Complex, 46-87, Budhwarpet, Kurnool 518002', micr='518259002', sort_order=460, status='published'),
    dict(ifsc='IDIB000K061', bank='Indian Bank', bank_te='ఇండియన్ బ్యాంక్', branch='Bhagya Nagar', area='Kurnool', address='K J Complex, Mourya Inn, Bhagya Nagar, Kurnool 518004', micr='518019002', sort_order=470, status='published'),
    dict(ifsc='IDIB000K335', bank='Indian Bank', bank_te='ఇండియన్ బ్యాంక్', branch='Bellary Chowrasta', area='Kurnool', address='Main Road, Rajeev Nagar, Bellary Chowrasta, Kurnool 518003', micr='518019005', sort_order=480, status='published'),
    dict(ifsc='IDIB000K299', bank='Indian Bank', bank_te='ఇండియన్ బ్యాంక్', branch='C Camp', area='Kurnool', address='Arora Nagar, Nandyal Road, C Camp, Kurnool 518002', micr='518019955', sort_order=490, status='published'),
    dict(ifsc='IDIB000P268', bank='Indian Bank', bank_te='ఇండియన్ బ్యాంక్', branch='Prakash Nagar', area='Kurnool', address='Sy.No. 16/3, Ward No. 44, opp. BSNL Office, Roja Line, Prakash Nagar, Kurnool 518004', micr='518019006', sort_order=500, status='published'),
    dict(ifsc='IOBA0000392', bank='Indian Overseas Bank', bank_te='ఇండియన్ ఓవర్సీస్ బ్యాంక్', branch='Park Road', area='Kurnool', address='Abdulla Khan Estate, Park Road, opp. Zilla Parishad Office, Kurnool', micr='518020002', sort_order=510, status='published'),
    dict(ifsc='IOBA0001497', bank='Indian Overseas Bank', bank_te='ఇండియన్ ఓవర్సీస్ బ్యాంక్', branch='B Camp', area='Kurnool', address="Bishop's House, B Camp, Nandyal Road, Kurnool", sort_order=520, status='published'),
    dict(ifsc='INDB0000063', bank='IndusInd Bank', bank_te='ఇండస్\u200cఇండ్ బ్యాంక్', branch='R S Road', area='Kurnool', address='40/581, S V Complex, R S Road, Kurnool 518004', micr='518234002', sort_order=530, status='published'),
    dict(ifsc='KARB0000428', bank='Karnataka Bank', bank_te='కర్ణాటక బ్యాంక్', branch='Park Road', area='Kurnool', address='1st Floor, M M M Complex, Park Road, Kurnool 518001', micr='518052002', sort_order=540, status='published'),
    dict(ifsc='KARB0000674', bank='Karnataka Bank', bank_te='కర్ణాటక బ్యాంక్', branch='Nandyal Road', area='Kurnool', address='No. 87-1339, Ground Floor, Engineers Colony, Nandyal Road, Kurnool 518002', micr='518052003', sort_order=550, status='published'),
    dict(ifsc='KVBL0001405', bank='Karur Vysya Bank', bank_te='కరూర్ వైశ్యా బ్యాంక్', branch='Gowli Street', area='Kurnool', address='42/116A, Gowli Street, near Control Room, Kurnool', micr='518053002', sort_order=560, status='published'),
    dict(ifsc='KVBL0001499', bank='Karur Vysya Bank', bank_te='కరూర్ వైశ్యా బ్యాంక్', branch='Venkata Ramana Colony', area='Kurnool', address='Plot No. 91, Prime Enclave, Ground Floor, Road No. 4, Venkata Ramana Colony, Kurnool', micr='518053003', sort_order=570, status='published'),
    dict(ifsc='KVBL0004941', bank='Karur Vysya Bank', bank_te='కరూర్ వైశ్యా బ్యాంక్', branch='Nandyal Check Post', area='Kurnool', address='Plot No. 202, Nagi Reddy Revenue Colony, near Nandyal Check Post, Nandyal Road, Kurnool 518002', sort_order=580, status='published'),
    dict(ifsc='KKBK0007849', bank='Kotak Mahindra Bank', bank_te='కోటక్ మహీంద్రా బ్యాంక్', branch='Navarang Theatre Complex', area='Kurnool', address='Shops 12 to 17, Ground Floor, UCON Plaza, Navarang Theatre Complex, Kurnool 518001', micr='518485003', sort_order=590, status='published'),
    dict(ifsc='KKBK0007804', bank='Kotak Mahindra Bank', bank_te='కోటక్ మహీంద్రా బ్యాంక్', branch='Mamidalapadu', area='Kurnool', address='3/157/2, Ground Floor, Laxmibai Complex, Santosh Nagar, NH 7, near Eenadu Office, Mamidalapadu, Kurnool 518003', micr='518485002', sort_order=600, status='published'),
    dict(ifsc='PUNB0099210', bank='Punjab National Bank', bank_te='పంజాబ్ నేషనల్ బ్యాంక్', branch='Bhagya Nagar', area='Kurnool', address='Near Mourya Inn, Bhagya Nagar, Kurnool 518004', sort_order=610, status='published'),
    dict(ifsc='PUNB0234600', bank='Punjab National Bank', bank_te='పంజాబ్ నేషనల్ బ్యాంక్', branch='Park Road', area='Kurnool', address='40/29-A, Bhupal Hotel Complex, Park Road, Kurnool', micr='518024002', sort_order=620, status='published'),
    dict(ifsc='SIBL0001042', bank='South Indian Bank', bank_te='సౌత్ ఇండియన్ బ్యాంక్', branch='Nandyal Check Post', area='Kurnool', address='Ground Floor, H.No. 87/1344-1, near Nandyal Check Post Junction, Kurnool 518002', micr='518059002', sort_order=630, status='published'),
    dict(ifsc='SBIN0000866', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Railway Station Road', area='Kurnool', address='Railway Station Road, Kurnool 518004', micr='518002002', sort_order=640, status='published'),
    dict(ifsc='SBIN0040699', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='King Market', area='Kurnool', address='Mayuri Heights, Ground Floor, King Market, Kurnool 518001', micr='518002015', sort_order=650, status='published'),
    dict(ifsc='SBIN0001836', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Kurnool Bazar', area='Kurnool', address='Minchin Bazar, Kurnool 518001', micr='518002003', sort_order=660, status='published'),
    dict(ifsc='SBIN0021819', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Balaji Nagar', area='Kurnool', micr='518002025', sort_order=670, status='published'),
    dict(ifsc='SBIN0021434', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Bellary Chowrasta', area='Kurnool', micr='518002022', sort_order=680, status='published'),
    dict(ifsc='SBIN0003185', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Budhwarpet', area='Kurnool', address='Opp. General Hospital, Kurnool 518001', micr='518002005', sort_order=690, status='published'),
    dict(ifsc='SBIN0061184', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Court Complex', area='Kurnool', address='D.No. 41-471, Sai Baba Sanjeeva Nagar, Kurnool 518001', micr='518002031', sort_order=700, status='published'),
    dict(ifsc='SBIN0064655', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='IIITDM Campus', area='Kurnool', address='IIITDM Campus, Jagannatha Gattu Hill, Kurnool 518008', micr='518002028', sort_order=710, status='published'),
    dict(ifsc='SBIN0015741', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Kallur Estate', area='Kurnool', address='Behind Mourya Inn, Bhagya Nagar, Kurnool 518002', micr='518002012', sort_order=720, status='published'),
    dict(ifsc='SBIN0020995', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Krishna Nagar', area='Kurnool', micr='518002019', sort_order=730, status='published'),
    dict(ifsc='SBIN0002756', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Market Yard', area='Kurnool', address='Opp. RTC Bus Stand, Kurnool 518003', micr='518002008', sort_order=740, status='published'),
    dict(ifsc='SBIN0020871', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='MSR Nagar', area='Kurnool', micr='518002017', sort_order=750, status='published'),
    dict(ifsc='SBIN0020977', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Municipal Complex', area='Kurnool', address='Municipal Complex, N R Peta, Kurnool', micr='518002018', sort_order=760, status='published'),
    dict(ifsc='SBIN0061590', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='N R Peta', area='Kurnool', address='D.No. 44-163, Ground Floor, Prakash Nagar, Kurnool 518004', micr='518002035', sort_order=770, status='published'),
    dict(ifsc='SBIN0021660', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Nandyal Road', area='Kurnool', micr='518002024', sort_order=780, status='published'),
    dict(ifsc='SBIN0007953', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Old Town', area='Kurnool', address='Poola Bazar, Bandimitta, Kurnool', micr='518002004', sort_order=790, status='published'),
    dict(ifsc='SBIN0021229', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Pasupula', area='Kurnool', micr='518002023', sort_order=800, status='published'),
    dict(ifsc='SBIN0018378', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='SME Branch', area='Kurnool', address='Bellary Chowrastha, opp. IV Town Police Station, Kurnool 518004', micr='518002014', sort_order=810, status='published'),
    dict(ifsc='SBIN0012719', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='S N Colony', area='Kurnool', address='87/454, N S Plaza, B Camp, Nandyal Road, Kurnool 518002', micr='518002011', sort_order=820, status='published'),
    dict(ifsc='SBIN0006197', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Stantanpuram', area='Kurnool', address='D.No. 45-24-15-12B, Balaji Nagar, Kurnool 518004', micr='518002010', sort_order=830, status='published'),
    dict(ifsc='SBIN0002801', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='TIF Campus', area='Kurnool', address='Near Tungabhadra Industries, Kurnool 518002', micr='518002007', sort_order=840, status='published'),
    dict(ifsc='SBIN0006305', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Treasury Branch', area='Kurnool', address="Collector's Complex, Kurnool 518002", micr='518002006', sort_order=850, status='published'),
    dict(ifsc='SBIN0021400', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Venkata Ramana Colony', area='Kurnool', micr='518002020', sort_order=860, status='published'),
    dict(ifsc='TMBL0000171', bank='Tamilnad Mercantile Bank', bank_te='తమిళనాడ్ మర్కంటైల్ బ్యాంక్', branch='Old Post Office Road', area='Kurnool', address='67/86, Old Post Office Road, Kurnool 518001', micr='518060002', sort_order=870, status='published'),
    dict(ifsc='UCBA0001955', bank='UCO Bank', bank_te='యూకో బ్యాంక్', branch='Park Road', area='Kurnool', address='D.No. 40-29, P-1, Park Road, Kurnool 518001', micr='518028002', sort_order=880, status='published'),
    dict(ifsc='UBIN0803201', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Kurnool Main', area='Kurnool', address='Near Pedda Market, Kurnool', sort_order=890, status='published'),
    dict(ifsc='UBIN0535460', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Park Road (40-30)', area='Kurnool', address='40-30, Park Road, Kurnool 518001', sort_order=900, status='published'),
    dict(ifsc='UBIN0902063', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Park Road (BRP Complex)', area='Kurnool', address='1st Floor, BRP Complex, Park Road, Kurnool 518001', sort_order=910, status='published'),
    dict(ifsc='UBIN0810959', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Park Road (SP Square)', area='Kurnool', address='D.No. 40/29, S P Square, Ground Floor, Park Road, Gandhi Nagar, Kurnool', sort_order=920, status='published'),
    dict(ifsc='UBIN0802930', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Ashok Nagar', area='Kurnool', address='H.No. 45/26/2B, Shopping Complex, Ashok Nagar, Kurnool', sort_order=930, status='published'),
    dict(ifsc='UBIN0800538', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Budhwarpet', area='Kurnool', address='D.No. 50/760-D-17, Main Road, Gayathri Estate, Budhwarpet, Kurnool', sort_order=940, status='published'),
    dict(ifsc='UBIN0815217', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='G P R Engineering College', area='Kurnool', address='G Pulla Reddy Engineering College Campus, Dinnedevarapadu, Kurnool', sort_order=950, status='published'),
    dict(ifsc='UBIN0822141', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Kallur', area='Kurnool', address='Upstairs, Industrial Estate Road, Kallur, Kurnool 518003', sort_order=960, status='published'),
    dict(ifsc='UBIN0814300', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Krishna Nagar', area='Kurnool', address='80/112, Abbas Nagar, Kurnool 518002', sort_order=970, status='published'),
    dict(ifsc='UBIN0813796', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Kurnool Medical College', area='Kurnool', address='Kurnool Medical College, Budhwarpet, Kurnool', sort_order=980, status='published'),
    dict(ifsc='UBIN0812439', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Nandyal Road', area='Kurnool', address='Madam Complex, 1st Floor, beside Sakuntala Kala Mandir, Kurnool', sort_order=990, status='published'),
    dict(ifsc='UBIN0593311', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Nandikotkur Road', area='Kurnool', address='Jayaram Nagar, Ward No. 87, Kurnool 518002', sort_order=1000, status='published'),
    dict(ifsc='UBIN0808849', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Narsingaraopet', area='Kurnool', address='Kurnool Municipal Co-op Office, Narasingaraopet, Kurnool', sort_order=1010, status='published'),
    dict(ifsc='UBIN0811076', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='New RTC Bus Stand', area='Kurnool', address='Krishna Complex, opp. AP Transco Sub Station, Kurnool', sort_order=1020, status='published'),
    dict(ifsc='UBIN0815250', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Venkata Ramana Colony', area='Kurnool', address='D.No. 45/142-A-27A, Venkata Ramana Colony, Kurnool', sort_order=1030, status='published'),
    dict(ifsc='UBIN0811254', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Vignan Mandir', area='Kurnool', address='B Camp, near Vignan Mandir, Kurnool', sort_order=1040, status='published'),
    dict(ifsc='YESB0001145', bank='Yes Bank', bank_te='యెస్ బ్యాంక్', branch='Budhwarpet', area='Kurnool', address='Part Ground Floor, Kamisetty Arcade, Woodlands Compound, Budhwarpet, Kurnool 518002', micr='518532002', sort_order=1050, status='published'),
    dict(ifsc='SBIN0020492', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Kurnool', area='Kurnool', micr='518002016', note="RBI's list has a scrambled address for this code, and does not say which part of Kurnool. Confirm at the branch.", sort_order=1060, status='draft'),
    dict(ifsc='INDB0002282', bank='IndusInd Bank', bank_te='ఇండస్\u200cఇండ్ బ్యాంక్', branch='Saraswathi Nagar', area='Kurnool', micr='518234004', note="RBI's list gives this Kurnool code an address in Coimbatore. Confirm at the branch before using it.", sort_order=1070, status='draft'),
    dict(ifsc='ESFB0004013', bank='Equitas Small Finance Bank', bank_te='ఈక్విటాస్ స్మాల్ ఫైనాన్స్ బ్యాంక్', branch='Kurnool', area='Kurnool', micr='518756002', note="RBI's list gives this Kurnool code a PIN code outside Kurnool. Confirm at the branch before using it.", sort_order=1080, status='draft'),
    dict(ifsc='UBIN0CG5687', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Kurnool Main', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1090, status='draft'),
    dict(ifsc='UBIN0CG5714', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Krishna Nagar', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1100, status='draft'),
    dict(ifsc='UBIN0CG5719', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Government General Hospital', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1110, status='draft'),
    dict(ifsc='UBIN0CG5720', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Poolabazar', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1120, status='draft'),
    dict(ifsc='UBIN0CG5721', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Sri Srija EM School', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1130, status='draft'),
    dict(ifsc='UBIN0CG5722', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Chennamma Circle, Kallur', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1140, status='draft'),
    dict(ifsc='UBIN0CG5725', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Revenue Colony', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1150, status='draft'),
    dict(ifsc='UBIN0CG5726', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='ZP Office Complex', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1160, status='draft'),
    dict(ifsc='UBIN0CG5735', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Baba Brindavan Nagar', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1170, status='draft'),
    dict(ifsc='UBIN0CG5736', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Kisan Nagar', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1180, status='draft'),
    dict(ifsc='UBIN0CG5738', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Old Bus Stand', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1190, status='draft'),
    dict(ifsc='UBIN0CG5739', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Balaji Nagar', area='Kurnool', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1200, status='draft'),
]
