"""Anantapur, Guntakal and Gooty: codes, offices and bank branches, each from an official source.

Offices, police stations and the hospital: the district's own website (ananthapuramu.ap.gov.in), read on 23 Dec 2026.
Only those with an address there are published as places: nine in Anantapur, one in Guntakal, none in Gooty. Every
phone number starts hidden (a draft in the Numbers tab): someone must call it first. Officers' names and mobile
numbers are left out, because officers are transferred.

Banks: branches in each town from RBI's list of bank branch IFSC codes (via github.com/razorpay/ifsc, 2 Dec 2026).
Codes are copied exactly; addresses only tidied for reading, without house numbers RBI's list runs together. Where the
list has no usable address, none is shown. Hidden until checked: codes RBI lists under another bank's name (APGB and
co-operative town banks) and codes whose branch is unclear. Left out: back offices, village branches, all phones.
"""

from types import SimpleNamespace

from .town_data import RBI

SITE = "ananthapuramu.ap.gov.in"
_MUNICIPAL = "/public-utility-category/municipality/"
_HOSPITALS = "/public-utility-category/hospitals/"
_POLICE = "/public-utility-category/police-stations/"
_WHO = "/about-district/whos-who/"


def _facts(town, pins, std, std_source):
    return [
        {"key": "pin", "label_en": "PIN codes", "label_te": "పిన్ కోడ్‌లు", "value": pins, "source": f"{RBI}: branch addresses in {town}"},
        {"key": "std", "label_en": "Phone (STD) code", "label_te": "ఫోన్ (STD) కోడ్", "value": std, "source": std_source},
        {"key": "district", "label_en": "District", "label_te": "జిల్లా", "value": "Anantapur", "value_te": "అనంతపురం", "source": RBI},
        {"key": "state", "label_en": "State", "label_te": "రాష్ట్రం", "value": "Andhra Pradesh", "value_te": "ఆంధ్రప్రదేశ్", "source": RBI},
    ]


def _place(slug, category, name_en, name_te, address, page, town="Anantapur"):
    return dict(slug=slug, category=category, name_en=name_en, name_te=name_te, address=address, locality=town,
                source=f"Anantapur district website: https://{SITE}{page}, read on 23 Dec 2026")


def _number(label_en, label_te, number, page):
    return {"label_en": label_en, "label_te": label_te, "number": number,
            "note_en": f"Draft: call to confirm before publishing. Source: {SITE}{page}"}


ANANTAPUR_PLACES = [
    _place("anantapur-collectorate", "government-offices", "Collector's Office, Anantapur", "కలెక్టర్ కార్యాలయం, అనంతపురం",
           "Collectorate compound, Anantapur 515001", "/contact-us/"),
    _place("anantapur-municipal-corporation", "government-offices", "Anantapur Municipal Corporation", "అనంతపురం నగరపాలక సంస్థ",
           "Near Sapthagiri Circle, Anantapur 515001", _MUNICIPAL),
    _place("anantapur-government-general-hospital", "hospitals", "Government General Hospital, Anantapur", "ప్రభుత్వ సర్వజన ఆసుపత్రి, అనంతపురం",
           "Government General Hospital Road, Anantapur", _HOSPITALS),
    _place("anantapur-sp-office", "police", "District Police Office (SP), Anantapur", "జిల్లా పోలీస్ కార్యాలయం (ఎస్పీ), అనంతపురం",
           "SP office, Anantapur 515001", _WHO),
    _place("anantapur-1-town-police-station", "police", "I Town Police Station, Anantapur", "వన్ టౌన్ పోలీస్ స్టేషన్, అనంతపురం",
           "Opposite Kanyakaparameswari Temple, Old Town, Anantapur 515001", _POLICE),
    _place("anantapur-2-town-police-station", "police", "II Town Police Station, Anantapur", "టూ టౌన్ పోలీస్ స్టేషన్, అనంతపురం",
           "Opposite District Magistrate Court, Anantapur 515001", _POLICE),
    _place("anantapur-3-town-police-station", "police", "III Town Police Station, Anantapur", "త్రీ టౌన్ పోలీస్ స్టేషన్, అనంతపురం",
           "HLC Colony, Anantapur 515001", _POLICE),
    _place("anantapur-4-town-police-station", "police", "IV Town Police Station, Anantapur", "ఫోర్ టౌన్ పోలీస్ స్టేషన్, అనంతపురం",
           "Gandhi Bazar, Old Town, Anantapur 515001", _POLICE),
    _place("anantapur-rural-police-station", "police", "Anantapur Rural Police Station", "అనంతపురం రూరల్ పోలీస్ స్టేషన్",
           "Near MRO office, Clock Tower, Anantapur 515001", _POLICE),
]

ANANTAPUR_NUMBERS = [
    _number("Collector's Office, Anantapur", "కలెక్టర్ కార్యాలయం, అనంతపురం", "08554-275706", _WHO),
    _number("Collectorate control room", "కలెక్టరేట్ కంట్రోల్ రూమ్", "08554-220009", "/helpline/"),
    _number("Revenue Divisional Office (RDO), Anantapur", "రెవెన్యూ డివిజనల్ కార్యాలయం (ఆర్డీఓ), అనంతపురం", "08554-241168", "/contact-district-officers/"),
    _number("Anantapur Municipal Corporation", "అనంతపురం నగరపాలక సంస్థ", "08554-230234", _MUNICIPAL),
    _number("District Registrar, Anantapur", "జిల్లా రిజిస్ట్రార్ కార్యాలయం, అనంతపురం", "08554-278204", "/directory/"),
    _number("Government General Hospital, Anantapur", "ప్రభుత్వ సర్వజన ఆసుపత్రి, అనంతపురం", "08554-275043", _HOSPITALS),
    _number("District Police Office (SP), Anantapur", "జిల్లా పోలీస్ కార్యాలయం (ఎస్పీ), అనంతపురం", "08554-274802", _WHO),
    _number("I Town Police Station, Anantapur", "వన్ టౌన్ పోలీస్ స్టేషన్, అనంతపురం", "9440796804", _POLICE),
    _number("II Town Police Station, Anantapur", "టూ టౌన్ పోలీస్ స్టేషన్, అనంతపురం", "9440796806", _POLICE),
    _number("III Town Police Station, Anantapur", "త్రీ టౌన్ పోలీస్ స్టేషన్, అనంతపురం", "9490618679", _POLICE),
    _number("IV Town Police Station, Anantapur", "ఫోర్ టౌన్ పోలీస్ స్టేషన్, అనంతపురం", "9490188426", _POLICE),
    _number("Anantapur Rural Police Station", "అనంతపురం రూరల్ పోలీస్ స్టేషన్", "9440796811", _POLICE),
]

GUNTAKAL_PLACES = [
    _place("guntakal-municipal-office", "government-offices", "Guntakal Municipality Office", "గుంతకల్లు పురపాలక సంఘ కార్యాలయం",
           "11C, Tilak Nagar, Guntakal 515801", _MUNICIPAL, "Guntakal"),
]
GUNTAKAL_NUMBERS = [_number("Guntakal Municipality", "గుంతకల్లు పురపాలక సంఘం", "08552-226726", _MUNICIPAL)]
GOOTY_NUMBERS = [_number("Gooty Municipality", "గుత్తి పురపాలక సంఘం", "9100986899", _MUNICIPAL)]

ANANTAPUR_BANKS = [
    dict(ifsc='AUBL0004335', bank='AU Small Finance Bank', bank_te='ఏయూ స్మాల్ ఫైనాన్స్ బ్యాంక్', branch='Tilak Road', area='Anantapur', address='18-180, 181, Tilak Road, Uma Nagar, Anantapur', micr='515765002', sort_order=10, status='published'),
    dict(ifsc='APBL0012002', bank='Andhra Pradesh State Co-operative Bank', bank_te='ఆంధ్రప్రదేశ్ రాష్ట్ర సహకార బ్యాంక్', branch='New Town', area='Anantapur', address='1st Road, New Town, Anantapur', sort_order=20, status='published'),
    dict(ifsc='APBL0012020', bank='Andhra Pradesh State Co-operative Bank', bank_te='ఆంధ్రప్రదేశ్ రాష్ట్ర సహకార బ్యాంక్', branch='Old Town', area='Anantapur', address='Gooty Road, Old Town, Anantapur', sort_order=30, status='published'),
    dict(ifsc='APBL0012025', bank='Andhra Pradesh State Co-operative Bank', bank_te='ఆంధ్రప్రదేశ్ రాష్ట్ర సహకార బ్యాంక్', branch='Rudrampeta Circle', area='Anantapur', address='Near flyover, NH-7, Rudrampeta Circle, Anantapur', sort_order=40, status='published'),
    dict(ifsc='UTIB0000332', bank='Axis Bank', bank_te='యాక్సిస్ బ్యాంక్', branch='Subhash Road', area='Anantapur', address='Nithin Complex, Saptagiri Circle, Subhash Road, Anantapur', micr='515211002', sort_order=50, status='published'),
    dict(ifsc='UTIB0003381', bank='Axis Bank', bank_te='యాక్సిస్ బ్యాంక్', branch='Bellary Road', area='Anantapur', address='4-1-919, Bellary Road, Anantapur 515004', micr='515211003', sort_order=60, status='published'),
    dict(ifsc='UTIB0005695', bank='Axis Bank', bank_te='యాక్సిస్ బ్యాంక్', branch='Ramnagar', area='Anantapur', address='Sreshta Signature, 80 Feet Road, Srinagar Colony, Anantapur', micr='515211007', sort_order=70, status='published'),
    dict(ifsc='BDBL0002243', bank='Bandhan Bank', bank_te='బంధన్ బ్యాంక్', branch='Anantapur', area='Anantapur', address='15-563, Ground Floor, Pallavi Towers, Anantapur 515001', micr='515750002', sort_order=80, status='published'),
    dict(ifsc='BARB0DBANAN', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='Sai Nagar', area='Anantapur', address='Next to More Market, Sai Nagar Main Road, Anantapur 515001', micr='515012003', sort_order=90, status='published'),
    dict(ifsc='BARB0VJANPU', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='Kamala Nagar', area='Anantapur', address='15-127, beside DEO Office, Kamala Nagar, Subhash Road, Anantapur 515001', micr='515012005', sort_order=100, status='published'),
    dict(ifsc='BARB0ANAPOL', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='Subhash Road', area='Anantapur', address='14/42, Subhash Road, Anantapur', micr='515012002', sort_order=110, status='published'),
    dict(ifsc='BARB0VJRUPE', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='Rudrampeta Circle', area='Anantapur', address='Rudrampeta Circle, Anantapur 515004', micr='515012006', sort_order=120, status='published'),
    dict(ifsc='BKID0008689', bank='Bank of India', bank_te='బ్యాంక్ ఆఫ్ ఇండియా', branch='Subhash Road', area='Anantapur', address='Ground Floor, Balaji Towers, Subhash Road, Anantapur', micr='515013002', sort_order=130, status='published'),
    dict(ifsc='MAHB0002007', bank='Bank of Maharashtra', bank_te='బ్యాంక్ ఆఫ్ మహారాష్ట్ర', branch='Sai Nagar', area='Anantapur', address='12-3-347, Sai Nagar Main Road, Jesus Nagar, Anantapur', micr='515014002', sort_order=140, status='published'),
    dict(ifsc='CNRB0000659', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Subhash Road', area='Anantapur', address='11/176, Subhash Road, near Old Town Bridge, Anantapur 515001', micr='515015002', sort_order=150, status='published'),
    dict(ifsc='CNRB0013120', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Main Branch II', area='Anantapur', address='Station Road, Anantapur 515004', micr='515015008', sort_order=160, status='published'),
    dict(ifsc='CNRB0013235', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Housing Board Colony', area='Anantapur', address='28-5-162, MIG 46, Housing Board Colony, Anantapur 515001', micr='515015010', sort_order=170, status='published'),
    dict(ifsc='CNRB0002994', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='New Town', area='Anantapur', address='Neelima Theatre Complex, New Town, Anantapur 515004', micr='515015004', sort_order=180, status='published'),
    dict(ifsc='CNRB0013164', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Old Town', area='Anantapur', address='1st Floor, Pioneer Plaza, Gandhi Bazaar, Old Town, Anantapur 515005', micr='515015009', sort_order=190, status='published'),
    dict(ifsc='CNRB0006192', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Ramnagar', area='Anantapur', address='6-3-219, Kamma Sangham, Ramnagar Extension, Anantapur 515001', micr='515015558', sort_order=200, status='published'),
    dict(ifsc='CNRB0008550', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Sringeri Shankar Mutt (extension counter)', area='Anantapur', address='Sarada Nagar, Anantapur 515002', micr='515015003', sort_order=210, status='published'),
    dict(ifsc='CNRB0013167', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Specialised SME Branch', area='Anantapur', address='6/322, Azad Nagar, opp. Chandana Steels, Kalyandurg Road, Anantapur', micr='515015011', sort_order=220, status='published'),
    dict(ifsc='CNRB0013233', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Venugopal Nagar', area='Anantapur', address='19-4-11, Araveti Complex, Gooty Road, Venugopal Nagar, Anantapur 515001', micr='515015012', sort_order=230, status='published'),
    dict(ifsc='CSBK0000532', bank='CSB Bank (Catholic Syrian Bank)', bank_te='సీఎస్\u200cబీ బ్యాంక్', branch='Ramachandra Nagar', area='Anantapur', address='1st Floor, 13-2-304, 305, Ramachandra Nagar, Anantapur 515001', micr='515047002', sort_order=240, status='published'),
    dict(ifsc='CBIN0283539', bank='Central Bank of India', bank_te='సెంట్రల్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Subhash Road', area='Anantapur', address='11-168, Meda Ramaiah Mansion, Subhash Road, Anantapur 515001', micr='515016002', sort_order=250, status='published'),
    dict(ifsc='CIUB0000179', bank='City Union Bank', bank_te='సిటీ యూనియన్ బ్యాంక్', branch='Anantapur', area='Anantapur', address='1st Floor, 18/161 A, Anantapur', micr='515054002', sort_order=260, status='published'),
    dict(ifsc='DCBL0000403', bank='DCB Bank', bank_te='డీసీబీ బ్యాంక్', branch='Old Town', area='Anantapur', address='Guruprasad Building, Ground Floor, 18-251, R F Road, Old Town, Anantapur 515001', micr='515072002', sort_order=270, status='published'),
    dict(ifsc='DBSS0IN0118', bank='DBS Bank India', bank_te='డీబీఎస్ బ్యాంక్', branch='Kamala Nagar', area='Anantapur', address='15/695, Kamala Nagar, Anantapur 515001', micr='515641002', sort_order=280, status='published'),
    dict(ifsc='ESFB0004030', bank='Equitas Small Finance Bank', bank_te='ఈక్విటాస్ స్మాల్ ఫైనాన్స్ బ్యాంక్', branch='Kalyandurg Road', area='Anantapur', address='6/816 & 817, Azad Nagar, Kalyandurg Road, Anantapur 515004', micr='515756002', sort_order=290, status='published'),
    dict(ifsc='FDRL0002341', bank='Federal Bank', bank_te='ఫెడరల్ బ్యాంక్', branch='Uma Nagar', area='Anantapur', address='Ganesham Enclave, Ground Floor, Uma Nagar, Old Town, Anantapur 515001', micr='515049002', sort_order=300, status='published'),
    dict(ifsc='HDFC0000705', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Subhash Road', area='Anantapur', address='11-165, M S Mansion, Subhash Road, beside Meda Petrol Bunk, Anantapur 515001', micr='515240002', sort_order=310, status='published'),
    dict(ifsc='HDFC0004519', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Bellary Road', area='Anantapur', address='6-375, Jojode Ganga Plaza, Azad Nagar, Anantapur 515004', micr='515240010', sort_order=320, status='published'),
    dict(ifsc='HDFC0008412', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Gooty Road', area='Anantapur', address='19-1-556-1, Vinayaka Nagar, Gooty Road, Old Town, Anantapur 515001', micr='515240011', sort_order=330, status='published'),
    dict(ifsc='HDFC0008366', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Housing Board Colony', area='Anantapur', address='28-5-157, MIG 42, 80 Feet Road, Housing Board Colony, Anantapur 515001', micr='515240009', sort_order=340, status='published'),
    dict(ifsc='HDFC0006719', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Kalyandurg Road', area='Anantapur', address='Plot No. 125, Kalyandurg Road, Papampeta, Narayanapuram, Anantapur 515001', micr='515240017', sort_order=350, status='published'),
    dict(ifsc='HDFC0004246', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Ram Nagar', area='Anantapur', address='Plot No. 7, Maruthi Nagar, Anantapur 515001', micr='515240003', sort_order=360, status='published'),
    dict(ifsc='HDFC0006888', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Vidyuth Nagar', area='Anantapur', address='Plot 1, 1st Floor, Vidyuth Nagar, Anantapur 515002', micr='515240018', sort_order=370, status='published'),
    dict(ifsc='ICIC0000439', bank='ICICI Bank', bank_te='ఐసీఐసీఐ బ్యాంక్', branch='Uma Nagar', area='Anantapur', address='Ganesham Enclave, Uma Nagar, Old Town, Anantapur 515001', micr='515229002', sort_order=380, status='published'),
    dict(ifsc='ICIC0004604', bank='ICICI Bank', bank_te='ఐసీఐసీఐ బ్యాంక్', branch='Bellary Road', area='Anantapur', address='4-1-902-1, Jojode Complex, Bellary Road, Anantapur 515004', micr='515229005', sort_order=390, status='published'),
    dict(ifsc='ICIC0003551', bank='ICICI Bank', bank_te='ఐసీఐసీఐ బ్యాంక్', branch='Ram Nagar', area='Anantapur', address='GMR Plaza, opp. Narasimha Honda, Ram Nagar, Anantapur 515001', micr='515229003', sort_order=400, status='published'),
    dict(ifsc='ICIC0005756', bank='ICICI Bank', bank_te='ఐసీఐసీఐ బ్యాంక్', branch='Vidyuth Nagar', area='Anantapur', address='Plot No. 58, Vidyuth Nagar, HB Colony, Anantapur 515001', micr='515229603', sort_order=410, status='published'),
    dict(ifsc='IBKL0000208', bank='IDBI Bank', bank_te='ఐడీబీఐ బ్యాంక్', branch='Railway Feeder Road', area='Anantapur', address='1st Floor, 14-309, Sreeram Enclave, Railway Feeder Road, Anantapur', micr='515259002', sort_order=420, status='published'),
    dict(ifsc='IDFB0081321', bank='IDFC FIRST Bank', bank_te='ఐడీఎఫ్\u200cసీ ఫస్ట్ బ్యాంక్', branch='Srinagar Colony', area='Anantapur', address='6-5-462-2, Srinagar Colony, Anantapur 515001', micr='515751005', sort_order=430, status='published'),
    dict(ifsc='IDIB000A022', bank='Indian Bank', bank_te='ఇండియన్ బ్యాంక్', branch='Railway Feeder Road', area='Anantapur', address='Railway Feeder Road, Anantapur 515001', micr='515019002', sort_order=440, status='published'),
    dict(ifsc='IDIB000K343', bank='Indian Bank', bank_te='ఇండియన్ బ్యాంక్', branch='Kalyandurg Road', area='Anantapur', address='Kalyandurg Road, Vidya Nagar, Anantapur 515004', micr='515019004', sort_order=450, status='published'),
    dict(ifsc='IDIB000A630', bank='Indian Bank', bank_te='ఇండియన్ బ్యాంక్', branch='Shirdi Nagar', area='Anantapur', address='Plot No. 150/1, Chandra Arcade, Shirdi Nagar, Anantapur 515001', micr='515019005', sort_order=460, status='published'),
    dict(ifsc='IOBA0001281', bank='Indian Overseas Bank', bank_te='ఇండియన్ ఓవర్సీస్ బ్యాంక్', branch='Vidyuth Nagar', area='Anantapur', address='Plot No. 36, Vidyuth Nagar Main Road, Anantapur 515001', sort_order=470, status='published'),
    dict(ifsc='IOBA0003947', bank='Indian Overseas Bank', bank_te='ఇండియన్ ఓవర్సీస్ బ్యాంక్', branch='Narayanapuram', area='Anantapur', address='28-59, Asiya Complex, Vidyaranya Nagar, Papampeta, Kalyandurg Road, Anantapur 515004', sort_order=480, status='published'),
    dict(ifsc='INDB0000075', bank='IndusInd Bank', bank_te='ఇండస్\u200cఇండ్ బ్యాంక్', branch='Subhash Road', area='Anantapur', address='10/373, Nama Towers, Subhash Road, Anantapur 515001', micr='515234002', sort_order=490, status='published'),
    dict(ifsc='KARB0000025', bank='Karnataka Bank', bank_te='కర్ణాటక బ్యాంక్', branch='Railway Feeder Road', area='Anantapur', address='13-3-304, 1st Floor, Thakai Towers, Railway Feeder Road, Anantapur 515001', micr='515052002', sort_order=500, status='published'),
    dict(ifsc='KARB0000890', bank='Karnataka Bank', bank_te='కర్ణాటక బ్యాంక్', branch='Kalyandurg Road', area='Anantapur', address='6-193, Ground Floor, Kalyandurg Road, Housing Board Colony, Anantapur 515001', micr='515052005', sort_order=510, status='published'),
    dict(ifsc='KVBL0001434', bank='Karur Vysya Bank', bank_te='కరూర్ వైశ్యా బ్యాంక్', branch='Subhash Road', area='Anantapur', address='11-181, Subhash Road, Anantapur', micr='515053002', sort_order=520, status='published'),
    dict(ifsc='KVBL0004936', bank='Karur Vysya Bank', bank_te='కరూర్ వైశ్యా బ్యాంక్', branch='Kalyandurg Road', area='Anantapur', address='Kalyandurg Main Road, Anantapur 515004', sort_order=530, status='published'),
    dict(ifsc='KKBK0007813', bank='Kotak Mahindra Bank', bank_te='కోటక్ మహీంద్రా బ్యాంక్', branch='Sai Nagar', area='Anantapur', address='12/678, Shamsh Plaza, Sai Nagar 2nd Cross, opp. Bank of Baroda, Anantapur 515001', micr='515485002', sort_order=540, status='published'),
    dict(ifsc='KKBK0007814', bank='Kotak Mahindra Bank', bank_te='కోటక్ మహీంద్రా బ్యాంక్', branch='Ramachandra Nagar', area='Anantapur', address='13-336A, Ground Floor, Ramachandra Nagar, Anantapur 515001', micr='515485003', sort_order=550, status='published'),
    dict(ifsc='PUNB0608900', bank='Punjab National Bank', bank_te='పంజాబ్ నేషనల్ బ్యాంక్', branch='Raju Road', area='Anantapur', address='15/604, Raju Road, Anantapur', micr='515024002', sort_order=560, status='published'),
    dict(ifsc='PUNB0156610', bank='Punjab National Bank', bank_te='పంజాబ్ నేషనల్ బ్యాంక్', branch='Sai Nagar', area='Anantapur', address='12-2-990, Plot No. 66, Main Road, Sai Nagar, Anantapur 515002', sort_order=570, status='published'),
    dict(ifsc='SBIN0000806', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Main Branch', area='Anantapur', address='Sai Nagar, Anantapur 515001', micr='515002002', sort_order=580, status='published'),
    dict(ifsc='SBIN0003200', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Agricultural Development Branch', area='Anantapur', address='Subhash Road, Anantapur 515002', micr='515002003', sort_order=590, status='published'),
    dict(ifsc='SBIN0015613', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Anantapur Town', area='Anantapur', address='1st Floor, Sri Venkateswara Complex, Kalyandurg Bypass Road, Anantapur 515001', micr='515002010', sort_order=600, status='published'),
    dict(ifsc='SBIN0001925', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Gandhi Bazaar', area='Anantapur', address='Gandhi Bazaar, Anantapur 515005', micr='515002004', sort_order=610, status='published'),
    dict(ifsc='SBIN0021644', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Kalyandurg Road', area='Anantapur', micr='515002020', sort_order=620, status='published'),
    dict(ifsc='SBIN0016493', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='NRI Branch', area='Anantapur', address='17/1/169, Ground Floor, M S Devi Complex, Meda Estate, Gooty Road, Anantapur 515001', micr='515002013', sort_order=630, status='published'),
    dict(ifsc='SBIN0016825', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='S K University', area='Anantapur', address='Director of Admissions Building, S K University Campus, Anantapur 515003', micr='515002011', sort_order=640, status='published'),
    dict(ifsc='SBIN0019170', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='SBI InTouch', area='Anantapur', address='Surya Nagar, Anantapur 515001', micr='515002012', sort_order=650, status='published'),
    dict(ifsc='SBIN0061577', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='SME Branch', area='Anantapur', address='1st Floor, above SBI Treasury Branch, Sangamesh Circle, Anantapur 515001', micr='515002025', sort_order=660, status='published'),
    dict(ifsc='SBIN0010659', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Sri Sathya Sai Institute of Higher Learning', area='Anantapur', micr='515002006', sort_order=670, status='published'),
    dict(ifsc='SBIN0021438', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Subhash Road', area='Anantapur', address='13-6, Sri Vishnu Priya Complex, Subhash Road, near Tower Clock, Anantapur', micr='515002018', sort_order=680, status='published'),
    dict(ifsc='SBIN0018858', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Tapovanam', area='Anantapur', address='Beside Deccan Chronicle Office, Tapovanam, Anantapur 515001', micr='515002014', sort_order=690, status='published'),
    dict(ifsc='SBIN0012831', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Treasury Branch', area='Anantapur', address='JNTU OTRI Campus, beside Collectorate, Anantapur 515001', micr='515002007', sort_order=700, status='published'),
    dict(ifsc='SBIN0021643', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Vidyuth Nagar', area='Anantapur', address='Vidyuth Nagar, Anantapur', micr='515002019', sort_order=710, status='published'),
    dict(ifsc='TMBL0000588', bank='Tamilnad Mercantile Bank', bank_te='తమిళనాడ్ మర్కంటైల్ బ్యాంక్', branch='Kamala Nagar', area='Anantapur', address='14-445, Ground Floor, S K Arcade, Kamala Nagar, Anantapur 515001', micr='515060003', sort_order=720, status='published'),
    dict(ifsc='UCBA0001750', bank='UCO Bank', bank_te='యూకో బ్యాంక్', branch='Raju Road', area='Anantapur', address='Raju Road, Kamala Nagar, Anantapur 515001', micr='515028002', sort_order=730, status='published'),
    dict(ifsc='UBIN0828025', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='A Narayanapuram', area='Anantapur', address='3-323, Tapovanam Circle, A Narayanapuram Road, Anantapur 515001', sort_order=740, status='published'),
    dict(ifsc='UBIN0814776', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Ashok Nagar', area='Anantapur', address='12-2-810, 8th Cross, Sai Nagar, Ashok Nagar, Anantapur', sort_order=750, status='published'),
    dict(ifsc='UBIN0814296', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Collectorate', area='Anantapur', sort_order=760, status='published'),
    dict(ifsc='UBIN0814288', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='District Court Complex', area='Anantapur', address='District Court Complex, Anantapur', sort_order=770, status='published'),
    dict(ifsc='UBIN0812854', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Georgepeta', area='Anantapur', address='1-384, near Neelima Theatre, Georgepeta, Anantapur', sort_order=780, status='published'),
    dict(ifsc='UBIN0822540', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='JNTUA Campus', area='Anantapur', address='JNTU Administrative Building, JNTUA Campus, Anantapur', sort_order=790, status='published'),
    dict(ifsc='UBIN0803855', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='New Town', area='Anantapur', address='Court Road, New Town, Anantapur', sort_order=800, status='published'),
    dict(ifsc='UBIN0825417', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Papampeta', area='Anantapur', address='Kalyandurg Road, Papampeta, Anantapur 515004', sort_order=810, status='published'),
    dict(ifsc='UBIN0802174', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Ramnagar', area='Anantapur', address='Main Road, near Registrar Office, Ramnagar, Anantapur', sort_order=820, status='published'),
    dict(ifsc='UBIN0804100', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='S K University', area='Anantapur', address='S V Puram, Anantapur', sort_order=830, status='published'),
    dict(ifsc='UBIN0815225', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='S K University Administrative Building (extension counter)', area='Anantapur', address='Admin Building, S K University, Anantapur 515003', sort_order=840, status='published'),
    dict(ifsc='UBIN0901865', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Subhash Road', area='Anantapur', address='Subhash Road, Anantapur 515001', sort_order=850, status='published'),
    dict(ifsc='YESB0001333', bank='Yes Bank', bank_te='యెస్ బ్యాంక్', branch='Ramnagar', area='Anantapur', address='6-3-266-19, Ground Floor, Ramnagar, Anantapur 515001', sort_order=860, status='published'),
    dict(ifsc='PUNB0210920', bank='Punjab National Bank', bank_te='పంజాబ్ నేషనల్ బ్యాంక్', branch='Anantapur', area='Anantapur', note="RBI's list gives this code no address, and files it under Hyderabad. Confirm at the branch before using it.", sort_order=870, status='draft'),
    dict(ifsc='SBIN0020575', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Anantapur', area='Anantapur', micr='515002016', note="RBI's list has a scrambled address for this code, and does not say which part of Anantapur. Confirm at the branch.", sort_order=880, status='draft'),
    dict(ifsc='UBIN0800139', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Anantapur', area='Anantapur', note="RBI's list has a scrambled address for this code, and does not say which part of Anantapur. Confirm at the branch.", sort_order=890, status='draft'),
    dict(ifsc='UTIB0STACTB', bank='The Anantapur Co-operative Town Bank', bank_te='ది అనంతపురం కో-ఆపరేటివ్ టౌన్ బ్యాంక్', branch='Subhash Road', area='Anantapur', note="RBI lists this co-operative bank's code under Axis Bank. Check the IFSC in your passbook before using it.", sort_order=900, status='draft'),
    dict(ifsc='SVCB0053005', bank='The Gooty Co-operative Town Bank', bank_te='ది గుత్తి కో-ఆపరేటివ్ టౌన్ బ్యాంక్', branch='Vidyuth Nagar Circle', area='Anantapur', note="RBI lists this bank's codes under other banks (SVC Co-operative Bank and IDBI). Check the IFSC in your passbook before using it.", sort_order=910, status='draft'),
    dict(ifsc='UBIN0CG5501', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Anantapur Main', area='Anantapur', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=920, status='draft'),
    dict(ifsc='UBIN0CG5536', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Ambedkar Road', area='Anantapur', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=930, status='draft'),
    dict(ifsc='UBIN0CG5537', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='PTC', area='Anantapur', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=940, status='draft'),
    dict(ifsc='UBIN0CG5542', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Maruthi Nagar', area='Anantapur', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=950, status='draft'),
    dict(ifsc='UBIN0CG5543', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Nirmala Convent', area='Anantapur', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=960, status='draft'),
    dict(ifsc='UBIN0CG5544', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Sai Junior College', area='Anantapur', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=970, status='draft'),
    dict(ifsc='UBIN0CG5545', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Medical College', area='Anantapur', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=980, status='draft'),
    dict(ifsc='UBIN0CG5548', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Venugopal Nagar', area='Anantapur', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=990, status='draft'),
    dict(ifsc='UBIN0CG5556', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Kalyandurg Road', area='Anantapur', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1000, status='draft'),
    dict(ifsc='UBIN0CG5557', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Vidyuth Nagar', area='Anantapur', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=1010, status='draft'),
]

GUNTAKAL_BANKS = [
    dict(ifsc='AUBL0004336', bank='AU Small Finance Bank', bank_te='ఏయూ స్మాల్ ఫైనాన్స్ బ్యాంక్', branch='Hanumesh Nagar', area='Guntakal', address='20-91, 1st Floor, Hanumesh Nagar, Guntakal 515801', micr='515765003', sort_order=10, status='published'),
    dict(ifsc='APBL0012006', bank='Andhra Pradesh State Co-operative Bank', bank_te='ఆంధ్రప్రదేశ్ రాష్ట్ర సహకార బ్యాంక్', branch='Andhra Bank Street', area='Guntakal', address='Andhra Bank Street, Guntakal', sort_order=20, status='published'),
    dict(ifsc='UTIB0001980', bank='Axis Bank', bank_te='యాక్సిస్ బ్యాంక్', branch='Mahendra Street', area='Guntakal', address='16/285, Mahendra Street, near Geetha Talkies, Guntakal 515801', micr='515211302', sort_order=30, status='published'),
    dict(ifsc='BARB0DBGKAL', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='DMM Gate Road', area='Guntakal', address='DMM Gate Road, Guntakal 515801', micr='515012004', sort_order=40, status='published'),
    dict(ifsc='BARB0GUNTAK', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='Station Road', area='Guntakal', address='Station Road, Guntakal 515802', micr='515012302', sort_order=50, status='published'),
    dict(ifsc='BARB0VJGUKA', bank='Bank of Baroda', bank_te='బ్యాంక్ ఆఫ్ బరోడా', branch='Main Road', area='Guntakal', address='16-109 B, Main Road, Guntakal', micr='515012009', sort_order=60, status='published'),
    dict(ifsc='CNRB0000778', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Gandhi Chowk', area='Guntakal', address='13/28C, Gandhi Chowk, Guntakal 515801', micr='515015302', sort_order=70, status='published'),
    dict(ifsc='CNRB0013124', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Guntakal II', area='Guntakal', address='16/106, 1st Floor, Main Road, opp. Old Bus Stand, Guntakal 515801', micr='515015016', sort_order=80, status='published'),
    dict(ifsc='CBIN0285197', bank='Central Bank of India', bank_te='సెంట్రల్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Municipal Market', area='Guntakal', address='Near Municipal Market, Guntakal', micr='515016003', sort_order=90, status='published'),
    dict(ifsc='CIUB0000589', bank='City Union Bank', bank_te='సిటీ యూనియన్ బ్యాంక్', branch='Kasapuram Road', area='Guntakal', address='14-13, Kasapuram Road, Guntakal', micr='515054003', sort_order=100, status='published'),
    dict(ifsc='ESFB0004051', bank='Equitas Small Finance Bank', bank_te='ఈక్విటాస్ స్మాల్ ఫైనాన్స్ బ్యాంక్', branch='New Bus Stand', area='Guntakal', address='18/1009, 1st Floor, New Bus Stand, Guntakal 515801', sort_order=110, status='published'),
    dict(ifsc='HDFC0005451', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='DMM Gate Road', area='Guntakal', address='146 B, 9-246, DMM Gate Road, Guntakal 515801', micr='515240007', sort_order=120, status='published'),
    dict(ifsc='ICIC0000671', bank='ICICI Bank', bank_te='ఐసీఐసీఐ బ్యాంక్', branch='SLV Theatre', area='Guntakal', address='Someshwara Complex, opp. SLV Theatre, Guntakal 515801', micr='515229302', sort_order=130, status='published'),
    dict(ifsc='IBKL0001091', bank='IDBI Bank', bank_te='ఐడీబీఐ బ్యాంక్', branch='Railway Station Road', area='Guntakal', address='10-43, beside Suresh Medicals, Railway Station Road, Guntakal 515801', micr='515259302', sort_order=140, status='published'),
    dict(ifsc='IDIB000G122', bank='Indian Bank', bank_te='ఇండియన్ బ్యాంక్', branch='Janda Katta Street', area='Guntakal', address='Janda Katta Street, opp. Regale Talkies, Guntakal 515801', micr='515019302', sort_order=150, status='published'),
    dict(ifsc='IOBA0003683', bank='Indian Overseas Bank', bank_te='ఇండియన్ ఓవర్సీస్ బ్యాంక్', branch='SLV Theatre Road', area='Guntakal', address='16-108, Ayyappa Complex, SLV Theatre Road, Guntakal 515801', sort_order=160, status='published'),
    dict(ifsc='KVBL0004848', bank='Karur Vysya Bank', bank_te='కరూర్ వైశ్యా బ్యాంక్', branch='Main Road', area='Guntakal', address='Main Road, opp. Bharath Petrol Bunk, near RTC Bus Stand, Guntakal', micr='515053302', sort_order=170, status='published'),
    dict(ifsc='SBIN0000957', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Railway Station Road', area='Guntakal', address='Railway Station Road, Guntakal 515801', micr='515002302', sort_order=180, status='published'),
    dict(ifsc='SBIN0013021', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Bazar Branch', area='Guntakal', address='SLV Theatre Road, opp. SLV Theatre, Guntakal 515801', micr='515002304', sort_order=190, status='published'),
    dict(ifsc='SBIN0010387', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch="DRM's Office", area='Guntakal', address="DRM's Office, South Central Railway, Guntakal 515801", micr='515002303', sort_order=200, status='published'),
    dict(ifsc='SBIN0020870', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Main Bazar', area='Guntakal', address='Main Bazar, opp. Sri Kanyakaparameswari Temple, Guntakal', micr='515002305', sort_order=210, status='published'),
    dict(ifsc='UBIN0577324', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Main Road', area='Guntakal', address='18-32, Main Road, Guntakal 515801', sort_order=220, status='published'),
    dict(ifsc='UBIN0801496', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Bank Street', area='Guntakal', address='8/11B, Bank Street, Guntakal', sort_order=230, status='published'),
    dict(ifsc='UBIN0930903', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Anjuman Street', area='Guntakal', address='10-209, Anjuman Street, Thimmanacherla Post Office Road, Guntakal 515801', sort_order=240, status='published'),
    dict(ifsc='SVCB0053006', bank='The Gooty Co-operative Town Bank', bank_te='ది గుత్తి కో-ఆపరేటివ్ టౌన్ బ్యాంక్', branch='Railway Feeder Road', area='Guntakal', note="RBI lists this bank's codes under other banks (SVC Co-operative Bank and IDBI). Check the IFSC in your passbook before using it.", sort_order=250, status='draft'),
    dict(ifsc='UBIN0CG5512', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Guntakal', area='Guntakal', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=260, status='draft'),
    dict(ifsc='UBIN0CG5555', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Hanumesh Nagar', area='Guntakal', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=270, status='draft'),
]

GOOTY_BANKS = [
    dict(ifsc='APBL0012004', bank='Andhra Pradesh State Co-operative Bank', bank_te='ఆంధ్రప్రదేశ్ రాష్ట్ర సహకార బ్యాంక్', branch='Main Road', area='Gooty', address='7-740, upstairs, opp. APSRTC Bus Stand, Main Road, Gooty', sort_order=10, status='published'),
    dict(ifsc='CNRB0006611', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Gooty', area='Gooty', address='7/988, near Royal Talkies, Gooty 515401', micr='515015522', sort_order=20, status='published'),
    dict(ifsc='CNRB0013126', bank='Canara Bank', bank_te='కెనరా బ్యాంక్', branch='Gooty II', area='Gooty', address='Anantapur Road, near Old Bus Stand, Gooty 515401', micr='515015045', sort_order=30, status='published'),
    dict(ifsc='HDFC0006292', bank='HDFC Bank', bank_te='హెచ్\u200cడీఎఫ్\u200cసీ బ్యాంక్', branch='Tadipatri Road', area='Gooty', address='7-992, Saibaba Talkies Area, Tadipatri Road, Gooty 515401', micr='515240005', sort_order=40, status='published'),
    dict(ifsc='IOBA0004205', bank='Indian Overseas Bank', bank_te='ఇండియన్ ఓవర్సీస్ బ్యాంక్', branch='Tadipatri Road', area='Gooty', address='1st Floor, 7-1581A, Tadipatri Road, Gooty 515401', sort_order=50, status='published'),
    dict(ifsc='SBIN0000976', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Gooty', area='Gooty', micr='515002522', sort_order=60, status='published'),
    dict(ifsc='SBIN0015391', bank='State Bank of India', bank_te='స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Pattikonda Road', area='Gooty', address='5/348, Pattikonda Road, Gooty 515401', micr='515002096', sort_order=70, status='published'),
    dict(ifsc='UBIN0801704', bank='Union Bank of India', bank_te='యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా', branch='Station Road', area='Gooty', address='Station Road, Gooty', sort_order=80, status='published'),
    dict(ifsc='IBKL0208GCT', bank='The Gooty Co-operative Town Bank', bank_te='ది గుత్తి కో-ఆపరేటివ్ టౌన్ బ్యాంక్', branch='Gooty (code under IDBI)', area='Gooty', note="RBI lists this bank's codes under other banks (SVC Co-operative Bank and IDBI). Check the IFSC in your passbook before using it.", sort_order=90, status='draft'),
    dict(ifsc='SVCB0053002', bank='The Gooty Co-operative Town Bank', bank_te='ది గుత్తి కో-ఆపరేటివ్ టౌన్ బ్యాంక్', branch='Main Road', area='Gooty', note="RBI lists this bank's codes under other banks (SVC Co-operative Bank and IDBI). Check the IFSC in your passbook before using it.", sort_order=100, status='draft'),
    dict(ifsc='SVCB0053003', bank='The Gooty Co-operative Town Bank', bank_te='ది గుత్తి కో-ఆపరేటివ్ టౌన్ బ్యాంక్', branch='Railway Station Road', area='Gooty', note="RBI lists this bank's codes under other banks (SVC Co-operative Bank and IDBI). Check the IFSC in your passbook before using it.", sort_order=110, status='draft'),
    dict(ifsc='UBIN0CG5539', bank='Andhra Pragathi Grameena Bank (APGB)', bank_te='ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్', branch='Gooty', area='Gooty', note='RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it.', sort_order=120, status='draft'),
]

TOWNS = {
    "gooty": SimpleNamespace(
        FACTS=_facts("Gooty", "515401, 515402", "08552", f"{RBI}: branch phone numbers in Gooty"),
        PLACES=[], NUMBERS=GOOTY_NUMBERS, BANKS=GOOTY_BANKS),
    "guntakal": SimpleNamespace(
        FACTS=_facts("Guntakal", "515801, 515802", "08552", f"Anantapur district website: the municipality's phone number ({SITE})"),
        PLACES=GUNTAKAL_PLACES, NUMBERS=GUNTAKAL_NUMBERS, BANKS=GUNTAKAL_BANKS),
    "anantapur": SimpleNamespace(
        FACTS=_facts("Anantapur", "515001, 515002, 515003, 515004, 515005", "08554", f"Anantapur district website: office phone numbers ({SITE})"),
        PLACES=ANANTAPUR_PLACES, NUMBERS=ANANTAPUR_NUMBERS, BANKS=ANANTAPUR_BANKS),
}
