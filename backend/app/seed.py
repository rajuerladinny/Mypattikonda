"""Seed data.

    python -m app.seed                      # categories, demo shop, starter drafts
    python -m app.seed --admin EMAIL NAME   # also create an editor (prompts for password)
    python -m app.seed --dev-sample         # LOCAL DEVELOPMENT ONLY: publish placeholder
                                            # photos and fictional sample listings

Starter landmarks are imported as *drafts* with no contact details: an editor must
check each against a local source, then verify and publish it in the admin.
"""

from __future__ import annotations

import argparse
import getpass
import io
from datetime import timedelta

from PIL import Image, ImageDraw, ImageFont
from sqlalchemy import null, select
from sqlalchemy.orm import Session

from . import services as svc
from .auth import hash_password
from .db import SessionLocal
from .learn_content import ARTICLES, FEEDS
from .hours import parse_spec
from .visit_content import DESTINATIONS, FORTS, TIMINGS, TIMINGS_CHECKED, TOWN_TEMPLE_SOURCE, TOWN_TEMPLES, TRIPS
from .models import AdminUser, TripPlan, Article, BusRoute, Category, EssentialNumber, Event, HistoryEntry, Job, MarketPrice, NewsFeed, NewsItem, Notice, Photo, Place, Screening, Slide
from .storage import get_storage, process_upload

CATEGORIES = [
    ("mobile-shops", "shops", "Mobile shops", "మొబైల్ షాపులు", 10),
    ("clothing", "shops", "Clothing shops", "బట్టల దుకాణాలు", 20),
    ("jewellers", "shops", "Jewellers", "బంగారు దుకాణాలు", 25),
    ("other-retailers", "shops", "Other retailers", "ఇతర దుకాణాలు", 30),
    ("schools", "education", "Schools", "పాఠశాలలు", 10),
    ("colleges", "education", "Colleges", "కళాశాలలు", 20),
    ("cinemas", "movies", "Cinemas", "సినిమా థియేటర్లు", 10),
    ("landmarks", "landmarks", "Markets and landmarks", "మార్కెట్లు, ప్రదేశాలు", 10),
    ("hospitals", "services", "Hospitals and clinics", "ఆసుపత్రులు, క్లినిక్‌లు", 10),
    ("pharmacies", "services", "Pharmacies", "మందుల షాపులు", 20),
    ("police", "services", "Police", "పోలీస్", 30),
    ("government-offices", "services", "Government offices", "ప్రభుత్వ కార్యాలయాలు", 40),
    ("banks-atms", "services", "Banks and ATMs", "బ్యాంకులు, ATMలు", 50),
    ("seeds-fertilisers", "shops", "Seeds, fertilisers and pesticides", "విత్తనాలు, ఎరువులు, పురుగుమందులు", 40),
    ("agri-services", "services", "Agriculture offices and soil testing", "వ్యవసాయ కార్యాలయాలు, భూసార పరీక్ష", 60),
    ("veterinary", "services", "Veterinary hospitals", "పశు వైద్యశాలలు", 70),
    ("temples", "visit", "Temples and pilgrimage", "దేవాలయాలు, పుణ్యక్షేత్రాలు", 10),
    ("sightseeing", "visit", "Museums, parks and sightseeing", "మ్యూజియాలు, పార్కులు, పర్యాటక ప్రదేశాలు", 30),
    ("forts-heritage", "visit", "Forts and heritage", "కోటలు, వారసత్వ ప్రదేశాలు", 20),
    ("pattikonda-temples", "landmarks", "Temples in Pattikonda", "పత్తికొండలోని దేవాలయాలు", 5),
    ("kirana", "shops", "Kirana and general stores", "కిరాణా, జనరల్ స్టోర్లు", 15),
    ("restaurants", "shops", "Restaurants and tiffin centres", "హోటళ్లు, టిఫిన్ సెంటర్లు, రెస్టారెంట్లు", 50),
    ("hotels-lodges", "shops", "Hotels and lodges (stay)", "లాడ్జీలు, బస హోటళ్లు", 60),
    ("function-halls", "shops", "Function halls", "ఫంక్షన్ హాళ్లు, కళ్యాణ మండపాలు", 70),
    # wedding services (the Weddings page)
    ("caterers", "services", "Caterers", "క్యాటరర్లు, వంట వారు", 80),
    ("tent-houses", "services", "Tent houses and decorators", "టెంట్ హౌస్‌లు, డెకరేటర్లు", 81),
    ("photographers", "services", "Photographers and videographers", "ఫోటోగ్రాఫర్లు, వీడియోగ్రాఫర్లు", 82),
    ("purohits", "services", "Purohits and pandits", "పురోహితులు, పండితులు", 83),
    ("band-dj", "services", "Band, nadaswaram and DJ", "బ్యాండ్, సన్నాయి, DJ", 84),
    ("beauty-mehendi", "services", "Bridal makeup and mehendi", "పెళ్లి మేకప్, మెహందీ", 85),
    # town directory (the Directory page)
    ("post-offices", "services", "Post offices", "పోస్టాఫీసులు", 25),
    ("sachivalayam", "services", "Village and ward secretariats (Sachivalayam)", "గ్రామ, వార్డు సచివాలయాలు", 35),
    ("meeseva-aadhaar", "services", "MeeSeva and Aadhaar centres", "మీసేవ, ఆధార్ కేంద్రాలు", 36),
    ("ration-shops", "services", "Ration shops (fair price shops)", "రేషన్ షాపులు", 45),
    ("gas-agencies", "services", "Cooking gas agencies", "గ్యాస్ ఏజెన్సీలు", 55),
    ("petrol-bunks", "services", "Petrol bunks", "పెట్రోల్ బంకులు", 56),
    # neighbourhood directory (city areas such as the Kodigehalli pilot; see app/pilot.py)
    ("apartments", "landmarks", "Apartments and gated communities", "అపార్ట్‌మెంట్లు, గేటెడ్ కమ్యూనిటీలు", 15),
    ("pg-stays", "shops", "Paying guest (PG) stays", "పేయింగ్ గెస్ట్ (PG) వసతి", 62),
    ("fruit-veg-flowers", "shops", "Vegetables, fruits and flowers", "కూరగాయలు, పండ్లు, పూలు", 16),
    ("home-hardware", "shops", "Hardware, paint and home goods", "హార్డ్‌వేర్, పెయింట్, ఇంటి సామాన్లు", 34),
    ("repairs-services", "services", "Tailors, laundry and repairs", "దర్జీ, లాండ్రీ, రిపేర్లు", 87),
    ("footwear", "shops", "Footwear", "చెప్పుల దుకాణాలు", 22),
    ("stationery-gifts", "shops", "Stationery and gift shops", "స్టేషనరీ, గిఫ్ట్ షాపులు", 32),
    ("cafes-juice", "shops", "Cafés, tea and juice shops", "కాఫీ, టీ, జ్యూస్ షాపులు", 52),
    ("bakeries", "shops", "Bakeries and sweet shops", "బేకరీలు, స్వీట్ షాపులు", 53),
    ("tuition-preschools", "education", "Preschools and tuition centres", "ప్రీస్కూళ్లు, ట్యూషన్ సెంటర్లు", 30),
    ("malls-entertainment", "movies", "Malls and gaming centres", "మాల్స్, గేమింగ్ సెంటర్లు", 20),
    ("places-of-worship", "landmarks", "Temples, churches and mosques", "దేవాలయాలు, చర్చిలు, మసీదులు", 20),
    ("transport-stops", "landmarks", "Bus stops, Metro and auto stands", "బస్ స్టాప్‌లు, మెట్రో, ఆటో స్టాండ్‌లు", 30),
    ("parks", "landmarks", "Parks and playgrounds", "పార్కులు, ఆట స్థలాలు", 40),
    ("diagnostic-labs", "services", "Diagnostic laboratories", "డయాగ్నస్టిక్ ల్యాబ్‌లు", 22),
    ("insurance", "services", "Insurance offices", "బీమా కార్యాలయాలు", 52),
    ("pet-care", "services", "Pet shops and grooming", "పెట్ షాపులు, గ్రూమింగ్", 72),
    ("salons", "services", "Salons, barbers and spas", "సెలూన్లు, బార్బర్ షాపులు, స్పాలు", 86),
    ("auto-repair", "services", "Bike and car mechanics, tyre repair", "బైక్, కార్ మెకానిక్‌లు, టైర్ రిపేర్", 87),
    ("gyms-yoga", "services", "Gyms, yoga and sports academies", "జిమ్‌లు, యోగా, క్రీడా అకాడమీలు", 88),
]

# Well-known national and state numbers. Local numbers (hospital, police station) are added by editors.
NUMBERS = [
    ("Emergency (police, fire, ambulance)", "అత్యవసర సేవలు (పోలీస్, అగ్నిమాపక, అంబులెన్స్)", "112",
     "Single national emergency number.", "దేశవ్యాప్త ఏకైక అత్యవసర నంబర్.", "national", True, 10),
    ("Ambulance", "అంబులెన్స్", "108", None, None, "state", True, 20),
    ("Police", "పోలీస్", "100", None, None, "national", True, 30),
    ("Fire", "అగ్నిమాపక", "101", None, None, "national", True, 40),
    ("Women helpline", "మహిళా హెల్ప్‌లైన్", "181", None, None, "national", False, 50),
    ("Child helpline", "బాలల హెల్ప్‌లైన్", "1098", None, None, "national", False, 60),
    ("Cyber crime and online fraud", "సైబర్ క్రైమ్, ఆన్‌లైన్ మోసం", "1930",
     "Report online payment fraud quickly. Also cybercrime.gov.in.", "ఆన్‌లైన్ చెల్లింపు మోసం వెంటనే తెలియజేయండి. cybercrime.gov.in కూడా.",
     "national", False, 70),
    ("Electricity complaints", "విద్యుత్ ఫిర్యాదులు", "1912",
     "Power cuts and faults, for the state power distribution company.", "కరెంటు కోత, లోపాల కోసం.", "state", False, 80),
]

DEMO_SHOP = dict(
    slug="demo",
    category="clothing",
    name_en="Malli Sarees and Dress Materials",
    name_te="మల్లి చీరలు & డ్రెస్ మెటీరియల్స్",
    summary="A fictional example of a paid shop page. Every detail here is sample content.",
    description=(
        "This demo shows what a shop owner receives: a shareable page with their storefront, "
        "product photos, opening hours, nearby landmark and contact buttons. A mobile shop uses the "
        "same layout with handset brands, accessories and repairs."
    ),
    landmark="Sample landmark — near the main bus stand",
    locality="Sample locality",
    address="Sample address, Pattikonda (fictional)",
    hours=[],
    opening_hours=[{"days": [0, 1, 2, 3, 4, 5], "opens": "09:30", "closes": "20:30"},
                   {"days": [6], "opens": "10:00", "closes": "14:00"}],
    offerings=[
        {"title": "Cotton sarees", "description": "Everyday handloom and printed cotton.",
         "items": ["Handloom cotton", "Printed cotton", "Mangalagiri-style borders"]},
        {"title": "Festive sarees", "description": "Silk and silk-blend sarees for weddings and festivals.",
         "items": ["Silk", "Silk blends", "Bridal selections"]},
        {"title": "Dress materials", "description": "Unstitched sets and fabric by the metre.",
         "items": ["Cotton sets", "Churidar materials", "Dupattas"]},
    ],
    source="Fictional demo created by the Pattikonda website team",
    is_fictional=True,
)

# One clearly fictional demo page per kind of listing, to show owners what their page looks like.
_DEMO_NOTE = "Fictional demo created by the Pattikonda website team"
_EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
DEMO_LISTINGS = [
    dict(slug="demo-mobile-shop", category="mobile-shops", name_en="Demo Mobiles and Accessories", name_te="డెమో మొబైల్స్ & యాక్సెసరీస్",
         summary="A fictional example of a mobile shop page. Every detail here is sample content.",
         description="This demo shows what a mobile shop's page can hold: phone brands, accessories, repairs and "
                     "recharge services, with opening hours and Pay by UPI. Customers can WhatsApp to check if a model is in stock.",
         landmark="Sample landmark — near the sample bus stand", locality="Sample locality",
         address="Sample address, Pattikonda (fictional)",
         opening_hours=[{"days": [0, 1, 2, 3, 4, 5], "opens": "09:30", "closes": "21:00"},
                        {"days": [6], "opens": "10:00", "closes": "14:00"}],
         offerings=[
             {"title": "Phones", "description": "New smartphones and basic phones.",
              "items": ["Samsung", "Redmi", "Vivo", "Oppo", "Realme", "Basic keypad phones"]},
             {"title": "Accessories", "description": "Sample range.",
              "items": ["Chargers and cables", "Earphones", "Back covers", "Tempered glass", "Power banks"]},
             {"title": "Repairs and services", "description": "Same-day for most repairs.",
              "items": ["Screen and battery replacement", "Charging port repair", "Mobile recharge and DTH", "SIM cards"]},
         ], source=_DEMO_NOTE, is_fictional=True),
    dict(slug="demo-kirana", category="kirana", name_en="Demo Kirana and General Store", name_te="డెమో కిరాణా & జనరల్ స్టోర్",
         summary="A fictional example of a kirana store page. Every detail here is sample content.",
         description="This demo shows what a kirana store's page can hold: what it stocks, home delivery, "
                     "opening hours and Pay by UPI. Customers can WhatsApp their list and pick it up later.",
         landmark="Sample landmark — in the sample main market", locality="Sample locality",
         address="Sample address, Pattikonda (fictional)",
         opening_hours=[{"days": _EVERY_DAY, "opens": "06:30", "closes": "22:00"}],
         offerings=[
             {"title": "Groceries", "description": "Daily needs, loose and packed.",
              "items": ["Rice and dals", "Atta, rava and sugar", "Cooking oil", "Spices and masalas", "Tea and coffee powder"]},
             {"title": "Household", "description": "Sample range.",
              "items": ["Soaps and detergents", "Toothpaste and shampoo", "Agarbatti and pooja items", "Biscuits and snacks"]},
             {"title": "Services", "description": "Ask at the counter.",
              "items": ["Home delivery within the town", "Order on WhatsApp", "Pay by UPI"]},
         ], source=_DEMO_NOTE, is_fictional=True),
    dict(slug="demo-school", category="schools", name_en="Demo Public School", name_te="డెమో పబ్లిక్ స్కూల్",
         summary="A fictional example of a school page. Every detail here is sample content.",
         description="This demo shows what a school's page can hold: classes and medium of instruction, facilities, "
                     "admission months, timings and a map. Parents can call or WhatsApp the office straight from the page.",
         landmark="Sample landmark — behind the sample bus stand", locality="Sample locality",
         address="Sample address, Pattikonda (fictional)",
         opening_hours=[{"days": [0, 1, 2, 3, 4, 5], "opens": "09:00", "closes": "16:30"}],
         offerings=[
             {"title": "Classes", "description": "Nursery to Class 10, English and Telugu medium.",
              "items": ["Nursery, LKG, UKG", "Classes 1–5", "Classes 6–10 (SSC board)"]},
             {"title": "Facilities", "description": "What the school offers beyond the classroom.",
              "items": ["Library", "Computer lab", "Playground", "School bus to nearby villages", "Drinking water (RO)"]},
             {"title": "Admissions", "description": "Admissions open every year from April to June.",
              "items": ["Birth certificate", "Transfer certificate (from Class 2)", "Aadhaar", "2 passport photos"]},
         ], source=_DEMO_NOTE, is_fictional=True),
    dict(slug="demo-college", category="colleges", name_en="Demo Junior and Degree College", name_te="డెమో జూనియర్ & డిగ్రీ కళాశాల",
         summary="A fictional example of a college page. Every detail here is sample content.",
         description="This demo shows what a college's page can hold: intermediate groups, degree courses, facilities, "
                     "fees and admission dates, and directions. Students can share it on WhatsApp in one tap.",
         landmark="Sample landmark — on the sample main road", locality="Sample locality",
         address="Sample address, Pattikonda (fictional)",
         opening_hours=[{"days": [0, 1, 2, 3, 4, 5], "opens": "09:30", "closes": "16:00"}],
         offerings=[
             {"title": "Intermediate (11th and 12th)", "description": "Board of Intermediate Education groups.",
              "items": ["MPC", "BiPC", "CEC", "MEC"]},
             {"title": "Degree courses", "description": "Three-year degree programmes.",
              "items": ["B.Sc. (MPCs, BZC)", "B.Com. (Computers)", "B.A. (HEP)"]},
             {"title": "Facilities", "description": "Sample facilities.",
              "items": ["Science labs", "Library and reading room", "Hostel for girls", "Scholarship help desk"]},
         ], source=_DEMO_NOTE, is_fictional=True),
    dict(slug="demo-restaurant", category="restaurants", name_en="Demo Tiffin Centre and Meals", name_te="డెమో టిఫిన్ సెంటర్ & భోజనం",
         summary="A fictional example of a restaurant page. Every detail here is sample content.",
         description="This demo shows what a hotel or tiffin centre's page can hold: the menu, today's special, "
                     "opening hours and a Pay by UPI button. Customers can call to order or get directions.",
         landmark="Sample landmark — opposite the sample market", locality="Sample locality",
         address="Sample address, Pattikonda (fictional)",
         opening_hours=[{"days": _EVERY_DAY, "opens": "06:00", "closes": "22:00"}],
         offerings=[
             {"title": "Morning tiffins", "description": "Served from 6 am to 11 am.",
              "items": ["Idli", "Dosa and masala dosa", "Upma", "Pesarattu", "Puri"]},
             {"title": "Meals", "description": "Andhra meals from 12 to 3 pm.",
              "items": ["Full meals", "Curd rice", "Biryani (Sundays)"]},
             {"title": "Evening snacks", "description": "From 4 pm.",
              "items": ["Mirchi bajji", "Punugulu", "Tea and coffee"]},
         ], source=_DEMO_NOTE, is_fictional=True),
    dict(slug="demo-lodge", category="hotels-lodges", name_en="Demo Residency (lodge)", name_te="డెమో రెసిడెన్సీ (లాడ్జి)",
         summary="A fictional example of a hotel or lodge page. Every detail here is sample content.",
         description="This demo shows what a lodge's page can hold: room types, check-in time, facilities and "
                     "the way from the bus station. Travellers can call to book or pay by UPI.",
         landmark="Sample landmark — 5 minutes from the sample bus station", locality="Sample locality",
         address="Sample address, Pattikonda (fictional)",
         hours=[{"label": "Reception", "value": "Open 24 hours"}],
         opening_hours=[{"days": _EVERY_DAY, "opens": "00:00", "closes": "23:59"}],
         offerings=[
             {"title": "Rooms", "description": "Check-in 12 noon, check-out 11 am.",
              "items": ["Non-AC double room", "AC double room", "Family room (4 beds)"]},
             {"title": "Facilities", "description": "Sample facilities.",
              "items": ["Hot water", "Wi-Fi", "Parking for cars and bikes", "Power backup"]},
         ], source=_DEMO_NOTE, is_fictional=True),
    dict(slug="demo-function-hall", category="function-halls", name_en="Demo Function Hall", name_te="డెమో ఫంక్షన్ హాల్",
         summary="A fictional example of a function hall page. Every detail here is sample content.",
         description="This demo shows what a function hall's page can hold: capacity, facilities, packages and "
                     "booking contact. Families planning a wedding can compare halls and share the page.",
         landmark="Sample landmark — on the sample highway road", locality="Sample locality",
         address="Sample address, Pattikonda (fictional)",
         hours=[{"label": "Booking office", "value": "9 am – 8 pm, every day"}],
         opening_hours=[{"days": _EVERY_DAY, "opens": "09:00", "closes": "20:00"}],
         offerings=[
             {"title": "Hall", "description": "Sample capacity.",
              "items": ["500 seated in the main hall", "200 at a time in the dining hall", "Stage and bridal room"]},
             {"title": "Facilities", "description": "Sample facilities.",
              "items": ["AC main hall", "Generator backup", "Kitchen with utensils", "Parking for 50 cars"]},
             {"title": "Events", "description": "What the hall is booked for.",
              "items": ["Weddings and receptions", "Engagements", "Birthday parties", "Meetings"]},
         ], source=_DEMO_NOTE, is_fictional=True),
]

STARTER_DRAFTS = [
    dict(slug="pattikonda-tomato-market", category="landmarks", name_en="Pattikonda Tomato Market",
         name_te="పత్తికొండ టమాటా మార్కెట్", alt_names=["Pathikonda tomato market", "Tomato market yard"],
         summary="The town's wholesale tomato market.", locality="Pattikonda"),
    dict(slug="lakshmi-theatre", category="cinemas", name_en="Lakshmi Theatre", name_te="లక్ష్మి థియేటర్",
         alt_names=["Laxmi Theatre", "Lakshmi Talkies"], summary="Cinema hall.", locality="Pattikonda"),
    dict(slug="government-degree-college-pattikonda", category="colleges",
         name_en="Government Degree College, Pattikonda", name_te="ప్రభుత్వ డిగ్రీ కళాశాల, పత్తికొండ",
         alt_names=["GDC Pattikonda", "Govt Degree College Pathikonda"], summary="Government degree college.",
         locality="Pattikonda"),
]

# Places people travel to most from Pattikonda. Published so residents can report timings; the
# departure times are added by editors (Editor → Bus routes → Timetable).
COMMON_ROUTES = [
    dict(slug="pattikonda-to-gooty", destination="Gooty", destination_te="గుత్తి"),
    dict(slug="pattikonda-to-anantapur", destination="Anantapur", destination_te="అనంతపురం"),
    dict(slug="pattikonda-to-adoni", destination="Adoni", destination_te="ఆదోని"),
    dict(slug="pattikonda-to-guntakal", destination="Guntakal", destination_te="గుంతకల్లు"),
]

STARTER_ROUTES = [
    dict(slug="pattikonda-to-kurnool", destination="Kurnool", destination_te="కర్నూలు",
         boarding_point="Pattikonda bus station (confirm platform locally)", operator="APSRTC",
         booking_url="https://www.apsrtconline.in/"),
    dict(slug="pattikonda-to-hyderabad", destination="Hyderabad", destination_te="హైదరాబాద్",
         boarding_point="Pattikonda bus station (confirm locally)", operator="APSRTC",
         booking_url="https://www.apsrtconline.in/"),
]


TE_WIKI = {"title": "పత్తికొండ — తెలుగు వికీపీడియా (Telugu Wikipedia)",
           "url": "https://te.wikipedia.org/wiki/%E0%B0%AA%E0%B0%A4%E0%B1%8D%E0%B0%A4%E0%B0%BF%E0%B0%95%E0%B1%8A%E0%B0%82%E0%B0%A1"}
IMPERIAL_GAZ = {"title": "Imperial Gazetteer of India, new edition (Oxford, 1908), Vol. XVI — Kurnool District",
                "url": "https://www.burmalibrary.org/docs21/Imperial_Gazetteer_of_India-Vol.16-1908-ia-to.pdf"}
KURNOOL_MANUAL = {"title": "Manual of the Kurnool District in the Presidency of Madras (1886)",
                  "url": "https://archive.org/details/pli.kerala.rare.12208",
                  "note": "Primary source for the colonial-era history of the district; not yet checked for this entry."}

# Every statement below is worded to match what its source says, and labelled by how well it is
# supported. Editors should check "reported" items against primary records (the 1886 Manual,
# the Kurnool District Gazetteer, inscriptions) and upgrade or correct them.
EDICTS = {"title": "List of Edicts of Ashoka — Wikipedia", "url": "https://en.wikipedia.org/wiki/List_of_Edicts_of_Ashoka"}
KURNOOL_HERITAGE = {"title": "Culture & Heritage — Kurnool district (official site)", "url": "https://kurnool.ap.gov.in/culture-heritage/"}

# Stories of the area (shown on /stories). Each is labelled by how well it is supported, and
# keeps the tellers' claims separate from what records show.
STORIES = [
    dict(section="story", sort_order=10, confidence="recorded", period_label="3rd century BCE",
         title_en="Jonnagiri: Ashoka's words on the “golden hill”", title_te="జొన్నగిరి: “బంగారు కొండ”పై అశోకుని శాసనాలు",
         body_en=("In Tuggali mandal, next door to Pattikonda, the rocks at Jonnagiri and nearby Yerragudi carry inscriptions of the "
                  "Mauryan emperor Ashoka, cut in the Brahmi script more than 2,200 years ago. They are among the "
                  "oldest writing found in Andhra Pradesh, and the Archaeological Survey of India protects the site.\n\n"
                  "Local tradition, repeated on the district's official website, says Jonnagiri's name grew from "
                  "Suvarnagiri, “the golden hill”, through Sonnagiri. Ashoka's edicts do name a southern city called "
                  "Suvarnagiri, but historians have not agreed where it was: many place it at Kanakagiri in Karnataka. "
                  "So the link to Jonnagiri is a proud local belief rather than a settled fact."),
         body_te=("పత్తికొండ పక్కనే ఉన్న తుగ్గలి మండలంలో జొన్నగిరి, దగ్గరి ఎర్రగుడి బండలపై మౌర్య చక్రవర్తి అశోకుని "
                  "శాసనాలు ఉన్నాయి. 2,200 ఏళ్ళకు పైగా క్రితం బ్రాహ్మీ లిపిలో చెక్కిన ఇవి ఆంధ్రప్రదేశ్‌లోని అతి పురాతన "
                  "రాతలలో కొన్ని. భారత పురావస్తు సర్వేక్షణ సంస్థ (ASI) ఈ ప్రదేశాన్ని సంరక్షిస్తోంది.\n\n"
                  "సువర్ణగిరి (“బంగారు కొండ”) నుండి సొన్నగిరి, తర్వాత జొన్నగిరి అని పేరు వచ్చిందని స్థానిక కథనం; జిల్లా "
                  "అధికారిక వెబ్‌సైట్ కూడా ఇదే చెబుతుంది. అశోకుని శాసనాల్లో దక్షిణాన సువర్ణగిరి అనే నగరం ప్రస్తావన ఉంది, "
                  "కానీ అది ఎక్కడో చరిత్రకారులు ఏకాభిప్రాయానికి రాలేదు; చాలామంది కర్ణాటకలోని కనకగిరి అంటారు. "
                  "కాబట్టి జొన్నగిరితో ఈ సంబంధం గర్వించదగ్గ స్థానిక నమ్మకం, నిర్ధారిత వాస్తవం కాదు."),
         sources=[EDICTS, KURNOOL_HERITAGE,
                  {"title": "“ASI swings into action to protect Jonnagiri edict” — Deccan Chronicle, 2017",
                   "url": "https://www.deccanchronicle.com/nation/current-affairs/170217/andhra-pradesh-asi-swings-into-action-to-protect-jonnagiri-edict.html"}]),
    dict(section="story", sort_order=20, confidence="recorded", period_label="3rd century BCE",
         title_en="An Ashokan edict right next door: Rajula Mandagiri", title_te="మన పక్కనే అశోకుని శాసనం: రాజుల మండగిరి",
         body_en=("Lists of Ashoka's edicts include a minor rock edict at Rajula Mandagiri, near Pattikonda. With "
                  "Jonnagiri and Yerragudi, it makes this corner of Kurnool district one of the richest places in "
                  "South India for Ashokan inscriptions. If you know the rock's exact location or have photos of it, "
                  "please share them with us."),
         body_te=("అశోకుని శాసనాల జాబితాల్లో పత్తికొండ దగ్గరి రాజుల మండగిరిలో ఒక చిన్న శిలా శాసనం ఉంది. జొన్నగిరి, "
                  "ఎర్రగుడితో కలిపి, దక్షిణ భారతదేశంలో అశోకుని శాసనాలు ఎక్కువగా ఉన్న ప్రాంతాల్లో కర్నూలు జిల్లాలోని ఈ "
                  "మూల ఒకటి. ఆ బండ సరిగ్గా ఎక్కడుందో తెలిసినా, ఫోటోలు ఉన్నా మాకు పంపండి."),
         sources=[EDICTS]),
    dict(section="story", sort_order=30, confidence="reported", period_label="Every monsoon",
         title_en="Diamonds after the first rains", title_te="తొలకరి వానల తర్వాత వజ్రాల వేట",
         body_en=("When the first monsoon rains fall, the fields around Jonnagiri, Tuggali, Pagidirai, Maddikera and "
                  "Peravali fill with people bent low over the soil. The rain washes away the top layer of earth, and "
                  "now and then a small diamond glints among the pebbles. News reports describe families camping near "
                  "the fields from June to November, and a farm labourer who found a stone said to be worth "
                  "₹14 lakh.\n\n"
                  "Most searchers find nothing, and sales to local traders are said to happen quietly, often for far less "
                  "than a stone is worth. Farmers also complain that the crowds trample their crops. Please respect "
                  "landowners: search only with permission."),
         body_te=("తొలకరి వానలు పడగానే జొన్నగిరి, తుగ్గలి, పగిడిరాయి, మద్దికెర, పెరవలి పొలాల్లో జనం నేలపై వంగి "
                  "వెతుకుతుంటారు. వాన పై మట్టిని కడిగేయగా, అప్పుడప్పుడు రాళ్ళ మధ్య చిన్న వజ్రం మెరుస్తుంది. జూన్ "
                  "నుండి నవంబర్ వరకు కుటుంబాలు పొలాల దగ్గరే గుడారాలు వేసుకుంటాయని, ఒక కూలీకి ₹14 లక్షల విలువైన "
                  "వజ్రం దొరికిందని వార్తా కథనాలు చెబుతున్నాయి.\n\n"
                  "చాలామందికి ఏమీ దొరకదు. దొరికిన రాళ్ళను స్థానిక వ్యాపారులకు గుట్టుగా, తరచూ తక్కువ ధరకే అమ్ముతారని "
                  "అంటారు. జనం పంటలను తొక్కేస్తారని రైతులు ఫిర్యాదు చేస్తారు. భూయజమానుల అనుమతితోనే వెతకండి."),
         sources=[{"title": "“People camp out, scour agricultural lands for diamonds after each rainfall” — Deccan Chronicle",
                   "url": "https://www.deccanchronicle.com/news/people-camp-out-scour-agricultural-lands-for-diamonds-after-each-rainfall-894756"},
                  {"title": "“Rains trigger diamond hunt in Andhra villages” — The Tribune",
                   "url": "https://www.tribuneindia.com/news/archive/nation/rains-trigger-diamond-hunt-in-andhra-villages-805597"},
                  {"title": "“From Emperor Ashoka to Gousia Begum…” — The Federal",
                   "url": "https://thefederal.com/the-eighth-column/from-emperor-ashoka-to-gousia-begum-how-kurnools-diamond-hunt-continues-to-keep-everyone-hooked"}]),
    dict(section="story", sort_order=40, confidence="tradition", period_label="16th century",
         title_en="“Gems sold in heaps” in Krishnadevaraya's time", title_te="రాయల కాలంలో “రత్నాలు రాశులుగా”",
         body_en=("People across Rayalaseema say that in the days of Sri Krishnadevaraya of Vijayanagara, diamonds and "
                  "gems were sold in heaps in the bazaars, like grain. Officials repeated the saying when the "
                  "Jonnagiri gold mine opened.\n\n"
                  "What records support is more modest: the diamond-bearing rocks of the Wajrakarur area, and smaller "
                  "workings at places such as Jonnagiri and Banganapalle, were part of the region that Vijayanagara and "
                  "later the Golconda and Bijapur sultanates controlled, and the 17th-century traveller Tavernier "
                  "described busy diamond mines in this part of the Deccan. The “heaps of gems” are best enjoyed as a "
                  "story of how rich the land once seemed."),
         body_te=("విజయనగర శ్రీకృష్ణదేవరాయల కాలంలో బజార్లలో వజ్రాలు, రత్నాలు ధాన్యంలా రాశులుగా పోసి అమ్మేవారని "
                  "రాయలసీమ అంతటా చెప్పుకుంటారు. జొన్నగిరి బంగారు గని ప్రారంభంలో అధికారులు కూడా ఈ మాట గుర్తుచేశారు.\n\n"
                  "ఆధారాలు చూపేది ఇంతకంటే నిరాడంబరం: వజ్రకరూరు ప్రాంతపు వజ్రాల శిలలు, జొన్నగిరి, బనగానపల్లె వంటి చోట్ల "
                  "చిన్న గనులు విజయనగర, తర్వాత గోల్కొండ, బీజాపూర్ పాలనలో ఉన్న ప్రాంతంలో ఉండేవి. 17వ శతాబ్దపు యాత్రికుడు "
                  "టావెర్నియర్ దక్కన్‌లోని ఈ ప్రాంతపు వజ్రాల గనుల సందడిని వర్ణించాడు. “రత్నాల రాశులు” ఈ నేల ఒకప్పుడు "
                  "ఎంత సంపన్నంగా కనిపించిందో చెప్పే కథగా ఆస్వాదించండి."),
         sources=[{"title": "“Andhra Pradesh begins gold production at Jonnagiri fields” — The Hans India (quotes the saying)",
                   "url": "https://www.thehansindia.com/andhra-pradesh/andhra-pradesh-begins-gold-production-at-jonnagiri-fields-1090123"},
                  {"title": "“On the possible primary sources of Koh-i-Noor and other Golkonda diamonds” — Journal of Earth System Science (2024)",
                   "url": "https://www.ias.ac.in/public/Volumes/jess/133/00/0051.pdf"}]),
    dict(section="story", sort_order=50, confidence="reported", period_label="24 June 2026",
         title_en="Gold from Jonnagiri again", title_te="జొన్నగిరి నుండి మళ్ళీ బంగారం",
         body_en=("On 24 June 2026 the Chief Minister opened commercial production at the Jonnagiri gold mine, described "
                  "as independent India's first large private-sector gold mine. It is run by Geomysore Services and "
                  "spreads across Pagidirai, Jonnagiri and Yerragudi villages of Tuggali mandal. Reports put the first "
                  "year's output at around 400 kg of gold, rising towards a tonne a year.\n\n"
                  "A month later the state renamed it the Swarnagiri gold mine, a nod to the old “golden hill” "
                  "name. (Some reports spell it Suvarnagiri.)"),
         body_te=("2026 జూన్ 24న ముఖ్యమంత్రి జొన్నగిరి బంగారు గనిలో వాణిజ్య ఉత్పత్తిని ప్రారంభించారు. స్వతంత్ర "
                  "భారతదేశంలో ప్రైవేట్ రంగంలో తొలి పెద్ద బంగారు గని ఇది. జియోమైసూర్ సర్వీసెస్ నడుపుతున్న ఈ గని తుగ్గలి "
                  "మండలంలోని పగిడిరాయి, జొన్నగిరి, ఎర్రగుడి గ్రామాల్లో విస్తరించి ఉంది. తొలి ఏడాది సుమారు 400 కిలోల "
                  "బంగారం, తర్వాత ఏటా దాదాపు టన్ను వరకు ఉత్పత్తి అవుతుందని కథనాలు.\n\n"
                  "నెల తర్వాత ప్రభుత్వం దీనికి స్వర్ణగిరి బంగారు గని అని పేరు మార్చింది — పాత “బంగారు కొండ” పేరుకు గుర్తుగా."),
         sources=[{"title": "“India's first private gold mine begins commercial operations” — GKToday",
                   "url": "https://www.gktoday.in/indias-first-private-gold-mine-begins-commercial-operations/"},
                  {"title": "The Hindu, Vijayawada edition, 24 July 2026 (renamed Swarnagiri, G.O. Ms. No. 181)",
                   "url": "https://www.pressreader.com/india/the-hindu-vijayawada-9wwg/20260724/281608132215237"}]),
]

HISTORY = [
    dict(section="name", sort_order=10, confidence="reported", period_label=None,
         title_en="An older name: Panchapalyam", title_te="పాత పేరు: పంచపాల్యం",
         body_en=("Telugu Wikipedia records that the area was administered as Panchapalyam taluk, and links that "
                  "name to five palegars (local chiefs) who ruled the area. We have not yet confirmed this against "
                  "a primary record."),
         body_te=("ఈ ప్రాంతాన్ని పంచపాల్యం తాలూకాగా వ్యవహరించేవారని, ఐదుగురు పాలేగాళ్ళు పాలించడం వల్ల ఆ పేరు "
                  "వచ్చిందని తెలుగు వికీపీడియా పేర్కొంటుంది. దీనిని ఇంకా ప్రాథమిక ఆధారాలతో నిర్ధారించలేదు."),
         sources=[TE_WIKI, KURNOOL_MANUAL]),
    dict(section="name", sort_order=20, confidence="tradition", period_label=None,
         title_en="What “Pattikonda” may mean", title_te="“పత్తికొండ” అర్థం",
         body_en=("A common reading splits the name into patti (settlement) and konda (hill), giving “the settlement "
                  "by the hill”. We found this only in a general reference site that gives no source, so treat it as "
                  "a popular explanation rather than an established one. If you know the account told by elders "
                  "in town, please tell us."),
         body_te=("పత్తి (ఊరు) + కొండ అని విడదీసి “కొండ దగ్గరి ఊరు” అని చెప్పే వివరణ ప్రచారంలో ఉంది. దీనికి "
                  "ఆధారం దొరకలేదు. పెద్దలు చెప్పే కథ మీకు తెలిస్తే మాకు తెలియజేయండి."),
         sources=[{"title": "Pattikonda — Wisdom Library (general reference, unsourced)",
                   "url": "https://www.wisdomlib.org/cities/pattikonda-17622"}]),
    dict(section="timeline", sort_order=10, confidence="reported", period_label="14th century",
         title_en="Vijayanagara era", title_te="విజయనగర కాలం",
         body_en=("Telugu Wikipedia dates the settlement to the 14th century, in the time of Harihara Raya of the "
                  "Vijayanagara empire."),
         body_te="తెలుగు వికీపీడియా ప్రకారం పత్తికొండ 14వ శతాబ్దంలో హరిహర రాయల కాలం నాటిది.",
         sources=[TE_WIKI]),
    dict(section="timeline", sort_order=20, confidence="reported", period_label="Until 1858",
         title_en="Part of Bellary district", title_te="బళ్ళారి జిల్లాలో భాగం",
         body_en="According to Telugu Wikipedia, Pattikonda belonged to Bellary district until 1858.",
         body_te="తెలుగు వికీపీడియా ప్రకారం పత్తికొండ 1858 వరకు బళ్ళారి జిల్లాలో భాగంగా ఉండేది.",
         sources=[TE_WIKI, KURNOOL_MANUAL]),
    dict(section="timeline", sort_order=25, confidence="reported", period_label="6 July 1827",
         title_en="Sir Thomas Munro dies at Pattikonda", title_te="పత్తికొండలో సర్ థామస్ మన్రో మరణం",
         body_en=("Sir Thomas Munro, Governor of Madras, died of cholera at Pattikonda on 6 July 1827 while touring "
                  "the region. He was buried at Gooty, in the cemetery at the foot of the fort hill."),
         body_te=("మద్రాసు గవర్నర్ సర్ థామస్ మన్రో ఈ ప్రాంతంలో పర్యటిస్తుండగా 1827 జూలై 6న పత్తికొండలో కలరాతో మరణించారు. "
                  "ఆయనను గుత్తి కోట కొండ దిగువ స్మశానంలో ఖననం చేశారు."),
         sources=[{"title": "Anantapuramu district (official site) — Gooty Fort", "url": "https://ananthapuramu.ap.gov.in/?p=40557"},
                  {"title": "Thomas Munro — Wikipedia", "url": "https://en.wikipedia.org/wiki/Sir_Thomas_Munro,_1st_Baronet"}]),
    dict(section="timeline", sort_order=30, confidence="recorded", period_label="1908",
         title_en="A taluk of Kurnool district, Madras Presidency", title_te="మద్రాసు ప్రెసిడెన్సీ, కర్నూలు జిల్లా తాలూకా",
         body_en=("The Imperial Gazetteer of India (1908) describes Pattikonda as one of the taluks of Kurnool "
                  "district in the Madras Presidency."),
         body_te="1908 ఇంపీరియల్ గెజెటీర్ పత్తికొండను మద్రాసు ప్రెసిడెన్సీలోని కర్నూలు జిల్లా తాలూకాగా పేర్కొంటుంది.",
         sources=[IMPERIAL_GAZ]),
    dict(section="timeline", sort_order=40, confidence="recorded", period_label="1953 – 1956",
         title_en="Andhra State, then Andhra Pradesh", title_te="ఆంధ్ర రాష్ట్రం, తర్వాత ఆంధ్రప్రదేశ్",
         body_en=("Kurnool district became part of Andhra State in 1953, with Kurnool as its capital, and of Andhra "
                  "Pradesh when the state was formed in 1956."),
         body_te="1953లో కర్నూలు రాజధానిగా ఏర్పడిన ఆంధ్ర రాష్ట్రంలో, 1956లో ఆంధ్రప్రదేశ్‌లో కర్నూలు జిల్లా భాగమైంది.",
         sources=[{"title": "Kurnool district — Wikipedia", "url": "https://en.wikipedia.org/wiki/Kurnool_district"}]),
    dict(section="timeline", sort_order=50, confidence="reported", period_label="Recent decades",
         title_en="The tomato market", title_te="టమాటా మార్కెట్",
         body_en=("News reports describe Pattikonda's market as the second-largest tomato market in Andhra Pradesh, "
                  "after Madanapalle, with produce sent to Hyderabad and other states. Prices are known for sharp "
                  "swings that hit local farmers."),
         body_te=("మదనపల్లె తర్వాత పత్తికొండ రాష్ట్రంలో రెండో అతిపెద్ద టమాటా మార్కెట్ అని వార్తా కథనాలు "
                  "పేర్కొంటున్నాయి. ఇక్కడి టమాటాలు హైదరాబాద్, ఇతర రాష్ట్రాలకు వెళ్తాయి."),
         sources=[{"title": "“Prices dip in volatile Pattikonda tomato market” (news report)",
                   "url": "https://www.inkl.com/news/prices-dip-in-volatile-pattikonda-tomato-market"},
                  {"title": "“Tomatoes plummet to ₹12 a kg in Pathikonda” — Deccan Chronicle",
                   "url": "https://deccanchronicle.com/southern-states/andhra-pradesh/tomatoes-plummet-to-12-a-kg-in-pathikonda-1847431"}]),
    dict(section="timeline", sort_order=60, confidence="recorded", period_label="4 April 2022",
         title_en="Pattikonda revenue division", title_te="పత్తికొండ రెవెన్యూ డివిజన్",
         body_en="Pattikonda became the headquarters of a new revenue division of Kurnool district on 4 April 2022.",
         body_te="2022 ఏప్రిల్ 4న కర్నూలు జిల్లాలో పత్తికొండ కేంద్రంగా కొత్త రెవెన్యూ డివిజన్ ఏర్పడింది.",
         sources=[{"title": "Pattikonda revenue division — Wikipedia",
                   "url": "https://en.wikipedia.org/wiki/Pattikonda_revenue_division"}]),
]


def _seed_learn_and_feeds(db: Session) -> None:
    for a in ARTICLES:
        if not db.scalar(select(Article.id).where(Article.slug == a["slug"])):
            db.add(Article(status="published", published_at=svc.local_now(), **a))
    for section, name, url, lang, state in FEEDS:
        if not db.scalar(select(NewsFeed.id).where(NewsFeed.url == url).execution_options(all_locations=True)):
            db.add(NewsFeed(section=section, name=name, url=url, language=lang, enabled=True, state=state or null()))  # a plain None takes the current town's state


def _seed_visit(db: Session, cats: dict[str, Category]) -> None:
    for cat, items in (("temples", DESTINATIONS), ("forts-heritage", FORTS)):
        for d in items:
            if not db.scalar(select(Place.id).where(Place.slug == d["slug"])):
                db.add(Place(category=cats[cat], status="published",
                             source="Public references (see sources on the page); not yet checked locally", **d))
    db.flush()
    _seed_timings(db)
    for slug, en, te in TOWN_TEMPLES:
        if not db.scalar(select(Place.id).where(Place.slug == slug)):
            db.add(Place(slug=slug, category=cats["pattikonda-temples"], name_en=en, name_te=te, locality="Pattikonda",
                         status="draft", source=TOWN_TEMPLE_SOURCE))
    db.flush()
    for t in TRIPS:
        if not db.scalar(select(TripPlan.id).where(TripPlan.slug == t["slug"])):
            db.add(TripPlan(status="published", **t))


def _seed_timings(db: Session) -> None:
    """Fill in researched opening hours, but never overwrite hours an editor has already set."""
    from . import locations

    for slug, t in TIMINGS.items():
        place = db.scalar(select(Place).where(Place.slug == slug))
        if place is None:
            continue
        # Hours nobody edited, now found on a better site: the source changes, and the hours too when they differ ("was").
        same_hours = (place.opening_hours == parse_spec(t.get("was", t["spec"])) and "replaces" in t
                      and ((place.travel or {}).get("timings_source") or {}).get("url") == t["replaces"])
        if place.opening_hours and not same_hours:
            continue
        place.opening_hours = parse_spec(t["spec"])
        if t.get("rows"):
            place.hours = t["rows"]
        if t.get("phone") and not place.phone:
            place.phone = t["phone"]
        travel = dict(place.travel or {})
        travel.update({"timings_source": t["source"], "timings_checked": t.get("checked", TIMINGS_CHECKED),
                       "timings_official": bool(t.get("official"))})
        if t.get("note_en"):
            travel["timings_note_en"] = t["note_en"]
            if locations.here().second_lang != "kn":  # a Kannada town's pages fall back to the English note
                travel["timings_note_te"] = t.get("note_te")
        if t.get("official_url") and not travel.get("official_url"):
            travel["official_url"] = t["official_url"]
        place.travel = travel


def _seed_numbers(db: Session) -> None:
    if db.scalar(select(EssentialNumber.id)):
        return
    for en, te, number, note_en, note_te, scope, emergency, order in NUMBERS:
        db.add(EssentialNumber(label_en=en, label_te=te, number=number, note_en=note_en, note_te=note_te, scope=scope,
                               is_emergency=emergency, sort_order=order, status="published"))


def _seed_history(db: Session) -> None:
    # Add any entries not yet present (matched by English title), so new entries reach existing sites.
    existing = set(db.scalars(select(HistoryEntry.title_en)).all())
    for h in HISTORY + STORIES:
        if h["title_en"] not in existing:
            db.add(HistoryEntry(status="published", **h))


def _upsert_categories(db: Session) -> dict[str, Category]:
    out = {}
    for slug, group, en, te, order in CATEGORIES:
        c = db.scalar(select(Category).where(Category.slug == slug))
        if not c:
            c = Category(slug=slug, group_key=group, name_en=en, name_te=te, sort_order=order, status="published")
            db.add(c)
        out[slug] = c
    db.flush()
    return out


def _upsert_place(db: Session, cats: dict[str, Category], data: dict, status: str) -> Place:
    data = dict(data)
    category = cats[data.pop("category")]
    place = db.scalar(select(Place).where(Place.slug == data["slug"]))
    if place:
        return place
    place = Place(category=category, status=status, **data)
    db.add(place)
    db.flush()
    return place


def seed(db: Session) -> None:
    """Built-in content. Everything town-specific here is Pattikonda's."""
    from . import locations

    locations.ensure_starter_locations(db)
    db.commit()
    locations.refresh(db)
    with locations.using(locations.DEFAULT_SLUG):
        _seed_pattikonda(db)
    from .town_landmarks import seed as seed_landmarks
    seed_landmarks(db)  # every other town's own famous places
    from .town_landmarks import seed_areas
    seed_areas(db)  # cities' areas (Whitefield, Koramangala…)
    from .town_data import seed as seed_town_data
    seed_town_data(db)  # other towns' sourced facts and bank branches (Adoni)
    from .last_dates import seed as seed_last_dates
    seed_last_dates(db)  # drafts read from official pages, for an editor to check
    from .official_events import seed as seed_official_events
    seed_official_events(db)  # events from the organisers' own pages, drafts too
    from .temple_circuits import seed as seed_circuits
    seed_circuits(db)  # temple circuits for every town, from one regional list
    from .visit_checked import seed as seed_points
    seed_points(db)  # map positions found later for places to visit


def _seed_pattikonda(db: Session) -> None:
    cats = _upsert_categories(db)
    _seed_visit(db, cats)
    _upsert_place(db, cats, DEMO_SHOP, "published")
    for d in DEMO_LISTINGS:
        _upsert_place(db, cats, d, "published")
    for d in STARTER_DRAFTS:
        _upsert_place(db, cats, {**d, "source": "Prototype starter entry — check against a local source"}, "draft")
    for r in STARTER_ROUTES:
        if not db.scalar(select(BusRoute).where(BusRoute.slug == r["slug"])):
            db.add(BusRoute(origin="Pattikonda", status="draft", **r))
    for r in COMMON_ROUTES:
        if not db.scalar(select(BusRoute).where(BusRoute.slug == r["slug"])):
            db.add(BusRoute(origin="Pattikonda", status="published", boarding_point="Pattikonda bus station",
                            operator="APSRTC", booking_url="https://www.apsrtconline.in/", **r))
    _seed_history(db)
    _seed_learn_and_feeds(db)
    _seed_numbers(db)
    from .round8_content import seed_round8
    seed_round8(db)
    db.commit()


# ---------- development sample ----------


def _placeholder(label: str, sub: str, colors: tuple[str, str], size=(1600, 1000)) -> bytes:
    img = Image.new("RGB", size, colors[0])
    draw = ImageDraw.Draw(img)
    w, h = size
    for y in range(h):
        t = y / h
        c0 = Image.new("RGB", (1, 1), colors[0]).getpixel((0, 0))
        c1 = Image.new("RGB", (1, 1), colors[1]).getpixel((0, 0))
        draw.line([(0, y), (w, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(c0, c1)))
    try:
        big = ImageFont.truetype("DejaVuSans-Bold.ttf", 72)
        small = ImageFont.truetype("DejaVuSans.ttf", 36)
    except OSError:
        big = small = ImageFont.load_default()
    draw.text((80, h - 260), label, font=big, fill="white")
    draw.text((80, h - 160), sub, font=small, fill=(255, 255, 255, 200))
    draw.text((80, 70), "PLACEHOLDER — replace with a permission-cleared photo", font=small, fill="white")
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def _add_photo(db: Session, place: Place, label: str, sub: str, colors, kind: str, alt: str, order=0) -> Photo:
    processed = process_upload(_placeholder(label, sub, colors), get_storage())
    p = Photo(place=place, kind=kind, storage_key=processed.storage_key, variants=processed.variants,
              width=processed.width, height=processed.height, alt_text=alt, caption=sub,
              credit="Placeholder image (development only)", permission_note="Generated placeholder",
              permission_recorded=True, status="published", sort_order=order)
    db.add(p)
    return p


def dev_sample(db: Session) -> None:
    from . import locations

    with locations.using(locations.DEFAULT_SLUG):
        _dev_sample(db)


def _dev_sample(db: Session) -> None:
    cats = _upsert_categories(db)
    today = svc.local_today()
    if db.scalar(select(Slide.id)):
        print("Sample slides already exist; skipping dev sample.")
        return
    slides = [
        ("pattikonda-tomato-market", "Tomato market yard", ("#B5321F", "#E0782B"), "View market",
         "Morning trade at the wholesale market yard."),
        ("lakshmi-theatre", "Theatre entrance and sign", ("#1D2C5B", "#174AC6"), "View theatre",
         "The theatre entrance with its sign."),
        ("government-degree-college-pattikonda", "College gate", ("#25603F", "#6E9B3A"), "View college",
         "The college gate on the main road."),
    ]
    for i, (slug, sub, colors, action, caption) in enumerate(slides):
        place = db.scalar(select(Place).where(Place.slug == slug))
        place.status = "published"
        place.landmark = place.landmark or "Sample landmark (unverified)"
        photo = _add_photo(db, place, place.name_en, sub, colors, "landmark", f"Placeholder for {place.name_en}")
        db.flush()
        db.add(Slide(photo=photo, place=place, title_en=place.name_en, title_te=place.name_te, caption=caption,
                     action_label=action, sort_order=i, status="published"))

    demo = db.scalar(select(Place).where(Place.slug == "demo"))
    _add_photo(db, demo, "Malli Sarees", "Storefront (fictional)", ("#7A1F4B", "#C2477A"), "storefront",
               "Fictional storefront with saree displays", 0)
    for i, (t, c) in enumerate([("Cotton sarees", ("#2E6B8A", "#7DB3C9")), ("Festive sarees", ("#8A4B12", "#D9A441")),
                                ("Dress materials", ("#4B3A8A", "#8C7BD1"))], start=1):
        _add_photo(db, demo, t, "Product close-up (fictional)", c, "product", f"Fictional close-up of {t.lower()}", i)

    samples = [
        ("sample-mobile-centre", "mobile-shops", "Sample Mobile Centre", "శాంపిల్ మొబైల్ సెంటర్",
         "Ambedkar Circle (sample)", "Handsets, accessories and repairs."),
        ("sample-cell-world-and-accessories-with-a-very-long-name", "mobile-shops",
         "Sample Cell World, Accessories, Repairs and Recharge Point", "శాంపిల్ సెల్ వరల్డ్ యాక్సెసరీస్ మరియు రిపేర్ సెంటర్",
         "Opposite the bus stand (sample)", "Long-name layout check."),
        ("sample-general-stores", "other-retailers", "Sample General Stores", "శాంపిల్ జనరల్ స్టోర్స్",
         "Near Ambedkar Circle (sample)", "Groceries and household items."),
        ("sample-zilla-parishad-high-school", "schools", "Sample Zilla Parishad High School",
         "శాంపిల్ జిల్లా పరిషత్ ఉన్నత పాఠశాల", "Main road (sample)", "Fictional school listing."),
    ]
    for slug, cat, en, te, landmark, summary in samples:
        _upsert_place(db, cats, dict(slug=slug, category=cat, name_en=en, name_te=te, landmark=landmark,
                                     summary=summary, is_fictional=True, source="Development sample",
                                     alt_names=["Pathikonda"]), "published")

    theatre = db.scalar(select(Place).where(Place.slug == "lakshmi-theatre"))
    for days, hour, title, lang in [(0, 21, "Sample Film One", "Telugu"), (1, 14, "Sample Film One", "Telugu"),
                                    (1, 18, "Sample Film Two", "Tamil")]:
        start = svc.local_now().replace(hour=hour, minute=0, second=0, microsecond=0) + timedelta(days=days)
        db.add(Screening(theatre=theatre, film_title=title, language=lang, starts_at=start, source="Development sample"))
    for r in db.scalars(select(BusRoute)).all():
        r.status = "published"
        r.last_checked = today
    for slug, rules in [("sample-mobile-centre", [{"days": list(range(7)), "opens": "09:00", "closes": "21:00"}]),
                        ("sample-general-stores", [{"days": list(range(6)), "opens": "07:00", "closes": "13:00"},
                                                   {"days": list(range(6)), "opens": "16:00", "closes": "21:30"}])]:
        place = db.scalar(select(Place).where(Place.slug == slug))
        if place:
            place.opening_hours = rules
    # SAMPLE market prices for layout checks only (a gentle random walk, rupees per kg).
    import random
    rnd = random.Random(7)
    mid = 18.0
    for back in range(29, -1, -1):
        mid = max(4.0, min(45.0, mid + rnd.uniform(-3, 3)))
        lo, hi = max(1.0, mid - rnd.uniform(3, 6)), mid + rnd.uniform(3, 6)
        db.add(MarketPrice(price_date=today - timedelta(days=back), min_paise=round(lo * 100), max_paise=round(hi * 100),
                           modal_paise=round(mid * 100), source="SAMPLE DATA — development only"))
    _sample_news(db)
    _sample_phase2(db)
    db.commit()
    print("Development sample published. Do not run --dev-sample against production.")


def _sample_news(db: Session) -> None:
    """SAMPLE headlines for layout checks. Links go to example.com; never use in production."""
    now = svc.local_now()
    samples = {
        "cricket": ["SAMPLE: India win the third ODI by 6 wickets to clinch the series",
                    "SAMPLE: Ranji Trophy — Andhra post 312 on day one at Visakhapatnam",
                    "SAMPLE: Women's T20 squad announced for the home series"],
        "cinema": ["SAMPLE: Big Telugu release crosses ₹100 crore in its first week",
                   "SAMPLE: శాంపిల్ — కొత్త తెలుగు సినిమా ట్రైలర్ విడుదల",
                   "SAMPLE: Director announces next film with a debut music composer"],
        "trending": ["SAMPLE: Monsoon update for Rayalaseema districts this week",
                     "SAMPLE: Board exam timetable released for intermediate students",
                     "SAMPLE: శాంపిల్ — పత్తికొండ ప్రాంతంలో టమాటా ధరలు పెరిగాయి"],
    }
    for section, titles in samples.items():
        feed = NewsFeed(section=section, name=f"SAMPLE feed ({section})", url=f"https://example.com/sample-{section}.xml",
                        language="en", enabled=True)
        db.add(feed)
        db.flush()
        for i, title in enumerate(titles):
            db.add(NewsItem(feed_id=feed.id, section=section, title=title, url=f"https://example.com/{section}/{i}",
                            summary="Sample summary text shown under the headline. Development data only.",
                            source_name="Example News", language="te" if "శాంపిల్" in title else "en",
                            published_at=now - timedelta(hours=i * 3 + 1)))


def _sample_phase2(db: Session) -> None:
    """SAMPLE services, coordinates, notice, events and a job for layout checks. Development only."""
    cats = _upsert_categories(db)
    now = svc.local_now()
    center = (15.4000, 77.5200)  # approximate town centre; SAMPLE coordinates only
    offsets = {"demo": (0.002, 0.001), "sample-mobile-centre": (-0.001, 0.003), "sample-general-stores": (0.0015, -0.002),
               "sample-cell-world-and-accessories-with-a-very-long-name": (-0.003, -0.001), "pattikonda-tomato-market": (0.004, 0.004),
               "lakshmi-theatre": (-0.002, 0.0045), "government-degree-college-pattikonda": (0.006, -0.004)}
    for slug, (dy, dx) in offsets.items():
        place = db.scalar(select(Place).where(Place.slug == slug))
        if place:
            place.latitude, place.longitude = center[0] + dy, center[1] + dx
    for slug, cat, en, te, landmark, hours_rules, phone, d in [
        ("sample-area-hospital", "hospitals", "Sample Area Hospital", "శాంపిల్ ఏరియా ఆసుపత్రి", "Main road (sample)",
         [{"days": list(range(7)), "opens": "00:00", "closes": "23:59"}], "08500000000", (0.003, 0.0)),
        ("sample-medicals", "pharmacies", "Sample Medicals", "శాంపిల్ మెడికల్స్", "Near the bus stand (sample)",
         [{"days": list(range(7)), "opens": "08:00", "closes": "23:00"}], None, (-0.0005, 0.0015)),
        ("sample-police-station", "police", "Sample Police Station", "శాంపిల్ పోలీస్ స్టేషన్", "Station road (sample)",
         [], None, (0.001, -0.003)),
        ("sample-mandal-office", "government-offices", "Sample Mandal Revenue Office", "శాంపిల్ మండల రెవెన్యూ కార్యాలయం",
         "Near the bus stand (sample)", [{"days": [0, 1, 2, 3, 4, 5], "opens": "10:30", "closes": "17:00"}], None, (0.0025, 0.002)),
        ("sample-anjaneya-temple", "pattikonda-temples", "Sample Sri Anjaneya Temple", "శాంపిల్ శ్రీ ఆంజనేయ ఆలయం",
         "Near the market (sample)", [{"days": list(range(7)), "opens": "06:00", "closes": "12:00"},
                                      {"days": list(range(7)), "opens": "17:00", "closes": "20:30"}], None, (0.0012, 0.0018)),
        ("sample-bank-atm", "banks-atms", "Sample Bank & ATM", "శాంపిల్ బ్యాంక్ & ATM", "Ambedkar Circle (sample)",
         [{"days": [0, 1, 2, 3, 4, 5], "opens": "10:00", "closes": "16:00"}], None, (-0.0015, 0.0025)),
    ]:
        if not db.scalar(select(Place.id).where(Place.slug == slug)):
            db.add(Place(slug=slug, category=cats[cat], name_en=en, name_te=te, landmark=landmark, opening_hours=hours_rules,
                         phone=phone, is_fictional=True, source="Development sample", status="published",
                         latitude=center[0] + d[0], longitude=center[1] + d[1]))
    from .models import Doctor

    hospital = db.scalar(select(Place).where(Place.slug == "sample-area-hospital"))
    db.flush()
    for name, te, sp, spec, place in [
        ("Dr. Sample Lakshmi (sample)", "డా. శాంపిల్ లక్ష్మి", "paediatrics", "Mon-Sat 10:00-13:00, 17:00-20:00", hospital),
        ("Dr. Sample Reddy (sample)", "డా. శాంపిల్ రెడ్డి", "general", "Daily 08:00-12:00", None),
    ]:
        db.add(Doctor(name=name, name_te=te, qualification="MBBS (sample)", specialty=sp, place=place,
                      clinic_text=None if place else "Near Ambedkar Circle (sample)", phone="08520000000",
                      opd_hours=parse_spec(spec), languages="Telugu, English", is_fictional=True, status="published"))
    db.add(Notice(kind="power", title_en="SAMPLE: Scheduled power cut for line maintenance",
                  title_te="శాంపిల్: లైన్ మరమ్మతు కోసం కరెంటు కోత", area="Ward 3 and the market area (sample)",
                  body_en="Supply will be off while lines are repaired. Sample notice for layout checks.",
                  starts_at=now.replace(minute=0, second=0, microsecond=0) - timedelta(hours=1),
                  ends_at=now.replace(minute=0, second=0, microsecond=0) + timedelta(hours=3), status="published",
                  source="Development sample"))
    db.add(Notice(kind="water", title_en="SAMPLE: Drinking water supply timing changed",
                  title_te="శాంపిల్: తాగునీటి సరఫరా సమయం మారింది", area="All wards (sample)",
                  starts_at=now + timedelta(days=2), ends_at=now + timedelta(days=3), status="published",
                  source="Development sample"))
    db.add(Event(kind="market", title_en="SAMPLE: Weekly market (santha)", title_te="శాంపిల్: వారపు సంత",
                 venue="Market yard (sample)", weekly_weekday=(now.weekday() + 2) % 7,
                 starts_at=(now - timedelta(days=14)).replace(hour=8, minute=0, second=0, microsecond=0),
                 status="published", source="Development sample"))
    db.add(Event(kind="sports", title_en="SAMPLE: Mandal-level cricket tournament final",
                 title_te="శాంపిల్: మండల స్థాయి క్రికెట్ టోర్నమెంట్ ఫైనల్", venue="College ground (sample)",
                 starts_at=(now + timedelta(days=5)).replace(hour=15, minute=0, second=0, microsecond=0), status="published"))
    db.add(Job(title="SAMPLE: Sales assistant", employer="Sample Mobile Centre", location="Ambedkar Circle (sample)",
               description="Help customers choose phones and accessories. Basic English and Telugu needed. Sample job post.",
               pay="₹9,000–12,000 per month (sample)", job_type="full-time", contact_phone="9000000000",
               expires_on=svc.local_today() + timedelta(days=20), reference="JOB-SAMPLE", status="published",
               published_at=now))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--admin", nargs=2, metavar=("EMAIL", "NAME"))
    parser.add_argument("--password", help="Editor password (prompted if omitted)")
    parser.add_argument("--dev-sample", action="store_true")
    args = parser.parse_args()
    with SessionLocal() as db:
        seed(db)
        print("Seeded categories, demo shop and starter drafts.")
        if args.admin:
            email, name = args.admin
            if db.scalar(select(AdminUser).where(AdminUser.email == email)):
                print(f"Editor {email} already exists.")
            else:
                from .security import check_password
                password = args.password or getpass.getpass("Password (at least 10 characters): ")
                while problem := check_password(password, email):
                    if args.password:
                        raise SystemExit(f"Password not accepted: {problem}")
                    print(problem)
                    password = getpass.getpass("Password (at least 10 characters): ")
                db.add(AdminUser(email=email, name=name, password_hash=hash_password(password), role="admin"))
                db.commit()
                print(f"Created editor {email}.")
        if args.dev_sample:
            dev_sample(db)


if __name__ == "__main__":
    main()
