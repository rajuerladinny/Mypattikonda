"""The words of town_facts.py for the towns and cities after Pattikonda and Guntakal. The second language of each pair is
the town's own: Telugu, or Kannada for Bengaluru. Every number and year names its source; where sources disagree (Gooty's
revenue division, the year Adoni's and Visakhapatnam's municipalities began) nothing is said. To be read by native speakers."""

from __future__ import annotations

WIKI = "https://en.wikipedia.org/wiki/"
GURUGRAM = "https://gurugram.gov.in"
CENSUS = f"Census of India 2011, as given on Wikipedia ({WIKI}List_of_cities_in_India_by_population)"


def fact(key: str, en: str, local: str | None, value: str, value_local: str | None, source: str) -> dict:
    return {"key": key, "label_en": en, "label_te": local, "value": value, "value_te": value_local, "source": source}


def people(n: str, source: str = CENSUS) -> dict:
    return fact("population", "Population (Census 2011)", "జనాభా (2011 జనగణన)", n, None, source)


def division(en: str, te: str, source: str) -> dict:
    return fact("division", "Revenue division", "రెవెన్యూ డివిజన్", en, te, source)


def station(en: str, te: str, node: int) -> dict:
    return fact("station", "Railway station", "రైల్వే స్టేషన్", en, te, f"OpenStreetMap node {node}")


def event(order: int, period: str, en: str, local: str | None, body_en: str, body_local: str | None, page: str, url: str | None = None) -> dict:
    """One line of the timeline; ``page`` is a Wikipedia article unless ``url`` names another source."""
    source = {"title": page, "url": url} if url else {"title": page.replace("_", " ") + " — Wikipedia", "url": WIKI + page}
    return dict(section="timeline", sort_order=order, confidence="recorded", period_label=period, title_en=en, title_te=local,
                body_en=body_en, body_te=body_local, sources=[source])


TOWNS: dict[str, dict] = {
    "adoni": {
        "tagline": ("The old fort town", "పాత కోట పట్టణం"),
        "intro": ("Adoni (ఆదోని) is a town in Kurnool district, Andhra Pradesh, and the headquarters of Adoni revenue division. It was a "
                  "fort town of the Vijayanagara Empire, and its railway station is on the Solapur–Guntakal line.",
                  "ఆదోని (Adoni) ఆంధ్రప్రదేశ్‌లోని కర్నూలు జిల్లాలో ఉన్న పట్టణం, ఆదోని రెవెన్యూ డివిజన్‌కు కేంద్రం. విజయనగర సామ్రాజ్య "
                  "కాలంలో ఇది కోట పట్టణం. ఇక్కడి రైల్వే స్టేషన్ సోలాపూర్–గుంతకల్లు మార్గంలో ఉంది."),
        "facts": [people("166,344"),
                  division("Adoni", "ఆదోని", f"Wikipedia: Adoni revenue division ({WIKI}Adoni_revenue_division)"),
                  station("Adoni (AD)", "ఆదోని (AD)", 687033552)],
        "home": ("Adoni (ఆదోని): shops, doctors, market prices · Mana Ooru",
                 "ఆదోని (Adoni): దుకాణాలు, వైద్యులు, ధరలు · మన ఊరు",
                 "Adoni, Kurnool district, PIN 518301: market prices, shops, doctors, temples, buses, emergency numbers, notices and "
                 "road distances, in English and Telugu.",
                 "ఆదోని, కర్నూలు జిల్లా, పిన్ 518301: మార్కెట్ ధరలు, దుకాణాలు, వైద్యులు, దేవాలయాలు, బస్సులు, అత్యవసర నంబర్లు, ప్రకటనలు, "
                 "రోడ్డు దూరాలు."),
        "about": ("About Adoni: history, PIN code, population",
                  "ఆదోని గురించి: చరిత్ర, పిన్ కోడ్, జనాభా",
                  "Adoni, Kurnool district: PIN code, STD code, population, railway station, road distances and a short history of the "
                  "fort town, each with its source.",
                  "ఆదోని, కర్నూలు జిల్లా: పిన్ కోడ్, STD కోడ్, జనాభా, రైల్వే స్టేషన్, రోడ్డు దూరాలు, కోట పట్టణం చరిత్ర, ఆధారాలతో."),
        "same_as": [WIKI + "Adoni"],
        "history": [
            event(10, "1786", "Tipu Sultan takes Adoni", "ఆదోనిని గెలిచిన టిప్పు సుల్తాన్",
                  "In 1786 Tipu Sultan of Mysore besieged Adoni for one month and then captured it.",
                  "1786లో మైసూరు పాలకుడు టిప్పు సుల్తాన్ ఆదోనిని నెల రోజులు ముట్టడించి స్వాధీనం చేసుకున్నాడు.", "Adoni"),
            event(20, "1870", "The railway reaches Adoni", "ఆదోనికి రైలు మార్గం",
                  "The railway station and its lines were built during British rule in 1870.",
                  "బ్రిటిష్ పాలనలో 1870లో ఇక్కడి రైల్వే స్టేషన్, రైలు మార్గాలు నిర్మించారు.", "Adoni"),
        ],
    },
    # Beside Delhi. English only (second_lang "hi"), so both texts of each pair are the English one.
    "gurugram": {
        "tagline": ("Haryana's city beside Delhi",) * 2,
        "intro": ("Gurugram, also called Gurgaon (गुरुग्राम), is a city in Haryana beside Delhi. Local tradition says it was the village of Guru "
                  "Dronacharya, the teacher of the Pandavas and Kauravas.",) * 2,
        "facts": [fact("population", "People in the district (Census 2011)", None, "15,14,085", None, f"Gurugram district website ({GURUGRAM})"),
                  fact("area", "District area", None, "1,253 sq km", None, f"Gurugram district website ({GURUGRAM})"),
                  fact("delhi", "Delhi by road", None, "31 km", None, f"Gurugram district website ({GURUGRAM}/how-to-reach/)"),
                  fact("reach", "How to reach", None, "NH-48, Delhi airport, metro, and the city's own railway station", None,
                       f"Gurugram district website ({GURUGRAM}/how-to-reach/); metro: OpenStreetMap")],
        "home": ("Gurugram (Gurgaon): shops, metro, sectors · Mana Ooru",) * 2
                + ("Mana Ooru Gurugram, the city guide by sector: shops, pharmacies, hospitals, schools and restaurants near you, metro stations, "
                   "places to visit and emergency numbers.",) * 2,
        "about": ("About Gurugram (Gurgaon): history, PIN and STD codes",) * 2
                 + ("Gurugram, Haryana: PIN codes, STD code 0124, population, distance from Delhi and a short history from the village of Guru "
                    "Dronacharya to today, with sources.",) * 2,
        "same_as": [WIKI + "Gurgaon"],
        "history": [
            {**event(10, "Tradition", "The village of Guru Dronacharya", None,
                     "Local tradition says that this was the village of Guru Dronacharya, the teacher of the Pandavas and Kauravas.", None,
                     "Gurugram district website: history", GURUGRAM + "/history/"), "section": "name", "confidence": "tradition"},
            event(10, "16th century", "Under Delhi and Agra", None,
                  "In the time of the Mughal emperor Akbar, Gurugram was governed from Delhi and Agra.", None,
                  "Gurugram district website: history", GURUGRAM + "/history/"),
            event(20, "1803", "British rule", None,
                  "Most of the area came under the British by 1803, through the treaty of Surji Arjungaon with Sindhia.", None,
                  "Gurugram district website: history", GURUGRAM + "/history/"),
            event(30, "1861", "Five tehsils", None,
                  "After the revolt of 1857 the district was moved to Punjab province. In 1861 it was divided into five tehsils, one of them Gurgaon.", None,
                  "Gurugram district website: history", GURUGRAM + "/history/"),
            event(40, "1966", "Part of Haryana", None, "The city became part of Haryana when the new state was created in 1966.", None,
                  "Gurugram district website: history", GURUGRAM + "/history/"),
        ],
    },
    "gooty": {
        "tagline": ("The hill fort town", "కొండ కోట పట్టణం"),
        "intro": ("Gooty (గుత్తి) is a town in Anantapur district, Andhra Pradesh, known for its hill fort. It is the headquarters of Gooty "
                  "mandal and a railway junction where lines from four directions meet.",
                  "గుత్తి (Gooty) ఆంధ్రప్రదేశ్‌లోని అనంతపురం జిల్లాలో ఉన్న పట్టణం. కొండ మీది గుత్తి కోటకు ప్రసిద్ధి. గుత్తి మండలానికి కేంద్రం, "
                  "నాలుగు వైపుల నుండి రైలు మార్గాలు కలిసే జంక్షన్."),
        "facts": [people("48,658", f"Census of India 2011, as given on Wikipedia ({WIKI}Gooty)"),
                  fact("station", "Railway station", "రైల్వే స్టేషన్", "Gooty Junction (GY)", "గుత్తి జంక్షన్ (GY)",
                       f"Wikipedia: Gooty Junction railway station ({WIKI}Gooty_Junction_railway_station)")],
        "home": ("Gooty (గుత్తి): fort, shops, doctors, buses · Mana Ooru",
                 "గుత్తి (Gooty): కోట, దుకాణాలు, వైద్యులు · మన ఊరు",
                 "Gooty, the hill fort town in Anantapur district, PIN 515401: shops, doctors, temples, buses, emergency numbers, notices "
                 "and road distances, in English and Telugu.",
                 "గుత్తి, అనంతపురం జిల్లాలోని కోట పట్టణం, పిన్ 515401: దుకాణాలు, వైద్యులు, దేవాలయాలు, బస్సులు, అత్యవసర నంబర్లు, ప్రకటనలు, "
                 "రోడ్డు దూరాలు."),
        "about": ("About Gooty: fort history, PIN code, population",
                  "గుత్తి గురించి: కోట చరిత్ర, పిన్ కోడ్, జనాభా",
                  "Gooty, Anantapur district: the hill fort and its history, PIN code, STD code, population, railway junction and road "
                  "distances, each with its source.",
                  "గుత్తి, అనంతపురం జిల్లా: కొండ కోట చరిత్ర, పిన్ కోడ్, STD కోడ్, జనాభా, రైల్వే జంక్షన్, రోడ్డు దూరాలు, ఆధారాలతో."),
        "same_as": [WIKI + "Gooty"],
        "history": [
            event(10, "1076–1126", "Inscriptions in the fort", "కోటలోని శాసనాలు",
                  "Eight inscriptions near the Narasimha temple in the fort appear to be from the reign of the Western Chalukya king "
                  "Vikramaditya VI. They are badly damaged.",
                  "కోటలోని నరసింహ ఆలయం దగ్గర ఎనిమిది శాసనాలు ఉన్నాయి. అవి పశ్చిమ చాళుక్య రాజు ఆరవ విక్రమాదిత్యుని కాలానివిగా "
                  "కనిపిస్తున్నాయి. బాగా దెబ్బతిన్నాయి.", "Gooty_Fort"),
            event(20, "About 1746", "Murari Rao takes the fort", "కోటను గెలిచిన మురారి రావు",
                  "The Maratha general Murari Rao captured the fort around 1746. Eight years later he made it his permanent home, and he "
                  "repaired it.",
                  "మరాఠా సేనాని మురారి రావు 1746 ప్రాంతంలో కోటను స్వాధీనం చేసుకున్నాడు. ఎనిమిదేళ్ల తర్వాత దాన్ని తన శాశ్వత నివాసంగా "
                  "చేసుకుని, మరమ్మతులు చేయించాడు.", "Gooty_Fort"),
            event(30, "2011", "Gooty becomes a municipality", "మునిసిపాలిటీగా గుత్తి",
                  "Gooty was made a municipality on 3 September 2011.", "2011 సెప్టెంబర్ 3న గుత్తి మునిసిపాలిటీగా ఏర్పడింది.", "Gooty"),
        ],
    },
    "kurnool": {
        "tagline": ("The gateway of Rayalaseema", "రాయలసీమ ముఖద్వారం"),
        "intro": ("Kurnool (కర్నూలు) is a city on the banks of the Tungabhadra river in Andhra Pradesh, and the headquarters of Kurnool "
                  "district. It was the capital of Andhra State from 1953 to 1956. Konda Reddy Fort is its best-known landmark.",
                  "కర్నూలు (Kurnool) ఆంధ్రప్రదేశ్‌లో తుంగభద్ర నది ఒడ్డున ఉన్న నగరం, కర్నూలు జిల్లా కేంద్రం. 1953 నుండి 1956 వరకు ఆంధ్ర "
                  "రాష్ట్ర రాజధాని. కొండారెడ్డి బురుజు ఇక్కడి ప్రసిద్ధ కట్టడం."),
        "facts": [people("430,214"),
                  division("Kurnool", "కర్నూలు", f"Wikipedia: Kurnool revenue division ({WIKI}Kurnool_revenue_division)"),
                  station("Kurnool City (KRNT)", "కర్నూలు సిటీ (KRNT)", 603465550)],
        "home": ("Kurnool (కర్నూలు): hospitals, shops, areas · Mana Ooru",
                 "కర్నూలు (Kurnool): ఆసుపత్రులు, దుకాణాలు · మన ఊరు",
                 "Kurnool city, PIN 518001 to 518004: hospitals, shops, area pages, market prices, temples, buses, emergency numbers and "
                 "notices, in English and Telugu.",
                 "కర్నూలు నగరం, పిన్ 518001 నుండి 518004: ఆసుపత్రులు, దుకాణాలు, ప్రాంతాల పేజీలు, మార్కెట్ ధరలు, దేవాలయాలు, బస్సులు, "
                 "అత్యవసర నంబర్లు, ప్రకటనలు."),
        "about": ("About Kurnool: history, PIN codes, population",
                  "కర్నూలు గురించి: చరిత్ర, పిన్ కోడ్‌లు, జనాభా",
                  "Kurnool city: PIN codes, STD code, population, railway station, road distances, and a short history from Konda Reddy Fort "
                  "to its years as the capital of Andhra State.",
                  "కర్నూలు నగరం: పిన్ కోడ్‌లు, STD కోడ్, జనాభా, రైల్వే స్టేషన్, రోడ్డు దూరాలు, కొండారెడ్డి బురుజు నుండి ఆంధ్ర రాష్ట్ర "
                  "రాజధాని వరకు చరిత్ర."),
        "same_as": [WIKI + "Kurnool"],
        "history": [
            event(10, "1530–1542", "Konda Reddy Fort", "కొండారెడ్డి బురుజు",
                  "The first fort was built between 1530 and 1542, in the time of the Vijayanagara emperor Achyutaraya.",
                  "విజయనగర చక్రవర్తి అచ్యుతరాయల కాలంలో, 1530–1542 మధ్య మొదటి కోట నిర్మించారు.", "Konda_Reddy_Fort"),
            event(20, "1839", "The rule of the Nawabs ends", "నవాబుల పాలన ముగింపు",
                  "The East India Company defeated Ghulam Rasul Khan, the last Nawab of Kurnool, in October 1839.",
                  "1839 అక్టోబర్‌లో ఈస్ట్ ఇండియా కంపెనీ చివరి కర్నూలు నవాబు గులాం రసూల్ ఖాన్‌ను ఓడించింది.", "Kurnool"),
            event(30, "1953–1956", "Capital of Andhra State", "ఆంధ్ర రాష్ట్ర రాజధాని",
                  "Kurnool was the capital of Andhra State from 1 October 1953 to 31 October 1956, until Andhra Pradesh was formed.",
                  "1953 అక్టోబర్ 1 నుండి 1956 అక్టోబర్ 31 వరకు, ఆంధ్రప్రదేశ్ ఏర్పడే దాకా, కర్నూలు ఆంధ్ర రాష్ట్ర రాజధాని.", "Kurnool"),
        ],
    },
    "anantapur": {
        "tagline": ("A district city of Rayalaseema", "రాయలసీమ జిల్లా కేంద్రం"),
        "intro": ("Anantapur (అనంతపురం), officially Ananthapuramu, is the headquarters city of Anantapur district in Andhra Pradesh. It is "
                  "on National Highway 44, the road between Hyderabad and Bengaluru.",
                  "అనంతపురం (Anantapur) ఆంధ్రప్రదేశ్‌లోని అనంతపురం జిల్లా కేంద్రం. అధికారిక పేరు అనంతపురము. హైదరాబాద్–బెంగళూరు మధ్య "
                  "44వ జాతీయ రహదారి మీద ఉంది."),
        "facts": [people("261,004"),
                  division("Ananthapuramu", "అనంతపురము", "Ananthapuramu district website (ananthapuramu.ap.gov.in/subdivision-blocks)"),
                  station("Anantapur (ATP)", "అనంతపురం (ATP)", 1156371188)],
        "home": ("Anantapur (అనంతపురం): shops, doctors · Mana Ooru",
                 "అనంతపురం (Anantapur): దుకాణాలు, వైద్యులు · మన ఊరు",
                 "Anantapur city, PIN 515001 to 515005: hospitals, shops, area pages, market prices, temples, buses, emergency numbers and "
                 "notices, in English and Telugu.",
                 "అనంతపురం నగరం, పిన్ 515001 నుండి 515005: ఆసుపత్రులు, దుకాణాలు, ప్రాంతాల పేజీలు, మార్కెట్ ధరలు, దేవాలయాలు, బస్సులు, "
                 "అత్యవసర నంబర్లు, ప్రకటనలు."),
        "about": ("About Anantapur: history, PIN codes, population",
                  "అనంతపురం గురించి: చరిత్ర, పిన్ కోడ్‌లు, జనాభా",
                  "Anantapur (Ananthapuramu) city: PIN codes, STD code, population, railway station, road distances, and how the town and "
                  "the district began, each with its source.",
                  "అనంతపురం నగరం: పిన్ కోడ్‌లు, STD కోడ్, జనాభా, రైల్వే స్టేషన్, రోడ్డు దూరాలు, పట్టణం, జిల్లా ఎలా ఏర్పడ్డాయి, ఆధారాలతో."),
        "same_as": [WIKI + "Anantapur"],
        "history": [
            event(10, "1869", "The municipality begins", "మునిసిపాలిటీ ఏర్పాటు",
                  "Anantapur became a municipality in 1869. It was made a municipal corporation in 2004.",
                  "1869లో అనంతపురం మునిసిపాలిటీ అయింది. 2004లో నగర పాలక సంస్థగా మారింది.", "Anantapur"),
            event(20, "1882", "Anantapur district is formed", "అనంతపురం జిల్లా ఏర్పాటు",
                  "Anantapur district was formed in 1882, when it was separated from Bellary district.",
                  "1882లో బళ్లారి జిల్లా నుండి విడదీసి అనంతపురం జిల్లాను ఏర్పాటు చేశారు.",
                  "Ananthapuramu district website: History", "https://ananthapuramu.ap.gov.in/history/"),
            event(30, "1892", "The railway station opens", "రైల్వే స్టేషన్ ప్రారంభం",
                  "The station opened in 1892 as part of the Guntakal–Bangalore line.",
                  "గుంతకల్లు–బెంగళూరు మార్గంలో భాగంగా 1892లో స్టేషన్ ప్రారంభమైంది.", "Anantapur_railway_station"),
        ],
    },
    "vijayawada": {
        "tagline": ("The city on the Krishna", "కృష్ణా తీర నగరం"),
        "intro": ("Vijayawada (విజయవాడ), once called Bezawada, is the second largest city in Andhra Pradesh and the headquarters of NTR "
                  "district. It is on the banks of the Krishna river, and is known for the Kanaka Durga temple and Prakasam Barrage.",
                  "విజయవాడ (Vijayawada) ఆంధ్రప్రదేశ్‌లో రెండవ అతిపెద్ద నగరం, ఎన్టీఆర్ జిల్లా కేంద్రం. పాత పేరు బెజవాడ. కృష్ణా నది ఒడ్డున "
                  "ఉంది. కనకదుర్గ ఆలయం, ప్రకాశం బ్యారేజీ ఇక్కడి ప్రసిద్ధ ప్రదేశాలు."),
        "facts": [people("1,034,358"), station("Vijayawada Junction (BZA)", "విజయవాడ జంక్షన్ (BZA)", 2669085040)],
        "home": ("Vijayawada (విజయవాడ): areas, shops, doctors · Mana Ooru",
                 "విజయవాడ (Vijayawada): ప్రాంతాలు, దుకాణాలు · మన ఊరు",
                 "Vijayawada city: pages for each area, hospitals, shops, places to visit, a trip plan, market prices, buses, emergency "
                 "numbers and notices, in English and Telugu.",
                 "విజయవాడ నగరం: ప్రాంతాల పేజీలు, ఆసుపత్రులు, దుకాణాలు, చూడదగిన ప్రదేశాలు, యాత్ర ప్లాన్, మార్కెట్ ధరలు, బస్సులు, అత్యవసర "
                 "నంబర్లు, ప్రకటనలు."),
        "about": ("About Vijayawada: history, PIN codes, population",
                  "విజయవాడ గురించి: చరిత్ర, పిన్ కోడ్‌లు, జనాభా",
                  "Vijayawada (Bezawada), NTR district: PIN codes, STD code, population, railway junction, places to see, and a short "
                  "history of the Krishna barrage and the city.",
                  "విజయవాడ (బెజవాడ), ఎన్టీఆర్ జిల్లా: పిన్ కోడ్‌లు, STD కోడ్, జనాభా, రైల్వే జంక్షన్, చూడదగిన ప్రదేశాలు, కృష్ణా బ్యారేజీ, "
                  "నగరం చరిత్ర."),
        "same_as": [WIKI + "Vijayawada"],
        "history": [
            event(10, "1852–1855", "The first dam on the Krishna", "కృష్ణా నదిపై మొదటి ఆనకట్ట",
                  "Work on a dam across the Krishna here began in 1852 and was finished in 1855.",
                  "ఇక్కడ కృష్ణా నదిపై ఆనకట్ట పనులు 1852లో మొదలై 1855లో పూర్తయ్యాయి.", "Prakasam_Barrage"),
            event(20, "1888", "The municipality begins", "మునిసిపాలిటీ ఏర్పాటు",
                  "Vijayawada municipality was created on 1 April 1888. It became a municipal corporation in 1981.",
                  "1888 ఏప్రిల్ 1న విజయవాడ మునిసిపాలిటీ ఏర్పడింది. 1981లో నగర పాలక సంస్థ అయింది.", "Vijayawada_Municipal_Corporation"),
            event(30, "1957", "Prakasam Barrage", "ప్రకాశం బ్యారేజీ",
                  "The present barrage was completed in 1957. It is named after Tanguturi Prakasam, the first Chief Minister of Andhra State.",
                  "ఇప్పటి బ్యారేజీ 1957లో పూర్తయింది. ఆంధ్ర రాష్ట్ర మొదటి ముఖ్యమంత్రి టంగుటూరి ప్రకాశం పేరు పెట్టారు.", "Prakasam_Barrage"),
        ],
    },
    "hyderabad": {
        "tagline": ("The city of Charminar", "చార్మినార్ నగరం"),
        "intro": ("Hyderabad (హైదరాబాద్) is the capital and largest city of Telangana, on the banks of the Musi river. Muhammad Quli Qutb "
                  "Shah founded it in 1591. It is known for Charminar, Golconda Fort, Hussain Sagar lake and the offices of HITEC City.",
                  "హైదరాబాద్ (Hyderabad) తెలంగాణ రాజధాని, రాష్ట్రంలో అతిపెద్ద నగరం. మూసీ నది ఒడ్డున ఉంది. 1591లో ముహమ్మద్ కులీ కుతుబ్ షా "
                  "స్థాపించాడు. చార్మినార్, గోల్కొండ కోట, హుస్సేన్ సాగర్, హైటెక్ సిటీ ఇక్కడి ప్రసిద్ధ ప్రదేశాలు."),
        "facts": [people("6,809,970", f"Census of India 2011, as given on Wikipedia ({WIKI}Hyderabad)"),
                  fact("station", "Main railway stations", "ప్రధాన రైల్వే స్టేషన్లు",
                       "Secunderabad Junction (SC), Hyderabad Deccan Nampally (HYB), Kacheguda (KCG)",
                       "సికింద్రాబాద్ జంక్షన్ (SC), హైదరాబాద్ దక్కన్ నాంపల్లి (HYB), కాచిగూడ (KCG)",
                       "OpenStreetMap nodes 10252989488, 289656763 and 307023348")],
        "home": ("Hyderabad (హైదరాబాద్): areas, shops, trips · Mana Ooru",
                 "హైదరాబాద్ (Hyderabad): ప్రాంతాలు, దుకాణాలు · మన ఊరు",
                 "Hyderabad city: pages for each area, hospitals, shops, places to visit, a four-day trip plan, road distances, buses and "
                 "emergency numbers, in English and Telugu.",
                 "హైదరాబాద్ నగరం: ప్రాంతాల పేజీలు, ఆసుపత్రులు, దుకాణాలు, చూడదగిన ప్రదేశాలు, నాలుగు రోజుల యాత్ర ప్లాన్, రోడ్డు దూరాలు, "
                 "బస్సులు, అత్యవసర నంబర్లు."),
        "about": ("About Hyderabad: history, PIN codes, population",
                  "హైదరాబాద్ గురించి: చరిత్ర, పిన్ కోడ్‌లు, జనాభా",
                  "Hyderabad, Telangana: PIN codes, STD code, population, railway stations, places to see, road distances, and a short "
                  "history from 1591 to today, each with its source.",
                  "హైదరాబాద్, తెలంగాణ: పిన్ కోడ్‌లు, STD కోడ్, జనాభా, రైల్వే స్టేషన్లు, చూడదగిన ప్రదేశాలు, రోడ్డు దూరాలు, 1591 నుండి "
                  "నేటి వరకు చరిత్ర."),
        "same_as": [WIKI + "Hyderabad"],
        "history": [
            event(10, "1591", "The city is founded", "నగరం స్థాపన",
                  "Muhammad Quli Qutb Shah established Hyderabad in 1591, to extend the capital beyond the fort of Golconda. Charminar is "
                  "from the same year.",
                  "గోల్కొండ కోట బయటకు రాజధానిని విస్తరించడానికి ముహమ్మద్ కులీ కుతుబ్ షా 1591లో హైదరాబాద్‌ను స్థాపించాడు. చార్మినార్ కూడా అదే "
                  "ఏడాది నాటిది.", "Hyderabad"),
            event(20, "1724", "The Nizams", "నిజాం పాలన",
                  "The Mughals took the city in 1687. In 1724 their viceroy Asaf Jah I declared his own rule and founded the dynasty known "
                  "as the Nizams.",
                  "1687లో మొఘలులు నగరాన్ని స్వాధీనం చేసుకున్నారు. 1724లో వారి ప్రతినిధి మొదటి అసఫ్ జా స్వతంత్రం ప్రకటించుకుని నిజాం వంశాన్ని "
                  "స్థాపించాడు.", "Hyderabad"),
            event(30, "1918", "Osmania University", "ఉస్మానియా విశ్వవిద్యాలయం",
                  "Osmania University was established in 1918. The seventh Nizam, Mir Osman Ali Khan, had ordered its creation in August 1917.",
                  "1918లో ఉస్మానియా విశ్వవిద్యాలయం ఏర్పడింది. ఏడవ నిజాం మీర్ ఉస్మాన్ అలీ ఖాన్ 1917 ఆగస్టులో దీని ఏర్పాటుకు ఆదేశం ఇచ్చాడు.",
                  "Osmania_University"),
            event(40, "1948–1956", "Part of India, then a new capital", "భారతదేశంలో విలీనం, కొత్త రాజధాని",
                  "Hyderabad became part of the Indian Union in 1948. In 1956 it was made the capital of the new state of Andhra Pradesh.",
                  "1948లో హైదరాబాద్ భారత యూనియన్‌లో భాగమైంది. 1956లో కొత్తగా ఏర్పడిన ఆంధ్రప్రదేశ్ రాష్ట్రానికి రాజధాని అయింది.", "Hyderabad"),
            event(50, "2014", "Capital of Telangana", "తెలంగాణ రాజధాని",
                  "Telangana became a state on 2 June 2014. Hyderabad was the joint capital of Telangana and Andhra Pradesh until 2024.",
                  "2014 జూన్ 2న తెలంగాణ రాష్ట్రం ఏర్పడింది. 2024 వరకు హైదరాబాద్ తెలంగాణ, ఆంధ్రప్రదేశ్‌లకు ఉమ్మడి రాజధానిగా ఉంది.", "Telangana"),
        ],
    },
    "visakhapatnam": {
        "tagline": ("The port city of Andhra Pradesh", "ఆంధ్రప్రదేశ్ ఓడరేవు నగరం"),
        "intro": ("Visakhapatnam (విశాఖపట్నం), also called Vizag, is the largest city in Andhra Pradesh and the headquarters of "
                  "Visakhapatnam district. It is a port city between the Eastern Ghats and the Bay of Bengal, and the home of the Indian "
                  "Navy's Eastern Naval Command.",
                  "విశాఖపట్నం (Visakhapatnam) ఆంధ్రప్రదేశ్‌లో అతిపెద్ద నగరం, విశాఖపట్నం జిల్లా కేంద్రం. వైజాగ్ అని కూడా అంటారు. తూర్పు "
                  "కనుమలకు, బంగాళాఖాతానికి మధ్య ఉన్న ఓడరేవు నగరం. భారత నౌకాదళ తూర్పు కమాండ్ కేంద్రం ఇక్కడే ఉంది."),
        "facts": [people("1,728,128"), station("Visakhapatnam Junction (VSKP)", "విశాఖపట్నం జంక్షన్ (VSKP)", 600807132)],
        "home": ("Visakhapatnam (Vizag): areas, shops, trips · Mana Ooru",
                 "విశాఖపట్నం (Vizag): ప్రాంతాలు, దుకాణాలు · మన ఊరు",
                 "Visakhapatnam (Vizag) city: pages for each area, hospitals, shops, beaches and places to visit, a trip plan with Araku, "
                 "buses and emergency numbers, in English and Telugu.",
                 "విశాఖపట్నం (వైజాగ్) నగరం: ప్రాంతాల పేజీలు, ఆసుపత్రులు, దుకాణాలు, బీచ్‌లు, చూడదగిన ప్రదేశాలు, అరకు యాత్ర ప్లాన్, "
                 "బస్సులు, అత్యవసర నంబర్లు."),
        "about": ("About Visakhapatnam (Vizag): history, PIN, population",
                  "విశాఖపట్నం గురించి: చరిత్ర, పిన్ కోడ్‌లు, జనాభా",
                  "Visakhapatnam (Vizag): PIN codes, STD code, population, railway station, places to see, and a short history of the port, "
                  "Andhra University and the city.",
                  "విశాఖపట్నం (వైజాగ్): పిన్ కోడ్‌లు, STD కోడ్, జనాభా, రైల్వే స్టేషన్, చూడదగిన ప్రదేశాలు, ఓడరేవు, ఆంధ్ర విశ్వవిద్యాలయం, "
                  "నగరం చరిత్ర."),
        "same_as": [WIKI + "Visakhapatnam"],
        "history": [
            event(10, "1926", "Andhra University", "ఆంధ్ర విశ్వవిద్యాలయం",
                  "Andhra University was established in 1926.", "1926లో ఆంధ్ర విశ్వవిద్యాలయం ఏర్పడింది.", "Andhra_University"),
            event(20, "1933", "The port opens", "ఓడరేవు ప్రారంభం",
                  "The port opened to ocean ships on 7 October 1933 with the arrival of the S.S. Jaladurga, and was inaugurated by Lord "
                  "Willingdon on 19 December.",
                  "1933 అక్టోబర్ 7న ఎస్.ఎస్. జలదుర్గ ఓడ రాకతో ఓడరేవు మొదలైంది. డిసెంబర్ 19న లార్డ్ విల్లింగ్డన్ ప్రారంభోత్సవం చేశారు.",
                  "Visakhapatnam_Port"),
            event(30, "2005", "Greater Visakhapatnam", "గ్రేటర్ విశాఖపట్నం",
                  "The city, a municipal corporation since 1979, was joined with Gajuwaka and 32 villages in 2005 to form the Greater "
                  "Visakhapatnam Municipal Corporation.",
                  "1979 నుండి నగర పాలక సంస్థగా ఉన్న విశాఖను 2005లో గాజువాక, మరో 32 గ్రామ పంచాయతీలతో కలిపి మహా విశాఖ నగర పాలక సంస్థగా చేశారు.",
                  "Greater_Visakhapatnam_Municipal_Corporation"),
            event(40, "2026", "South Coast Railway zone", "దక్షిణ కోస్తా రైల్వే జోన్",
                  "The South Coast Railway zone, with its headquarters in the city, has been working since 1 June 2026.",
                  "ఈ నగరం కేంద్రంగా దక్షిణ కోస్తా రైల్వే జోన్ 2026 జూన్ 1 నుండి పనిచేస్తోంది.", "South_Coast_Railway_zone"),
        ],
    },
    "bengaluru": {
        "tagline": ("The garden city", "ಉದ್ಯಾನ ನಗರಿ"),
        "intro": ("Bengaluru (ಬೆಂಗಳೂರು), also known as Bangalore, is the capital and largest city of Karnataka. It stands on the Deccan "
                  "Plateau about 900 metres above the sea, and is called India's garden city for its parks and greenery.",
                  "ಬೆಂಗಳೂರು (Bengaluru) ಕರ್ನಾಟಕದ ರಾಜಧಾನಿ ಮತ್ತು ಅತಿ ದೊಡ್ಡ ನಗರ. ಸಮುದ್ರ ಮಟ್ಟದಿಂದ ಸುಮಾರು 900 ಮೀಟರ್ ಎತ್ತರದಲ್ಲಿ ದಖ್ಖನ್ ಪ್ರಸ್ಥಭೂಮಿಯ "
                  "ಮೇಲಿದೆ. ಉದ್ಯಾನಗಳು ಮತ್ತು ಹಸಿರಿನಿಂದಾಗಿ ಇದನ್ನು ಉದ್ಯಾನ ನಗರಿ ಎನ್ನುತ್ತಾರೆ."),
        "facts": [fact("std", "Phone (STD) code", "ಫೋನ್ (STD) ಕೋಡ್", "080", None, f"Wikipedia ({WIKI}Bengaluru)"),
                  fact("population", "Population (Census 2011)", "ಜನಸಂಖ್ಯೆ (2011 ಜನಗಣತಿ)", "8,443,675", None, CENSUS),
                  fact("station", "Railway station", "ರೈಲು ನಿಲ್ದಾಣ", "KSR Bengaluru (SBC)", "ಕೆಎಸ್ಆರ್ ಬೆಂಗಳೂರು (SBC)",
                       f"Wikipedia: KSR Bengaluru railway station ({WIKI}KSR_Bengaluru_railway_station)")],
        "home": ("Bengaluru (Bangalore, ಬೆಂಗಳೂರು): areas, shops · Mana Ooru",
                 "ಬೆಂಗಳೂರು: ಪ್ರದೇಶಗಳು, ಅಂಗಡಿಗಳು, ಸಾರಿಗೆ · ನಮ್ಮ ಊರು",
                 "Bengaluru area by area: shops, hospitals, schools, metro and buses, neighbourhood notices, rentals and places to visit, in "
                 "Kannada and English.",
                 "ಬೆಂಗಳೂರಿನ ಪ್ರದೇಶವಾರು ಮಾಹಿತಿ: ಅಂಗಡಿಗಳು, ಆಸ್ಪತ್ರೆಗಳು, ಶಾಲೆಗಳು, ಮೆಟ್ರೋ, ಬಸ್, ನೆರೆಹೊರೆ ಸೂಚನೆಗಳು, ಬಾಡಿಗೆ ಮನೆಗಳು, ಕನ್ನಡ ಮತ್ತು "
                 "ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ."),
        "about": ("About Bengaluru (Bangalore): history and key facts",
                  "ಬೆಂಗಳೂರು ಬಗ್ಗೆ: ಇತಿಹಾಸ, ಜನಸಂಖ್ಯೆ",
                  "Bengaluru, capital of Karnataka: population, STD code, places to see, and a sourced timeline from the Begur inscription "
                  "and Kempe Gowda's fort to Vidhana Soudha.",
                  "ಕರ್ನಾಟಕದ ರಾಜಧಾನಿ ಬೆಂಗಳೂರು: ಜನಸಂಖ್ಯೆ, STD ಕೋಡ್, ನೋಡಬೇಕಾದ ಸ್ಥಳಗಳು, ಬೇಗೂರು ಶಾಸನ ಮತ್ತು ಕೆಂಪೇಗೌಡರ ಕೋಟೆಯಿಂದ ವಿಧಾನ ಸೌಧದವರೆಗೆ "
                  "ಇತಿಹಾಸ."),
        "same_as": [WIKI + "Bengaluru"],
        "history": [
            event(10, "890", "The name in stone", "ಶಾಸನದಲ್ಲಿ ಹೆಸರು",
                  "The first known mention of the name Bengaluru is in an old Kannada stone inscription from 890, at the Nageshwara temple "
                  "in Begur.",
                  "ಬೇಗೂರಿನ ನಾಗೇಶ್ವರ ದೇವಸ್ಥಾನದಲ್ಲಿರುವ ಕ್ರಿ.ಶ. 890ರ ಹಳೆಗನ್ನಡ ಶಾಸನದಲ್ಲಿ ಬೆಂಗಳೂರು ಎಂಬ ಹೆಸರು ಮೊದಲ ಬಾರಿಗೆ ಕಾಣುತ್ತದೆ.", "Bengaluru"),
            event(20, "1537", "Kempe Gowda's fort", "ಕೆಂಪೇಗೌಡರ ಕೋಟೆ",
                  "Kempe Gowda I, a chief under the Vijayanagara Empire, built a mud fort that is seen as the start of the modern city.",
                  "ವಿಜಯನಗರ ಸಾಮ್ರಾಜ್ಯದ ಸಾಮಂತ ಒಂದನೇ ಕೆಂಪೇಗೌಡರು ಮಣ್ಣಿನ ಕೋಟೆ ಕಟ್ಟಿದರು. ಇದನ್ನೇ ಇಂದಿನ ನಗರದ ಆರಂಭ ಎಂದು ಪರಿಗಣಿಸಲಾಗಿದೆ.", "Bengaluru"),
            event(30, "1760", "Lalbagh", "ಲಾಲ್‌ಬಾಗ್",
                  "Hyder Ali ordered the garden in 1760. His son Tipu Sultan completed it.",
                  "1760ರಲ್ಲಿ ಹೈದರ್ ಅಲಿ ಈ ಉದ್ಯಾನವನ್ನು ಆರಂಭಿಸಿದರು. ಮಗ ಟಿಪ್ಪು ಸುಲ್ತಾನ್ ಪೂರ್ಣಗೊಳಿಸಿದರು.", "Lal_Bagh"),
            event(40, "1809", "The Cantonment", "ದಂಡು ಪ್ರದೇಶ",
                  "The British set up a military cantonment outside the old city. City and Cantonment were joined under one corporation in 1949.",
                  "ಬ್ರಿಟಿಷರು ಹಳೆಯ ನಗರದ ಹೊರಗೆ ದಂಡು ಪ್ರದೇಶ ಸ್ಥಾಪಿಸಿದರು. 1949ರಲ್ಲಿ ನಗರ ಮತ್ತು ದಂಡು ಪ್ರದೇಶ ಒಂದೇ ಪಾಲಿಕೆಯಡಿ ಸೇರಿದವು.", "Bengaluru"),
            event(50, "1956", "Vidhana Soudha", "ವಿಧಾನ ಸೌಧ",
                  "Vidhana Soudha, the seat of the Karnataka legislature, was completed in 1956. Jawaharlal Nehru laid its foundation stone "
                  "in 1951.",
                  "ಕರ್ನಾಟಕ ಶಾಸಕಾಂಗದ ಕಟ್ಟಡ ವಿಧಾನ ಸೌಧ 1956ರಲ್ಲಿ ಪೂರ್ಣಗೊಂಡಿತು. 1951ರಲ್ಲಿ ಜವಾಹರಲಾಲ್ ನೆಹರು ಶಂಕುಸ್ಥಾಪನೆ ಮಾಡಿದ್ದರು.", "Vidhana_Soudha"),
        ],
    },
}
