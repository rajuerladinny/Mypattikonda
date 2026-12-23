"""Hyderabad: codes, offices, universities and bank branches, each from an official source.

Offices, the General Post Office and the universities: the district's own website (hyderabad.telangana.gov.in, English
and Telugu versions), read on 23 Dec 2026. Every phone number starts hidden (a draft in the Numbers tab): someone must
call it first. Left out: officers' names and mobile numbers, MeeSeva operators' names and mobiles, and the website's
list of police stations, which is older than the change of the police limits in December 2025.

Banks (data/banks/hyderabad.json): branches from RBI's list of bank branch IFSC codes (via github.com/razorpay/ifsc,
2 Dec 2026) whose address has a Hyderabad PIN code (500001 to 500098). Codes are copied exactly. RBI's addresses are
often run together, so only the area names that can be recognised in them are shown, with the PIN code. Left out: back
offices, corporate and loan branches, branches that are in other cities, all phones, and co-operative banks listed under
another bank's code.
"""

import json
from pathlib import Path

from .town_data import RBI

SITE = "https://hyderabad.telangana.gov.in"
_BANKS = Path(__file__).resolve().parents[2] / "data" / "banks" / "hyderabad.json"

FACTS = [
    {"key": "pin", "label_en": "Main PIN codes", "label_te": "ముఖ్య పిన్ కోడ్‌లు",
     "value": "500001, 500003, 500008, 500029, 500032, 500033, 500034, 500038, 500062, 500070, 500072, 500081",
     "source": RBI + ": the most used PIN codes among branch addresses in Hyderabad"},
    {"key": "std", "label_en": "Phone (STD) code", "label_te": "ఫోన్ (STD) కోడ్", "value": "040",
     "source": "District website: STD and PIN codes (hyderabad.telangana.gov.in/std-pin-codes)"},
    {"key": "district", "label_en": "District", "label_te": "జిల్లా", "value": "Hyderabad", "value_te": "హైదరాబాద్",
     "source": "District website (hyderabad.telangana.gov.in/about-district)"},
    {"key": "state", "label_en": "State", "label_te": "రాష్ట్రం", "value": "Telangana", "value_te": "తెలంగాణ",
     "source": "District website (hyderabad.telangana.gov.in)"},
]


def _place(slug, category, name_en, name_te, address, page):
    return dict(slug=slug, category=category, name_en=name_en, name_te=name_te, address=address, locality="Hyderabad",
                source=f"Hyderabad district website: {SITE}{page}, read on 23 Dec 2026")


_CONTACT, _CITY, _POWER = "/contact-us/", "/public-utility-category/municipality/", "/public-utility-category/electricity/"
_POST, _UNI = "/public-utility-category/postal/", "/public-utility-category/colleges-universities/"

PLACES = [
    _place("hyderabad-collectorate", "government-offices", "Collector's Office, Hyderabad", "కలెక్టర్ కార్యాలయం, హైదరాబాద్",
           "6-2-10, Lakdikapul, Hyderabad 500004", _CONTACT),
    _place("ghmc-head-office", "government-offices", "Greater Hyderabad Municipal Corporation (GHMC), head office",
           "గ్రేటర్ హైదరాబాద్ మున్సిపల్ కార్పొరేషన్ (GHMC), ప్రధాన కార్యాలయం", "CC Complex, Tank Bund Road, Lower Tank Bund, Hyderabad 500063", _CITY),
    _place("hyderabad-electricity-office", "government-offices", "Telangana Southern Power Distribution Company, head office",
           "తెలంగాణ దక్షిణ విద్యుత్ పంపిణీ సంస్థ, ప్రధాన కార్యాలయం", "6-1-50, Mint Compound, Hyderabad 500063", _POWER),
    _place("hyderabad-general-post-office", "post-offices", "General Post Office (GPO), Abids", "జనరల్ పోస్ట్ ఆఫీస్ (జీపీఓ), అబిడ్స్",
           "Abids Road, Troop Bazar, Koti, Hyderabad 500001", _POST),
    _place("osmania-university", "colleges", "Osmania University", "ఉస్మానియా విశ్వవిద్యాలయం", "Hyderabad 500007", _UNI),
    _place("university-of-hyderabad", "colleges", "University of Hyderabad", "హైదరాబాద్ విశ్వవిద్యాలయం",
           "Prof. C.R. Rao Road, Central University post office, Hyderabad 500046", _UNI),
]


def _number(label_en, label_te, number, source):
    return {"label_en": label_en, "label_te": label_te, "number": number,
            "note_en": f"Draft: call to confirm before publishing. Source: {source}"}


_OWN = "hyderabad.telangana.gov.in"
NUMBERS = [
    _number("Collector's Office, Hyderabad", "కలెక్టర్ కార్యాలయం, హైదరాబాద్", "040-23202813", _OWN + "/helpline/"),
    _number("GHMC helpline", "జీహెచ్‌ఎంసీ సహాయవాణి", "040-21111111", _OWN + _CITY),
    _number("GHMC head office", "జీహెచ్‌ఎంసీ ప్రధాన కార్యాలయం", "040-23225397", _OWN + _CITY),
    _number("Osmania University", "ఉస్మానియా విశ్వవిద్యాలయం", "040-27098951", _OWN + _UNI),
    _number("University of Hyderabad", "హైదరాబాద్ విశ్వవిద్యాలయం", "040-23132102", _OWN + _UNI),
]


BANKS = json.loads(_BANKS.read_text(encoding="utf-8"))["branches"]
