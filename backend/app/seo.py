"""Search engine optimisation for server-rendered HTML.

Crawlers (and slow phones) get, before any JavaScript runs:
- a title and description in English or Telugu (`?lang=te`), written for what people search for;
- `hreflang` links between the English and Telugu versions, and the page language;
- the page's main content and links as plain HTML inside #root. React replaces it on load,
  so visitors and search engines see the same information (not cloaking);
- schema.org data: the website, the town, breadcrumbs, places, articles.
Unknown addresses return a real 404 instead of an empty page with status 200.
"""

from __future__ import annotations

import html
import re
import time
from dataclasses import dataclass, field
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import area_answers, bus_page, city_days, distances, exam_timetables, locations, metro_map, metro_stations, news_page, page_facts, police, sample_shop, shivaratri, shop_page, sim_rule, town_facts, train_page, trip_roads, trip_text, ugadi, villages, visit_list, visit_page
from . import services as svc
from .config import get_settings
from .models import Article, BusDeparture, BusRoute, Category, Doctor, HistoryEntry, MarketPrice, Place

e = html.escape


# section -> (title_en, title_te, description_en, description_te)
PAGES: dict[str, tuple[str, str, str, str]] = {
    "": ("Mana Ooru Pattikonda (పత్తికొండ): tomato prices, shops, temples and buses",
         "మన ఊరు పత్తికొండ (Pattikonda): టమాటా ధరలు, దుకాణాలు, దేవాలయాలు, బస్సులు",
         "Pattikonda town guide in English and Telugu: today's tomato price, temples and darshan timings, shops, "
         "doctors, bus routes, emergency numbers, town notices and the history of Pattikonda, Kurnool district.",
         "పత్తికొండ పట్టణ సమాచారం తెలుగు, ఇంగ్లీషులో: నేటి టమాటా ధర, దేవాలయాలు, దర్శన సమయాలు, దుకాణాలు, వైద్యులు, "
         "బస్సులు, అత్యవసర నంబర్లు, ఊరి ప్రకటనలు, పత్తికొండ చరిత్ర."),
    "about": ("History of Pattikonda: how the name came, timeline and old photos",
              "పత్తికొండ చరిత్ర: పేరు ఎలా వచ్చింది, కాలక్రమం, పాత ఫోటోలు",
              "The history of Pattikonda, Kurnool district: how the name came, a sourced timeline from the Vijayanagara "
              "era to the 2022 revenue division, and old photographs.",
              "పత్తికొండ చరిత్ర: పేరు ఎలా వచ్చింది, విజయనగర కాలం నుండి 2022 రెవెన్యూ డివిజన్ వరకు ఆధారాలతో కాలక్రమం, పాత ఫోటోలు."),
    "stories": ("Stories of Pattikonda: Jonnagiri edicts, diamonds and gold",
                "పత్తికొండ ప్రాంత కథలు: జొన్నగిరి శాసనాలు, వజ్రాలు, బంగారం",
                "Ashoka's rock edicts at Jonnagiri and Rajula Mandagiri, the diamond hunt in the fields after the "
                "monsoon, and the Jonnagiri gold mine, with sources.",
                "జొన్నగిరి, రాజుల మండగిరిలో అశోకుని శిలా శాసనాలు, వానల తర్వాత పొలాల్లో వజ్రాల వేట, జొన్నగిరి బంగారు గని — ఆధారాలతో."),
    "shops": ("Shops in Pattikonda: find by name or landmark",
              "పత్తికొండలో దుకాణాలు: పేరు లేదా గుర్తుతో వెతకండి",
              "Shops in Pattikonda with opening hours, landmarks, phone and WhatsApp numbers.",
              "పత్తికొండ దుకాణాలు: తెరిచే సమయాలు, గుర్తులు, ఫోన్, వాట్సాప్ నంబర్లు."),
    "market-prices": ("Tomato price today at Pattikonda market (₹ per kg)",
                      "నేటి టమాటా ధర, పత్తికొండ మార్కెట్ (కిలోకు ₹)",
                      "Daily wholesale tomato price at the Pattikonda market, with a 30-day chart, plus onion, groundnut, "
                      "cotton and other crops.",
                      "పత్తికొండ మార్కెట్‌లో రోజువారీ టమాటా టోకు ధర, 30 రోజుల చార్ట్, ఉల్లి, వేరుశనగ, పత్తి ఇతర పంటల ధరలు."),
    "temples": ("Temples in Pattikonda: darshan timings and festivals",
                "పత్తికొండ దేవాలయాలు: దర్శన సమయాలు, పండుగలు",
                "Temples in Pattikonda town with darshan timings, pujas and upcoming festivals and jataras.",
                "పత్తికొండ పట్టణంలోని దేవాలయాలు: దర్శన సమయాలు, పూజలు, రాబోయే పండుగలు, జాతరలు."),
    "visit": ("Places to visit near Pattikonda: temples, forts and trips",
              "పత్తికొండ దగ్గర దర్శనీయ స్థలాలు: దేవాలయాలు, కోటలు, యాత్రలు",
              "Mantralayam, Srisailam, Mahanandi, Ahobilam, Yaganti, Gooty Fort and more near Pattikonda, with "
              "darshan timings, distances and suggested trips.",
              "మంత్రాలయం, శ్రీశైలం, మహానంది, అహోబిలం, యాగంటి, గుత్తి కోట మరెన్నో — దర్శన సమయాలు, దూరాలు, యాత్ర సూచనలు."),
    "buses": ("Pattikonda bus timings: next buses to Gooty, Anantapur, Kurnool, Adoni",
              "పత్తికొండ బస్సు సమయాలు: గుత్తి, అనంతపురం, కర్నూలు, ఆదోని",
              "Bus timetable from Pattikonda bus station: next departures to Gooty, Anantapur, Kurnool, Adoni, Guntakal "
              "and more, with bus type, route and which buses are free for women.",
              "పత్తికొండ బస్ స్టేషన్ టైమ్‌టేబుల్: గుత్తి, అనంతపురం, కర్నూలు, ఆదోని, గుంతకల్లు ఇతర ఊర్లకు తదుపరి బస్సులు, "
              "బస్సు రకం, మార్గం, మహిళలకు ఉచిత బస్సులు."),
    "cinemas": ("Movies in Pattikonda: theatres and shows",
                "పత్తికొండలో సినిమాలు: థియేటర్లు, షోలు",
                "Cinema halls in Pattikonda and confirmed show times.",
                "పత్తికొండ సినిమా థియేటర్లు, ధృవీకరించిన షో సమయాలు."),
    "education": ("Schools and colleges in Pattikonda",
                  "పత్తికొండలో పాఠశాలలు, కళాశాలలు",
                  "Schools and colleges in Pattikonda, Kurnool district.",
                  "పత్తికొండ పాఠశాలలు, కళాశాలలు."),
    "emergency": ("Emergency numbers for Pattikonda: ambulance, police, fire",
                  "పత్తికొండ అత్యవసర నంబర్లు: అంబులెన్స్, పోలీస్, ఫైర్",
                  "Ambulance 108, police 100, fire 101 and helpline numbers, plus hospitals and pharmacies open now in Pattikonda.",
                  "అంబులెన్స్ 108, పోలీస్ 100, ఫైర్ 101, హెల్ప్‌లైన్ నంబర్లు, పత్తికొండలో ఇప్పుడు తెరిచి ఉన్న ఆసుపత్రులు, మందుల షాపులు."),
    "doctors": ("Doctors in Pattikonda: OPD timings and specialities",
                "పత్తికొండ వైద్యులు: ఓపీడీ సమయాలు, విభాగాలు",
                "Doctors in Pattikonda with OPD timings, speciality and clinic phone numbers.",
                "పత్తికొండ వైద్యులు: ఓపీడీ సమయాలు, విభాగం, క్లినిక్ ఫోన్ నంబర్లు."),
    "weather": ("Pattikonda weather today and 7-day rain forecast",
                "పత్తికొండ వాతావరణం, 7 రోజుల వర్ష సూచన",
                "Today's weather in Pattikonda and the 7-day forecast, with rain alerts for farmers.",
                "పత్తికొండలో నేటి వాతావరణం, 7 రోజుల సూచన, రైతులకు వర్ష హెచ్చరికలు."),
    "services": ("Offices and services in Pattikonda",
                 "పత్తికొండలో కార్యాలయాలు, సేవలు",
                 "Government offices, banks, ATMs, hospitals and pharmacies in Pattikonda, with opening hours.",
                 "పత్తికొండ ప్రభుత్వ కార్యాలయాలు, బ్యాంకులు, ఏటీఎంలు, ఆసుపత్రులు, మందుల షాపులు — సమయాలతో."),
    "notices": ("Pattikonda notices: power cuts and water timings",
                "పత్తికొండ ప్రకటనలు: కరెంట్ కోతలు, నీటి సమయాలు",
                "Power cuts, water supply timings and road closures in Pattikonda.",
                "పత్తికొండలో కరెంట్ కోతలు, నీటి సరఫరా సమయాలు, రోడ్డు మూసివేతలు."),
    "updates": ("Pattikonda area updates: outages, roads, clinics and events",
                "పత్తికొండ ప్రాంత సమాచారం: కోతలు, రోడ్లు, క్లినిక్‌లు, కార్యక్రమాలు",
                "Current outages, road changes, clinic tokens, events and residents' posts in Pattikonda, each with its source and end time.",
                "పత్తికొండలో ప్రస్తుత కరెంట్, నీటి కోతలు, రోడ్డు మార్పులు, క్లినిక్ టోకెన్లు, కార్యక్రమాలు, ప్రజల పోస్టులు: ఆధారం, ముగిసే సమయంతో."),
    "events": ("Events in Pattikonda: festivals, jataras and the market day",
               "పత్తికొండ కార్యక్రమాలు: పండుగలు, జాతరలు",
               "Festivals, jataras, school events, the market day and local sports in Pattikonda.",
               "పత్తికొండలో పండుగలు, జాతరలు, పాఠశాల కార్యక్రమాలు, సంత రోజు, ఆటలు."),
    "jobs": ("Jobs in Pattikonda", "పత్తికొండలో ఉద్యోగాలు",
             "Job vacancies in and around Pattikonda, checked by editors before they appear.",
             "పత్తికొండ, చుట్టుపక్కల ఉద్యోగ ఖాళీలు."),
    "neighbourhood": ("My apartment", "నా అపార్ట్‌మెంట్", "Find nearby services, saved places and community updates in Kodigehalli.",
                      "కొడిగేహళ్లిలో సమీప సేవలు, సేవ్ చేసిన ప్రదేశాలు, స్థానిక సమాచారం."),
    "map": ("Map of Pattikonda", "పత్తికొండ మ్యాప్", "Shops, temples and places in Pattikonda on a map.",
            "పత్తికొండ దుకాణాలు, దేవాలయాలు, ప్రదేశాలు మ్యాప్‌లో."),
    "alerts": ("Phone alerts for Pattikonda", "పత్తికొండ ఫోన్ అలర్ట్‌లు",
               "Get power cut, water timing, tomato price and festival alerts on your phone.",
               "కరెంట్ కోత, నీటి సమయం, టమాటా ధర, పండుగల అలర్ట్‌లు మీ ఫోన్‌కు."),
    "news": ("News: cricket, Telugu cinema, AI and tech, jobs and trending", "వార్తలు: క్రికెట్, తెలుగు సినిమా, ఏఐ, ఉద్యోగాలు, ట్రెండింగ్",
             "Cricket, Telugu cinema, AI and technology, job notifications and trending headlines, linking to the original publishers.",
             "క్రికెట్, తెలుగు సినిమా, ఏఐ, టెక్నాలజీ, ఉద్యోగ నోటిఫికేషన్లు, ట్రెండింగ్ వార్తలు."),
    "tech": ("Tech & AI: free courses, open-source tools, AI news and job notifications", "టెక్ & ఏఐ: ఉచిత కోర్సులు, ఓపెన్-సోర్స్ టూల్స్, ఏఐ వార్తలు, ఉద్యోగాలు",
             "Learn AI and coding for free: government NPTEL/SWAYAM, Harvard CS50, freeCodeCamp and more, open-source tools, the latest AI news and job notifications.",
             "ఏఐ, కోడింగ్ ఉచితంగా నేర్చుకోండి: ప్రభుత్వ NPTEL/SWAYAM, హార్వర్డ్ CS50, freeCodeCamp, ఓపెన్-సోర్స్ టూల్స్, తాజా ఏఐ వార్తలు, ఉద్యోగ నోటిఫికేషన్లు."),
    "agri": ("Modern farming: natural farming, agri business ideas, free training and schemes", "ఆధునిక వ్యవసాయం: ప్రకృతి వ్యవసాయం, వ్యవసాయ వ్యాపార ఆలోచనలు, ఉచిత శిక్షణ, పథకాలు",
             "Farming for young people: natural and organic farming basics, small agri business ideas like mushrooms, vermicompost and drones, free government training, schemes and the latest farming news.",
             "యువత కోసం వ్యవసాయం: ప్రకృతి, సేంద్రియ వ్యవసాయం, పుట్టగొడుగులు, వర్మీకంపోస్ట్, డ్రోన్ల వంటి వ్యాపార ఆలోచనలు, ఉచిత ప్రభుత్వ శిక్షణ, పథకాలు, తాజా వ్యవసాయ వార్తలు."),
    "nipah": ("Nipah virus: precautions, symptoms and latest news", "నిపా వైరస్: జాగ్రత్తలు, లక్షణాలు, తాజా వార్తలు",
              "How Nipah spreads, the precautions to take (fruit, toddy, bats, caring for the sick), the symptoms, when to go to hospital, and the latest news from Telangana and Andhra Pradesh.",
              "నిపా ఎలా వ్యాపిస్తుంది, తీసుకోవాల్సిన జాగ్రత్తలు (పండ్లు, కల్లు, గబ్బిలాలు, రోగుల సంరక్షణ), లక్షణాలు, ఎప్పుడు ఆసుపత్రికి వెళ్లాలి, తెలంగాణ, ఆంధ్రప్రదేశ్ తాజా వార్తలు."),
    "feedback": ("Share your feedback", "మీ అభిప్రాయం చెప్పండి",
                 "Tell us what you like and what we should add next. It takes ten seconds.",
                 "మీకు ఏది నచ్చింది, ఇంకా ఏమి చేర్చాలో చెప్పండి. పది సెకన్లు చాలు."),
    "home-services": ("Plumbers, electricians and home services in Pattikonda", "పత్తికొండలో ప్లంబర్, ఎలక్ట్రీషియన్, ఇతర ఇంటి సేవలు",
                      "Book local plumbers, electricians, carpenters, painters, AC repair, beauticians and more by time slot. See ratings from residents and pay the worker directly.",
                      "ప్లంబర్, ఎలక్ట్రీషియన్, కార్పెంటర్, పెయింటర్, AC రిపేర్, బ్యూటీషియన్ ఇంకా మరెన్నో, మీకు నచ్చిన సమయానికి బుక్ చేయండి. ఊరివాళ్ల రేటింగ్‌లు చూడండి, పని అయ్యాక నేరుగా వాళ్లకే చెల్లించండి."),
    "90s": ("Remember the 90s? Pattikonda in the 1990s", "90ల జ్ఞాపకాలు: ఆనాటి పత్తికొండ",
            "Antenna on the roof, cassettes, STD booths, goli soda and street cricket. Tap what you remember, share an old photo of the town and try the 90s quiz.",
            "మేడ మీద యాంటెన్నా, క్యాసెట్లు, STD బూత్, గోలీ సోడా, వీధి క్రికెట్. మీకు గుర్తున్నవి నొక్కండి, ఊరి పాత ఫోటో పంపండి, 90ల క్విజ్ ఆడండి."),
    "learn": ("Learn: AI, online safety and fact-checking in Telugu and English",
              "నేర్చుకోండి: AI, ఆన్‌లైన్ భద్రత — తెలుగు, ఇంగ్లీషులో",
              "Plain-language guides to AI, UPI scams and checking viral messages, in Telugu and English.",
              "AI, UPI మోసాలు, వైరల్ మెసేజ్‌లను సరిచూడటంపై సులభమైన గైడ్‌లు."),
    "share-photos": ("Share old photos of Pattikonda", "పత్తికొండ పాత ఫోటోలు పంపండి",
                     "Help collect old photographs of Pattikonda, credited to you.",
                     "పత్తికొండ పాత ఫోటోలను సేకరించడంలో సహాయం చేయండి."),
    "contact": ("Contact Pattikonda", "సంప్రదించండి", "Suggest a listing, correct a location or offer a photo.",
                "జాబితా సూచించండి, సమాచారం సరిచేయండి, ఫోటో పంపండి."),
    "list-your-shop": ("List your shop on Pattikonda", "మీ దుకాణాన్ని చేర్చండి",
                       "A shop page you can share on WhatsApp, with hours, photos, call and directions buttons.",
                       "వాట్సాప్‌లో పంచుకోగల దుకాణ పేజీ."),
    "send-timings": ("Send your temple's or clinic's timings", "మీ గుడి లేదా క్లినిక్ సమయాలు పంపండి",
                     "For temples, churches, mosques and clinics in Pattikonda: send your opening times. Free. We call you before they are shown.",
                     "పత్తికొండలోని గుడులు, చర్చిలు, మసీదులు, క్లినిక్‌ల కోసం: మీ సమయాలు పంపండి. ఉచితం. చూపించే ముందు మేము ఫోన్ చేస్తాం."),
    "delete-my-data": ("Delete my data", "నా వివరాలు తొలగించండి",
                       "Remove a post, turn off alerts, or ask us to delete everything kept under your phone number.",
                       "పోస్టు తీసేయండి, అలర్ట్స్ ఆపండి, లేదా మీ ఫోన్ నంబర్‌పై ఉన్నవన్నీ తొలగించమని అడగండి."),
    "privacy": ("Privacy policy", "గోప్యతా విధానం", "What Pattikonda collects, why, and your choices.",
                "మేము ఏమి సేకరిస్తామో, ఎందుకో."),
    "search": ("Search Pattikonda", "వెతకండి", "Search shops, places and bus routes in Pattikonda.",
               "పత్తికొండలో దుకాణాలు, ప్రదేశాలు, బస్సులు వెతకండి."),
}

PAGES.update({
    "rentals": ("Houses, rooms and PGs to rent in Pattikonda", "పత్తికొండలో అద్దెకు ఇళ్లు, గదులు",
                "Houses, rooms, PGs and shops to rent in Pattikonda: rent, deposit, photos and the owner's number.",
                "పత్తికొండలో అద్దెకు ఇళ్లు, గదులు, పీజీలు, దుకాణాలు: అద్దె, అడ్వాన్స్, ఫోటోలు, యజమాని నంబర్."),
    "property": ("Property in Pattikonda: houses, plots and land for sale or rent", "పత్తికొండలో ఇళ్లు, స్థలాలు, భూములు: అమ్మకానికి, అద్దెకు",
                 "Houses, plots, agricultural land and shops for sale, and houses and rooms to rent in Pattikonda, with price, size, photos and the owner's number. Post free.",
                 "పత్తికొండలో అమ్మకానికి ఇళ్లు, ఇంటి స్థలాలు, వ్యవసాయ భూములు, దుకాణాలు; అద్దెకు ఇళ్లు, గదులు. ధర, కొలత, ఫోటోలు, యజమాని నంబర్. ఉచితంగా పెట్టండి."),
    "plots": ("Plots for sale in Pattikonda: house sites and layouts", "పత్తికొండలో అమ్మకానికి ఇంటి స్థలాలు",
              "House plots and new layouts for sale in Pattikonda: price, size in square yards, facing and the seller's number.",
              "పత్తికొండలో అమ్మకానికి ఇంటి స్థలాలు, కొత్త లేఅవుట్లు: ధర, గజాలు, ఫేసింగ్, అమ్మేవారి నంబర్."),
    "board": ("Pattikonda community board: lost and found, buy and sell",
              "పత్తికొండ కమ్యూనిటీ బోర్డు: పోయినవి-దొరికినవి, కొనుగోలు-అమ్మకం",
              "Lost and found, things for sale, wanted and to rent, and residents' notices in Pattikonda. Every post is checked by an editor.",
              "పత్తికొండలో పోయినవి, దొరికినవి, అమ్మకానికి, కావాలి, అద్దెకు, ప్రజల ప్రకటనలు. ప్రతి పోస్టును ఎడిటర్ పరిశీలిస్తారు."),
    "blood": ("Blood donors in Pattikonda: need blood or become a donor",
              "పత్తికొండ రక్తదాతలు: రక్తం కావాలా? దాతగా చేరండి",
              "Ask for blood for a patient and volunteers call matching donors, or join the private donor list. Donor details are never published.",
              "రోగికి రక్తం కావాలంటే అడగండి — వాలంటీర్లు సరిపోయే దాతలకు ఫోన్ చేస్తారు. లేదా దాతగా చేరండి. దాతల వివరాలు ఎప్పుడూ ప్రచురించబడవు."),
    "schemes": ("Government schemes for Pattikonda: who can apply and how",
                "ప్రభుత్వ పథకాలు: ఎవరు అర్హులు, ఎలా దరఖాస్తు చేయాలి",
                "PM-Kisan, Annadata Sukhibhava, NTR Bharosa pensions, Talliki Vandanam, free bus travel for women, Ayushman Bharat and more, explained with official links.",
                "పీఎం కిసాన్, అన్నదాత సుఖీభవ, ఎన్టీఆర్ భరోసా పింఛన్లు, తల్లికి వందనం, మహిళలకు ఉచిత బస్సు, ఆయుష్మాన్ భారత్ — అధికారిక లింకులతో సులభంగా."),
    "exams": ("Exam dates, hall tickets and results · Pattikonda",
              "పరీక్ష తేదీలు, హాల్ టికెట్లు, ఫలితాలు · పత్తికొండ",
              "SSC, intermediate, DSC, police and other exam dates, hall tickets and results, with links to the official websites.",
              "ఎస్‌ఎస్‌సీ, ఇంటర్, డీఎస్సీ, పోలీస్ ఇతర పరీక్షల తేదీలు, హాల్ టికెట్లు, ఫలితాలు — అధికారిక వెబ్‌సైట్ లింకులతో."),
    "towns": ("Towns and villages near Pattikonda", "పత్తికొండ చుట్టుపక్కల ఊళ్లు",
              "Tuggali, Jonnagiri, Maddikera, Devanakonda, Aspari, Krishnagiri, Veldurthi and Adoni: shops and services near Pattikonda.",
              "తుగ్గలి, జొన్నగిరి, మద్దికెర, దేవనకొండ, ఆస్పరి, కృష్ణగిరి, వెల్దుర్తి, ఆదోని: పత్తికొండ దగ్గరి దుకాణాలు, సేవలు."),
    "today": ("Good morning Pattikonda: today's prices, weather, power cuts and buses",
              "శుభోదయం పత్తికొండ: నేటి ధరలు, వాతావరణం, కరెంట్ కోతలు, బస్సులు",
              "Today in Pattikonda in one card: market prices, weather, power and water notices, events and buses. Share it on WhatsApp.",
              "ఒకే కార్డులో నేటి పత్తికొండ: మార్కెట్ ధరలు, వాతావరణం, కరెంట్, నీటి ప్రకటనలు, కార్యక్రమాలు, బస్సులు. వాట్సాప్‌లో పంపండి."),
    "wishes": ("Wishes and condolences · Pattikonda", "శుభాకాంక్షలు, శ్రద్ధాంజలి · పత్తికొండ",
               "Birthday, wedding and anniversary wishes, congratulations and condolences from Pattikonda families.",
               "పత్తికొండ కుటుంబాల పుట్టినరోజు, వివాహ, వార్షికోత్సవ శుభాకాంక్షలు, అభినందనలు, శ్రద్ధాంజలి."),
    "terms": ("Terms of use and grievances · Pattikonda", "వినియోగ నిబంధనలు, ఫిర్యాదులు · పత్తికొండ",
              "Rules for using the Pattikonda website and posting on it, and how to contact the grievance officer.",
              "పత్తికొండ వెబ్‌సైట్ వినియోగ నియమాలు, పోస్టింగ్ నియమాలు, గ్రీవెన్స్ అధికారిని సంప్రదించే విధానం."),
    "local-news": ("Local news from Pattikonda", "పత్తికొండ స్థానిక వార్తలు",
                   "News sent in by Pattikonda residents and checked by our editors: schools, sports, health, farming and town events.",
                   "పత్తికొండ ప్రజలు పంపిన, ఎడిటర్లు పరిశీలించిన వార్తలు: పాఠశాలలు, క్రీడలు, ఆరోగ్యం, వ్యవసాయం, ఊరి విశేషాలు."),
    "sports": ("Local cricket and kabaddi tournaments · Pattikonda", "స్థానిక క్రికెట్, కబడ్డీ టోర్నమెంట్లు · పత్తికొండ",
               "Fixtures, live scores and results of cricket, kabaddi and volleyball tournaments in and around Pattikonda.",
               "పత్తికొండ చుట్టుపక్కల క్రికెట్, కబడ్డీ, వాలీబాల్ టోర్నమెంట్ల మ్యాచ్‌లు, లైవ్ స్కోర్లు, ఫలితాలు."),
    "offers": ("Offers from Pattikonda shops", "పత్తికొండ దుకాణాల ఆఫర్లు",
               "Current sales, discounts and festival offers from shops in Pattikonda.",
               "పత్తికొండ దుకాణాల ప్రస్తుత సేల్స్, డిస్కౌంట్లు, పండుగ ఆఫర్లు."),
    "advertise": ("Grow your business with Pattikonda", "పత్తికొండతో మీ వ్యాపారం పెంచుకోండి",
                  "Offers in the live feed, a featured shop listing, and the morning card sponsor: prices and how to book.",
                  "లైవ్ ఫీడ్‌లో ఆఫర్లు, ఫీచర్డ్ దుకాణం, ఉదయం కార్డు స్పాన్సర్: ధరలు, బుక్ చేసే విధానం."),
    "weddings": ("Weddings in Pattikonda: function halls and services", "పత్తికొండలో పెళ్లిళ్లు: ఫంక్షన్ హాళ్లు, సేవలు",
                 "Function halls with free dates, caterers, tent houses, photographers, purohits, band and bridal makeup in Pattikonda.",
                 "పత్తికొండలో ఖాళీ తేదీలతో ఫంక్షన్ హాళ్లు, క్యాటరర్లు, టెంట్ హౌస్‌లు, ఫోటోగ్రాఫర్లు, పురోహితులు, బ్యాండ్, పెళ్లి మేకప్."),
    "farmers": ("Farmer corner: spray and sowing advice, MSP", "రైతు మూల: పిచికారీ, విత్తనం సలహాలు, మద్దతు ధర",
                "Today's farm advice from the Pattikonda weather forecast, minimum support prices and procurement centre dates.",
                "పత్తికొండ వాతావరణ సూచన ఆధారంగా నేటి వ్యవసాయ సలహాలు, కనీస మద్దతు ధరలు, కొనుగోలు కేంద్రాల తేదీలు."),
    "farm-hire": ("Tractor and harvester hire, farm workers · Pattikonda", "ట్రాక్టర్, హార్వెస్టర్ అద్దెకు, వ్యవసాయ కూలీలు · పత్తికొండ",
                  "Hire a tractor, harvester, sprayer or rotavator near Pattikonda, and find farm workers or work.",
                  "పత్తికొండ దగ్గర ట్రాక్టర్, హార్వెస్టర్, స్ప్రేయర్, రోటవేటర్ అద్దెకు; వ్యవసాయ కూలీలు, పనులు."),
    "banks": ("Banks in Pattikonda with IFSC codes", "పత్తికొండ బ్యాంకులు, IFSC కోడ్‌లు",
              "Every bank branch in Pattikonda and nearby with its IFSC and MICR code, address and phone: SBI, Union Bank, HDFC, co-operative bank.",
              "పత్తికొండ, చుట్టుపక్కల బ్యాంకు శాఖల IFSC, MICR కోడ్‌లు, చిరునామా, ఫోన్: ఎస్‌బీఐ, యూనియన్ బ్యాంక్, హెచ్‌డీఎఫ్‌సీ, సహకార బ్యాంక్."),
    "directory": ("Pattikonda at a glance: PIN code, offices and services", "పత్తికొండ ఒక్క చూపులో: పిన్ కోడ్, కార్యాలయాలు, సేవలు",
                  "Pattikonda's PIN code (518380), STD code (08520), and its post office, government offices, Sachivalayams, MeeSeva and Aadhaar centres, ration shops, gas and petrol.",
                  "పత్తికొండ పిన్ కోడ్ (518380), STD కోడ్ (08520), పోస్టాఫీస్, ప్రభుత్వ కార్యాలయాలు, సచివాలయాలు, మీసేవ, ఆధార్, రేషన్, గ్యాస్, పెట్రోల్."),
    "guides": ("How-to guides for Pattikonda: certificates, documents and Autopay", "పత్తికొండ గైడ్‌లు: సర్టిఫికెట్లు, పత్రాలు, ఆటోపే",
               "Step by step: income and caste certificates, Aadhaar update, birth and death certificates, land records, and how to see and stop all your Autopays.",
               "దశలవారీగా: ఆదాయ, కుల సర్టిఫికెట్లు, ఆధార్ అప్‌డేట్, జనన, మరణ పత్రాలు, భూమి రికార్డులు, మీ ఆటోపేలన్నీ చూడడం, ఆపడం."),
    "ask": ("Ask the town · Pattikonda questions and answers", "ఊరిని అడగండి · పత్తికొండ ప్రశ్నలు, జవాబులు",
            "Ask Pattikonda: which doctor, which office, which bus. Answers from residents and our editors.",
            "పత్తికొండను అడగండి: ఏ డాక్టర్, ఏ కార్యాలయం, ఏ బస్సు. ప్రజలు, ఎడిటర్ల జవాబులు."),
    "missing": ("Missing person or animal · Pattikonda", "తప్పిపోయిన వ్యక్తి లేదా పశువు · పత్తికొండ",
                "Help find a missing person or animal near Pattikonda. Call the family if you have seen them.",
                "పత్తికొండ దగ్గర తప్పిపోయిన వ్యక్తి లేదా పశువును కనుగొనడంలో సహాయం చేయండి."),
    "polls": ("Town polls · Pattikonda", "ఊరి అభిప్రాయ సేకరణ · పత్తికొండ",
              "Have your say on questions about Pattikonda. One vote each.", "పత్తికొండ విషయాలపై మీ అభిప్రాయం చెప్పండి. ఒక్కరికి ఒక ఓటు."),
    "journey": ("Plan a journey by bus and train from Pattikonda", "పత్తికొండ నుండి బస్సు, రైలు ప్రయాణ ప్రణాళిక",
                "How to get there by bus and train, with where to change: departures from every town on the site, worked out on your phone.",
                "బస్సు, రైలులో ఎలా వెళ్ళాలి, ఎక్కడ మారాలి: సైట్‌లోని అన్ని ఊళ్ల బయలుదేరే సమయాలతో, మీ ఫోన్‌లోనే."),
    "sankranti": ("Sankranti 2027: Bhogi 14, Sankranti 15, Kanuma 16 January", "సంక్రాంతి 2027: భోగి జనవరి 14, సంక్రాంతి 15, కనుమ 16",
                  "Bhogi 14, Sankranti 15 and Kanuma 16 January 2027: greeting pictures with your family's name, the muggulu photo contest, events and trips.",
                  "భోగి జనవరి 14, సంక్రాంతి 15, కనుమ 16: మీ కుటుంబం పేరుతో శుభాకాంక్షల చిత్రం, ముగ్గుల ఫోటో పోటీ, కార్యక్రమాలు, యాత్రలు."),
    "shivaratri": ("Maha Shivaratri 2027: 6 March, Shiva temples near Pattikonda", "మహా శివరాత్రి 2027: మార్చి 6, పత్తికొండకు దగ్గరి శివాలయాలు",
                   "Maha Shivaratri is on Saturday, 6 March 2027. Shiva temples near Pattikonda with distances, a greeting picture with your family's name, and local programmes.",
                   "మహా శివరాత్రి 2027 మార్చి 6, శనివారం. పత్తికొండకు దగ్గరి శివాలయాలు, దూరాలు, మీ కుటుంబం పేరుతో శుభాకాంక్షల చిత్రం, కార్యక్రమాలు."),
    "distance": ("Road distances from Pattikonda", "పత్తికొండ నుండి రోడ్డు దూరాలు",
                 "Road distances from Pattikonda to nearby towns and temples, measured on OpenStreetMap roads.",
                 "పత్తికొండ నుండి దగ్గరి ఊళ్లు, ఆలయాలకు రోడ్డు దూరాలు, ఓపెన్‌స్ట్రీట్‌మ్యాప్ రోడ్ల మీద కొలిచినవి."),
    "whatsapp-sim": ("WhatsApp SIM rule from 1 January 2027: what to do", "వాట్సాప్ సిమ్ నియమం 2027: నేను ఏం చేయాలి?",
                     "WhatsApp is not closing on 1 January 2027. What the SIM binding rule means if your SIM is in this phone, in another phone, lost, or you use a computer, and how to spot fake calls.",
                     "జనవరి 1న వాట్సాప్ ఆగిపోదు. సిమ్ ఈ ఫోన్‌లో ఉన్నా, వేరే ఫోన్‌లో ఉన్నా, పోయినా, కంప్యూటర్‌లో వాడినా ఏం చేయాలి, నకిలీ కాల్స్‌ను ఎలా గుర్తించాలి."),
    "ugadi": ("Ugadi 2027: 7 April, Plavanga new year, greeting picture", "ఉగాది 2027: ఏప్రిల్ 7, శ్రీ ప్లవంగ నామ సంవత్సరం",
              "Ugadi is on Wednesday, 7 April 2027. The new year Plavanga, the six tastes of Ugadi pachadi, a greeting picture with your family's name, and temples near Pattikonda.",
              "ఉగాది 2027 ఏప్రిల్ 7, బుధవారం. ఉగాది పచ్చడిలో ఆరు రుచులు, మీ కుటుంబం పేరుతో శుభాకాంక్షల చిత్రం, పత్తికొండకు దగ్గరి ఆలయాలు, కార్యక్రమాలు."),
    "trips": ("Family trips: Hyderabad, Vizag, Bengaluru, Vijayawada", "కుటుంబ యాత్రలు: హైదరాబాద్, విశాఖ, బెంగళూరు, విజయవాడ",
              "Ready day plans for family trips to Hyderabad, Visakhapatnam and Araku, Bengaluru and Mysuru, and Vijayawada, with maps, opening hours and a budget.",
              "హైదరాబాద్, విశాఖపట్నం, అరకు, బెంగళూరు, మైసూరు, విజయవాడ కుటుంబ యాత్రల రోజువారీ ప్లాన్లు: మ్యాప్‌లు, తెరిచే వేళలు, బడ్జెట్‌తో."),
    "help-check": ("Help check · Pattikonda", "సరిచూడటంలో సహాయం · పత్తికొండ",
                   "Is this shop or place still there? Residents' answers put places on the site.",
                   "ఈ దుకాణం, ప్రదేశం ఇంకా ఉందా? ప్రజల జవాబులతో ప్రదేశాలు సైట్‌లోకి వస్తాయి."),
    "add-place": ("Add a shop or service · Pattikonda", "దుకాణం లేదా సేవను చేర్చండి · పత్తికొండ",
                  "Add a shop or local service that isn't on the site. When residents agree it's there, it is published.",
                  "సైట్‌లో లేని దుకాణం లేదా సేవను చేర్చండి. నివాసితులు ఒప్పుకుంటే ప్రచురిస్తాం."),
    "invite": ("Invite your neighbours to Mana Ooru Pattikonda", "మన ఊరు పత్తికొండకు మీ ఇరుగుపొరుగును ఆహ్వానించండి",
               "Make a link to send to neighbours and see how many used it. No account, and no names or numbers are kept.",
               "ఇరుగుపొరుగుకు పంపే లింక్ చేయండి, ఎంతమంది వాడారో చూడండి. ఖాతా అక్కర్లేదు, పేర్లు, నంబర్లు ఉంచము."),
    "volunteer": ("Become Pattikonda's editor", "పత్తికొండ ఎడిటర్ అవ్వండి",
                  "Help keep your town's shops, numbers and bus times right, from your phone, an hour or two a week.",
                  "మీ ఊరి దుకాణాలు, నంబర్లు, బస్సు సమయాలను సరిగ్గా ఉంచడంలో సాయం చేయండి, ఫోన్ నుండే."),
    "gold": ("Gold and silver rate today in Pattikonda", "పత్తికొండలో నేటి బంగారం, వెండి ధర",
             "Today's 22 carat and 24 carat gold rate per gram and silver rate per kg, as given by Pattikonda's jewellers, with the trend.",
             "పత్తికొండ బంగారు దుకాణాలు ఇచ్చిన నేటి 22, 24 క్యారెట్ బంగారం (గ్రాము), వెండి (కిలో) ధరలు, ధోరణితో."),
    "links": ("Pattikonda: today's prices, property, jobs and more", "పత్తికొండ: నేటి ధరలు, ఇళ్లు, స్థలాలు, ఉద్యోగాలు",
              "Every useful page for Pattikonda in one place: today's card, market and gold prices, property, jobs and events.",
              "పత్తికొండకు ఉపయోగపడే పేజీలన్నీ ఒకే చోట: నేటి కార్డు, మార్కెట్, బంగారం ధరలు, ఇళ్లు, ఉద్యోగాలు, కార్యక్రమాలు."),
    "owner": ("Update your shop", "మీ దుకాణం వివరాలు మార్చండి", "Private page for shop owners.", "దుకాణ యజమానుల కోసం ప్రైవేట్ పేజీ."),
    "holidays": ("Holidays and festivals in Pattikonda this year", "పత్తికొండ సెలవులు, పండుగలు",
                 "Andhra Pradesh government holidays, optional holidays, bank holidays and festival days for the year, with the next holiday.",
                 "ఈ ఏడాది ఆంధ్రప్రదేశ్ ప్రభుత్వ సెలవులు, ఐచ్ఛిక సెలవులు, బ్యాంకు సెలవులు, పండుగ రోజులు."),
    "trains": ("Train timings at Pattikonda's nearest station", "పత్తికొండ దగ్గరి స్టేషన్ రైళ్ల సమయాలు",
               "Trains stopping at the station: arrival and departure times, days and platform, from the railway timetable.",
               "స్టేషన్‌లో ఆగే రైళ్లు: రాక, బయలుదేరే సమయాలు, రోజులు, ప్లాట్‌ఫాం."),
    "pilgrimage": ("Pilgrimage & Festival Updates", "పుణ్యక్షేత్రాలు, ఉత్సవ సమాచారం",
                   "Find places near Tirumala temple, festival notices and guides to Srisailam, Mantralayam and Yaganti.",
                   "తిరుమల ఆలయం సమీపంలోని ప్రదేశాలు, ఉత్సవ ప్రకటనలు, శ్రీశైలం, మంత్రాలయం, యాగంటి సమాచారం."),
    "tirumala": ("Tirumala darshan: how to book TTD tickets, and TTD news", "తిరుమల దర్శనం: టీటీడీ టికెట్లు ఎలా బుక్ చేయాలి, టీటీడీ వార్తలు",
                 "How to get Tirumala darshan: free SSD tokens, ₹300 special entry, seniors, sevas and rooms; when TTD opens bookings; and the latest TTD news.",
                 "తిరుమల దర్శనం ఎలా: ఉచిత ఎస్ఎస్‌డీ టోకెన్లు, ₹300 ప్రత్యేక ప్రవేశం, వృద్ధులు, సేవలు, గదులు; టీటీడీ బుకింగ్ తేదీలు; తాజా టీటీడీ వార్తలు."),
    "mantralayam-route": ("Going to Mantralayam? Stop at Pattikonda on the way", "మంత్రాలయం వెళ్తున్నారా? దారిలో పత్తికొండలో ఆగండి",
                          "For pilgrims from Bengaluru and Karnataka passing through Pattikonda to Mantralayam: veg meals, petrol, ATMs, hospitals, buses and emergency numbers, in Kannada, English and Telugu.",
                          "బెంగళూరు, కర్ణాటక నుంచి పత్తికొండ మీదుగా మంత్రాలయం వెళ్లే భక్తులకు: శాకాహార భోజనం, పెట్రోల్, ఏటీఎంలు, ఆసుపత్రులు, బస్సులు, అత్యవసర నంబర్లు."),
    "deadlines": ("Last dates to apply: exams, admissions, schemes and cards", "దరఖాస్తు చివరి తేదీలు: పరీక్షలు, అడ్మిషన్లు, పథకాలు, కార్డులు",
                  "Last dates for exam applications, school and college admissions, government schemes and card updates, each checked on the official website, with reminders on your phone.",
                  "పరీక్ష దరఖాస్తులు, అడ్మిషన్లు, ప్రభుత్వ పథకాలు, కార్డుల అప్‌డేట్ల చివరి తేదీలు — అధికారిక వెబ్‌సైట్‌లో సరిచూసినవి, ఫోన్‌లో రిమైండర్లతో."),
    "society": ("Apartment and society notices", "అపార్ట్‌మెంట్, సొసైటీ ప్రకటనలు", "Private page for residents' associations.", "నివాసితుల సంఘాల కోసం ప్రైవేట్ పేజీ."),
    "report": ("Report a problem in Pattikonda", "పత్తికొండలో సమస్య తెలియజేయండి",
               "Power cut, no water or a blocked road? Tell the town. Editors check every report before it is shown.",
               "కరెంట్ కోత, నీళ్లు రాకపోవడం, రోడ్డు మూసివేత? ఊరికి తెలియజేయండి. ప్రతి నివేదిక ఎడిటర్లు సరిచూస్తారు."),
    "instagram": ("Pattikonda on Instagram", "ఇన్‌స్టాగ్రామ్‌లో పత్తికొండ",
                  "Photos and reels about Pattikonda from people in town, picked by our editors. Send us a post you liked.",
                  "ఊరి వాళ్లు పెట్టిన పత్తికొండ ఫోటోలు, రీల్స్ — మా ఎడిటర్లు ఎంచుకున్నవి. మీకు నచ్చిన పోస్ట్ మాకు పంపండి."),
    "issues": ("Local issues in Pattikonda: streetlights, garbage, roads", "పత్తికొండలో స్థానిక సమస్యలు: వీధి దీపాలు, చెత్త, రోడ్లు",
               "Things that stay broken in town, reported by residents and checked by an editor. See what happened, say you see it too, or report one.",
               "ఊరిలో పాడైపోయి ఉన్నవి: ప్రజలు తెలిపినవి, ఎడిటర్ సరిచూసినవి. ఏం జరిగిందో చూడండి, మీరూ చూశారని చెప్పండి, లేదా కొత్తది తెలియజేయండి."),
    "temple-trip": ("Plan a temple trip: Tirumala, Srisailam, Arunachalam and more", "ఆలయ యాత్ర ప్లాన్: తిరుమల, శ్రీశైలం, అరుణాచలం, మరిన్ని",
                    "Plan a family temple trip from town: distance, darshan hours, weather, official booking sites and your own cost estimate.",
                    "ఊరి నుంచి కుటుంబంతో ఆలయ యాత్ర: దూరం, దర్శన సమయాలు, వాతావరణం, అధికారిక బుకింగ్ సైట్లు, మీ సొంత ఖర్చు అంచనా."),
    "shopping-list": ("Shopping list", "కొనుగోలు జాబితా", "Your shopping list, kept on your phone, with prices from shops that list them here.",
                      "మీ ఫోన్‌లోనే ఉండే కొనుగోలు జాబితా, ఇక్కడ ధరలు ఇచ్చిన దుకాణాల వివరాలతో."),
    "clinic-token": ("Clinic token", "క్లినిక్ టోకెన్", "Private page for clinics.", "క్లినిక్‌ల కోసం ప్రైవేట్ పేజీ."),
    "this-week": ("This week in Pattikonda", "ఈ వారం పత్తికొండ",
                  "The week in Pattikonda in one message: last dates to apply, weather, holidays, events and notices. New every Monday, ready to forward.",
                  "ఒకే సందేశంలో ఈ వారం పత్తికొండ: దరఖాస్తు చివరి తేదీలు, వాతావరణం, సెలవులు, కార్యక్రమాలు, ప్రకటనలు. ప్రతి సోమవారం కొత్తది."),
    "ad-report": ("Advertiser report", "ప్రకటనదారుల నివేదిక", "Private page for advertisers.", "ప్రకటనదారుల కోసం ప్రైవేట్ పేజీ."),
    "metro": ("Namma Metro route planner: stations, changes and travel time", "నమ్మ మెట్రో మార్గం: స్టేషన్లు, మారే చోటు, ప్రయాణ సమయం",
              "Plan a Namma Metro trip in Bengaluru: type any two stations (spelling mistakes are fine) to see the line, where to change trains, the number of stops and the rough travel time.",
              "బెంగళూరు నమ్మ మెట్రో ప్రయాణం: రెండు స్టేషన్ల పేర్లు టైప్ చేస్తే లైను, ఎక్కడ మారాలి, ఎన్ని స్టాపులు, సుమారు సమయం."),
    "play": ("Padham: the daily word game", "పదం: రోజువారీ పదాల ఆట",
             "One word a day for the whole town: an emoji clue and shuffled letters. Beat the clock, keep your streak and share your score.",
             "ఊరంతటికీ రోజుకో పదం: ఎమోజీ సూచన, కలిపిన అక్షరాలు. సమయంతో పోటీ పడండి, మీ వరుసను కొనసాగించండి, స్కోరు షేర్ చేయండి."),
    "me": ("My badges", "నా బ్యాడ్జ్‌లు", "Your streaks, scores and badges, kept on your phone.", "మీ వరుసలు, స్కోర్లు, బ్యాడ్జ్‌లు, మీ ఫోన్‌లోనే."),
    "quiz": ("Town quiz: 5 questions about Pattikonda, new every Monday", "ఊరి క్విజ్: పత్తికొండ గురించి 5 ప్రశ్నలు, ప్రతి సోమవారం కొత్తవి",
             "How well do you know Pattikonda? Five questions about this week's prices, buses, holidays and places. Beat the town and share your score.",
             "పత్తికొండ మీకెంత తెలుసు? ఈ వారం ధరలు, బస్సులు, సెలవులు, ప్రదేశాల గురించి ఐదు ప్రశ్నలు. ఊరిని ఓడించి మీ స్కోరు షేర్ చేయండి."),
    "photo-contest": ("Photo contest: this week's theme, vote for your favourite", "ఫోటో పోటీ: ఈ వారం అంశం, మీకు నచ్చిన ఫోటోకు ఓటు వేయండి",
                      "A new theme every week: send your best photo of Pattikonda, vote for your favourite, and see the winners.",
                      "ప్రతి వారం కొత్త అంశం: పత్తికొండ మీ ఉత్తమ ఫోటో పంపండి, నచ్చిన ఫోటోకు ఓటు వేయండి, విజేతలను చూడండి."),
    "get-a-website": ("Websites, apps and AI projects: for shops and freelance", "వెబ్‌సైట్లు, యాప్‌లు, AI ప్రాజెక్టులు: షాపులకు, ఫ్రీలాన్స్",
                      "Websites and mobile apps for shops, clinics and schools, and freelance full-stack and AI projects (React, FastAPI, PostgreSQL, chatbots, WhatsApp bots, Rust) for companies anywhere.",
                      "షాపులు, క్లినిక్‌లు, స్కూళ్ల కోసం వెబ్‌సైట్లు, యాప్‌లు; ఎక్కడి కంపెనీలకైనా ఫ్రీలాన్స్ ఫుల్-స్టాక్, AI ప్రాజెక్టులు (React, FastAPI, చాట్‌బాట్‌లు, వాట్సాప్ బాట్‌లు, Rust)."),
    "timings": ("Rahu kalam today in Pattikonda, sunrise and sunset", "నేటి రాహుకాలం పత్తికొండ, సూర్యోదయం, సూర్యాస్తమయం",
                "Today's Rahu kalam, Yamagandam and Gulika kalam in Pattikonda, with sunrise and sunset times for the week.",
                "పత్తికొండలో నేటి రాహుకాలం, యమగండం, గుళిక కాలం, ఈ వారం సూర్యోదయ సూర్యాస్తమయ సమయాలు."),
})

# Every route the app serves (first path segment -> allowed number of further segments).
ROUTES: dict[str, set[int]] = {
    "": {0}, "about": {0}, "stories": {0}, "contact": {0}, "report": {0}, "instagram": {0}, "search": {0}, "shops": {0, 1}, "education": {0, 1},
    "cinemas": {0, 1}, "places": {1}, "buses": {0, 1}, "news": {0, 1}, "learn": {0, 1}, "market-prices": {0, 1},
    "temples": {0, 1}, "visit": {0, 1, 2}, "emergency": {0}, "weather": {0}, "doctors": {0}, "events": {0, 1},
    "privacy": {0}, "delete-my-data": {0}, "services": {0}, "notices": {0}, "updates": {0}, "issues": {0, 1}, "alerts": {0}, "jobs": {0, 1}, "map": {0}, "neighbourhood": {0}, "share-photos": {0},
    "list-your-shop": {0, 2}, "admin": {0},
    "terms": {0}, "posters": {0}, "today": {0}, "wishes": {0, 1}, "board": {0, 1}, "rentals": {0, 1}, "property": {0, 1}, "plots": {0}, "blood": {0}, "schemes": {0, 1}, "exams": {0}, "towns": {0, 1}, "owner": {0, 1}, "your-shop": {1}, "send-timings": {0, 1},
    "ad-report": {0}, "timings": {0}, "holidays": {0}, "clinic-token": {0}, "shopping-list": {0}, "this-week": {0}, "trains": {0}, "pilgrimage": {0}, "temple-trip": {0}, "tirumala": {0}, "mantralayam-route": {0}, "tech": {0}, "agri": {0}, "nipah": {0}, "90s": {0}, "home-services": {0, 1, 2}, "feedback": {0}, "deadlines": {0}, "society": {0, 1}, "metro": {0, 1}, "play": {0}, "quiz": {0}, "me": {0}, "photo-contest": {0}, "get-a-website": {0},
    "sankranti": {0}, "whatsapp-sim": {0}, "shivaratri": {0}, "ugadi": {0}, "distance": {0, 1}, "local-news": {0, 1}, "sports": {0, 1}, "offers": {0}, "advertise": {0}, "weddings": {0}, "farmers": {0}, "farm-hire": {0}, "banks": {0, 1}, "directory": {0}, "guides": {0, 1}, "ask": {0, 1}, "missing": {0, 1}, "polls": {0}, "help-check": {0}, "journey": {0, 1}, "trips": {0, 1}, "add-place": {0}, "volunteer": {0}, "invite": {0, 1}, "gold": {0}, "links": {0}, "pin": {0},
    "near": {0, 1, 2},
}

NAV = [("", "Home", "హోమ్"), ("about", "About Pattikonda", "పత్తికొండ గురించి"), ("market-prices", "Tomato price", "టమాటా ధర"), ("temples", "Temples", "దేవాలయాలు"),
       ("visit", "Places to visit", "దర్శనీయ స్థలాలు"), ("shops", "Shops", "దుకాణాలు"), ("doctors", "Doctors", "వైద్యులు"),
       ("buses", "Buses", "బస్సులు"), ("emergency", "Emergency", "అత్యవసరం"), ("weather", "Weather", "వాతావరణం"),
       ("notices", "Notices", "ప్రకటనలు"), ("events", "Events", "కార్యక్రమాలు"), ("stories", "Stories", "కథలు"),
       ("learn", "Learn", "నేర్చుకోండి"), ("news", "News", "వార్తలు")]


@dataclass
class Page:
    title: str
    description: str
    found: bool = True
    image: str | None = None
    noindex: bool = False
    canonical_path: str | None = None
    jsonld: list[dict] = field(default_factory=list)
    body: str = ""  # main content HTML (already escaped)
    crumbs: list[tuple[str, str]] = field(default_factory=list)  # (name, path)


# For other towns, pages whose Pattikonda wording names specific places or facts get plain wording;
# every other page simply uses the town's name.
GENERIC = {
    "": ("Mana Ooru {town} ({te}): market prices, shops, temples and buses",
         "మన ఊరు {te} ({town}): మార్కెట్ ధరలు, దుకాణాలు, దేవాలయాలు, బస్సులు",
         "{town} town guide in English and Telugu: market prices, temples, shops, doctors, buses, emergency numbers and town notices.",
         "{te} పట్టణ సమాచారం తెలుగు, ఇంగ్లీషులో: మార్కెట్ ధరలు, దేవాలయాలు, దుకాణాలు, వైద్యులు, బస్సులు, అత్యవసర నంబర్లు, ప్రకటనలు."),
    "about": ("About {town}", "{te} గురించి", "About {town}, {district} district: its history, photos and facts.",
              "{te} గురించి: చరిత్ర, ఫోటోలు, వివరాలు."),
    "stories": ("Stories of {town} and around", "{te} కథలు", "Sourced stories from {town} and nearby.", "{te}, చుట్టుపక్కల కథలు."),
    "visit": ("Places to visit near {town}", "{te} దగ్గర దర్శనీయ స్థలాలు",
              "Temples, forts and pilgrimage places within a day's reach of {town}, with suggested trips.",
              "{te} నుండి ఒక రోజులో చూడగలిగే దేవాలయాలు, కోటలు, పుణ్యక్షేత్రాలు."),
    "buses": ("{town} bus timings: next buses", "{te} బస్సు సమయాలు",
              "Bus timetable from {town} bus station: next departures and every route.",
              "{te} బస్ స్టేషన్ నుండి బస్సు సమయాలు: తదుపరి బస్సులు, అన్ని మార్గాలు."),
    "trains": ("{town} train timings: next trains at the station", "{te} రైళ్ల సమయాలు",
               "Trains at the {town} railway station: the next trains, arrival and departure times, days and platform, from the railway timetable.",
               "{te} రైల్వే స్టేషన్‌లో తదుపరి రైళ్లు, రాక, బయలుదేరే సమయాలు, రోజులు, ప్లాట్‌ఫాం."),
    "this-week": ("This week in {town}", "ఈ వారం {te}",
                  "The week in {town} in one message: last dates to apply, weather, holidays, events and notices. New every Monday, ready to forward.",
                  "ఒకే సందేశంలో ఈ వారం {te}: దరఖాస్తు చివరి తేదీలు, వాతావరణం, సెలవులు, కార్యక్రమాలు, ప్రకటనలు. ప్రతి సోమవారం కొత్తది."),
    "holidays": ("Holidays and festivals in {town} this year", "{te} సెలవులు, పండుగలు",
                 "Government holidays, optional holidays, bank holidays and festival days in {town} for the year, with the next holiday.",
                 "ఈ ఏడాది {te} ప్రభుత్వ సెలవులు, బ్యాంకు సెలవులు, పండుగ రోజులు."),
    "timings": ("Rahu kalam today in {town}, sunrise and sunset", "నేటి రాహుకాలం {te}, సూర్యోదయం, సూర్యాస్తమయం",
                "Today's Rahu kalam, Yamagandam and Gulika kalam in {town}, with sunrise and sunset times for the week.",
                "{te}లో నేటి రాహుకాలం, యమగండం, గుళిక కాలం, ఈ వారం సూర్యోదయ సూర్యాస్తమయ సమయాలు."),
    "rentals": ("Houses, rooms and PGs to rent in {town}", "{te}లో అద్దెకు ఇళ్లు, గదులు",
                "Houses, rooms, PGs and shops to rent in {town}, by area: rent, deposit, photos and the owner's number.",
                "{te}లో అద్దెకు ఇళ్లు, గదులు, పీజీలు, దుకాణాలు: అద్దె, అడ్వాన్స్, యజమాని నంబర్."),
    "property": ("Property in {town}: houses, plots and land for sale or rent", "{te}లో ఇళ్లు, స్థలాలు, భూములు: అమ్మకానికి, అద్దెకు",
                 "Houses, plots, land and shops for sale, and houses and rooms to rent in {town}, with price, size, photos and the owner's number.",
                 "{te}లో అమ్మకానికి ఇళ్లు, స్థలాలు, భూములు; అద్దెకు ఇళ్లు, గదులు."),
    "plots": ("Plots for sale in {town}: house sites and layouts", "{te}లో అమ్మకానికి ఇంటి స్థలాలు",
              "House plots and new layouts for sale in {town}: price, size, facing and the seller's number.",
              "{te}లో అమ్మకానికి ఇంటి స్థలాలు, కొత్త లేఅవుట్లు."),
    "towns": ("Towns and villages near {town}", "{te} చుట్టుపక్కల ఊళ్లు",
              "Shops and services in the villages and mandals near {town}.", "{te} చుట్టుపక్కల గ్రామాల దుకాణాలు, సేవలు."),
    "directory": ("{town} at a glance: offices and services", "{te} ఒక్క చూపులో",
                  "{town}'s key facts, government offices, MeeSeva and Aadhaar centres, hospitals, pharmacies and more.",
                  "{te} ముఖ్య వివరాలు, ప్రభుత్వ కార్యాలయాలు, మీసేవ, ఆధార్ కేంద్రాలు, ఆసుపత్రులు."),
}


# Kannada titles and descriptions of a Kannada town's (Bengaluru's) section pages, for search engines.
# Only pages listed here get a Kannada address (?lang=kn) in the sitemap; the rest stay English-only.
# To be checked by a native speaker.
KN_PAGES: dict[str, tuple[str, str]] = {
    "market-prices": ("ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು", "ತರಕಾರಿ ಮತ್ತು ಬೆಳೆಗಳ ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು"),
    "sankranti": ("ಸಂಕ್ರಾಂತಿ 2027: ಶುಭಾಶಯ, ರಂಗೋಲಿ ಸ್ಪರ್ಧೆ, ಪ್ರವಾಸ",
                  "ಸಂಕ್ರಾಂತಿ 15 ಜನವರಿ 2027: ನಿಮ್ಮ ಕುಟುಂಬದ ಹೆಸರಿನ ಶುಭಾಶಯ ಚಿತ್ರ, ರಂಗೋಲಿ ಫೋಟೋ ಸ್ಪರ್ಧೆ, ಕಾರ್ಯಕ್ರಮಗಳು, ಪ್ರವಾಸಗಳು."),
    "exams": ("ಪರೀಕ್ಷೆ ದಿನಾಂಕ, ಪ್ರವೇಶ ಪತ್ರ, ಫಲಿತಾಂಶ",
              "SSLC, ಪಿಯುಸಿ ಮತ್ತು ಇತರ ಪರೀಕ್ಷೆಗಳ ದಿನಾಂಕ, ಪ್ರವೇಶ ಪತ್ರ, ಫಲಿತಾಂಶ, ಅಧಿಕೃತ ಜಾಲತಾಣದ ಕೊಂಡಿಗಳೊಂದಿಗೆ."),
    "shivaratri": ("ಮಹಾ ಶಿವರಾತ್ರಿ 2027: 6 ಮಾರ್ಚ್, ಶಿವ ದೇವಾಲಯಗಳು",
                   "ಮಹಾ ಶಿವರಾತ್ರಿ ಶನಿವಾರ, 6 ಮಾರ್ಚ್ 2027: ಶಿವ ದೇವಾಲಯಗಳು ಮತ್ತು ದೂರ, ನಿಮ್ಮ ಕುಟುಂಬದ ಹೆಸರಿನ ಶುಭಾಶಯ ಚಿತ್ರ, ಕಾರ್ಯಕ್ರಮಗಳು."),
    "distance": ("ರಸ್ತೆ ದೂರಗಳು", "ದೇವಾಲಯಗಳು ಮತ್ತು ಊರುಗಳ ನಡುವಿನ ರಸ್ತೆ ದೂರ, ಓಪನ್‌ಸ್ಟ್ರೀಟ್‌ಮ್ಯಾಪ್ ರಸ್ತೆಗಳಲ್ಲಿ ಅಳೆದದ್ದು."),
    "whatsapp-sim": ("ವಾಟ್ಸಾಪ್ ಸಿಮ್ ನಿಯಮ 2027: ನಾನು ಏನು ಮಾಡಬೇಕು?",
                     "ಜನವರಿ 1ರಂದು ವಾಟ್ಸಾಪ್ ನಿಲ್ಲುವುದಿಲ್ಲ. ಸಿಮ್ ಈ ಫೋನ್‌ನಲ್ಲಿದ್ದರೆ, ಬೇರೆ ಫೋನ್‌ನಲ್ಲಿದ್ದರೆ, ಕಳೆದರೆ ಅಥವಾ ಕಂಪ್ಯೂಟರ್ ಬಳಸಿದರೆ ಏನು ಮಾಡಬೇಕು, ನಕಲಿ ಕರೆಗಳನ್ನು ಗುರುತಿಸುವುದು ಹೇಗೆ."),
    "ugadi": ("ಯುಗಾದಿ 2027: 7 ಏಪ್ರಿಲ್, ಶ್ರೀ ಪ್ಲವಂಗ ನಾಮ ಸಂವತ್ಸರ",
              "ಯುಗಾದಿ ಬುಧವಾರ, 7 ಏಪ್ರಿಲ್ 2027: ಬೇವು-ಬೆಲ್ಲ, ನಿಮ್ಮ ಕುಟುಂಬದ ಹೆಸರಿನ ಶುಭಾಶಯ ಚಿತ್ರ, ಹತ್ತಿರದ ದೇವಾಲಯಗಳು, ಕಾರ್ಯಕ್ರಮಗಳು."),
    "trips": ("ಕುಟುಂಬ ಪ್ರವಾಸಗಳು: ಹೈದರಾಬಾದ್, ವಿಶಾಖ, ಬೆಂಗಳೂರು, ವಿಜಯವಾಡ",
              "ಹೈದರಾಬಾದ್, ವಿಶಾಖಪಟ್ಟಣ, ಅರಕು, ಬೆಂಗಳೂರು, ಮೈಸೂರು ಮತ್ತು ವಿಜಯವಾಡ ಕುಟುಂಬ ಪ್ರವಾಸದ ದಿನದ ಯೋಜನೆಗಳು: ನಕ್ಷೆ, ತೆರೆದಿರುವ ಸಮಯ, ಬಜೆಟ್."),
    "send-timings": ("ನಿಮ್ಮ ದೇವಾಲಯ ಅಥವಾ ಕ್ಲಿನಿಕ್ ಸಮಯ ಕಳುಹಿಸಿ",
                     "ದೇವಾಲಯ, ಚರ್ಚ್, ಮಸೀದಿ ಮತ್ತು ಕ್ಲಿನಿಕ್‌ಗಳಿಗಾಗಿ: ನಿಮ್ಮ ಸಮಯ ಕಳುಹಿಸಿ. ಉಚಿತ. ತೋರಿಸುವ ಮೊದಲು ನಾವು ಕರೆ ಮಾಡುತ್ತೇವೆ."),
    "delete-my-data": ("ನನ್ನ ಮಾಹಿತಿ ಅಳಿಸಿ",
                       "ಪೋಸ್ಟ್ ತೆಗೆದುಹಾಕಿ, ಎಚ್ಚರಿಕೆ ನಿಲ್ಲಿಸಿ, ಅಥವಾ ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆಯ ಅಡಿಯಲ್ಲಿರುವ ಎಲ್ಲವನ್ನೂ ಅಳಿಸಲು ಕೇಳಿ."),
    "invite": ("ನೆರೆಹೊರೆಯವರನ್ನು ಮನ ಊರಿಗೆ ಆಹ್ವಾನಿಸಿ",
               "ನೆರೆಹೊರೆಯವರಿಗೆ ಕಳುಹಿಸಲು ಲಿಂಕ್ ಮಾಡಿ, ಎಷ್ಟು ಜನ ಬಳಸಿದರು ನೋಡಿ. ಖಾತೆ ಬೇಕಿಲ್ಲ; ಹೆಸರು, ಸಂಖ್ಯೆ ಇಡುವುದಿಲ್ಲ."),
    "": ("ನಮ್ಮ ಊರು ಬೆಂಗಳೂರು: ನೆರೆಹೊರೆ ಸೂಚನೆಗಳು, ಸೇವೆಗಳು, ಬಾಡಿಗೆ ಮತ್ತು ಸಾರಿಗೆ",
         "ಬೆಂಗಳೂರಿನ ನೆರೆಹೊರೆ ಸೂಚನೆಗಳು, ಸೇವೆಗಳು, ಅಂಗಡಿಗಳು, ಬಾಡಿಗೆ ಮನೆಗಳು ಮತ್ತು ಸಾರಿಗೆ ಮಾಹಿತಿ, ಕನ್ನಡ ಮತ್ತು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ."),
    "temples": ("ಬೆಂಗಳೂರಿನ ದೇವಾಲಯಗಳು: ದರ್ಶನ ಸಮಯ ಮತ್ತು ಹಬ್ಬಗಳು",
                "ಬೆಂಗಳೂರಿನ ದೇವಾಲಯಗಳು, ದರ್ಶನ ಸಮಯ, ಪೂಜೆಗಳು ಮತ್ತು ಮುಂಬರುವ ಹಬ್ಬಗಳು."),
    "visit": ("ಬೆಂಗಳೂರಿನ ಸಮೀಪ ನೋಡಬೇಕಾದ ಸ್ಥಳಗಳು",
              "ಬೆಂಗಳೂರಿನಿಂದ ಒಂದು ದಿನದ ಪ್ರವಾಸದಲ್ಲಿ ತಲುಪಬಹುದಾದ ದೇವಾಲಯಗಳು, ಅರಮನೆಗಳು ಮತ್ತು ಯಾತ್ರಾ ಸ್ಥಳಗಳು, ಸೂಚಿಸಿದ ಪ್ರವಾಸಗಳೊಂದಿಗೆ."),
    "emergency": ("ಬೆಂಗಳೂರು ತುರ್ತು ಸಂಖ್ಯೆಗಳು: ಆಂಬ್ಯುಲೆನ್ಸ್, ಪೊಲೀಸ್, ಅಗ್ನಿಶಾಮಕ",
                  "ಆಂಬ್ಯುಲೆನ್ಸ್ 108, ಪೊಲೀಸ್ 100, ಅಗ್ನಿಶಾಮಕ 101 ಮತ್ತು ಸಹಾಯವಾಣಿ ಸಂಖ್ಯೆಗಳು, ಜೊತೆಗೆ ಬೆಂಗಳೂರಿನಲ್ಲಿ ಈಗ ತೆರೆದಿರುವ ಆಸ್ಪತ್ರೆಗಳು ಮತ್ತು ಔಷಧ ಅಂಗಡಿಗಳು."),
    "weather": ("ಬೆಂಗಳೂರು ಇಂದಿನ ಹವಾಮಾನ ಮತ್ತು 7 ದಿನಗಳ ಮಳೆ ಮುನ್ಸೂಚನೆ",
                "ಬೆಂಗಳೂರಿನ ಇಂದಿನ ಹವಾಮಾನ ಮತ್ತು 7 ದಿನಗಳ ಮುನ್ಸೂಚನೆ, ಮಳೆ ಎಚ್ಚರಿಕೆಗಳೊಂದಿಗೆ."),
    "buses": ("ಬೆಂಗಳೂರು ಬಸ್‌ಗಳು ಮತ್ತು ವಿಮಾನ ನಿಲ್ದಾಣ ಪ್ರಯಾಣ",
              "ಬೆಂಗಳೂರಿನ BMTC ಮಾಹಿತಿ, ಮೆಟ್ರೋ ಸಂಪರ್ಕಗಳು ಮತ್ತು ರಸ್ತೆ ಸೂಚನೆಗಳು."),
    "notices": ("ಬೆಂಗಳೂರು ನೆರೆಹೊರೆ ಸೂಚನೆಗಳು", "ಪ್ರದೇಶವಾರು ನೀರು, ವಿದ್ಯುತ್ ಮತ್ತು ಸಂಚಾರ ಸೂಚನೆಗಳು."),
    "updates": ("ಬೆಂಗಳೂರು ಪ್ರದೇಶದ ಮಾಹಿತಿ: ವ್ಯತ್ಯಯಗಳು, ರಸ್ತೆಗಳು, ಕಾರ್ಯಕ್ರಮಗಳು", "ನಿಮ್ಮ ಪ್ರದೇಶದ ವಿದ್ಯುತ್, ನೀರು, ರಸ್ತೆ, ಕ್ಲಿನಿಕ್ ಟೋಕನ್ ಮತ್ತು ಕಾರ್ಯಕ್ರಮಗಳ ಮಾಹಿತಿ, ಮೂಲ ಮತ್ತು ಮುಕ್ತಾಯ ಸಮಯದೊಂದಿಗೆ."),
    "issues": ("ಬೆಂಗಳೂರಿನ ಸ್ಥಳೀಯ ಸಮಸ್ಯೆಗಳು", "ದುರಸ್ತಿಯಾಗದ ಬೀದಿ ದೀಪ, ಕಸ, ಚರಂಡಿ ಮತ್ತು ರಸ್ತೆ: ನಿವಾಸಿಗಳು ತಿಳಿಸಿದವು, ಮತ್ತು ಮುಂದೆ ಏನಾಯಿತು."),
    "home-services": ("ಬೆಂಗಳೂರಿನಲ್ಲಿ ಪ್ಲಂಬರ್, ಎಲೆಕ್ಟ್ರಿಷಿಯನ್ ಮತ್ತು ಇತರ ಮನೆ ಸೇವೆಗಳನ್ನು ಬುಕ್ ಮಾಡಿ",
                      "ಸ್ಥಳೀಯ ಪ್ಲಂಬರ್, ಎಲೆಕ್ಟ್ರಿಷಿಯನ್, ಬಡಗಿ, ಪೇಂಟರ್, ಎಸಿ ರಿಪೇರಿ ಮತ್ತು ಇತರ ಸೇವೆಗಳನ್ನು ಸಮಯದ ಸ್ಲಾಟ್ ಪ್ರಕಾರ ಬುಕ್ ಮಾಡಿ. "
                      "ನಿವಾಸಿಗಳ ರೇಟಿಂಗ್ ನೋಡಿ ಮತ್ತು ಕೆಲಸಗಾರರಿಗೆ ನೇರವಾಗಿ ಪಾವತಿಸಿ."),
    "map": ("ಬೆಂಗಳೂರು ನಕ್ಷೆ", "ಬೆಂಗಳೂರಿನ ಅಂಗಡಿಗಳು, ದೇವಾಲಯಗಳು ಮತ್ತು ಸ್ಥಳಗಳು ನಕ್ಷೆಯಲ್ಲಿ."),
    "rentals": ("ಬೆಂಗಳೂರಿನಲ್ಲಿ ಬಾಡಿಗೆಗೆ ಮನೆಗಳು, ಕೊಠಡಿಗಳು ಮತ್ತು ಪಿಜಿಗಳು",
                "ಬೆಂಗಳೂರಿನಲ್ಲಿ ಪ್ರದೇಶವಾರು ಬಾಡಿಗೆಗೆ ಮನೆಗಳು, ಕೊಠಡಿಗಳು, ಪಿಜಿಗಳು ಮತ್ತು ಅಂಗಡಿಗಳು: ಬಾಡಿಗೆ, ಠೇವಣಿ, ಫೋಟೋಗಳು ಮತ್ತು ಮಾಲೀಕರ ಸಂಖ್ಯೆ."),
    "blood": ("ಬೆಂಗಳೂರು ರಕ್ತದಾನಿಗಳು: ರಕ್ತ ಬೇಕೇ ಅಥವಾ ದಾನಿಯಾಗಿ",
              "ರೋಗಿಗೆ ರಕ್ತ ಕೇಳಿ, ಹೊಂದುವ ದಾನಿಗಳಿಗೆ ಸ್ವಯಂಸೇವಕರು ಕರೆ ಮಾಡುತ್ತಾರೆ; ಅಥವಾ ಖಾಸಗಿ ದಾನಿಗಳ ಪಟ್ಟಿಗೆ ಸೇರಿ. "
              "ದಾನಿಗಳ ವಿವರಗಳನ್ನು ಎಂದಿಗೂ ಪ್ರಕಟಿಸುವುದಿಲ್ಲ."),
    "towns": ("ಬೆಂಗಳೂರು ಬಡಾವಣೆಗಳು", "ಬೆಂಗಳೂರಿನಲ್ಲಿ ಪ್ರದೇಶವಾರು ಅಂಗಡಿಗಳು ಮತ್ತು ಸೇವೆಗಳನ್ನು ನೋಡಿ."),
    "today": ("ಶುಭೋದಯ ಬೆಂಗಳೂರು: ಇಂದಿನ ಹವಾಮಾನ, ಸೂಚನೆಗಳು ಮತ್ತು ಕಾರ್ಯಕ್ರಮಗಳು",
              "ಬೆಂಗಳೂರಿನ ಇಂದಿನ ಮಾಹಿತಿ ಒಂದೇ ಕಾರ್ಡ್‌ನಲ್ಲಿ: ಹವಾಮಾನ, ವಿದ್ಯುತ್ ಮತ್ತು ನೀರಿನ ಸೂಚನೆಗಳು, ಕಾರ್ಯಕ್ರಮಗಳು. ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಿ."),
    "timings": ("ಬೆಂಗಳೂರಿನಲ್ಲಿ ಇಂದಿನ ರಾಹು ಕಾಲ, ಸೂರ್ಯೋದಯ ಮತ್ತು ಸೂರ್ಯಾಸ್ತ",
                "ಬೆಂಗಳೂರಿನಲ್ಲಿ ಇಂದಿನ ರಾಹು ಕಾಲ, ಯಮಗಂಡ ಮತ್ತು ಗುಳಿಕ ಕಾಲ, ವಾರದ ಸೂರ್ಯೋದಯ ಮತ್ತು ಸೂರ್ಯಾಸ್ತ ಸಮಯಗಳೊಂದಿಗೆ."),
    "holidays": ("ಈ ವರ್ಷ ಬೆಂಗಳೂರಿನ ರಜೆಗಳು ಮತ್ತು ಹಬ್ಬಗಳು",
                 "ವರ್ಷದ ಸರ್ಕಾರಿ ರಜೆಗಳು, ಐಚ್ಛಿಕ ರಜೆಗಳು, ಬ್ಯಾಂಕ್ ರಜೆಗಳು ಮತ್ತು ಹಬ್ಬದ ದಿನಗಳು, ಮುಂದಿನ ರಜೆಯೊಂದಿಗೆ."),
    "trains": ("ಬೆಂಗಳೂರು ರೈಲು ಸಮಯ: ನಿಲ್ದಾಣದ ಮುಂದಿನ ರೈಲುಗಳು",
               "ಬೆಂಗಳೂರು ರೈಲು ನಿಲ್ದಾಣದ ಮುಂದಿನ ರೈಲುಗಳು: ಆಗಮನ ಮತ್ತು ನಿರ್ಗಮನ ಸಮಯ, ದಿನಗಳು ಮತ್ತು ಪ್ಲಾಟ್‌ಫಾರ್ಮ್, ರೈಲ್ವೆ ವೇಳಾಪಟ್ಟಿಯಿಂದ."),
    "directory": ("ಬೆಂಗಳೂರು ಡೈರೆಕ್ಟರಿ", "ಬೆಂಗಳೂರಿನ ಸ್ಥಳೀಯ ಸೇವೆಗಳು ಮತ್ತು ಕಚೇರಿಗಳನ್ನು ಹುಡುಕಿ."),
    "metro": ("ನಮ್ಮ ಮೆಟ್ರೋ ಮಾರ್ಗ ಯೋಜಕ: ನಿಲ್ದಾಣಗಳು, ರೈಲು ಬದಲಾವಣೆ ಮತ್ತು ಪ್ರಯಾಣ ಸಮಯ",
              "ಬೆಂಗಳೂರಿನಲ್ಲಿ ನಮ್ಮ ಮೆಟ್ರೋ ಪ್ರಯಾಣ ಯೋಜಿಸಿ: ಯಾವುದೇ ಎರಡು ನಿಲ್ದಾಣಗಳನ್ನು ಟೈಪ್ ಮಾಡಿ (ಕಾಗುಣಿತ ತಪ್ಪಾದರೂ ಸರಿ). "
              "ಮಾರ್ಗ, ಎಲ್ಲಿ ರೈಲು ಬದಲಿಸಬೇಕು, ನಿಲ್ದಾಣಗಳ ಸಂಖ್ಯೆ ಮತ್ತು ಅಂದಾಜು ಪ್ರಯಾಣ ಸಮಯ ನೋಡಿ."),
    "contact": ("ಸಂಪರ್ಕಿಸಿ · ಬೆಂಗಳೂರು", "ಹೊಸ ಪಟ್ಟಿಯನ್ನು ಸೂಚಿಸಿ, ಸ್ಥಳವನ್ನು ಸರಿಪಡಿಸಿ ಅಥವಾ ಫೋಟೋ ಕಳುಹಿಸಿ."),
    "board": ("ಬೆಂಗಳೂರು ಸಮುದಾಯ ಫಲಕ: ಕಳೆದುಹೋದ ಮತ್ತು ಸಿಕ್ಕ ವಸ್ತುಗಳು, ಖರೀದಿ ಮತ್ತು ಮಾರಾಟ",
              "ಬೆಂಗಳೂರಿನಲ್ಲಿ ಕಳೆದುಹೋದ ಮತ್ತು ಸಿಕ್ಕ ವಸ್ತುಗಳು, ಮಾರಾಟಕ್ಕೆ, ಬೇಕಾಗಿರುವ ಮತ್ತು ಬಾಡಿಗೆಗೆ ಇರುವ ವಸ್ತುಗಳು, ನಿವಾಸಿಗಳ ಸೂಚನೆಗಳು. "
              "ಪ್ರತಿ ಪೋಸ್ಟ್ ಅನ್ನು ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸುತ್ತಾರೆ."),
    "alerts": ("ಬೆಂಗಳೂರು ಫೋನ್ ಎಚ್ಚರಿಕೆಗಳು", "ವಿದ್ಯುತ್ ಕಡಿತ, ನೀರಿನ ಸಮಯ ಮತ್ತು ಹಬ್ಬಗಳ ಎಚ್ಚರಿಕೆಗಳನ್ನು ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲಿ ಪಡೆಯಿರಿ."),
    "list-your-shop": ("ನಿಮ್ಮ ಅಂಗಡಿಯನ್ನು ಬೆಂಗಳೂರು ಪುಟದಲ್ಲಿ ಸೇರಿಸಿ",
                       "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಬಹುದಾದ ಅಂಗಡಿ ಪುಟ: ಸಮಯ, ಫೋಟೋಗಳು, ಕರೆ ಮತ್ತು ದಾರಿ ಬಟನ್‌ಗಳೊಂದಿಗೆ."),
    "shops": ("ಕೊಡಿಗೇಹಳ್ಳಿ, ಕೆ.ಆರ್. ಪುರಂ ಸಮೀಪದ ಅಂಗಡಿಗಳು: ದಿನಸಿ, ಹೋಟೆಲ್, ಔಷಧ ಅಂಗಡಿ · ಬೆಂಗಳೂರು",
              "ಕೊಡಿಗೇಹಳ್ಳಿ ಮತ್ತು ಕೆ.ಆರ್. ಪುರಂ ಸಮೀಪದ ದಿನಸಿ, ಹೋಟೆಲ್, ಔಷಧ ಅಂಗಡಿ, ಸಲೂನ್, ಬೇಕರಿ ಮತ್ತು ರಿಪೇರಿ ಅಂಗಡಿಗಳು: "
              "ನಡೆದು ಹೋಗುವ ದೂರ, ಈಗ ತೆರೆದಿದೆಯೇ ಮತ್ತು ಒಂದೇ ಟ್ಯಾಪ್‌ನಲ್ಲಿ ಕರೆ."),
    "education": ("ಕೊಡಿಗೇಹಳ್ಳಿ, ಕೆ.ಆರ್. ಪುರಂ ಸಮೀಪದ ಶಾಲೆಗಳು, ಕಾಲೇಜುಗಳು ಮತ್ತು ಪ್ರಿಸ್ಕೂಲ್‌ಗಳು · ಬೆಂಗಳೂರು",
                  "ಕೊಡಿಗೇಹಳ್ಳಿ ಮತ್ತು ಕೆ.ಆರ್. ಪುರಂ ಸಮೀಪದ ಶಾಲೆಗಳು, ಕಾಲೇಜುಗಳು, ಪ್ರಿಸ್ಕೂಲ್ ಮತ್ತು ಟ್ಯೂಷನ್ ಕೇಂದ್ರಗಳು, ಹತ್ತಿರದವು ಮೊದಲು."),
    "doctors": ("ಕೊಡಿಗೇಹಳ್ಳಿ, ಕೆ.ಆರ್. ಪುರಂ ಸಮೀಪದ ಆಸ್ಪತ್ರೆಗಳು, ಕ್ಲಿನಿಕ್‌ಗಳು ಮತ್ತು ಔಷಧ ಅಂಗಡಿಗಳು · ಬೆಂಗಳೂರು",
                "ಕೊಡಿಗೇಹಳ್ಳಿ ಮತ್ತು ಕೆ.ಆರ್. ಪುರಂ ಸಮೀಪದ ಆಸ್ಪತ್ರೆಗಳು, ಕ್ಲಿನಿಕ್‌ಗಳು ಮತ್ತು ಔಷಧ ಅಂಗಡಿಗಳು, ಹತ್ತಿರದವು ಮೊದಲು. "
                "ತುರ್ತು ಸಂದರ್ಭದಲ್ಲಿ 108 ಗೆ ಕರೆ ಮಾಡಿ."),
    "polls": ("ಬೆಂಗಳೂರು ಸಮೀಕ್ಷೆಗಳು", "ಬೆಂಗಳೂರಿನ ಪ್ರಶ್ನೆಗಳ ಬಗ್ಗೆ ನಿಮ್ಮ ಅಭಿಪ್ರಾಯ ತಿಳಿಸಿ. ಪ್ರತಿಯೊಬ್ಬರಿಗೂ ಒಂದು ಮತ."),
}

# Kannada labels for the plain links at the top of crawler pages.
NAV_KN = {"": "ಮುಖಪುಟ", "market-prices": "ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು", "shops": "ಅಂಗಡಿಗಳು", "doctors": "ವೈದ್ಯರು", "events": "ಕಾರ್ಯಕ್ರಮಗಳು",
          "stories": "ಕಥೆಗಳು", "learn": "ಕಲಿಯಿರಿ", "news": "ಸುದ್ದಿ", "temples": "ದೇವಾಲಯಗಳು", "visit": "ನೋಡಬೇಕಾದ ಸ್ಥಳಗಳು", "buses": "ಬಸ್‌ಗಳು",
          "emergency": "ತುರ್ತು", "weather": "ಹವಾಮಾನ", "notices": "ಸೂಚನೆಗಳು"}


# The page where a family makes its own trip: /trips/my
MY_TRIP = {
    "en": ("Make your own family trip plan", "Choose temples, forts and city sights, add your own stops and get clock times, driving time and a budget. Free, kept on your phone, shared on WhatsApp."),
    "te": ("మీ సొంత కుటుంబ యాత్ర ప్లాన్", "ఆలయాలు, కోటలు, నగర ప్రదేశాలు ఎంచుకుని, మీ స్టాప్‌లు కలపండి. సమయాలు, ప్రయాణం, బడ్జెట్ వస్తాయి. ఉచితం, మీ ఫోన్‌లోనే ఉంటుంది."),
    "kn": ("ನಿಮ್ಮ ಸ್ವಂತ ಕುಟುಂಬ ಪ್ರವಾಸ ಯೋಜನೆ", "ದೇವಸ್ಥಾನ, ಕೋಟೆ, ನಗರದ ಸ್ಥಳಗಳನ್ನು ಆರಿಸಿ, ನಿಮ್ಮ ನಿಲ್ದಾಣ ಸೇರಿಸಿ. ಸಮಯ, ಪ್ರಯಾಣ, ಬಜೆಟ್ ಸಿಗುತ್ತದೆ. ಉಚಿತ, ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತದೆ."),
}

# Family trip planners, one page each: /journey/<city> (title, description, one line a day).
TRIPS = {
    "hyderabad": {
        "en": ("Hyderabad 4 day trip plan with family: places, timings",
               "Golconda Fort, Ramoji Film City, Yadadri and Charminar in four days: opening hours, ticket prices, a map and a family budget. Change it and share it on WhatsApp.",
               ("Golconda Fort, Birla Mandir and the Hussain Sagar lakefront",
                "Sanghi Temple and Ramoji Film City",
                "Yadadri and Swarnagiri temples, with an optional stop at Surendrapuri",
                "Charminar, Chowmahalla Palace, Laad Bazaar and Koti")),
        "te": ("హైదరాబాద్ నాలుగు రోజుల కుటుంబ యాత్ర",
               "మ్యాప్‌లు, కుటుంబ బడ్జెట్‌తో హైదరాబాద్ యాత్ర ప్లాన్ చేయండి. ప్రదేశాలు ఎంచుకుని వాట్సాప్‌లో పంచుకోండి.",
               ("గోల్కొండ కోట, బిర్లా మందిర్, హుస్సేన్ సాగర్", "సంఘీ ఆలయం, రామోజీ ఫిల్మ్ సిటీ",
                "యాదాద్రి, స్వర్ణగిరి ఆలయాలు, కావాలంటే సురేంద్రపురి", "చార్మినార్, చౌమహల్లా ప్యాలెస్, లాడ్ బజార్, కోఠి")),
        "kn": ("ಹೈದರಾಬಾದ್ ನಾಲ್ಕು ದಿನಗಳ ಕುಟುಂಬ ಪ್ರವಾಸ",
               "ನಕ್ಷೆ ಮತ್ತು ಕುಟುಂಬದ ಬಜೆಟ್ ಬಳಸಿ ಹೈದರಾಬಾದ್ ಪ್ರವಾಸ ಯೋಜಿಸಿ. ಸ್ಥಳಗಳನ್ನು ಆರಿಸಿ ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಿ.",
               ("ಗೋಲ್ಕೊಂಡ ಕೋಟೆ, ಬಿರ್ಲಾ ಮಂದಿರ, ಹುಸೇನ್ ಸಾಗರ್", "ಸಂಘಿ ದೇವಸ್ಥಾನ ಮತ್ತು ರಾಮೋಜಿ ಫಿಲ್ಮ್ ಸಿಟಿ",
                "ಯಾದಾದ್ರಿ ಮತ್ತು ಸ್ವರ್ಣಗಿರಿ, ಬೇಕಿದ್ದರೆ ಸುರೇಂದ್ರಪುರಿ", "ಚಾರ್ಮಿನಾರ್, ಚೌಮಹಲ್ಲಾ ಅರಮನೆ, ಲಾಡ್ ಬಜಾರ್ ಮತ್ತು ಕೋಟಿ")),
    },
    "visakhapatnam": {
        "en": ("Vizag and Araku 4 day trip plan: places, timings, budget",
               "RK Beach, Simhachalam, Bheemili, Borra Caves and Araku in four days from Visakhapatnam: opening hours, a map and a family budget. Share it on WhatsApp.",
               ("RK Beach, the submarine and aircraft museums and VUDA Park",
                "Simhachalam temple, the zoo and Kailasagiri",
                "Thotlakonda, the red sand hills, Bheemili and Rushikonda beach",
                "Borra Caves and Araku Valley")),
        "te": ("విశాఖపట్నం, అరకు నాలుగు రోజుల కుటుంబ యాత్ర",
               "మ్యాప్‌లు, కుటుంబ బడ్జెట్‌తో విశాఖ యాత్ర ప్లాన్ చేయండి. ప్రదేశాలు ఎంచుకుని వాట్సాప్‌లో పంచుకోండి.",
               ("ఆర్కే బీచ్, జలాంతర్గామి, విమాన మ్యూజియాలు, వుడా పార్క్", "సింహాచలం ఆలయం, జూ, కైలాసగిరి",
                "తొట్లకొండ, ఎర్రమట్టి దిబ్బలు, భీమిలి, రుషికొండ బీచ్", "బొర్రా గుహలు, అరకు లోయ")),
        "kn": ("ವಿಶಾಖಪಟ್ಟಣ, ಅರಕು ನಾಲ್ಕು ದಿನಗಳ ಕುಟುಂಬ ಪ್ರವಾಸ",
               "ನಕ್ಷೆ ಮತ್ತು ಕುಟುಂಬದ ಬಜೆಟ್ ಬಳಸಿ ವಿಶಾಖಪಟ್ಟಣ ಪ್ರವಾಸ ಯೋಜಿಸಿ. ಸ್ಥಳಗಳನ್ನು ಆರಿಸಿ ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಿ.",
               ("ಆರ್‌ಕೆ ಬೀಚ್, ಜಲಾಂತರ್ಗಾಮಿ ಮತ್ತು ವಿಮಾನ ವಸ್ತುಸಂಗ್ರಹಾಲಯ, ವುಡಾ ಪಾರ್ಕ್", "ಸಿಂಹಾಚಲಂ ದೇವಸ್ಥಾನ, ಮೃಗಾಲಯ, ಕೈಲಾಸಗಿರಿ",
                "ತೊಟ್ಲಕೊಂಡ, ಕೆಂಪು ಮರಳು ದಿಬ್ಬಗಳು, ಭೀಮಿಲಿ, ರುಷಿಕೊಂಡ ಬೀಚ್", "ಬೊರ್ರಾ ಗುಹೆಗಳು ಮತ್ತು ಅರಕು ಕಣಿವೆ")),
    },
    "bengaluru": {
        "en": ("Bangalore and Mysore 4 day trip plan: places, timings",
               "Lalbagh, Bannerghatta zoo, Nandi Hills and Mysore Palace in four days from Bengaluru: opening hours, tickets, a map and a family budget.",
               ("Lalbagh, Tipu Sultan's palace, the science museum and Cubbon Park",
                "Bannerghatta zoo and the ISKCON temple",
                "Nandi Hills, Bhoga Nandeeshwara temple and Devanahalli fort",
                "Srirangapatna, Mysore Palace, the zoo and Chamundi Hill")),
        "te": ("బెంగళూరు, మైసూరు నాలుగు రోజుల కుటుంబ యాత్ర",
               "మ్యాప్‌లు, కుటుంబ బడ్జెట్, తెరిచే వేళలతో బెంగళూరు, మైసూరు యాత్ర ప్లాన్ చేయండి. వాట్సాప్‌లో పంచుకోండి.",
               ("లాల్‌బాగ్, టిప్పు ప్యాలెస్, సైన్స్ మ్యూజియం, కబ్బన్ పార్క్", "బన్నేరుఘట్ట జూ, ఇస్కాన్ ఆలయం",
                "నంది కొండలు, భోగ నందీశ్వర ఆలయం, దేవనహళ్లి కోట", "శ్రీరంగపట్నం, మైసూరు ప్యాలెస్, జూ, చాముండి కొండ")),
        "kn": ("ಬೆಂಗಳೂರು, ಮೈಸೂರು ನಾಲ್ಕು ದಿನಗಳ ಕುಟುಂಬ ಪ್ರವಾಸ",
               "ನಕ್ಷೆ, ಕುಟುಂಬದ ಬಜೆಟ್ ಮತ್ತು ತೆರೆದಿರುವ ಸಮಯದೊಂದಿಗೆ ಬೆಂಗಳೂರು, ಮೈಸೂರು ಪ್ರವಾಸ ಯೋಜಿಸಿ. ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಿ.",
               ("ಲಾಲ್‌ಬಾಗ್, ಟಿಪ್ಪು ಅರಮನೆ, ವಿಜ್ಞಾನ ವಸ್ತುಸಂಗ್ರಹಾಲಯ, ಕಬ್ಬನ್ ಪಾರ್ಕ್", "ಬನ್ನೇರುಘಟ್ಟ ಮೃಗಾಲಯ ಮತ್ತು ಇಸ್ಕಾನ್ ದೇವಸ್ಥಾನ",
                "ನಂದಿ ಬೆಟ್ಟ, ಭೋಗ ನಂದೀಶ್ವರ ದೇವಸ್ಥಾನ, ದೇವನಹಳ್ಳಿ ಕೋಟೆ", "ಶ್ರೀರಂಗಪಟ್ಟಣ, ಮೈಸೂರು ಅರಮನೆ, ಮೃಗಾಲಯ, ಚಾಮುಂಡಿ ಬೆಟ್ಟ")),
    },
    "vijayawada": {
        "en": ("Vijayawada and Amaravati 3 day trip plan: places, timings",
               "Kanaka Durga temple, Undavalli Caves, Amaravati and Kondapalli in three days: opening hours, a map and a family budget. Share it on WhatsApp.",
               ("Kanaka Durga temple, Bhavani Island, Prakasam Barrage and the Ambedkar statue",
                "Undavalli Caves, Mangalagiri and Amaravati",
                "Kondapalli fort and toys, and Gunadala")),
        "te": ("విజయవాడ, అమరావతి మూడు రోజుల కుటుంబ యాత్ర",
               "మ్యాప్‌లు, కుటుంబ బడ్జెట్, తెరిచే వేళలతో విజయవాడ, అమరావతి యాత్ర ప్లాన్ చేయండి. వాట్సాప్‌లో పంచుకోండి.",
               ("కనకదుర్గ ఆలయం, భవానీ ద్వీపం, ప్రకాశం బ్యారేజీ, అంబేద్కర్ విగ్రహం", "ఉండవల్లి గుహలు, మంగళగిరి, అమరావతి",
                "కొండపల్లి కోట, బొమ్మలు, గుణదల")),
        "kn": ("ವಿಜಯವಾಡ, ಅಮರಾವತಿ ಮೂರು ದಿನಗಳ ಕುಟುಂಬ ಪ್ರವಾಸ",
               "ನಕ್ಷೆ, ಕುಟುಂಬದ ಬಜೆಟ್ ಮತ್ತು ತೆರೆದಿರುವ ಸಮಯದೊಂದಿಗೆ ವಿಜಯವಾಡ, ಅಮರಾವತಿ ಪ್ರವಾಸ ಯೋಜಿಸಿ. ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಿ.",
               ("ಕನಕದುರ್ಗಾ ದೇವಸ್ಥಾನ, ಭವಾನಿ ದ್ವೀಪ, ಪ್ರಕಾಶಂ ಬ್ಯಾರೇಜ್, ಅಂಬೇಡ್ಕರ್ ಪ್ರತಿಮೆ", "ಉಂಡವಲ್ಲಿ ಗುಹೆಗಳು, ಮಂಗಳಗಿರಿ, ಅಮರಾವತಿ",
                "ಕೊಂಡಪಲ್ಲಿ ಕೋಟೆ, ಗೊಂಬೆಗಳು ಮತ್ತು ಗುಣದಲ")),
    },
}


def kn_text(path: str) -> tuple[str, str] | None:
    """Kannada (title, description) of a section page of a Kannada town, or None."""
    if locations.here().second_lang != "kn":
        return None
    parts = [p for p in path.strip("/").split("/") if p]
    if len(parts) == 2 and parts[0] == "market-prices":
        return KN_PAGES.get("market-prices")
    if len(parts) == 2 and parts[0] == "journey" and parts[1] in TRIPS:
        return TRIPS[parts[1]]["kn"][:2]
    if parts == ["trips", "my"]:
        return MY_TRIP["kn"]
    if parts and parts[0] == "near":
        return near_kn(parts[1:], "kn")
    if len(parts) == 2 and parts[0] == "metro":
        return metro_stations.text(parts[1], "kn")
    if len(parts) == 2 and parts[0] == "distance":
        pair = distances.get(parts[1])
        return (distances.title(pair, "kn"), distances.description(pair, "kn")) if pair and distances.kannada(pair) else None
    if parts == ["distance"] and (told := distances.summary("kn")):
        return f"{locations.here().name_te}: ರಸ್ತೆ ದೂರಗಳು", told
    if len(parts) == 2 and parts[0] == "invite":
        return f"ನಿಮಗೆ ಆಹ್ವಾನ: ನಮ್ಮ ಊರು {locations.here().name_te}", f"{locations.here().name_te}: ಹತ್ತಿರದ ಅಂಗಡಿ, ಸೇವೆ, ಬಸ್ ಮತ್ತು ಸೂಚನೆಗಳು. ಉಚಿತ, ಖಾತೆ ಬೇಕಿಲ್ಲ."
    if len(parts) > 1:
        return None
    head = parts[0] if parts else ""
    return town_facts.kannada(head) or KN_PAGES.get(head)


def _near_meta(slug: str) -> dict | None:
    """An area's names from the city list in memory (no database), for its local-language title."""
    from .area_places import city_of, slugify

    town = locations.here().slug
    city = city_of(town)
    if city is None:
        return None
    hit = _near_by_slug.get(town)
    if hit is None or hit[0] is not city:  # a new list, or names an editor has just corrected
        names: dict[str, dict] = {}
        for loc in city["localities"]:
            names.setdefault(loc.get("page_slug") or slugify(loc["name"]), loc)
        hit = _near_by_slug[town] = (city, names)
    return hit[1].get(slug)


# Each city's areas by address, with the list they were made from: the sitemap asks for thousands at a time.
_near_by_slug: dict[str, tuple[dict, dict[str, dict]]] = {}


# Area pages (B3) in the city's own language: Kannada for Bengaluru, Telugu for Hyderabad. {city} is the city's name in
# that language, {area} the area's, {km} the radius, {what} a category. To be checked by native speakers.
NEAR_TEXT: dict[str, dict[str, str]] = {
    "kn": {
        "index_title": "{city_in} ಎಲ್ಲ ಪ್ರದೇಶಗಳು: ಹತ್ತಿರದ ಅಂಗಡಿ, ಶಾಲೆ ಮತ್ತು ಆಸ್ಪತ್ರೆಗಳು",
        "index_desc": "{city_in} ಪ್ರದೇಶಗಳು A ಯಿಂದ Z ವರೆಗೆ: ಪ್ರತಿ ಪ್ರದೇಶದ ಬಳಿಯ ಔಷಧಾಲಯ, ಆಸ್ಪತ್ರೆ, ಶಾಲೆ ಮತ್ತು ದಿನಸಿ. ಉಚಿತ, ಕನ್ನಡ ಮತ್ತು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ.",
        "area_title": "{area} ಬಳಿಯ ಅಂಗಡಿ, ಶಾಲೆ ಮತ್ತು ಆಸ್ಪತ್ರೆಗಳು · {city}",
        "area_desc": "{area} ಇಂದ {km} ಕಿಮೀ ಒಳಗಿನ ಔಷಧಾಲಯ, ಆಸ್ಪತ್ರೆ, ಶಾಲೆ, ದಿನಸಿ ಮತ್ತು ಹೋಟೆಲ್‌ಗಳು, ಹತ್ತಿರದವು ಮೊದಲು. ಉಚಿತ, ಕನ್ನಡ ಮತ್ತು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ.",
        "cat_title": "{area} ಬಳಿಯ {what} · {city}",
        "cat_desc": "{area} ಇಂದ {km} ಕಿಮೀ ಒಳಗಿನ {what}, ಹತ್ತಿರದವು ಮೊದಲು, ದೂರ ಮತ್ತು ನಕ್ಷೆಯೊಂದಿಗೆ.",
        "cat_names": "{area} ಬಳಿಯ {what}, ಹತ್ತಿರದವು ಮೊದಲು", "more": ". ಇನ್ನಷ್ಟು ಸ್ಥಳಗಳು ಪುಟದಲ್ಲಿ.",
        "cat_none": "{area} ಇಂದ {km} ಕಿಮೀ ಒಳಗೆ {what} ಈಗ ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲ. ಹತ್ತಿರದ ಪ್ರದೇಶಗಳನ್ನು ನೋಡಿ.",
        "credit": "ಮಾಹಿತಿ: OpenStreetMap ಮತ್ತು Overture Maps. ನಮ್ಮ ಊರು ಈ ಸ್ಥಳಗಳಿಗೆ ಇನ್ನೂ ಭೇಟಿ ನೀಡಿಲ್ಲ; ಹೋಗುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
        "all_areas": "ಎಲ್ಲ ಪ್ರದೇಶಗಳು", "all_of_city": "{city_in} ಎಲ್ಲ ಪ್ರದೇಶಗಳು", "see_all": "ಎಲ್ಲ {n} ನೋಡಿ",
        "also": "ಇನ್ನಷ್ಟು: {area}", "nearby": "ಹತ್ತಿರದ ಪ್ರದೇಶಗಳು",
    },
    "te": {
        "index_title": "{city_in} అన్ని ప్రాంతాలు: దగ్గరి దుకాణాలు, బడులు, ఆసుపత్రులు",
        "index_desc": "{city} ప్రాంతాలు A నుంచి Z వరకు: ప్రతి ప్రాంతం దగ్గరి మందుల షాపులు, ఆసుపత్రులు, బడులు, కిరాణా. ఉచితం, తెలుగు, ఇంగ్లీషులో.",
        "area_title": "{area} దగ్గరి దుకాణాలు, బడులు, ఆసుపత్రులు · {city}",
        "area_desc": "{area} నుంచి {km} కి.మీ. లోపు మందుల షాపులు, ఆసుపత్రులు, బడులు, కిరాణా, హోటళ్లు, దగ్గరివి ముందు. ఉచితం, తెలుగు, ఇంగ్లీషులో.",
        "cat_title": "{area} దగ్గరి {what} · {city}",
        "cat_desc": "{area} నుంచి {km} కి.మీ. లోపు {what}, దగ్గరివి ముందు, దూరం, మ్యాప్‌తో.",
        "cat_names": "{area} దగ్గరి {what}, దగ్గరివి ముందు", "more": ". ఇంకా చాలా ఈ పేజీలో.",
        "cat_none": "{area} నుంచి {km} కి.మీ. లోపు {what} ఇప్పుడు మా జాబితాలో లేవు. దగ్గరి ప్రాంతాలు చూడండి.",
        "credit": "సమాచారం: OpenStreetMap, Overture Maps. మన ఊరు ఈ స్థలాలను ఇంకా చూడలేదు; వెళ్లే ముందు ఒకసారి నిర్ధారించుకోండి.",
        "all_areas": "అన్ని ప్రాంతాలు", "all_of_city": "{city_in} అన్ని ప్రాంతాలు", "see_all": "మొత్తం {n} చూడండి",
        "also": "{area} దగ్గర ఇంకా", "nearby": "దగ్గరి ప్రాంతాలు",
    },
}


# "Of the city" / "in the city" in its language, for the titles above ({city_in}).
CITY_IN = {"bengaluru": "ಬೆಂಗಳೂರಿನ", "hyderabad": "హైదరాబాద్‌లోని", "vijayawada": "విజయవాడలోని", "visakhapatnam": "విశాఖపట్నంలోని",
           "anantapur": "అనంతపురంలోని", "kurnool": "కర్నూలులోని", "guntakal": "గుంతకల్లులోని", "gooty": "గుత్తిలోని",
           "adoni": "ఆదోనిలోని", "pattikonda": "పత్తికొండలోని"}


def _city_in() -> str:
    h = locations.here()
    return CITY_IN.get(h.slug) or (f"{h.name_te}ನ" if h.second_lang == "kn" else f"{h.name_te}‌లోని")


def near_lang(lang: str) -> str | None:
    """The language of the current city's area pages when ``lang`` is it (Kannada or Telugu), else None (English)."""
    local = locations.here().second_lang or "te"
    return lang if lang == local and lang in NEAR_TEXT else None


def near_kn(rest: list[str], lang: str = "kn") -> tuple[str, str] | None:
    """(title, description) of an area page, or of "All areas", in the city's own language."""
    from .area_places import NEAR_CATEGORIES, NEAR_RADIUS_M, category_label

    t = NEAR_TEXT[lang]
    city = locations.here().name_te
    if not rest:
        return t["index_title"].format(city_in=_city_in()), t["index_desc"].format(city=city, city_in=_city_in())
    loc = _near_meta(rest[0])
    if not loc or not loc.get("name_local") or len(rest) > 2 or (len(rest) == 2 and rest[1] not in NEAR_CATEGORIES):
        return None
    km, area = NEAR_RADIUS_M // 1000, loc["name_local"]
    if len(rest) == 1:
        return t["area_title"].format(area=area, city=city), t["area_desc"].format(area=area, km=km)
    what = category_label(rest[1], lang)
    return t["cat_title"].format(area=area, what=what, city=city), t["cat_desc"].format(area=area, km=km, what=what)


def lang_query(lang: str) -> str:
    return "?lang=te" if lang == "te" else "?lang=kn" if lang == "kn" else ""


# A city outside the Telugu and Kannada states: the town pages' words about tomato prices, farms, MeeSeva and Telugu cinema
# don't fit it.
ENGLISH_CITY: dict[str, tuple[str, str]] = {
    "trips": ("Trips from {town}: ready plans with a map", "Ready day plans in and around {town}, and longer family trips in the south, with maps, opening hours and a budget."),
    "events": ("Events in {town}: festivals, schools and sports", "Festivals, school events, city events and local sports in {town}."),
    "": ("Mana Ooru {town} ({local}): shops, services and places near you",
         "{town} city guide: shops, pharmacies, hospitals, schools, restaurants and banks around your sector, nearest first, with emergency numbers."),
    "market-prices": ("Vegetable and crop prices at the {town} market today", "Daily wholesale vegetable and crop prices at the {town} market, with a 30-day chart."),
    "education": ("Schools and colleges in {town}", "Schools and colleges in {town} by sector and area."),
    "weather": ("{town} weather today and 7-day rain forecast", "Today's weather in {town} and the 7-day forecast, with rain alerts."),
    "alerts": ("Phone alerts for {town}", "Get power cut, water supply, area notice and festival alerts on your phone. No sign-up needed."),
    "news": ("News: cricket, cinema, AI and tech, jobs and trending",
             "Cricket, cinema, AI and technology, job notifications and trending headlines, linking to the original publishers."),
    "learn": ("Learn: AI, online safety and fact-checking", "Plain-language guides to AI, UPI scams and checking viral messages."),
    "nipah": ("Nipah virus: precautions, symptoms and latest news",
              "How Nipah spreads, the precautions to take, the symptoms, when to go to hospital, and the latest news."),
    "towns": ("Sectors and areas of {town}", "Explore shops and services by sector and area in {town}."),
    "local-news": ("Local news from {town}", "News sent in by {town} residents and checked by our editors: schools, sports, health and city events."),
    "visit": ("Places to visit in {town}: museums, parks, old forts and a day plan", "What to see in and around {town} on one map, with opening hours, "
              "distance by road and a ready plan for your visit."),
    "metro": ("{town} metro stations: what is near each one",
              "Every metro station in {town} on one map: cafés, banks, hospitals and shops within 300 m, 500 m or 1 km, and where to change lines."),
    "directory": ("{town} at a glance: offices and services", "{town}'s key facts, government offices, hospitals, pharmacies and more."),
}


# Temples and festivals of the Telugu and Kannada states. Far from them (Gurugram) the pages still open from a shared link,
# but no menu, sitemap or search result offers them there. The same list for the menus: SOUTH in frontend/src/sections.ts.
SOUTH = frozenset({"tirumala", "pilgrimage", "temple-trip", "mantralayam-route", "sankranti", "shivaratri", "ugadi"})


def far() -> bool:
    """The current town is outside the Telugu and Kannada states."""
    return locations.here().second_lang == "hi"


def page_text(head: str) -> tuple[str, str, str, str]:
    """(title_en, title_te, description_en, description_te) of a page, for the current town."""
    h = locations.here()
    if own := town_facts.text(head) if head in ("", "about") else None:
        return own
    if h.slug == locations.DEFAULT_SLUG:
        return PAGES[head]
    if h.slug == "bengaluru":
        city = {
            "": ("Mana Ooru Bengaluru (Bangalore) · ಬೆಂಗಳೂರು", "Find neighbourhood notices, services, shops, rentals and transport in Bengaluru in Kannada and English."),
            "buses": ("Bengaluru buses and airport travel", "Check BMTC resources, Metro connections and road notices for Bengaluru."),
            "directory": ("Bengaluru directory", "Find local services and offices in Bengaluru."),
            "towns": ("Bengaluru neighbourhoods", "Explore shops and services by area in Bengaluru."),
            "updates": ("Bengaluru area updates", "Current outages, road changes, clinic tokens, events and residents' posts by area, each with its source and end time."),
            "issues": ("Local issues in Bengaluru", "Streetlights, garbage, drains and roads that stay broken, reported by residents, with what happened next."),
            "notices": ("Bengaluru neighbourhood notices", "Browse local water, power and traffic notices by area."),
            # The town pages' text below is written for a market town in Andhra Pradesh (tomato prices,
            # Andhra Pradesh schemes and certificates, farmers); a city in Karnataka gets its own.
            "market-prices": ("Vegetable and crop prices at the Bengaluru market today",
                              "Daily wholesale prices at the Bengaluru market for tomato, onion and other crops, with a 30-day chart."),
            "temples": ("Temples in Bengaluru: darshan timings and festivals",
                        "Temples in Bengaluru with darshan timings, pujas and upcoming festivals."),
            "visit": ("Places to visit near Bengaluru: day trips",
                      "Temples, palaces and pilgrimage places within a day's reach of Bengaluru, with suggested day trips."),
            "weather": ("Bengaluru weather today and 7-day rain forecast",
                        "Today's weather in Bengaluru and the 7-day forecast, with rain alerts."),
            "nipah": ("Nipah virus: precautions, symptoms and latest news",
                      "How Nipah spreads, the precautions to take, the symptoms, when to go to hospital, and the latest news."),
            "90s": ("Remember the 90s? Bengaluru in the 1990s",
                    "Antenna on the roof, cassettes, STD booths and street cricket. Tap what you remember, share an old photo of Bengaluru and try the 90s quiz."),
            "home-services": ("Book a plumber, electrician or other home service in Bengaluru",
                              "Book local plumbers, electricians, carpenters, painters, AC repair, beauticians and more by time slot. "
                              "See ratings from residents and pay the worker directly."),
            "alerts": ("Phone alerts for Bengaluru",
                       "Get power cut, water supply, area notice and festival alerts on your phone. No sign-up needed."),
            "list-your-shop": ("List your shop or service in Bengaluru",
                               "A shop page you can share on WhatsApp, with hours, photos, call and directions buttons."),
            "contact": ("Contact Mana Ooru Bengaluru", "Suggest a listing, correct a location or offer a photo."),
            "privacy": ("Privacy policy · Mana Ooru Bengaluru", "What this site collects, why, and your choices."),
            "terms": ("Terms of use and grievances · Mana Ooru Bengaluru",
                      "Rules for using this site and posting on it, and how to contact the grievance officer."),
            "advertise": ("Advertise your business in Bengaluru",
                          "Offers in the live feed, a featured listing and the morning card sponsor: prices and how to book."),
            "polls": ("City polls · Bengaluru", "Have your say on questions about Bengaluru. One vote each."),
            "schemes": ("Government schemes in Bengaluru: who can apply and how",
                        "Central and Karnataka government schemes, such as Ayushman Bharat, PM-Kisan and PM Ujjwala: "
                        "who can apply, how to apply and the official links."),
            "guides": ("How-to guides for Bengaluru: documents and Autopay",
                       "Step-by-step guides, such as how to see and stop all your UPI Autopays."),
            "journey": ("Plan a journey by bus and train",
                        "Plan a bus and train journey on your phone: which bus or train to take and where to change."),
            "today": ("Good morning Bengaluru: today's weather, notices and events",
                      "Today in Bengaluru in one card: weather, power and water notices, events and market prices. Share it on WhatsApp."),
            "holidays": ("Holidays and festivals in Bengaluru this year",
                         "Karnataka government holidays, optional holidays, bank holidays and festival days for the year, with the next holiday."),
            # The Kodigehalli lists (data/places/kodigehalli.json); the description is replaced by one with counts.
            "shops": ("Shops near Kodigehalli, KR Puram: groceries, restaurants, pharmacies · Bengaluru",
                      "Groceries, restaurants, pharmacies, salons, bakeries and repair shops near Kodigehalli and KR Puram, "
                      "Bengaluru, with walking distance, open now and one-tap call."),
            "education": ("Schools, colleges and preschools near Kodigehalli, KR Puram · Bengaluru",
                          "Schools, colleges, preschools and tuition centres near Kodigehalli and KR Puram, Bengaluru, "
                          "nearest first, with walking distance."),
            "doctors": ("Hospitals, clinics and pharmacies near Kodigehalli, KR Puram · Bengaluru",
                        "Hospitals, clinics and pharmacies near Kodigehalli and KR Puram, Bengaluru, nearest first, "
                        "with walking distance and one-tap call. In an emergency call 108."),
            "farmers": ("Farmer corner near Bengaluru: spray and sowing advice, MSP",
                        "Farm advice from the Bengaluru weather forecast, with minimum support prices."),
        }
        if head in city:
            title, summary = city[head]
            return title, title, summary, summary
    if h.second_lang == "hi" and head in ENGLISH_CITY:
        title, summary = (x.format(town=h.name_en, local=h.name_te) for x in ENGLISH_CITY[head])
        return title, title, summary, summary
    if head in GENERIC:
        return tuple(x.format(town=h.name_en, te=h.name_te, district=h.district) for x in GENERIC[head])  # type: ignore[return-value]
    return tuple(x.replace("Pattikonda", h.name_en).replace("పత్తికొండ", h.name_te) for x in PAGES[head])  # type: ignore[return-value]


def town_name(lang: str) -> str:
    h = locations.here()
    return h.name_te if lang in ("te", "kn") else h.name_en


def site() -> str:
    return get_settings().site_url.rstrip("/")


def url_for(path: str, lang: str) -> str:
    """Absolute address of a page of the current town (/adoni/... for towns other than the default)."""
    return site() + locations.path(path) + lang_query(lang)


def _pick(lang: str, en: str | None, te: str | None) -> str:
    return (te if lang == "te" and te else en) or ""


def _link(path: str, text: str, lang: str) -> str:
    return f'<a href="{e(locations.path(path) + lang_query(lang))}">{e(text)}</a>'


def _paras(text: str | None) -> str:
    return "".join(f"<p>{e(p.strip())}</p>" for p in (text or "").split("\n\n") if p.strip())


def _rupees(paise: int | None) -> str:
    return "—" if paise is None else f"₹{paise / 100:g}"


def _place_list(places: list[Place], lang: str) -> str:
    items = []
    for p in places:
        extra = (visit_page.summary_te(p) if lang == "te" else None) or p.summary or (p.category.name_en if p.category else "")
        items.append(f"<li>{_link(svc.place_path(p), _pick(lang, p.name_en, p.name_te), lang)}"
                     + (f" — {e(extra)}" if extra else "") + "</li>")
    return "<ul>" + "".join(items) + "</ul>" if items else ""


def _places(db: Session, *, group: str | None = None, category: str | None = None, limit: int = 300) -> list[Place]:
    q = svc.public_places_query()  # already joins Category
    if group:
        q = q.where(Category.group_key == group)
    if category:
        q = q.where(Category.slug == category)
    return list(db.scalars(q.order_by(Place.name_en).limit(limit)).unique().all())


def latest_price(db: Session, commodity: str = "tomato", market: str | None = None) -> MarketPrice | None:
    return db.scalar(select(MarketPrice).where(MarketPrice.commodity == commodity, MarketPrice.market == (market or locations.here().mandi_market),
                                        MarketPrice.price_date <= today())
                     .order_by(MarketPrice.price_date.desc()).limit(1))


def opening_price(db: Session) -> MarketPrice | None:
    """The newest price of the crop the town's price page opens on, at the market it opens on."""
    from . import mandi, market_page

    market = market_page.shown(db)
    crop = mandi.opening_crop(mandi.newest_dates(db, market, today()), today())
    return latest_price(db, crop, market) if crop else None


def _price_sentence(p: MarketPrice, lang: str) -> str:
    from .mandi import COMMODITIES, MARKETS

    when = p.price_date.strftime("%-d %b %Y")
    crop_en, crop_te, unit, _ = COMMODITIES.get(p.commodity, (p.commodity, p.commodity, "kg", ()))
    money = _rupees if unit == "kg" else (lambda v: f"₹{v:,}")  # paise per kg = rupees per quintal
    from .price_alerts import price_value
    main = money(price_value(p))
    rng = f"{money(p.min_paise)}–{money(p.max_paise)}"
    market_en, market_te = MARKETS.get(p.market, (p.market, p.market))
    if lang == "kn":
        from .market_page import _name, LOOK
        per = "ಕೆಜಿ" if unit == "kg" else "ಕ್ವಿಂಟಲ್"
        return f"{_name(p.market)[2]} · {LOOK[p.commodity][1]} · {when} · {main}/{per} ({rng})"
    if lang == "te":
        per = "కిలోకు" if unit == "kg" else "క్వింటాలుకు"
        return f"{market_te} మార్కెట్‌లో {crop_te} ధర ({when}): {per} {main} (పరిధి {rng})."
    return f"{crop_en} price at {market_en} market on {when}: {main} per {unit} (range {rng})."


def _crop_page(page: Page, db: Session, slug: str, lang: str, selected: str | None = None) -> bool:
    """/market-prices/<crop>: today's price, the week's change and the last few market days."""
    from . import mandi, market_page, price_trends

    if slug not in mandi.COMMODITIES:
        return False
    market = selected if selected in mandi.MARKETS else market_page.shown(db)
    page.noindex = page.noindex or not market_page.in_town(market)  # that market's own town has this page
    rows = db.scalars(select(MarketPrice).where(MarketPrice.commodity == slug, MarketPrice.market == market,
                                             MarketPrice.price_date <= today())
                      .order_by(MarketPrice.price_date.desc()).limit(10)).all()
    if not rows or (today() - rows[0].price_date).days > 60:
        return False
    en, te, unit, _ = mandi.COMMODITIES[slug]
    day = rows[0].price_date if (today() - rows[0].price_date).days < market_page.DAYS else None
    page.title = market_page.titles(market, slug, day)[{"te": 1, "kn": 2}.get(lang, 0)]
    sentence = _price_sentence(rows[0], lang)
    if rows[0].source:
        sentence += " · " + rows[0].source
    wk = next((x for x in price_trends.week(db, market, today()) if x["slug"] == slug), None)
    change = ""
    if wk and wk["change_pct"] is not None:
        pct = wk["change_pct"]
        change = (f" ఈ వారం సగటు గత వారం కంటే {abs(pct)}% {'ఎక్కువ' if pct > 0 else 'తక్కువ'}." if lang == "te"
                  else f" This week's average is {abs(pct)}% {'higher' if pct > 0 else 'lower'} than last week's." if pct else
                  (" ఈ వారం సగటు గత వారం లాగే ఉంది." if lang == "te" else " This week's average is the same as last week's."))
    page.description = sentence + change
    money = _rupees if unit == "kg" else (lambda v: f"₹{v:,}")
    trs = "".join(f"<tr><td>{r.price_date:%-d %b %Y}</td><td>{money(r.min_paise)}–{money(r.max_paise)}</td>"
                  f"<td>{money(r.modal_paise) if r.modal_paise is not None else '—'}</td></tr>" for r in rows)
    head = ("<tr><th>తేదీ</th><th>పరిధి</th><th>సాధారణ ధర</th></tr>" if lang == "te"
            else "<tr><th>Date</th><th>Range</th><th>Most common</th></tr>")
    page.body = f"<p><strong>{e(page.description)}</strong></p><table>{head}{trs}</table>"
    root = market_page.data(db, market) if slug == "tomato" else None
    same = root and root["opens"] == slug and not root["basket"]
    page.canonical_path = "/market-prices" if same else f"/market-prices/{slug}"
    page.crumbs.append((te if lang == "te" else en, f"/market-prices/{slug}"))
    return True


# A short "about this page" and "how to use it" for the main section pages, in our own words, so the
# English and Telugu versions each carry real text in their language and not only a title.
# {town} and {town_te} are filled in for the current town. Only what the site itself does is described.
GUIDE: dict[str, tuple[tuple[str, str], tuple[str, str]]] = {
    "market-prices": (
        ("Prices here are from the government's Agmarknet price reports for the {town} market. Shop prices are usually higher. The most common price is what most lots sold for that day; the range shows the lowest "
         "and highest lots. Vegetables are shown per kg, field crops per quintal (100 kg), as farmers quote them.",
         "ఇక్కడి ధరలు {town_te} మార్కెట్‌వి, ప్రభుత్వ అగ్‌మార్క్‌నెట్ ధరల నివేదికల నుండి తీసుకున్నవి. దుకాణాల్లో ధరలు సాధారణంగా ఎక్కువ. "
         "సాధారణ ధర అంటే ఆ రోజు ఎక్కువ లాట్లు అమ్ముడైన ధర; పరిధి అంటే ఆ రోజు అతి తక్కువ, అతి ఎక్కువ ధరలు. "
         "కూరగాయలు కిలోకు, మిగతా పంటలు రైతులు చెప్పుకునే విధంగా క్వింటాలుకు (100 కిలోలు) చూపిస్తాం."),
        ("Before taking a load to market, compare today's price with the 30-day chart. Tap a crop to see its last "
         "few market days, and turn on price alerts to get the price on your phone.",
         "సరుకు మార్కెట్‌కు తీసుకెళ్లే ముందు నేటి ధరను 30 రోజుల చార్ట్‌తో పోల్చి చూడండి. ఒక పంటపై నొక్కితే గత కొన్ని "
         "మార్కెట్ రోజుల ధరలు కనిపిస్తాయి. ధరల అలర్ట్ ఆన్ చేస్తే రోజూ ధర మీ ఫోన్‌కు వస్తుంది."),
    ),
    "buses": (
        ("This timetable lists buses leaving {town}, with the boarding point, bus type and the usual journey "
         "time, so you can see when the next bus goes and roughly when it reaches.",
         "ఈ టైమ్‌టేబుల్‌లో {town_te} నుండి బయలుదేరే బస్సులు ఉన్నాయి: ఎక్కే చోటు, బస్సు రకం, సాధారణ ప్రయాణ సమయం. "
         "తదుపరి బస్సు ఎప్పుడు ఉంది, సుమారు ఎప్పుడు చేరుతుంది అనేది ఇక్కడ తెలుసుకోవచ్చు."),
        ("Times can change on festival days and in the rainy season, so check at the bus station before a long "
         "trip. If a time here is wrong, tell us from the page and residents' reports are used to correct it.",
         "పండుగ రోజుల్లో, వర్షాకాలంలో సమయాలు మారవచ్చు, కాబట్టి దూర ప్రయాణానికి ముందు బస్ స్టేషన్‌లో ఒకసారి అడిగి "
         "తెలుసుకోండి. ఇక్కడ ఉన్న సమయం తప్పయితే పేజీ నుండే మాకు చెప్పండి; ఊరి ప్రజలు చెప్పిన వివరాలతో సరిచేస్తాం."),
    ),
    "buses-no-times": (
        ("This page gives the bus stand of {town}, road distances to places around it and the railway station to use.",
         "ఈ పేజీలో {town_te} బస్టాండ్ ఎక్కడ ఉంది, చుట్టుపక్కల ఊర్లకు రోడ్డు దూరం, రైలుకు ఏ స్టేషన్ అనేది తెలుసుకోవచ్చు."),
        ("Tap a place to see the distance and open the route. Bus times are not added yet, so ask at the bus stand; if you "
         "know one, add it from the page and it shows once three people say the same.",
         "ఒక ఊరిపై నొక్కితే దూరం, దారి కనిపిస్తాయి. బస్సు సమయాలు ఇంకా చేర్చలేదు, కాబట్టి బస్టాండ్‌లో అడగండి. మీకు తెలిసిన సమయం ఉంటే "
         "పేజీ నుండే చేర్చండి; ముగ్గురు ఒకటే చెబితే అది కనిపిస్తుంది."),
    ),
    "temples": (
        ("Temples in {town} with darshan timings, the main pujas and upcoming festivals and jataras. Each temple "
         "has its own page with directions and photos where we have them.",
         "{town_te}లోని దేవాలయాలు: దర్శన సమయాలు, ముఖ్యమైన పూజలు, రాబోయే పండుగలు, జాతరలు. ప్రతి దేవాలయానికి "
         "దారి, అందుబాటులో ఉన్న ఫోటోలతో ఒక ప్రత్యేక పేజీ ఉంది."),
        ("Timings change on festival days. If you know a temple that is missing, or a timing that has changed, "
         "you can tell us from the temple's page.",
         "పండుగ రోజుల్లో సమయాలు మారుతాయి. ఇక్కడ లేని దేవాలయం గురించి గానీ, మారిన సమయం గురించి గానీ మీకు "
         "తెలిస్తే ఆ దేవాలయం పేజీ నుండే మాకు తెలియజేయండి."),
    ),
    "visit": (
        ("Places worth a trip from {town}: temples, forts and natural spots, with darshan timings, the distance "
         "from town and suggested one-day and two-day trips.",
         "{town_te} నుండి వెళ్లదగిన ప్రదేశాలు: దేవాలయాలు, కోటలు, ప్రకృతి ప్రదేశాలు. దర్శన సమయాలు, ఊరి నుండి దూరం, "
         "ఒక రోజు, రెండు రోజుల యాత్ర సూచనలు ఇక్కడ ఉన్నాయి."),
        ("Each place page says how to get there by bus or by road. Check the timings again before you set out, "
         "as they change on festival days.",
         "ప్రతి ప్రదేశం పేజీలో బస్సులో గానీ, రోడ్డు మార్గంలో గానీ ఎలా వెళ్లాలో ఉంది. పండుగ రోజుల్లో సమయాలు మారుతాయి "
         "కాబట్టి బయలుదేరే ముందు ఒకసారి సరిచూసుకోండి."),
    ),
    "weather": (
        ("The forecast for {town} comes from MET Norway's public weather service and is fetched again "
         "about every half hour. It shows today's temperature, the chance of rain for the next seven days and wind.",
         "{town_te} వాతావరణ సూచన నార్వే వాతావరణ సంస్థ (MET Norway) ఉచిత సేవ నుండి వస్తుంది, సుమారు ప్రతి అరగంటకు "
         "కొత్తగా తీసుకుంటాం. నేటి ఉష్ణోగ్రత, రాబోయే ఏడు రోజుల్లో వర్షం పడే అవకాశం, గాలి వేగం ఇక్కడ చూడవచ్చు."),
        ("Farmers can use the rain chance to plan spraying and sowing. A forecast is an estimate, not a promise, "
         "so watch for official warnings in heavy weather.",
         "పిచికారీ, విత్తనాలు వేయడం ఎప్పుడు చేయాలో నిర్ణయించుకోవడానికి రైతులు వర్ష సూచనను ఉపయోగించుకోవచ్చు. "
         "సూచన ఒక అంచనా మాత్రమే; భారీ వర్షాలు, తుఫానుల సమయంలో ప్రభుత్వ హెచ్చరికలను గమనించండి."),
    ),
    "emergency": (
        ("Tap a number to call it. 112 is the single emergency number; 108 brings an ambulance, 100 the police "
         "and 101 the fire service. Helplines, and local numbers for {town} where we have them, are listed too.",
         "నంబర్‌పై నొక్కితే నేరుగా కాల్ వెళ్తుంది. 112 అన్ని అత్యవసరాలకు ఒకే నంబర్; అంబులెన్స్‌కు 108, పోలీసులకు 100, "
         "అగ్నిమాపక దళానికి 101. హెల్ప్‌లైన్ నంబర్లు, మా దగ్గర ఉన్న {town_te} స్థానిక నంబర్లు కూడా ఇక్కడ ఉన్నాయి."),
        ("Local numbers are called by an editor from time to time to check they still answer; the date of the "
         "last check is shown next to it.",
         "స్థానిక నంబర్లు ఇంకా పనిచేస్తున్నాయా అని ఎడిటర్ అప్పుడప్పుడు ఫోన్ చేసి సరిచూస్తారు; చివరిగా ఎప్పుడు "
         "సరిచూశామో ఆ తేదీ ఆ నంబర్ పక్కన ఉంటుంది."),
    ),
    "doctors": (
        ("Doctors in {town} with their speciality, OPD days and timings, and the clinic phone number.",
         "{town_te}లోని వైద్యులు: వారి విభాగం, ఓపీడీ రోజులు, సమయాలు, క్లినిక్ ఫోన్ నంబర్."),
        ("Doctors are sometimes away, so call the clinic before you travel. In an emergency call 108 for an "
         "ambulance.",
         "వైద్యులు కొన్నిసార్లు అందుబాటులో ఉండరు, కాబట్టి వెళ్లే ముందు క్లినిక్‌కు ఫోన్ చేసి అడగండి. అత్యవసరమైతే "
         "అంబులెన్స్ కోసం 108కు ఫోన్ చేయండి."),
    ),
    "shops": (
        ("Shops in {town}, with opening hours, a nearby landmark to find them, and phone and WhatsApp numbers. "
         "Search by the shop's name, what it sells, or a landmark.",
         "{town_te}లోని దుకాణాలు: తెరిచే సమయాలు, కనుక్కోవడానికి దగ్గరలోని గుర్తు, ఫోన్, వాట్సాప్ నంబర్లు. దుకాణం "
         "పేరు, అమ్మే వస్తువు లేదా దగ్గరలోని గుర్తుతో వెతకండి."),
        ("Shop owners can add their shop, and residents can suggest a shop that is missing.",
         "దుకాణదారులు తమ దుకాణాన్ని ఇక్కడ చేర్చుకోవచ్చు; ఇక్కడ లేని దుకాణాన్ని ఊరి ప్రజలు కూడా సూచించవచ్చు."),
    ),
    "notices": (
        ("Power cuts, water supply timings and road closures in {town}, posted as soon as they are known, with "
         "the area and the hours affected.",
         "{town_te}లో కరెంట్ కోతలు, నీటి సరఫరా సమయాలు, రోడ్డు మూసివేతలు — ఏ ప్రాంతం, ఎన్ని గంటలు అనే వివరాలతో, "
         "తెలిసిన వెంటనే ఇక్కడ పెడతాం."),
        ("Turn on phone alerts to hear about a power cut in your area without opening the site.",
         "మీ ప్రాంతంలో కరెంట్ కోత గురించి సైట్ తెరవకుండానే తెలుసుకోవాలంటే ఫోన్ అలర్ట్‌లు ఆన్ చేయండి."),
    ),
    "events": (
        ("Festivals, jataras, school functions, the weekly market day and local sports in {town}, in date order.",
         "{town_te}లో పండుగలు, జాతరలు, పాఠశాల కార్యక్రమాలు, వారపు సంత, స్థానిక ఆటలు — తేదీల వరుసలో."),
        ("Organisers can send an event from this page; an editor checks it before it appears.",
         "నిర్వాహకులు ఈ పేజీ నుండే తమ కార్యక్రమాన్ని పంపవచ్చు; ఎడిటర్ సరిచూసిన తర్వాత అది ఇక్కడ కనిపిస్తుంది."),
    ),
    "schemes": (
        ("Government schemes explained in simple words: what you get, who can apply, and how to apply, with a "
         "link to the official website for each.",
         "ప్రభుత్వ పథకాలు సులభమైన మాటల్లో: ఏమి లభిస్తుంది, ఎవరు అర్హులు, ఎలా దరఖాస్తు చేయాలి — ప్రతి పథకానికి "
         "అధికారిక వెబ్‌సైట్ లింకుతో."),
        ("Rules and amounts change; always confirm on the official site or at the village or ward secretariat "
         "before you apply.",
         "నియమాలు, మొత్తాలు మారుతుంటాయి; దరఖాస్తు చేసే ముందు అధికారిక సైట్‌లో గానీ, గ్రామ/వార్డు సచివాలయంలో గానీ "
         "తప్పకుండా నిర్ధారించుకోండి."),
    ),
    "today": (
        ("One card with today in {town}: market prices, the weather, power and water notices, events and the "
         "next buses, each the latest we have.",
         "నేటి {town_te} ఒకే కార్డులో: మార్కెట్ ధరలు, వాతావరణం, కరెంట్, నీటి ప్రకటనలు, కార్యక్రమాలు, తదుపరి బస్సులు — "
         "ప్రతిదీ మా దగ్గర ఉన్న తాజా సమాచారం."),
        ("Share the card on WhatsApp with family and neighbours who don't use the internet much.",
         "ఇంటర్నెట్ ఎక్కువగా వాడని కుటుంబ సభ్యులకు, ఇరుగుపొరుగు వారికి ఈ కార్డును వాట్సాప్‌లో పంపండి."),
    ),
    "farmers": (
        ("Farm advice for the day worked out from the {town} weather forecast, such as whether it is a good day "
         "to spray, along with minimum support prices and procurement centre dates.",
         "{town_te} వాతావరణ సూచన ఆధారంగా నేటి వ్యవసాయ సలహా — ఉదాహరణకు ఈ రోజు పిచికారీకి అనుకూలమా కాదా — "
         "దానితో పాటు కనీస మద్దతు ధరలు, కొనుగోలు కేంద్రాల తేదీలు."),
        ("The advice is general. For your crop and soil, ask the village agriculture assistant or the Rythu "
         "Seva Kendram.",
         "ఈ సలహా సాధారణమైనది. మీ పంట, నేలకు తగిన సలహా కోసం గ్రామ వ్యవసాయ సహాయకుడిని లేదా రైతు సేవా కేంద్రాన్ని "
         "అడగండి."),
    ),
    "services": (
        ("Government offices, banks, ATMs, hospitals and pharmacies in {town}, with opening hours and a "
         "landmark to find them.",
         "{town_te}లోని ప్రభుత్వ కార్యాలయాలు, బ్యాంకులు, ఏటీఎంలు, ఆసుపత్రులు, మందుల షాపులు — తెరిచే సమయాలు, "
         "కనుక్కోవడానికి గుర్తుతో."),
        ("Offices close on government holidays; check the holiday list before you go.",
         "ప్రభుత్వ సెలవు రోజుల్లో కార్యాలయాలు మూసి ఉంటాయి; వెళ్లే ముందు సెలవుల జాబితా చూసుకోండి."),
    ),
    "education": (
        ("Schools and colleges in {town}, with the address, phone number and the classes or courses offered "
         "where we have them.",
         "{town_te}లోని పాఠశాలలు, కళాశాలలు — చిరునామా, ఫోన్ నంబర్, అందుబాటులో ఉంటే తరగతులు, కోర్సుల వివరాలతో."),
        ("Admission dates and fees change every year, so confirm them with the school or college.",
         "ప్రవేశ తేదీలు, ఫీజులు ప్రతి ఏడాది మారుతాయి, కాబట్టి పాఠశాల లేదా కళాశాలలో నేరుగా అడిగి తెలుసుకోండి."),
    ),
    "holidays": (
        ("The year's government holidays, optional holidays, bank holidays and festival days, with the next "
         "holiday at the top.",
         "ఈ ఏడాది ప్రభుత్వ సెలవులు, ఐచ్ఛిక సెలవులు, బ్యాంకు సెలవులు, పండుగ రోజులు — తదుపరి సెలవు పైన కనిపిస్తుంది."),
        ("Some festival dates depend on the moon and can move by a day; the government order has the final date.",
         "కొన్ని పండుగల తేదీలు చంద్రుని బట్టి ఒక రోజు మారవచ్చు; చివరి తేదీ ప్రభుత్వ ఉత్తర్వులో ఉంటుంది."),
    ),
    "alerts": (
        ("Phone alerts for {town}: power cuts, water timings, market prices and festivals, sent as a "
         "notification without an app or sign-up.",
         "{town_te} ఫోన్ అలర్ట్‌లు: కరెంట్ కోతలు, నీటి సమయాలు, మార్కెట్ ధరలు, పండుగలు — యాప్ గానీ, సైన్ అప్ గానీ "
         "లేకుండా నోటిఫికేషన్‌గా వస్తాయి."),
        ("Choose only the alerts you want, and turn them off at any time from this page.",
         "మీకు కావలసిన అలర్ట్‌లను మాత్రమే ఎంచుకోండి; ఎప్పుడైనా ఈ పేజీ నుండే ఆపివేయవచ్చు."),
    ),
}


def _other_places(db: Session, lang: str) -> str:
    """Places under none of the section pages (a railway station, a park), for the directory: nothing else led to them."""
    places = [p for p in db.scalars(svc.public_places_query().order_by(Place.name_en)).unique().all()
              if not p.is_fictional and svc.place_path(p).startswith("/places/") and p.category.group_key != "services"]
    return f"<h2>{e(_pick(lang, 'Places', 'ప్రదేశాలు'))}</h2>{_place_list(places, lang)}" if places else ""


def _guide(head: str, lang: str, db: Session) -> str:
    """The GUIDE text for a section page in English or Telugu (nothing for Kannada pages)."""
    g = GUIDE.get(head)
    if not g or lang not in ("en", "te"):
        return ""
    h = locations.here()
    i = 1 if lang == "te" else 0
    en, te = h.name_en, h.name_te
    if head == "market-prices":  # another market's prices when the town's own sends none
        from . import mandi, market_page
        market = market_page.shown(db)
        en, te = (en, te) if market == h.mandi_market else mandi.MARKETS[market]
    about, use = (p[i].format(town=en, town_te=te) for p in g)
    return (f"<section><h2>{e(_pick(lang, 'About this page', 'ఈ పేజీ గురించి'))}</h2><p>{e(about)}</p>"
            f"<h2>{e(_pick(lang, 'How to use it', 'ఎలా ఉపయోగించాలి'))}</h2><p>{e(use)}</p></section>")


def _lists(head: str, db: Session, lang: str) -> str:
    """Real data for a section page in the reader's language: other crops' prices, bus routes, phone numbers."""
    te = lang == "te"
    if head == "market-prices":
        from . import market_page
        from .mandi import COMMODITIES
        items, market = [], market_page.shown(db)
        for slug, (en, te_name, _, _) in COMMODITIES.items():
            p = latest_price(db, slug, market)
            if p and (today() - p.price_date).days <= 60:
                items.append(f"<li>{_link('/market-prices/' + slug, te_name if te else en, lang)}: {e(_price_sentence(p, lang))}</li>")
        return (f"<h2>{e(_pick(lang, 'Latest price of each crop', 'ఒక్కో పంట తాజా ధర'))}</h2><ul>{''.join(items)}</ul>") if items else ""
    if head == "buses":
        routes = db.scalars(select(BusRoute).where(BusRoute.status == "published").order_by(BusRoute.destination)).all()
        items = []
        for r in routes:
            dest = (r.destination_te or r.destination) if te else r.destination
            times = ", ".join(d.departs.strftime("%H:%M") for d in r.departures[:6])
            board = "" if te else f" · board at {r.boarding_point}"  # boarding points are only in English
            items.append(f"<li>{_link('/buses/' + r.slug, dest, lang)}" + (f": {e(times)}" if times else "") + f"{e(board)}</li>")
        return (f"<h2>{e(_pick(lang, 'Routes from ' + locations.here().name_en, locations.here().name_te + ' నుండి మార్గాలు'))}</h2>"
                f"<ul>{''.join(items)}</ul>") if items else ""
    if head == "emergency":
        from .models import EssentialNumber
        own = lang != "en"  # label_te and note_te hold the town's own language, Telugu or Kannada
        rows = db.scalars(select(EssentialNumber).where(EssentialNumber.status == "published")
                          .order_by(EssentialNumber.is_emergency.desc(), EssentialNumber.sort_order, EssentialNumber.id)).all()
        items = ""
        for n in rows:
            label, note = (own and n.label_te) or n.label_en, n.note_te if own else n.note_en
            items += f'<li>{e(label)}: <a href="tel:{e(n.number)}">{e(n.number)}</a>{" — " + e(note) if note else ""}</li>'
        title = {"te": "ఫోన్ నంబర్లు", "kn": "ಫೋನ್ ಸಂಖ್ಯೆಗಳು"}.get(lang, "Phone numbers")
        return f"<h2>{title}</h2><ul>{items}</ul>" if items else ""
    return ""


# Section pages that are only a list: while the list is empty they stay out of the sitemap and carry
# "noindex", so search engines don't judge a new town by blank pages. They come back on their own once
# something is published. Path -> key in /api/sections.
EMPTY_WHEN = {
    "shops": "shops", "temples": "temples", "visit": "visit", "education": "education", "cinemas": "cinemas",
    "services": "services", "doctors": "doctors", "events": "events", "jobs": "jobs", "learn": "learn", "stories": "stories",
    "towns": "towns", "offers": "offers", "weddings": "weddings", "banks": "banks", "ask": "questions", "guides": "guides",
    "farm-hire": "farm_hire", "local-news": "local_news", "sports": "sports", "exams": "exams", "gold": "gold",
    "property": "property", "plots": "property", "rentals": "rentals", "news/cricket": "cricket", "news/cinema": "cinema", "news/trending": "news",
    "news/tech": "tech_news", "news/jobs": "job_news", "news/agri": "agri_news", "news/health": "health_news",
    "mantralayam-route": "mantralayam_route",
}


def empty_pages(db: Session) -> frozenset[str]:
    """Paths from EMPTY_WHEN whose section has nothing published in the current town."""
    from .routers.site import sections

    from .area_places import section_counts

    counts = sections(db)
    area = section_counts(db)  # the area lists (Kodigehalli) fill Shops, Education and Doctors too
    return frozenset(p for p, key in EMPTY_WHEN.items() if not counts.get(key) and not area.get(p))


def build(path: str, db: Session, lang: str, *, market: str | None = None, crop: str | None = None) -> Page:
    parts = [p for p in path.strip("/").split("/") if p]
    head = parts[0] if parts else ""
    rest = len(parts) - 1 if parts else 0
    if head == "neighbourhood" and locations.here().slug != "bengaluru":
        return _not_found(lang)
    if head not in ROUTES or rest not in ROUTES[head]:
        return _not_found(lang)
    if head in PAGES and rest == 0:
        t_en, t_te, d_en, d_te = page_text(head)
        page = Page(title=_pick(lang, t_en, t_te), description=_pick(lang, d_en, d_te))
    else:
        home = page_text("")
        page = Page(title=town_name(lang), description=_pick(lang, home[2], home[3]))
    page.noindex = head in ("neighbourhood", "search", "admin", "owner", "your-shop", "send-timings", "ad-report", "clinic-token", "shopping-list", "society", "wishes", "posters", "me", "pin", "invite") or (head in ("list-your-shop", "issues") and rest > 0)
    # Towns still being prepared stay out of search engines until they are published.
    page.noindex = page.noindex or locations.here().status != "published" or (far() and head in SOUTH)
    if lang == "kn" and (kt := kn_text(path)):
        page.title, page.description = kt
    empty = rest <= 1 and "/".join(parts) in EMPTY_WHEN and "/".join(parts) in empty_pages(db)
    if empty:
        page.noindex = True
    name = page_text(head)[1 if lang == "te" else 0].split(":")[0] if head in PAGES else ""
    if head:
        page.crumbs = [(town_name(lang), "/"), (name, "/" + head)]

    if not parts:
        _home(page, db, lang)
    elif head == "trips" and rest:
        if parts[1:] != ["my"]:
            return _not_found(lang)
        page.title, page.description = MY_TRIP.get(lang, MY_TRIP["en"])
        page.crumbs.append((page.title, "/trips/my"))
        page.body = f"<p>{e(page.description)}</p>" + "".join(
            f"<h2>{_link('/journey/' + city, trip.get(lang, trip['en'])[0], lang)}</h2><p>{trip_text.places(city, lang)}</p>" for city, trip in TRIPS.items())
    elif head == "trips":
        page.body = f"<p>{e(page.description)}</p><p>{_link('/trips/my', MY_TRIP.get(lang, MY_TRIP['en'])[0], lang)}</p>" + "".join(
            f"<h2>{_link('/journey/' + city, trip.get(lang, trip['en'])[0], lang)}</h2><p>{e('; '.join(trip.get(lang, trip['en'])[2]))}</p>"
            for city, trip in TRIPS.items())
        page.jsonld.append({"@context": "https://schema.org", "@type": "ItemList", "name": page.title,
                            "itemListElement": [{"@type": "ListItem", "position": i, "name": trip.get(lang, trip["en"])[0], "url": url_for("/journey/" + city, lang)}
                                                for i, (city, trip) in enumerate(TRIPS.items(), 1)]})
    elif head == "sankranti":
        page.body = (f"<p>{e(page.description)}</p>{trip_text.sankranti(lang, locations.here().second_lang == 'kn')}<ul>"
                     + "".join(f"<li>{_link('/' + p, _section_name(p, lang), lang)}</li>" for p in ("photo-contest", "holidays", "events", "temples", "trips")) + "</ul>")
    elif head == "whatsapp-sim":
        page.body = (f"<p>{e(page.description)}</p>{sim_rule.text(lang)}<ul>"
                     + "".join(f"<li>{_link('/' + p, _section_name(p, lang), lang)}</li>" for p in ("learn", "emergency", "alerts")) + "</ul>")
    elif head == "exams":
        found = exam_timetables.heading(lang)
        if found:
            page.title, page.description = found
        page.body = (f"<p>{e(page.description)}</p>{exam_timetables.text(lang)}<ul>"
                     + "".join(f"<li>{_link('/' + p, _section_name(p, lang), lang)}</li>" for p in ("deadlines", "holidays", "education")) + "</ul>")
    elif head == "shivaratri":
        page.body = (f"<p>{e(page.description)}</p>{shivaratri.text(db, lang)}<ul>"
                     + "".join(f"<li>{_link('/' + p, _section_name(p, lang), lang)}</li>" for p in ("temples", "events", "holidays", "trips")) + "</ul>")
    elif head == "ugadi":
        page.body = (f"<p>{e(page.description)}</p>{ugadi.text(db, lang)}<ul>"
                     + "".join(f"<li>{_link('/' + p, _section_name(p, lang), lang)}</li>" for p in ("temples", "events", "holidays", "trips")) + "</ul>")
    elif head == "metro" and rest:
        if not _station(page, db, parts[1], lang):
            return _not_found(lang)
    elif head == "metro" and metro_stations.here():
        from .routers.metro import state

        if not state(db)["on"]:  # the route planner is hidden: the page is the list of stations
            page.title, page.description = metro_stations.INDEX["kn" if lang == "kn" else "en"]
        page.body = f"<p>{e(page.description)}</p>" + metro_stations.index_body(lang, lambda p, words: _link(p, words, lang))
    elif head == "metro" and (stations := metro_map.body()):
        page.body = f"<p>{e(page.description)}</p>{stations}"
    elif head == "distance":
        if not _distance(page, db, parts[1] if rest else "", lang):
            return _not_found(lang)
    elif head == "journey":
        if not rest:
            page.body = f"<p>{e(page.description)}</p>" + "".join(
                f"<p>{_link('/journey/' + city, trip.get(lang, trip['en'])[0], lang)}</p>" for city, trip in TRIPS.items())
        elif rest > 1 or parts[1] not in TRIPS:
            return _not_found(lang)
        else:
            title, description, days = TRIPS[parts[1]].get(lang, TRIPS[parts[1]]["en"])
            page.title, page.description = title, description
            page.crumbs.append((title, "/journey/" + parts[1]))
            page.body = f"<p>{e(description)}</p><ol>" + "".join(f"<li>{e(day)}</li>" for day in days) + "</ol>" + trip_text.itinerary(parts[1], lang) + "<ul>" + "".join(
                f"<li>{_link('/journey/' + city, trip.get(lang, trip['en'])[0], lang)}</li>" for city, trip in TRIPS.items() if city != parts[1]) + f"<li>{_link('/trips/my', MY_TRIP.get(lang, MY_TRIP['en'])[0], lang)}</li></ul>"
            page.jsonld.append(trip_text.structured(parts[1], title, description, url_for("/journey/" + parts[1], lang)))
            page.jsonld.append({"@context": "https://schema.org", "@type": "ItemList", "name": title,
                                "itemListElement": [{"@type": "ListItem", "position": i, "name": day}
                                                    for i, day in enumerate(days, 1)]})
    elif head == "near":
        if not _near(page, db, parts[1:], lang):
            return _not_found(lang)
    elif head in ("shops", "education", "cinemas", "places", "visit", "temples") and rest == 1:
        if not _place(page, db, parts[1], lang):
            return _not_found(lang)
    elif head == "visit" and rest == 2:
        if parts[1] != "trips" or not _trip(page, db, parts[2], lang):
            return _not_found(lang)
    elif head == "buses" and rest == 1:
        r = db.scalar(select(BusRoute).where(BusRoute.slug == parts[1], BusRoute.status == "published"))
        if not r:
            return _not_found(lang)
        from .buses import regional_types
        TYPES = regional_types()
        deps = r.departures
        pair = distances.get(r.slug)
        here_en, here_te, to_te = locations.here().name_en, locations.here().name_te, r.destination_te or r.destination
        if deps:
            page.title = f"{here_te} నుండి {to_te} బస్సు సమయాలు" if lang == "te" else f"{here_en} to {r.destination} bus timings"
        else:  # no times yet: the title promises only what the page has
            km = f"{pair['km']} {'కి.మీ.' if lang == 'te' else 'km'}, " if pair and pair.get("km") else ""
            page.title = f"{here_te} నుండి {to_te} బస్సు: {km}ఎక్కే చోటు" if lang == "te" else f"{here_en} to {r.destination} bus: {km}where to board"
        times = ", ".join(d.departs.strftime("%H:%M") for d in deps[:12])
        if lang == "te":
            page.description = (f"{locations.here().name_te} నుండి {r.destination_te or r.destination} బస్సులు: {times}. {r.boarding_point} లో ఎక్కండి."
                                if deps else f"{locations.here().name_te} నుండి {r.destination_te or r.destination} బస్సు: {r.boarding_point} లో ఎక్కండి.")
        else:
            page.description = (f"Buses from {locations.here().name_en} to {r.destination}: {times}. Board at {r.boarding_point}. Operator: {r.operator}."
                                if deps else f"Bus from {r.origin} to {r.destination}: board at {r.boarding_point}. Operator: {r.operator}.")
        rows = "".join(f"<li>{d.departs:%H:%M} · {e(TYPES.get(d.bus_type, TYPES['other'])[1 if lang == 'te' else 0])}"
                       + (f" · via {e(d.via)}" if d.via else "") + "</li>" for d in deps)
        page.body = f"<p>{e(page.description)}</p>" + (f"<ul>{rows}</ul>" if rows else "")
        if pair:
            page.description += " " + distances.answer(pair, lang)
        if not deps:
            page.description += " బస్సు సమయాలు ఇంకా చేర్చలేదు." if lang == "te" else " Bus times are not added yet."
        if pair:
            page.body += distances.links([pair], lang)
        page.crumbs.append((r.destination, "/" + path.strip("/")))
    elif head == "learn" and rest == 1:
        if not _article(page, db, parts[1], lang):
            return _not_found(lang)
    elif head == "news" and rest == 1:
        if parts[1] not in news_page.NAMES:
            return _not_found(lang)
        news_page.fill(page, db, parts[1], lang)
    elif head in ("events", "jobs") and rest == 1:
        if parts[1] not in ("submit", "post"):
            return _not_found(lang)
        page.noindex = True
    elif head == "market-prices" and rest == 1:
        if not _crop_page(page, db, parts[1], lang, market):
            return _not_found(lang)
    elif head == "market-prices":
        from . import market_page
        d = market_page.data(db, market, crop)
        i = {"te": 1, "kn": 2}.get(lang, 0)
        page.title = d["titles"][i]
        name = d["market"]["name"][i]
        if d["crop"]["price"] is None:
            page.description = [f"No recent price report for {name}. Choose another market or set an alert.",
                                f"{name} తాజా ధరలు ఇంకా అందలేదు. మరో మార్కెట్ చూడండి లేదా అలర్ట్ పెట్టుకోండి.",
                                f"{name} ಇತ್ತೀಚಿನ ಬೆಲೆಗಳು ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ. ಬೇರೆ ಮಾರುಕಟ್ಟೆ ನೋಡಿ ಅಥವಾ ಸೂಚನೆ ಪಡೆಯಿರಿ."][i]
        elif d["basket"] and not crop:
            page.description = page.title + " · " + ", ".join(x["name"][i] for x in d["crops"] if x["slug"] in d["basket"]["crops"])
        else:
            p = latest_price(db, d["crop"]["slug"], d["market"]["market"])
            page.description = _price_sentence(p, lang)
        page.body = f"<p><strong>{e(page.description)}</strong></p>"
    elif head == "rentals" and not rest and empty:
        page.description = {
            "te": "ప్రస్తుతం అద్దె ప్రకటనలు లేవు. మీ ఇంటిని లేదా గదిని ఉచితంగా జాబితాలో చేర్చండి.",
            "kn": "ಸದ್ಯ ಬಾಡಿಗೆ ಜಾಹೀರಾತುಗಳಿಲ್ಲ. ನಿಮ್ಮ ಮನೆ ಅಥವಾ ಕೊಠಡಿಯನ್ನು ಉಚಿತವಾಗಿ ಸೇರಿಸಿ.",
        }.get(lang, "No active rentals here yet. List a room or home for rent free of charge.")
    elif head in ("visit", "temples"):
        places = _places(db, group="visit") if head == "visit" else _places(db, category="pattikonda-temples") + _places(db, category="places-of-worship")
        page.body = _place_list(places, lang)
        if head == "visit":
            from .models import TripPlan
            trips = db.scalars(select(TripPlan).where(TripPlan.status == "published").order_by(TripPlan.id)).all()
            if trips:
                page.body += (f"<h2>{e(_pick(lang, 'Suggested trips', 'సూచించిన యాత్రలు'))}</h2><ul>"
                              + "".join(f"<li>{_link('/visit/trips/' + t.slug, trip_roads.name(_pick(lang, t.title_en, t.title_te), t.days, lang), lang)}</li>" for t in trips) + "</ul>")
            if locations.here().second_lang != "hi" and (own := visit_list.words(visit_list.data(db), lang, page.title)):
                page.title, page.description = own if ":" not in page.title else (page.title, own[1])  # a title that says more stays
            page.body += distances.links(distances.of_town(locations.here().slug), lang)
    elif head in ("shops", "education", "cinemas", "services"):
        group = {"cinemas": "movies"}.get(head, head)
        page.body = _place_list([p for p in _places(db, group=group) if not p.is_fictional], lang)  # never a made-up example shop
    elif head in ("about", "stories"):
        sections = ("story",) if head == "stories" else ("name", "timeline")
        entries = db.scalars(select(HistoryEntry).where(HistoryEntry.status == "published", HistoryEntry.section.in_(sections))
                             .order_by(HistoryEntry.section, HistoryEntry.sort_order, HistoryEntry.id)).all()
        local = "te" if lang == locations.here().second_lang else "en"  # Kannada towns keep Kannada in the _te fields
        page.body = "".join(
            f"<section><h2>{e(_pick(local, h.title_en, h.title_te))}</h2>"
            + (f"<p><em>{e(h.period_label)}</em></p>" if h.period_label else "")
            + _paras(_pick(local, h.body_en, h.body_te)) + "</section>" for h in entries)
        if head == "about":
            page.body = _glance(db, lang, full=True) + page.body
    elif head == "events":
        _events(page, db, lang)
    elif head == "schemes" and rest == 1:
        from .models import Scheme
        sc = db.scalar(select(Scheme).where(Scheme.slug == parts[1], Scheme.status == "published"))
        if not sc:
            return _not_found(lang)
        page.title = _pick(lang, sc.name_en, sc.name_te)
        page.description = _pick(lang, sc.benefit_en, sc.benefit_te)[:300]
        page.body = (f"<h2>{e(_pick(lang, 'What you get', 'ఏమి లభిస్తుంది'))}</h2>{_paras(_pick(lang, sc.benefit_en, sc.benefit_te))}"
                     f"<h2>{e(_pick(lang, 'Who can get it', 'ఎవరు అర్హులు'))}</h2>{_paras(_pick(lang, sc.who_en, sc.who_te))}"
                     f"<h2>{e(_pick(lang, 'How to apply', 'ఎలా దరఖాస్తు చేయాలి'))}</h2>{_paras(_pick(lang, sc.how_en, sc.how_te))}"
                     f'<p><a href="{e(sc.official_url)}" rel="noopener">{e(sc.official_url)}</a></p>')
        page.crumbs.append((page.title, "/" + path.strip("/")))
    elif head == "schemes":
        from .models import Scheme
        rows = db.scalars(select(Scheme).where(Scheme.status == "published").order_by(Scheme.sort_order)).all()
        page.body = "<ul>" + "".join(f"<li>{_link('/schemes/' + r.slug, _pick(lang, r.name_en, r.name_te), lang)} — "
                                     f"{e(_pick(lang, r.benefit_en, r.benefit_te)[:160])}</li>" for r in rows) + "</ul>"
    elif head == "towns" and rest == 1:
        from .models import Town
        t = db.scalar(select(Town).where(Town.slug == parts[1], Town.status == "published"))
        if not t:
            return _not_found(lang)
        page.title = _pick(lang, f"{t.name_en} near {locations.here().name_en}", f"{t.name_te or t.name_en} ({locations.here().name_te} దగ్గర)")
        page.description = _pick(lang, t.summary_en, t.summary_te) or page.description
        if t.kind != "area":  # a village: how far it is, what is there and the other villages
            page.description = villages.description(t, lang) or page.description
            others = db.scalars(select(Town).where(Town.status == "published", Town.id != t.id).order_by(Town.sort_order)).all()
            page.body = villages.body(t, lang) + "<ul>" + "".join(f"<li>{_link('/towns/' + x.slug, _pick(lang, x.name_en, x.name_te), lang)}</li>" for x in others) + "</ul>"
        page.crumbs.append((_pick(lang, t.name_en, t.name_te), "/" + path.strip("/")))
    elif head == "towns":
        from .models import Town
        rows = db.scalars(select(Town).where(Town.status == "published").order_by(Town.sort_order)).all()
        km = lambda t: f" ({villages.road_km(t):g} {'కి.మీ.' if lang == 'te' else 'km'})" if villages.road_km(t) else ""  # noqa: E731
        page.body = "<ul>" + "".join(f"<li>{_link('/towns/' + t.slug, _pick(lang, t.name_en, t.name_te), lang)}{km(t)}</li>" for t in rows) + "</ul>"
    elif head == "wishes" and rest == 1 and parts[1] == "post":
        page.title = _pick(lang, "Post a wish or condolence", "శుభాకాంక్ష / శ్రద్ధాంజలి పెట్టండి")
        page.noindex = True
    elif head == "wishes" and rest == 1:
        from .models import Greeting
        from .storage import get_storage, og_key
        g = db.scalar(select(Greeting).where(Greeting.id == (int(parts[1]) if parts[1].isdigit() else -1),
                                             Greeting.status == "published", Greeting.expires_on >= svc.local_today()))
        if not g:
            return _not_found(lang)
        sad = g.kind == "condolence"
        titles = {"birthday": ("Happy birthday, {n}!", "{n}కి పుట్టినరోజు శుభాకాంక్షలు!"),
                  "wedding": ("Happy married life, {n}!", "{n}కి వివాహ శుభాకాంక్షలు!"),
                  "anniversary": ("Happy anniversary, {n}!", "{n}కి వివాహ వార్షికోత్సవ శుభాకాంక్షలు!"),
                  "achievement": ("Congratulations, {n}!", "{n}కి అభినందనలు!"),
                  "condolence": ("Rest in peace: {n}", "శ్రద్ధాంజలి: {n}")}
        en, te = titles.get(g.kind, ("Best wishes, {n}!", "{n}కి శుభాకాంక్షలు!"))
        page.title = _pick(lang, en, te).format(n=g.person_name)
        page.description = (g.message[:200] + (f" — {g.from_text}" if g.from_text else ""))
        page.body = f"<p>{e(g.message)}</p>" + (f"<p>{e(g.from_text)}</p>" if g.from_text else "")
        if g.photo_key:
            st = get_storage()
            k = og_key(g.photo_key)
            page.image = st.url(k) if st.exists(k) else st.url(g.photo_key)
        page.crumbs.append((g.person_name, "/" + path.strip("/")))
        page.noindex = True
    elif head == "local-news" and rest == 1 and parts[1] == "post":
        page.title = _pick(lang, "Send local news", "వార్త పంపండి")
        page.noindex = True
    elif head == "local-news" and rest == 1:
        from .models import LocalNews
        from .storage import get_storage, og_key
        n = db.scalar(select(LocalNews).where(LocalNews.id == (int(parts[1]) if parts[1].isdigit() else -1),
                                              LocalNews.status == "published"))
        if not n:
            return _not_found(lang)
        page.title = n.title
        page.description = n.body[:200]
        page.body = f"<p>{e(n.body)}</p>" + (f"<p>{e(n.place)}</p>" if n.place else "")
        if n.photo_key:
            st = get_storage()
            k = og_key(n.photo_key)
            page.image = st.url(k) if st.exists(k) else st.url(n.photo_key)
        page.crumbs.append((n.title, "/" + path.strip("/")))
    elif head == "local-news":
        from .models import LocalNews
        rows = db.scalars(select(LocalNews).where(LocalNews.status == "published").order_by(LocalNews.published_at.desc()).limit(30)).all()
        page.body = "<ul>" + "".join(f"<li>{_link(f'/local-news/{n.id}', n.title, lang)}</li>" for n in rows) + "</ul>"
    elif head == "sports" and rest == 1 and parts[1] == "scores":
        page.title = _pick(lang, "Update scores", "స్కోర్లు నవీకరించండి")
        page.noindex = True
    elif head == "sports" and rest == 1:
        from .models import Tournament
        t = db.scalar(select(Tournament).where(Tournament.slug == parts[1], Tournament.status == "published"))
        if not t:
            return _not_found(lang)
        page.title = _pick(lang, t.name, t.name_te or t.name) + _pick(lang, ": fixtures and scores", ": మ్యాచ్‌లు, స్కోర్లు")
        page.description = " · ".join(x for x in (t.place, t.organiser, t.notes) if x)[:200] or page.description
        page.body = "<ul>" + "".join(f"<li>{e(m.team_a)} vs {e(m.team_b)}" + (f" — {e(m.result)}" if m.result else "") + "</li>"
                                     for m in t.matches) + "</ul>"
        page.crumbs.append((_pick(lang, t.name, t.name_te), "/" + path.strip("/")))
    elif head == "ask" and rest == 1 and parts[1] == "new":
        page.title = _pick(lang, "Ask a question", "ప్రశ్న అడగండి")
        page.noindex = True
    elif head == "ask" and rest == 1:
        from .models import Question
        q = db.scalar(select(Question).where(Question.id == (int(parts[1]) if parts[1].isdigit() else -1), Question.status == "published"))
        if not q:
            return _not_found(lang)
        page.title = q.title
        page.description = (q.details or q.title)[:200]
        page.body = f"<p>{e(q.details or q.title)}</p>"
        page.crumbs.append((q.title[:60], "/" + path.strip("/")))
    elif head == "missing":
        page.noindex = True  # people's details: shared on WhatsApp, not kept in search engines
        if rest == 1 and parts[1] != "report":
            return _not_found(lang)
    elif head == "guides" and rest == 1:
        from .models import Guide
        g = db.scalar(select(Guide).where(Guide.slug == parts[1], Guide.status == "published"))
        if not g:
            return _not_found(lang)
        from .guides_content import HOWTO_CHECK
        page.title = (_pick(lang, g.title_en, g.title_te) if g.slug in HOWTO_CHECK
                      else _pick(lang, f"How to get: {g.title_en}", f"ఎలా పొందాలి: {g.title_te or g.title_en}"))
        page.description = _pick(lang, g.summary_en, g.summary_te)
        page.body = f"<p>{e(page.description)}</p>" + page_facts.guide(g, lang)
        page.crumbs.append((_pick(lang, g.title_en, g.title_te), "/" + path.strip("/")))
    elif head == "guides":
        from .models import Guide
        rows = db.scalars(select(Guide).where(Guide.status == "published").order_by(Guide.sort_order)).all()
        page.body = "<ul>" + "".join(f"<li>{_link('/guides/' + g.slug, _pick(lang, g.title_en, g.title_te), lang)}: "
                                     f"{e(_pick(lang, g.summary_en, g.summary_te))}</li>" for g in rows) + "</ul>"
    elif head == "banks" and rest == 1:
        from .models import BankBranch
        b = db.scalar(select(BankBranch).where(BankBranch.ifsc == parts[1].upper(), BankBranch.status == "published"))
        if not b:
            return _not_found(lang)
        # The bank's own name and address stay as the bank writes them.
        te = lang == "te"
        # The code is what people search for, so a long bank name is shortened to keep it in the title.
        page.title = f"{b.bank.replace('Co-operative', 'Co-op')}, {b.branch} IFSC{" కోడ్" if te else ""}: {b.ifsc}"
        page.description = (f"IFSC {b.ifsc}" + (f", MICR {b.micr}" if b.micr else "") + f". {b.bank}, {b.branch} " + ("శాఖ" if te else "branch")
                            + (f": {b.address}" if b.address else "") + (f". {'ఫోన్' if te else 'Phone'} {b.phone}" if b.phone else "") + ".")[:300]
        here = locations.here()
        page.jsonld.append({"@context": "https://schema.org", "@type": "BankOrCreditUnion", "name": f"{b.bank}, {b.branch}",
                            "url": url_for("/" + path.strip("/"), lang),
                            "identifier": {"@type": "PropertyValue", "propertyID": "IFSC", "value": b.ifsc},
                            "address": {"@type": "PostalAddress", **({"streetAddress": b.address} if b.address else {}),
                                        "addressRegion": here.state, "addressCountry": "IN"},
                            **({"telephone": b.phone} if b.phone else {})})
        page.body = f"<p>{e(page.description)}</p>" + page_facts.bank(b, db, lang)
        page.crumbs.append((f"{b.bank}, {b.branch}", "/" + path.strip("/")))
    elif head == "banks":
        from .models import BankBranch
        rows = db.scalars(select(BankBranch).where(BankBranch.status == "published").order_by(BankBranch.sort_order)).all()
        page.body = "<ul>" + "".join(f"<li>{_link('/banks/' + b.ifsc, f'{b.bank}, {b.branch}', lang)}: IFSC {e(b.ifsc)}</li>" for b in rows) + "</ul>"
    elif head == "property" and rest == 1:
        if parts[1] in ("post", "manage", "dealer"):
            page.noindex = True
        else:
            from .models import Property
            p = db.scalar(select(Property).where(Property.id == (int(parts[1]) if parts[1].isdigit() else -1), Property.status == "published",
                                                 Property.expires_on >= svc.local_today()))
            if not p:
                return _not_found(lang)
            from .routers.property import _inr
            page.title = f"{p.title} · ₹{_inr(p.price_rupees)}" + (" a month" if p.deal == "rent" else "")
            page.description = p.description[:200]
            page.body = f"<p>{e(p.description)}</p>"
            page.crumbs.append((p.title[:60], "/" + path.strip("/")))
    elif head == "invite" and rest == 1:
        if lang != "kn":
            here = locations.here()
            page.title = f"మీకు ఆహ్వానం: మన ఊరు {here.name_te}" if lang == "te" else f"You're invited to Mana Ooru {here.name_en}"
            page.description = (f"{here.name_te}: దగ్గరి దుకాణాలు, సేవలు, బస్సులు, ప్రకటనలు. ఉచితం, ఖాతా అక్కర్లేదు." if lang == "te"
                                else f"Shops, services, buses and notices in {here.name_en}. Free, no account needed.")
    elif head in ("board", "rentals") and rest == 1:
        if parts[1] not in (("post", "manage") if head == "board" else ("post",)):
            return _not_found(lang)
        page.noindex = True
    elif head == "learn":
        arts = db.scalars(select(Article).where(Article.status == "published").order_by(Article.published_at.desc())).all()
        page.body = "<ul>" + "".join(f"<li>{_link('/learn/' + a.slug, _pick(lang, a.title_en, a.title_te), lang)} — "
                                     f"{e(_pick(lang, a.summary_en, a.summary_te))}</li>" for a in arts) + "</ul>"
    if rest == 0 and head in ("shops", "education", "doctors", "services", "temples", "buses", "cinemas"):
        _area_lists(page, db, head, lang)
    timetable = head != "buses" or _bus_times(db)  # nothing may promise bus times while the town has none
    if rest == 0 and not timetable and "next buses" in page_text("buses")[0] and page.description == page_text("buses")[3 if lang == "te" else 2]:
        name = locations.here().name_te if lang == "te" else locations.here().name_en
        page.title, page.description = bus_page.words(bus_page.data(db), lang) or (
            (f"{name} నుండి బస్సులు", f"{name} నుండి బస్సు సమయాలు ఇంకా చేర్చలేదు. మీకు తెలిసిన సమయం చేర్చండి.") if lang == "te"
            else (f"Buses from {name}", f"Bus times from {name} are not added yet. Add one you know."))
    if rest == 0 and head == "trains" and lang != "kn":
        page.title, page.description = train_page.words(train_page.data(db), lang)
    if rest == 0 and (today := page_facts.description(head, db, lang)):
        page.description = today
    if not page.body:
        page.body = f"<p>{e(page.description)}</p>"
    if rest == 0:
        page.body += page_facts.section(head, db, lang)
    if rest == 0 and head in BY_AREA:
        page.body += _by_area(db, BY_AREA[head], lang)
    elif rest == 0 and head in ("shops", "metro", "about", "visit"):
        page.body += _top_areas(db, lang)
    if rest == 0 and head == "buses":
        page.body += bus_page.body(bus_page.data(db), lang)
    elif rest == 0 and head == "trains":
        page.body += train_page.body(db, lang)
    if not parts or (rest == 0 and head in ("about", "contact")):
        page.body += _independent(lang)
    if rest == 0 and head == "directory":
        page.body += _other_places(db, lang)
    if rest == 0 and head in GUIDE and locations.here().second_lang == "te" and not (head == "market-prices" and market):
        page.body += _lists(head, db, lang) + _guide(head if timetable else "buses-no-times", lang, db)
    elif rest == 0 and head == "emergency":  # phone numbers matter in every town, Kannada ones too
        page.body += _lists(head, db, lang)
    if head == "market-prices" and len(page.crumbs) > 1:
        page.crumbs[1] = ({"te": "మార్కెట్ ధరలు", "kn": "ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು"}.get(lang, "Market prices"), "/market-prices")
    if page.crumbs and len(page.crumbs) > 1:
        page.jsonld.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": n, "item": url_for(p, lang)} for i, (n, p) in enumerate(page.crumbs)]})
    return page


# schema.org type of an area category (anything else is a LocalBusiness).
AREA_TYPES = {"restaurants": "Restaurant", "bakeries": "Bakery", "cafes-juice": "CafeOrCoffeeShop", "kirana": "GroceryStore",
              "fruit-veg-flowers": "GroceryStore", "pharmacies": "Pharmacy", "hospitals": "MedicalClinic", "schools": "School",
              "colleges": "CollegeOrUniversity", "tuition-preschools": "Preschool", "salons": "BeautySalon",
              "gyms-yoga": "ExerciseGym", "auto-repair": "AutoRepair", "banks-atms": "BankOrCreditUnion",
              "home-hardware": "HardwareStore", "hotels-lodges": "LodgingBusiness", "pet-care": "PetStore",
              "stationery-gifts": "Store", "places-of-worship": "PlaceOfWorship", "parks": "Park",
              "malls-entertainment": "ShoppingCenter", "transport-stops": "BusStop",
              "petrol-bunks": "GasStation", "post-offices": "PostOffice", "police": "PoliceStation", "cinemas": "MovieTheater"}


def _bus_times(db: Session) -> bool:
    return bool(db.scalar(select(func.count()).select_from(BusDeparture).join(BusRoute).where(BusRoute.status == "published")))


def _area_lists(page: Page, db: Session, head: str, lang: str) -> None:
    """The town's area lists (Kodigehalli) on its Shops, Education and Doctors pages: the nearest places of each
    group as plain text, the same lists the app shows, plus a schema.org ItemList. Positions and names come from
    OpenStreetMap and Overture Maps (data/places), never from Google."""
    from .area_places import SEO_AREA, counted, local_name, section_groups, short_label

    if locations.here().slug not in SEO_AREA:
        _town_lists(page, db, head, lang)
        return
    groups = section_groups(db, head)
    if not groups:
        return
    kodigehalli = SEO_AREA.get(locations.here().slug) == "kodigehalli"
    near = "Kodigehalli, KR Puram" if kodigehalli else locations.here().name_en
    near_kn = "ಕೊಡಿಗೇಹಳ್ಳಿ, ಕೆ.ಆರ್. ಪುರಂ" if kodigehalli else near
    kn = lang == "kn"
    total = sum(n for _en, _kn, n, _rows in groups)
    if not kn:
        names = ", ".join(counted(n, short_label(en)) for en, _kn, n, _rows in groups[:3])
        more = " and more" if len(groups) > 3 else ""
        page.description = (f"{total:,} places near {near}, Bengaluru: {names}{more}. Nearest first, with walking "
                            "distance and directions. Free, in Kannada and English.")

    def dist(band: int) -> str:
        return "≈ " + (f"{band} m" if band < 1000 else f"{band / 1000:g} km")

    parts = [f"<p>{e(page.description if not kn else (kt[1] if (kt := kn_text('/' + head)) else page.description))}</p>",
             "<p>" + e(f"ದೂರವನ್ನು {near_kn} ಇಂದ ಅಳೆಯಲಾಗಿದೆ. ಮಾಹಿತಿ: OpenStreetMap ಮತ್ತು Overture Maps." if kn else
                       f"Distances are measured from {near}. Place data: OpenStreetMap contributors and Overture Maps.") + "</p>"]
    items = []
    for en, kn_head, count, rows in groups:
        heading = f"{kn_head} · {near_kn}" if kn else f"{en} near {near}"
        slug = re.sub(r"[^a-z0-9]+", "-", en.lower()).strip("-")
        lis = "".join(f"<li>{e(r.name)}" + (f" — {e((local_name(r.locality) if kn else None) or r.locality)}" if r.locality else "") + f" · {dist(r.band)}</li>" for r in rows)
        more = (f"<p>{e(f'ಹತ್ತಿರದ {len(rows)} (ಒಟ್ಟು {count})' if kn else f'The nearest {len(rows)} of {count}.')}</p>"
                if count > len(rows) else "")
        parts.append(f'<section id="{slug}"><h2>{e(heading)}</h2><ul>{lis}</ul>{more}</section>')
        for r in rows[:10]:
            thing = {"@type": AREA_TYPES.get(r.category, "LocalBusiness"), "name": r.name,
                     "address": {"@type": "PostalAddress", "addressLocality": r.locality or near,
                                 "addressRegion": "Karnataka", "addressCountry": "IN"}}
            if r.lat is not None and r.lon is not None and r.pos_source in ("osm", "overture", "pilot"):
                thing["geo"] = {"@type": "GeoCoordinates", "latitude": round(r.lat, 5), "longitude": round(r.lon, 5)}
            items.append(thing)
    page.body = "".join(parts) + page.body
    page.jsonld.append({"@context": "https://schema.org", "@type": "ItemList", "name": page.title,
                        "numberOfItems": len(items),
                        "itemListElement": [{"@type": "ListItem", "position": i + 1, "item": t} for i, t in enumerate(items)]})


# What a town's section page lists, in English and Telugu.
TOWN_LISTS = {
    "shops": ("shops, places to eat and places to stay", "దుకాణాలు, హోటళ్లు, లాడ్జీలు"),
    "doctors": ("hospitals, clinics and pharmacies", "ఆసుపత్రులు, క్లినిక్‌లు, మందుల షాపులు"),
    "education": ("schools, colleges and tuition centres", "బడులు, కాలేజీలు, ట్యూషన్ సెంటర్లు"),
    "services": ("banks, petrol bunks, post offices, police stations, salons and repair shops",
                 "బ్యాంకులు, పెట్రోల్ బంకులు, పోస్టాఫీసులు, పోలీస్ స్టేషన్లు, సెలూన్లు, రిపేర్ షాపులు"),
    "temples": ("temples, churches, mosques and dargahs", "గుడులు, చర్చిలు, మసీదులు, దర్గాలు"),
    "buses": ("bus stands, bus stops and railway stations", "బస్టాండ్లు, బస్ స్టాపులు, రైల్వే స్టేషన్లు"),
    "cinemas": ("cinemas", "సినిమా థియేటర్లు"),
}
KIND_TYPES = {"temple": "HinduTemple", "mosque": "Mosque", "church": "Church", "rail": "TrainStation", "stand": "BusStation"}


def _town_lists(page: Page, db: Session, head: str, lang: str) -> None:
    """A town's places from its open map list on one of its section pages: the same places the app shows, by kind, the
    nearest to the centre first."""
    from .area_places import KINDS, category_label, counted, local_name, town_groups, town_kinds

    by_kind = KINDS.get(head)
    groups = town_kinds(db, head) if by_kind else town_groups(db, head)
    if not groups:
        return
    here, te = locations.here(), lang == "te"
    name, total = here.name_te if te else here.name_en, sum(n for _c, n, _r in groups)
    kinds = [(by_kind[c][te] if by_kind else category_label(c, lang), n) for c, n, _r in groups]
    kept = page.description if head == "temples" and page.body else ""  # its own temples' darshan hours come first
    top = "; ".join(f"{label}: {n}" for label, n in kinds[:3]) if te else ", ".join(counted(n, label.split(",")[0]) for label, n in kinds[:3])
    page.description = (f"{name}: మ్యాప్‌లో ఉన్న {total} {TOWN_LISTS[head][1]} ({top}). దూరం, మ్యాప్ లింక్‌తో, ఉచితం." if te else
                        f"{total:,} {TOWN_LISTS[head][0]} on the map in {name}: {top}. "
                        "With distance and a map link, free.")
    if head == "doctors" and not db.scalar(select(func.count()).select_from(Doctor).where(Doctor.status == "published")):
        page.title = f"{name}: ఆసుపత్రులు, క్లినిక్‌లు, మందుల షాపులు" if te else f"Hospitals, clinics and pharmacies in {name}"
        page.description += (" డాక్టర్ల పేర్లు, సమయాలు ఇంకా చేర్చలేదు. అత్యవసరమైతే 108." if te else
                             " Doctors' names and timings are not added yet. In an emergency call 108.")
    elif head == "shops":
        page.title, page.description = shop_page.words([(c, n) for c, n, _r in groups], total, lang)
    elif head == "temples" and not kept:
        page.title = f"{name}: గుడులు, చర్చిలు, మసీదులు" if te else f"Temples, churches and mosques in {name}"
        page.description += " దర్శనం, ప్రార్థన సమయాలు ఇంకా చేర్చలేదు." if te else " Darshan and prayer times are not added yet."
    elif head == "cinemas":
        if page.body:  # theatres with a page of their own, and their shows
            kept = page.description
        else:
            page.title = f"{name}: సినిమా థియేటర్లు" if te else f"Cinemas in {name}"
            page.description = (f"{name}: మ్యాప్‌లో ఉన్న {total} సినిమా థియేటర్లు, దూరం, మ్యాప్ లింక్‌తో. షో సమయాలు ఇంకా చేర్చలేదు; కొన్ని మూతపడి ఉండవచ్చు." if te else
                                f"{total} cinema{'s' * (total != 1)} on the map in {name}, with distance and a map link. "
                                "Show times are not added yet, and some may have closed.")
    elif head == "buses":
        if _bus_times(db):
            kept = page_text("buses")[3 if te else 2]
        else:
            page.title = f"{name}: బస్టాండ్లు, రైల్వే స్టేషన్లు" if te else f"Bus stands and railway stations in {name}"
            page.description += " బస్సు సమయాలు ఇంకా చేర్చలేదు." if te else " Bus times are not added yet."
            if own := bus_page.words(bus_page.data(db), lang):
                page.title, page.description = own
    parts = [f"<p>{e(page.description)}</p>", "<p>" + e(
        f"దూరం {name} మధ్య నుంచి. సమాచారం: OpenStreetMap, Overture Maps. మన ఊరు ఇంకా ఈ స్థలాలను చూడలేదు." if te else
        f"Distances are from the centre of {name}. Place data: OpenStreetMap contributors and Overture Maps. "
        "Not visited by Mana Ooru yet.") + "</p>"]
    items = []
    for (cat, count, rows), (label, _n) in zip(groups, kinds, strict=True):
        lis = "".join(f"<li>{e(r.name)}" + (f" — {e((local_name(r.locality) if te else None) or r.locality)}" if r.locality else "")
                      + " · ≈ " + (f"{r.band} m" if r.band < 1000 else f"{r.band / 1000:g} km") + "</li>" for r in rows)
        parts.append(f'<section id="{cat}"><h2>{e(f"{name}: {label}" if te else f"{label} in {name}")}</h2><ul>{lis}</ul>'
                     + (f"<p>{e(f'దగ్గరి {len(rows)} (మొత్తం {count})' if te else f'The nearest {len(rows)} of {count}.')}</p>" if count > len(rows) else "")
                     + "</section>")
        for r in rows[:10]:
            thing = {"@type": KIND_TYPES.get(cat, "PlaceOfWorship" if head == "temples" else "BusStop") if by_kind else AREA_TYPES.get(cat, "LocalBusiness"),
                     "name": r.name,
                     "address": {"@type": "PostalAddress", "addressLocality": r.locality or here.name_en,
                                 "addressRegion": here.state, "addressCountry": "IN"}}
            if r.lat is not None and r.lon is not None and r.pos_source in ("osm", "overture"):
                thing["geo"] = {"@type": "GeoCoordinates", "latitude": round(r.lat, 5), "longitude": round(r.lon, 5)}
            items.append(thing)
    if head == "shops":
        parts.append(shop_page.links(shop_page.towns(db, total), lang) if total <= shop_page.FEW else "")
    page.description = kept or page.description
    page.body += "".join(parts)  # the places with a page of their own come first
    page.jsonld.append({"@context": "https://schema.org", "@type": "ItemList", "name": page.title,
                        "numberOfItems": len(items),
                        "itemListElement": [{"@type": "ListItem", "position": i + 1, "item": t} for i, t in enumerate(items)]})


# The lists whose description starts with how many there are (tried on these two first; the others keep theirs).
COUNTED_LISTS = ("hospitals", "pharmacies")
# The groups of hospitals (area_answers.CARE) in English, Kannada and Telugu; the same words as frontend near/AreaList.tsx.
CARE_TEXT = {"hospital": ("Hospitals", "ಆಸ್ಪತ್ರೆಗಳು", "ఆసుపత్రులు"), "clinic": ("Clinics and others", "ಕ್ಲಿನಿಕ್ ಮತ್ತು ಇತರೆ", "క్లినిక్‌లు, ఇతరాలు"),
             "dental": ("Dentists", "ದಂತ ಚಿಕಿತ್ಸೆ", "దంత వైద్యం"), "lab": ("Labs and scans", "ಲ್ಯಾಬ್ ಮತ್ತು ಸ್ಕ್ಯಾನ್", "ల్యాబ్, స్కాన్"),
             "doctor": ("Doctors", "ವೈದ್ಯರು", "డాక్టర్లు"), "animal": ("Animal hospitals", "ಪಶು ಆಸ್ಪತ್ರೆ", "పశువుల ఆసుపత్రులు")}


def _near(page: Page, db: Session, rest: list[str], lang: str) -> bool:
    """An area page of the city list (B3): "Pharmacies near Hoodi". The nearest real places as text, with links to
    the area's other categories and to nearby areas; a schema.org ItemList. Only pages area_places.near_pages allows.
    In English, or in the city's own language (Kannada for Bengaluru, Telugu for Hyderabad)."""
    from .area_places import NEAR_RADIUS_M, category_label, counted, near_category, near_detail, near_neighbours, near_page, short_label

    if not rest:
        return _near_index(page, db, lang)
    area = near_page(db, rest[0])
    cat = rest[1] if len(rest) == 2 else None
    if area is None or (cat and cat not in area["counts"]):
        return False
    local = near_lang(lang)
    t = NEAR_TEXT.get(local or "", {})
    here = locations.here()
    city = here.name_en
    name = area["name_local"] if local else area["name"]
    km = NEAR_RADIUS_M // 1000
    base = f"/near/{area['slug']}"
    langs = locations.pages_in(here)

    def label(c: str) -> str:
        return category_label(c, local or "en")

    def dist(m: int) -> str:
        return "≈ " + area_answers.dist(m, local or "en")

    def li(p: dict) -> str:
        where = (p.get("area_local") if local else None) or p["area"]
        return f"<li>{e(p['name'])}" + (f" — {e(where)}" if where else "") + f" · {dist(p['dist'])}</li>"

    credit = "<p>" + e(t["credit"] if local else
                       "Place data: OpenStreetMap contributors and Overture Maps. Not yet visited by Mana Ooru; check before you go.") + "</p>"
    page.crumbs = [(town_name(lang), "/"), (t["all_areas"] if local else "All areas", "/near"), (name, base)]
    if cat is None:
        detail = near_detail(db, area)
        exact = detail["summary"]["counts"]  # the page's figures: exact, not the grid's
        cats = [c for c in sorted(area["counts"], key=lambda c: -exact.get(c, 0)) if exact.get(c)]
        if not local:
            top = ", ".join(counted(exact.get(c, 0), short_label(label(c))) for c in cats[:3])
            page.title = f"Shops, schools and hospitals near {name}, {city}"
            page.description = (f"Within {km} km of {name}, {city}: {top} and more. Nearest first, with distance "
                                f"and map. Free, in {langs}.")
        else:
            page.title, page.description = near_kn(rest, local) or (page.title, page.description)
        page.description = area_answers.sentence(name, detail["answers"], local or "en") or page.description  # names say more than counts
        # Give each neighbourhood a stable, bilingual identity in the initial HTML.
        district = f"{name} ({area['name']})" if local and name != area["name"] else name
        page.jsonld.append({
            "@context": "https://schema.org", "@type": "Place", "@id": url_for(base, "en") + "#area",
            "name": name, "alternateName": area["name"] if local else area.get("name_local") or name,
            "geo": {"@type": "GeoCoordinates", "latitude": area["lat"], "longitude": area["lon"]},
            "containedInPlace": {"@type": "City", "name": city},
        })
        overview = " · ".join(f"{label(c)} ({exact[c]})" for c in cats[:4])
        sections = [f"<p><strong>{e(district)} · {e(town_name(lang))}</strong> — {e(overview)}</p>",
                    area_answers.block(name, detail["answers"], area_answers.travel(area["lat"], area["lon"]), local or "en",
                                       lambda c, words: _link(base + "/" + c, words, lang),
                                       lambda s, words: _link("/metro/" + s, words, lang))]
        for c in cats:
            places = detail["first"][c]
            more = t["see_all"].format(n=exact.get(c, 0)) if local else f"See all {exact.get(c, 0)}"
            sections.append(f"<section><h2>{e(label(c))}</h2><ul>{''.join(li(p) for p in places)}</ul>"
                            f"<p>{_link(base + '/' + c, more, lang)}</p></section>")
        body = "".join(sections)
    else:
        found = near_category(db, area, cat)
        places = found["list"]
        if not local:
            page.title = f"{label(cat)} near {name}, {city}"
            page.description = area_answers.listing(f"{label(cat)} near {name}, nearest first", places, " and more.")[0]
        else:
            page.title, page.description = near_kn(rest, local) or (page.title, page.description)
            named, n = area_answers.listing(t["cat_names"].format(area=name, what=label(cat)), places, t["more"], local, room=135)
            page.description = named if n else page.description
        if cat in COUNTED_LISTS and (says := area_answers.counted(label(cat), name, km, found["total"], found["sure"], local or "en")):
            page.description = says
        if not places:  # a page search engines have stays when its last place goes, and says so
            page.description = (t["cat_none"].format(area=name, km=km, what=label(cat)) if local else
                                f"Our list has no {label(cat).lower()} within {km} km of {name}, {city} now. See the nearby areas.")
        page.crumbs.append((label(cat), base + "/" + cat))
        others = [c for c in area["counts"] if c != cat]
        if found["grouped"]:  # hospitals, then clinics, dentists …, each nearest first
            body = "".join(f"<h2>{e(CARE_TEXT[k['kind']][area_answers._n(local or 'en')])} ({k['count']})</h2><ul>"
                           + "".join(li(p) for p in places + [r for r in found["rows"] if r not in places] if p["kind"] == k["kind"]) + "</ul>"
                           for k in found["kinds"])
        else:
            body = f"<ul>{''.join(li(p) for p in places)}</ul>"
        body = (body + f"<h2>{e(t['also'].format(area=name) if local else 'Also near ' + name)}</h2><ul>"
                + "".join(f"<li>{_link(base + '/' + c, label(c), lang)}</li>" for c in others) + "</ul>")
        items = [{"@type": AREA_TYPES.get(cat, "LocalBusiness"), "name": p["name"],
                  "address": {"@type": "PostalAddress", "addressLocality": p["area"] or area["name"], "addressRegion": here.state,
                              "addressCountry": "IN"},
                  **({"geo": {"@type": "GeoCoordinates", "latitude": round(p["lat"], 5), "longitude": round(p["lon"], 5)}}
                     if p["pos"] in ("osm", "overture", "pilot") else {})} for p in places[:10]]
        if items:
            page.jsonld.append({"@context": "https://schema.org", "@type": "ItemList", "name": page.title, "numberOfItems": len(items),
                                "itemListElement": [{"@type": "ListItem", "position": i + 1, "item": t} for i, t in enumerate(items)]})
    near = near_neighbours(db, area, 8, cat)
    if near:
        body += (f"<h2>{e(t['nearby'] if local else 'Nearby areas')}</h2><ul>"
                 + "".join("<li>" + _link("/near/" + p["slug"] + ("/" + cat if cat else ""), p["name_local"] if local else p["name"], lang) + "</li>"
                           for p in near)
                 + "</ul>")
    body += "<p>" + _link("/near", t["all_of_city"].format(city_in=_city_in()) if local else f"All areas of {city}, A to Z", lang) + "</p>"
    page.body = f"<p>{e(page.description)}</p>" + credit + body
    return True


# Well-known areas named in the "All areas" description, per city (only those with a page are named).
KNOWN_AREAS = {"bengaluru": ("Whitefield", "Koramangala", "Hoodi", "Jayanagar", "Indiranagar", "Hebbal"),
               "hyderabad": ("Madhapur", "Gachibowli", "Kukatpally", "Banjara Hills", "Ameerpet", "Secunderabad"),
               "vijayawada": ("Patamata", "Krishna Lanka", "Kanuru", "Gollapudi", "Labbipet", "Gunadala"),
               "visakhapatnam": ("MVP Colony", "Gajuwaka", "Maddilapalem", "Rushikonda", "Pendurthi", "Marripalem"),
               "gurugram": ("Cyber City", "DLF Phase 1", "Sector 14", "Sector 56", "Palam Vihar", "Manesar")}


def _near_index(page: Page, db: Session, lang: str) -> bool:
    """All areas of the city list with a page, A to Z (B3): one link each, so people and search engines find them."""
    from .area_places import near_index

    groups = near_index(db)
    if not groups:
        return False
    local = near_lang(lang)
    here = locations.here()
    count = sum(len(g) for _, g in groups)
    if local:
        page.title, page.description = near_kn([], local) or (page.title, page.description)
    else:
        page.title = f"All areas of {here.name_en}: shops, schools and hospitals near you"
        have = {a["name"] for _, g in groups for a in g}
        known = [n for n in KNOWN_AREAS.get(here.slug, ()) if n in have][:4]
        langs = locations.pages_in(here)
        page.description = (f"{count} {here.name_en} neighbourhoods from A to Z" + (f", including {', '.join(known)}" if known else "")
                            + ": pharmacies, hospitals, schools and groceries near each, nearest first. "
                            f"Free, in {langs}.")
    page.crumbs = [(town_name(lang), "/"), (NEAR_TEXT[local]["all_areas"] if local else "All areas", "/near")]
    body = "".join(f"<section><h2>{e(letter)}</h2><ul>"
                   + "".join("<li>" + _link("/near/" + a["slug"], (a["name_local"] or a["name"]) if local else a["name"], lang)
                             + (e(f" ({a['name'] if local else a['name_local']})") if a["name_local"] else "") + "</li>" for a in areas)
                   + "</ul></section>" for letter, areas in groups)
    page.body = f"<p>{e(page.description)}</p>" + body
    return True


def _events(page: Page, db: Session, lang: str) -> None:
    """Upcoming one-off events as text and schema.org Event (weekly events like the market day are skipped)."""
    from .models import Event

    now = svc.local_now()
    rows = db.scalars(select(Event).where(Event.status == "published", Event.weekly_weekday.is_(None), Event.starts_at >= now)
                      .order_by(Event.starts_at).limit(20)).all()
    items = []
    for ev in rows:
        name = _pick(lang, ev.title_en, ev.title_te)
        when = ev.starts_at.astimezone(svc.local_now().tzinfo).strftime("%-d %b %Y, %-I:%M %p")
        items.append(f"<li><strong>{e(name)}</strong> — {e(when)}" + (f", {e(ev.venue)}" if ev.venue else "") + "</li>")
        ld = {"@context": "https://schema.org", "@type": "Event", "name": name, "inLanguage": lang, "startDate": ev.starts_at.isoformat(),
              "eventStatus": "https://schema.org/EventScheduled",
              "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
              "location": {"@type": "Place", "name": ev.venue or locations.here().name_en,
                           "address": {"@type": "PostalAddress", "addressLocality": locations.here().name_en,
                                       "addressRegion": locations.here().state, "addressCountry": "IN"}},
              "url": url_for("/events", lang)}
        if ev.title_te:
            ld["alternateName"] = ev.title_en if name == ev.title_te else ev.title_te
        if ev.ends_at:
            ld["endDate"] = ev.ends_at.isoformat()
        page.jsonld.append(ld)
    if items:
        page.body = "<ul>" + "".join(items) + "</ul>"


def _not_found(lang: str) -> Page:
    return Page(title="Page not found" if lang != "te" else "పేజీ దొరకలేదు",
                description="This page doesn't exist on Mana Ooru.", found=False, noindex=True,
                body=f'<p><a href="{e(locations.path("/"))}">{e(locations.here().name_en)} home</a></p>')


# Same words as the footer note (frontend IndependentNote), put in the text search engines read first,
# because another app and site use "Mana Ooru" as their name.
INDEPENDENT = {
    "en": 'mana-ooru.com is an independent site. It is not connected to any other app or site named "Mana Ooru" '
          '(such as manaooru.co.in), and it is not a government site.',
    "te": 'mana-ooru.com ఒక స్వతంత్ర సైట్. "మన ఊరు" పేరుతో ఉన్న ఇతర యాప్‌లు లేదా సైట్‌లతో (ఉదా. manaooru.co.in) '
          'దీనికి సంబంధం లేదు, ఇది ప్రభుత్వ సైట్ కాదు.',
    "kn": 'mana-ooru.com ಒಂದು ಸ್ವತಂತ್ರ ಸೈಟ್. "ನಮ್ಮ ಊರು" ಹೆಸರಿನ ಬೇರೆ ಯಾವುದೇ ಆ್ಯಪ್ ಅಥವಾ ಸೈಟ್‌ಗೆ (ಉದಾ. manaooru.co.in) '
          'ಇದಕ್ಕೆ ಸಂಬಂಧವಿಲ್ಲ, ಮತ್ತು ಇದು ಸರ್ಕಾರಿ ಸೈಟ್ ಅಲ್ಲ.',
}


def _independent(lang: str) -> str:
    # data-nosnippet: Google used to quote this note under every result instead of what the page is about.
    return f"<div data-nosnippet><p>{e(INDEPENDENT.get(lang, INDEPENDENT['en']))}</p></div>"


SECTIONS_KEEP_S = 600  # which sections have something in them changes rarely, and every home page view needs it
_sections_kept: dict[str, tuple[float, list[str]]] = {}


def _sections(db: Session) -> list[str]:
    from .routers.pages import section_paths

    town = locations.here().slug
    hit = _sections_kept.get(town)
    if hit is None or time.monotonic() - hit[0] >= SECTIONS_KEEP_S:
        _sections_kept[town] = hit = (time.monotonic(), section_paths(db))
    return hit[1]


def _all_sections(db: Session, lang: str) -> str:
    """A link from the home page to every section that has something in it. Without these, search engines met most
    sections (and the scheme, guide and bank pages under them) only in the sitemap, with no page leading there."""
    in_nav = {p for p, _, _ in NAV}
    items = "".join(f"<li>{_link('/' + p, _section_name(p, lang), lang)}</li>" for p in _sections(db)
                    if p not in in_nav and (lang != "kn" or kn_text(p)))  # pages without Kannada text are on the English home page
    title = {"te": "ఇంకా ఉన్నవి", "kn": "ಇನ್ನಷ್ಟು"}.get(lang, f"More in {locations.here().name_en}")
    return f"<h2>{e(title)}</h2><ul>{items}</ul>" if items else ""


def _section_name(path: str, lang: str) -> str:
    if path.startswith("news/"):
        return news_page.name(path.removeprefix("news/"), lang)
    kn = kn_text(path) if lang == "kn" else None
    title = kn[0] if kn else page_text(path)[1 if lang == "te" else 0]
    return title.split(" · ")[0].split(":")[0]


def _top_areas(db: Session, lang: str) -> str:
    """A city's best-known areas, and the way to all of them ("/near")."""
    from .area_places import near_top

    areas = near_top(db)
    if not areas:
        return ""
    local = near_lang(lang)
    items = "".join(f"<li>{_link('/near/' + a['slug'], (a['name_local'] or a['name']) if local else a['name'], lang)}</li>" for a in areas)
    here = locations.here()
    title = {"te": f"{here.name_te}: ప్రాంతాలు", "kn": f"{here.name_te}: ಪ್ರದೇಶಗಳು"}.get(local or "", f"Areas of {here.name_en}")
    return f"<h2>{e(title)}</h2><ul>{items}<li>{_link('/near', NEAR_TEXT[local]['all_areas'] if local else 'All areas, A to Z', lang)}</li></ul>"


BY_AREA = {"doctors": "hospitals", "education": "schools", "banks": "banks-atms"}  # a list page -> its kind on the area pages
BY_AREA_TITLE = {"hospitals": ("Hospitals by area", "ప్రాంతాల వారీగా ఆసుపత్రులు", "ಪ್ರದೇಶವಾರು ಆಸ್ಪತ್ರೆಗಳು"),
                 "schools": ("Schools by area", "ప్రాంతాల వారీగా బడులు", "ಪ್ರದೇಶವಾರು ಶಾಲೆಗಳು"),
                 "banks-atms": ("Banks and ATMs by area", "ప్రాంతాల వారీగా బ్యాంకులు, ఏటీఎంలు", "ಪ್ರದೇಶವಾರು ಬ್ಯಾಂಕ್ ಮತ್ತು ಎಟಿಎಂಗಳು")}


def _by_area(db: Session, category: str, lang: str) -> str:
    """The same kind of place in the city's best-known areas ("Hospitals by area")."""
    from .area_places import near_top

    areas = near_top(db, 24, category)
    if not areas:
        return ""
    local = near_lang(lang)
    title = BY_AREA_TITLE[category][{"te": 1, "kn": 2}.get(local or "", 0)]
    items = "".join(f"<li>{_link('/near/' + a['slug'] + '/' + category, (a['name_local'] or a['name']) if local else a['name'], lang)}</li>" for a in areas)
    return f"<h2>{e(title)}</h2><ul>{items}<li>{_link('/near', NEAR_TEXT[local]['all_areas'] if local else 'All areas, A to Z', lang)}</li></ul>"


def _around(db: Session, place: Place, lang: str) -> str:
    """The area pages closest to a place."""
    from .area_places import near_point

    if place.is_fictional or place.latitude is None or place.longitude is None:
        return ""
    areas = near_point(db, place.latitude, place.longitude)
    if not areas:
        return ""
    local = near_lang(lang)
    temple = place.category.slug == "temples"
    title = {"te": "ఈ ఆలయం చుట్టుపక్కల" if temple else "ఈ చోటు చుట్టుపక్కల", "kn": "ಈ ದೇವಸ್ಥಾನದ ಸುತ್ತಮುತ್ತ" if temple else "ಈ ಸ್ಥಳದ ಸುತ್ತಮುತ್ತ"}.get(
        local or "", "Around this temple" if temple else "Around this place")
    items = "".join(f"<li>{_link('/near/' + a['slug'], (a['name_local'] or a['name']) if local else a['name'], lang)} · ≈ {area_answers.dist(a['dist'], local or 'en')}</li>"
                    for a in areas)
    return f"<h2>{e(title)}</h2><ul>{items}</ul>"


def _glance(db: Session, lang: str, *, full: bool = False) -> str:
    from .routers.directory import facts

    return town_facts.body(facts(db), town_facts.lists(db), lang, full=full) if town_facts.here() else ""


def _home(page: Page, db: Session, lang: str) -> None:
    h = locations.here()
    # The site's name for search results. "Mana Ooru" ("our town") is a common phrase that another app
    # (manaooru.co.in) uses as its whole name, so this site never claims plain "Mana Ooru". Search engines
    # show one name for the whole domain (taken from the home page), and the domain serves every town, so
    # that name is the web address itself; each town's own name is given as another name.
    local = {"kn": "ನಮ್ಮ ಊರು", "te": "మన ఊరు"}.get(h.second_lang, "Mana Ooru")
    root = h.slug == locations.DEFAULT_SLUG
    page.jsonld.append({
        "@context": "https://schema.org", "@type": "WebSite",
        "name": "mana-ooru.com" if root else f"Mana Ooru {h.name_en}",
        "alternateName": [f"Mana Ooru {h.name_en}", f"{local} {h.name_te}", "Mana-Ooru.com", h.name_en, h.name_te]
        if root else [f"{local} {h.name_te}", h.name_en, h.name_te],
        "url": url_for("/", "en"), "inLanguage": ["en", h.second_lang] if h.second_lang in locations.PAGES_IN else ["en"],
        "description": INDEPENDENT["en"],
        "disambiguatingDescription": f"An independent town guide for {h.name_en}, {h.state}, at mana-ooru.com; "
                                     "not the app or site of any other \"Mana Ooru\".",
        "potentialAction": {"@type": "SearchAction", "target": f"{site()}{locations.prefix()}/search?q={{query}}",
                            "query-input": "required name=query"},
    })
    page.jsonld.append({
        "@context": "https://schema.org", "@type": "City", "name": h.name_en, "alternateName": h.name_te,
        "geo": {"@type": "GeoCoordinates", "latitude": h.latitude, "longitude": h.longitude},
        "containedInPlace": {"@type": "AdministrativeArea", "name": f"{h.district} district, {h.state}, India"},
        "url": url_for("/about", "en"), **({"sameAs": t["same_as"]} if (t := town_facts.here()) else {}),
    })
    bits = []
    p = latest_price(db)
    if p:
        bits.append(f"<p><strong>{e(_price_sentence(p, lang))}</strong> {_link('/market-prices', 'Market prices' if lang != 'te' else 'మార్కెట్ ధరలు', lang)}</p>")
    intro = ("Pattikonda is a market town in Kurnool district, Andhra Pradesh, best known for its tomato market. "
             "This site brings together shops, temples, market prices, buses, doctors, notices and the stories of the area, "
             "in English and Telugu.") if lang != "te" else (
             "పత్తికొండ కర్నూలు జిల్లాలోని మార్కెట్ పట్టణం, టమాటా మార్కెట్‌కు ప్రసిద్ధి. దుకాణాలు, దేవాలయాలు, మార్కెట్ ధరలు, "
             "బస్సులు, వైద్యులు, ప్రకటనలు, మన ప్రాంత కథలు — తెలుగు, ఇంగ్లీషులో ఒకే చోట.")
    if h.slug != locations.DEFAULT_SLUG:
        intro = (f"{h.name_en}, {h.district} district, {h.state}: shops, temples, market prices, buses, doctors and notices, "
                 f"in {' and '.join(reversed(locations.pages_in(h).split(' and ')))}.") if lang != "te" else (
                 f"{h.name_te}: దుకాణాలు, దేవాలయాలు, మార్కెట్ ధరలు, బస్సులు, వైద్యులు, ప్రకటనలు — తెలుగు, ఇంగ్లీషులో ఒకే చోట.")
    if glance := _glance(db, lang):
        bits.append(glance + f"<p>{_link('/about', _section_name("about", lang), lang)}</p>")
    else:
        bits.append(f"<p>{e(intro)}</p>")
    visit = _places(db, group="visit", limit=20)
    if visit:
        bits.append(f"<h2>{e(f'Places to visit near {h.name_en}' if lang != 'te' else f'{h.name_te} దగ్గర దర్శనీయ స్థలాలు')}</h2>"
                    + _place_list(visit, lang))
    bits.append(_all_sections(db, lang) + _top_areas(db, lang))
    others = [t for t in locations.published() if t.slug != h.slug]
    if others:  # one step from any town's home page to every other open town, for people and search engines
        links = "".join(f'<li><a href="{e(("/" if t.slug == locations.DEFAULT_SLUG else f"/{t.slug}/") + ("?lang=te" if lang == "te" and t.second_lang == "te" else ""))}">{e(t.name_te if lang == "te" and t.second_lang == "te" else t.name_en)}</a></li>'
                        for t in others)
        bits.append(f"<h2>{'ఇతర ఊళ్లు' if lang == 'te' else 'Other towns and cities'}</h2><ul>{links}</ul>")
    page.body = "".join(bits)


def _place(page: Page, db: Session, slug: str, lang: str) -> bool:
    from .routers.pages import place_jsonld, place_image

    place = db.scalar(svc.public_places_query().where(Place.slug == slug))
    if not place:
        return False
    path = svc.place_path(place)
    page.canonical_path = path
    town = locations.here().name_en
    name = _pick(lang, place.name_en, place.name_te)
    other = place.name_te if lang != "te" else place.name_en
    page.title = f"{name}" + (f" · {other}" if other and other != name else "")
    if place.category.group_key != "visit" and town.lower() not in place.name_en.lower():
        page.title += f", {town}" if lang != "te" else f", {locations.here().name_te}"
    bits = [place.category.name_en if lang != "te" else (place.category.name_te or place.category.name_en)]
    sample = sample_shop.telugu(place) if lang == "te" else None
    if sample:
        bits += [sample["landmark"], sample["summary"]]
    elif place.landmark:
        bits.append(f"Near {place.landmark}")
    if place.summary and not sample:
        bits.append(place.summary)
    if place.is_fictional:
        bits.insert(0, "నమూనా (కల్పితం)" if sample else "Demo (fictional)")
        page.noindex = True
    page.description = " · ".join(bits)
    page.image = place_image(place)
    station = police.is_station(place) and not place.is_fictional
    found = police.number(db, place) if station and not place.phone else None
    phone = found.number if found else place.phone
    if station:
        page.title = police.title(place, phone, lang)
        page.description = police.description(place, phone, bool(found and found.checked_on), lang)
    visit = place.category.group_key == "visit" and not place.is_fictional
    if visit:
        page.title = visit_page.title(place, lang) or page.title
        page.description = visit_page.description(place, lang) or page.description
    ld = place_jsonld(place, url_for(path, lang), svc_abs(page.image) if page.image else None, lang)
    if ld and station:
        ld["@type"] = "PoliceStation"
        if phone:
            ld["telephone"] = phone
    if ld:
        page.jsonld.insert(0, ld)
    section = path.split("/")[1]
    if section == "places":  # offices and services have no list of their own: the town's directory lists them
        parent = ("పోలీస్ స్టేషన్లు" if lang == "te" else "Police stations") if station else ("డైరెక్టరీ" if lang == "te" else "Directory")
        page.crumbs = [(town_name(lang), "/"), (parent, "/directory"), (name, path)]
    else:
        page.crumbs = [(town_name(lang), "/"),
                       ((page_text(section)[1 if lang == "te" else 0].split(":")[0] if section in PAGES else "") or section, "/" + section),
                       (name, path)]
    body = [f"<p>{e(page.description)}</p>"]
    body.append(_paras(sample["description"] if sample else place.description))
    if station:
        page.body = "".join(body) + police.body(db, place, phone, lang) + _around(db, place, lang)
        return True
    facts = []
    if place.address or place.landmark:
        facts.append(("Address" if lang != "te" else "చిరునామా", sample["address"] if sample else place.address or place.landmark))
    if place.phone:
        facts.append(("Phone" if lang != "te" else "ఫోన్", place.phone))
    if at := visit_page.hours_text(place.opening_hours, lang):
        facts.append(("Open" if lang != "te" else "సమయం", at[0].upper() + at[1:]))
    if facts:
        body.append("<dl>" + "".join(f"<dt>{e(k)}</dt><dd>{e(str(v))}</dd>" for k, v in facts) + "</dl>")
    body.append(distances.links(distances.touching([place.slug], locations.here().slug), lang))
    if visit:
        body.append(visit_page.more(db, place, lang))
    body.append(_around(db, place, lang))
    page.body = "".join(body)
    return True


def _station(page: Page, db: Session, slug: str, lang: str) -> bool:
    """A metro station's page: what is within a short walk, and the stations before and after (metro_stations.py)."""
    s = metro_stations.get(slug)
    if s is None:
        return False
    lang = "kn" if lang == "kn" else "en"
    n, h = "name_local" if lang == "kn" else "name", locations.here()
    page.title, page.description = metro_stations.text(slug, lang)
    text, named = metro_stations.body(db, s, lang, lambda p, words: _link(p, words, lang))
    page.description = named or page.description
    page.noindex = page.noindex or bool(s.get("few"))
    page.body = f"<p>{e(page.description)}</p>{text}"
    page.crumbs = [(town_name(lang), "/"), (metro_stations.TEXT[lang]["all"], "/metro"), (s[n], f"/metro/{slug}")]
    page.jsonld.append({"@context": "https://schema.org", "@type": "SubwayStation", "name": metro_stations.TEXT[lang]["station"].format(name=s[n]),
                        "url": url_for(f"/metro/{slug}", lang), "geo": {"@type": "GeoCoordinates", "latitude": s["lat"], "longitude": s["lon"]},
                        "address": {"@type": "PostalAddress", "addressLocality": h.name_en, "addressRegion": h.state, "addressCountry": "IN"}})
    return True


def _distance(page: Page, db: Session, name: str, lang: str) -> bool:
    """A town's road distances, or one of them ("Gooty to Kasapuram distance: about 34 km by road")."""
    if not name:
        found = distances.of_town(locations.here().slug)
        page.noindex = page.noindex or not found  # a town with none of its own still opens the page, with all of them
        page.description = distances.summary(lang) or page.description
        page.body = f"<p>{html.escape(page.description)}</p>" + distances.links(found or distances.pairs(), lang, 40)
        return True
    pair = distances.get(name)
    if pair is None:
        return False
    page.title, page.description = distances.title(pair, lang), distances.description(pair, lang)
    page.crumbs.append((page.title.split(":")[0], f"/distance/{name}"))
    page.body = distances.body(pair, lang, {p.slug for p in _places(db, group="visit")})
    return True


def _own_words(lang: str, en: str | None, te: str | None) -> str | None:
    return te if lang == "te" else en


def _trip(page: Page, db: Session, slug: str, lang: str) -> bool:
    from .models import TripPlan

    tp = db.scalar(select(TripPlan).where(TripPlan.slug == slug, TripPlan.status == "published"))
    if not tp:
        return False
    page.title = tp.title_en + (f" · {tp.title_te}" if tp.title_te else "") if lang != "te" else (tp.title_te or tp.title_en)
    page.description = _pick(lang, tp.summary_en, getattr(tp, "summary_te", None))
    page.crumbs.append((page.title, f"/visit/trips/{slug}"))  # its short name; the title below also says from where and how far
    # The stops in order, as text and as schema.org TouristTrip, so search engines can show the itinerary.
    from . import services as svc

    trip = svc.trip_out(db, tp)
    if not trip.stops:
        return True
    page.title = _own_words(lang, trip.page_title_en, trip.page_title_te) or page.title
    if road := _own_words(lang, trip.road_en, trip.road_te):
        page.description = f"{road} {page.description or ''}".strip()
    e = html.escape
    base = get_settings().site_url.rstrip("/")
    names = [(_pick(lang, leg.place.name_en, leg.place.name_te), leg.place.slug) for leg in trip.stops]
    days = f"{tp.days} day" + ("s" if tp.days > 1 else "") if lang != "te" else f"{tp.days} రోజు" + ("లు" if tp.days > 1 else "")
    page.body = f"<p>{e(page.description or '')}</p><p>{e(days)}</p>" + (city_days.body(trip) or page_facts.trip(tp, trip, lang))
    page.body += page_facts.trip_elsewhere(trip_roads.elsewhere(db, slug), lang)
    if near := distances.touching([leg.place.slug for leg in trip.stops], locations.here().slug):
        page.body += distances.links(near, lang)
        ld_text = page.description
        if not (road and trip_roads.route_first(slug)):
            page.description = " ".join([ld_text, *(distances.title(p, lang) + ("" if lang == "te" else ".") for p in near[:2])])
    page.jsonld.insert(0, {
        "@context": "https://schema.org", "@type": "TouristTrip", "name": _pick(lang, tp.title_en, tp.title_te), "description": page.description,
       
        "itinerary": {"@type": "ItemList", "numberOfItems": len(names), "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "item": {
                "@type": "TouristAttraction", "name": _pick(lang, leg.place.name_en, leg.place.name_te), "url": base + locations.path(f"/visit/{leg.place.slug}"),
                **({"geo": {"@type": "GeoCoordinates", "latitude": leg.place.latitude, "longitude": leg.place.longitude}}
                   if getattr(leg.place, "latitude", None) is not None else {})}}
            for i, leg in enumerate(trip.stops)]},
    })
    return True


def _article(page: Page, db: Session, slug: str, lang: str) -> bool:
    a = db.scalar(select(Article).where(Article.slug == slug, Article.status == "published"))
    if not a:
        return False
    page.title = _pick(lang, a.title_en, a.title_te)
    page.description = _pick(lang, a.summary_en, a.summary_te)
    ld = {"@context": "https://schema.org", "@type": "Article", "headline": page.title, "description": page.description,
          "inLanguage": "te" if lang == "te" and a.body_te else "en",
          "datePublished": a.published_at.isoformat() if a.published_at else None,
          "dateModified": a.updated_at.isoformat() if a.updated_at else None,
          "publisher": {"@type": "Organization", "name": f"{locations.here().name_en} · Mana Ooru"}}
    page.jsonld.insert(0, {k: v for k, v in ld.items() if v})
    body = _pick(lang, a.body_en, a.body_te)
    page.body = "".join(f"<h2>{e(b[3:].strip())}</h2>" if b.startswith("## ") else
                        "<ul>" + "".join(f"<li>{e(li[2:])}</li>" for li in b.splitlines() if li.startswith("- ")) + "</ul>"
                        if b.startswith("- ") else f"<p>{e(b)}</p>"
                        for b in (x.strip() for x in body.split("\n\n")) if b)
    page.crumbs.append((page.title, f"/learn/{slug}"))
    return True


def svc_abs(url: str) -> str:
    return url if url.startswith("http") else site() + url


def nav_html(lang: str) -> str:
    return '<nav aria-label="Main"><ul>' + "".join(
        f"<li>{_link('/' + p if p else '/', _nav_label(p, en, te, lang), lang)}</li>" for p, en, te in NAV) + "</ul></nav>"


def _nav_label(path: str, en: str, te: str, lang: str) -> str:
    h = locations.here()
    # NAV is written for Pattikonda (a tomato market town); other towns get their own name and plain
    # "market prices".
    if path == "about":
        en, te = f"About {h.name_en}", f"{h.name_te} గురించి"
    elif path == "market-prices" and h.slug != locations.DEFAULT_SLUG:
        en, te = "Market prices", "మార్కెట్ ధరలు"
    if lang == "te":
        return te
    if lang == "kn":
        return f"{h.name_te} ಬಗ್ಗೆ" if path == "about" else NAV_KN.get(path, en)
    return en


def snapshot(page: Page, lang: str, path: str) -> str:
    """Plain HTML of the page for crawlers and before JavaScript loads."""
    here_path = locations.path(path)
    switch = ""
    if locations.here().second_lang == "te":
        other, other_href = ("English", here_path) if lang == "te" else ("తెలుగు", here_path + "?lang=te")
        switch = f'<p><a href="{e(other_href)}" hreflang="{"en" if lang == "te" else "te"}">{e(other)}</a></p>'
    elif kn_text(path):  # Kannada towns: only pages with Kannada text have a Kannada address
        other, other_href = ("English", here_path) if lang == "kn" else ("ಕನ್ನಡ", here_path + "?lang=kn")
        switch = f'<p><a href="{e(other_href)}" hreflang="{"en" if lang == "kn" else "kn"}">{e(other)}</a></p>'
    return f'<div class="wrap seo-snapshot">{nav_html(lang)}<main><h1>{e(page.title)}</h1>{page.body}</main>{switch}</div>'


def today() -> date:
    return svc.local_today()
