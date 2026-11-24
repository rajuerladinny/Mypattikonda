"""Places to visit near Pattikonda: well-established facts only, each with sources.

Coordinates are approximate (for distance and map placement). Darshan timings, fees and
accommodation are deliberately not included because they change; visitors are pointed to the
temple's own information. Editors should check each entry and add a checked road distance.
"""

WIKI = "https://en.wikipedia.org/wiki/"
COMMON_TIPS_EN = [
    "Check darshan timings and any dress code with the temple before you travel; they can change on festival days.",
    "Festival days are very crowded. Start early and carry water.",
]
COMMON_TIPS_TE = [
    "ప్రయాణానికి ముందు దర్శన సమయాలు, వస్త్రధారణ నియమాలు ఆలయం వద్ద నిర్ధారించుకోండి; పండుగ రోజుల్లో మారవచ్చు.",
    "పండుగ రోజుల్లో చాలా రద్దీ ఉంటుంది. ముందుగా బయలుదేరండి, నీళ్లు తీసుకెళ్లండి.",
]

DESTINATIONS = [
    dict(
        slug="mantralayam", name_en="Mantralayam", name_te="మంత్రాలయం",
        alt_names=["Mantralaya", "Raghavendra Swamy Mutt", "Mantralayam Raghavendra"],
        summary="Home of the Brindavana of Sri Raghavendra Swamy, on the banks of the Tungabhadra.",
        description=("Mantralayam is a pilgrimage town on the Tungabhadra river. It is best known for the Brindavana "
                     "(sacred shrine) of Sri Raghavendra Swamy, a 17th-century saint of the Madhva tradition, which "
                     "draws devotees from across South India."),
        locality="Mantralayam", latitude=15.9430, longitude=77.4263,
        travel=dict(
            deity_en="Sri Raghavendra Swamy (Brindavana)", deity_te="శ్రీ రాఘవేంద్ర స్వామి (బృందావనం)",
            district="Kurnool", state="Andhra Pradesh",
            highlights_en=["The Brindavana of Sri Raghavendra Swamy at the Sri Raghavendra Swamy Mutt",
                           "Ghats on the Tungabhadra river"],
            highlights_te=["శ్రీ రాఘవేంద్ర స్వామి మఠంలో స్వామి బృందావనం", "తుంగభద్ర నది ఘాట్లు"],
            festivals=[dict(name_en="Sri Raghavendra Swamy Aradhana", name_te="శ్రీ రాఘవేంద్ర స్వామి ఆరాధన",
                            when="Annually, usually in August")],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Mantralayam — Wikipedia", url=WIKI + "Mantralayam"),
                     dict(title="Raghavendra Tirtha — Wikipedia", url=WIKI + "Raghavendra_Tirtha")],
        ),
    ),
    dict(
        slug="yaganti", name_en="Yaganti", name_te="యాగంటి",
        alt_names=["Yaganti Uma Maheswara Temple", "Yaganti temple"],
        summary="Shiva temple of Sri Uma Maheswara among caves and hills in the Erramala range.",
        description=("Yaganti is a temple of Shiva worshipped as Sri Uma Maheswara, set among hills with natural "
                     "caves associated with the sage Agastya. A large Nandi faces the shrine; local belief holds that "
                     "it is slowly growing."),
        locality="Yaganti", latitude=15.3519, longitude=78.1375,
        travel=dict(
            deity_en="Sri Uma Maheswara Swamy (Shiva)", deity_te="శ్రీ ఉమా మహేశ్వర స్వామి",
            district="Nandyal", state="Andhra Pradesh",
            highlights_en=["Natural caves above the temple, including the Agastya cave",
                           "The large Nandi in front of the temple, which local belief says is growing",
                           "The temple pushkarini (holy tank)"],
            highlights_te=["ఆలయం పైన సహజ గుహలు, అగస్త్య గుహ సహా",
                           "ఆలయం ముందు పెద్ద నంది — పెరుగుతోందని స్థానిక నమ్మకం", "ఆలయ పుష్కరిణి"],
            festivals=[dict(name_en="Maha Shivaratri", name_te="మహా శివరాత్రి", when="February–March")],
            tips_en=["Some caves are reached by steep steps; wear comfortable footwear."] + COMMON_TIPS_EN,
            tips_te=["కొన్ని గుహలకు నిటారు మెట్లు ఉన్నాయి; సౌకర్యవంతమైన చెప్పులు వేసుకోండి."] + COMMON_TIPS_TE,
            sources=[dict(title="Yaganti — Wikipedia", url=WIKI + "Yaganti")],
        ),
    ),
    dict(
        slug="mahanandi", name_en="Mahanandi", name_te="మహానంది",
        alt_names=["Mahanandeeswara Swamy Temple", "Maha Nandi"],
        summary="Mahanandeeswara Swamy temple with spring-fed temple tanks of clear water, at the foot of the Nallamala hills.",
        description=("Mahanandi is a temple of Shiva as Sri Mahanandeeswara Swamy near the Nallamala hills. It is known "
                     "for its temple tanks (pushkarinis) fed by natural springs, and is one of the Nava Nandi shrines "
                     "of the region."),
        locality="Mahanandi", latitude=15.4735, longitude=78.6272,
        travel=dict(
            deity_en="Sri Mahanandeeswara Swamy (Shiva)", deity_te="శ్రీ మహానందీశ్వర స్వామి",
            district="Nandyal", state="Andhra Pradesh",
            highlights_en=["Spring-fed pushkarinis with clear water inside the temple complex",
                           "One of the Nava Nandi (nine Nandi) shrines around Nandyal"],
            highlights_te=["ఆలయ ప్రాంగణంలో సహజ ఊటలతో నిండే స్వచ్ఛమైన పుష్కరిణులు",
                           "నంద్యాల చుట్టూ ఉన్న నవ నందులలో ఒకటి"],
            festivals=[dict(name_en="Maha Shivaratri", name_te="మహా శివరాత్రి", when="February–March")],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Mahanandi — Wikipedia", url=WIKI + "Mahanandi")],
        ),
    ),
    dict(
        slug="ahobilam", name_en="Ahobilam", name_te="అహోబిలం",
        alt_names=["Ahobilam Narasimha", "Nava Narasimha", "Ahobila"],
        summary="Nine shrines of Lord Narasimha (Nava Narasimha) in the forests of the Nallamala hills.",
        description=("Ahobilam is a major pilgrimage centre of Lord Lakshmi Narasimha in the Nallamala hills, with "
                     "temples at Lower and Upper Ahobilam and nine Narasimha shrines (Nava Narasimha) spread through "
                     "the surrounding forest."),
        locality="Ahobilam", latitude=15.1350, longitude=78.7250,
        travel=dict(
            deity_en="Sri Lakshmi Narasimha Swamy", deity_te="శ్రీ లక్ష్మీ నరసింహ స్వామి",
            district="Nandyal", state="Andhra Pradesh",
            highlights_en=["Lower and Upper Ahobilam temples",
                           "The Nava Narasimha: nine shrines, some reached by forest trails"],
            highlights_te=["దిగువ, ఎగువ అహోబిలం ఆలయాలు", "నవ నరసింహ క్షేత్రాలు — కొన్నింటికి అడవి దారుల్లో నడవాలి"],
            festivals=[dict(name_en="Narasimha Jayanti", name_te="నరసింహ జయంతి", when="April–May")],
            tips_en=["Visiting all nine shrines usually takes a full day or more and includes forest walking; "
                     "many visitors hire a local guide or jeep."] + COMMON_TIPS_EN,
            tips_te=["తొమ్మిది క్షేత్రాలు చూడటానికి సాధారణంగా ఒక రోజు పైగా పడుతుంది, అడవిలో నడక ఉంటుంది; "
                     "చాలామంది స్థానిక గైడ్ లేదా జీప్ తీసుకుంటారు."] + COMMON_TIPS_TE,
            sources=[dict(title="Ahobilam — Wikipedia", url=WIKI + "Ahobilam")],
        ),
    ),
    dict(
        slug="srisailam", name_en="Srisailam", name_te="శ్రీశైలం",
        alt_names=["Srisaila", "Mallikarjuna Swamy Temple", "Bhramaramba Mallikarjuna"],
        summary="Sri Bhramaramba Mallikarjuna Swamy temple: a Jyotirlinga and a Shakti Peetha, above the Krishna river.",
        description=("Srisailam, in the Nallamala hills above the Krishna river, is home to the Sri Bhramaramba "
                     "Mallikarjuna Swamy temple. Mallikarjuna is one of the twelve Jyotirlingas of Shiva, and "
                     "Bhramaramba is revered as a Shakti Peetha."),
        locality="Srisailam", latitude=16.0745, longitude=78.8681,
        travel=dict(
            deity_en="Sri Mallikarjuna Swamy (Shiva) and Sri Bhramaramba Devi",
            deity_te="శ్రీ మల్లికార్జున స్వామి, శ్రీ భ్రమరాంబ దేవి",
            district="Nandyal", state="Andhra Pradesh",
            highlights_en=["One of the twelve Jyotirlingas and a Shakti Peetha in a single temple complex",
                           "Patala Ganga, the bathing ghat on the Krishna river below the temple",
                           "The Nallamala forest, part of the Nagarjunasagar–Srisailam Tiger Reserve"],
            highlights_te=["ఒకే ఆలయ సముదాయంలో జ్యోతిర్లింగం, శక్తి పీఠం",
                           "ఆలయం దిగువన కృష్ణా నదిపై పాతాళగంగ స్నాన ఘాట్",
                           "నాగార్జునసాగర్–శ్రీశైలం పులుల అభయారణ్యంలో భాగమైన నల్లమల అడవి"],
            festivals=[dict(name_en="Maha Shivaratri Brahmotsavams", name_te="మహా శివరాత్రి బ్రహ్మోత్సవాలు", when="February–March"),
                       dict(name_en="Karthika Masam", name_te="కార్తీక మాసం", when="October–November")],
            tips_en=["The road passes through the tiger reserve, where night travel can be restricted; plan to arrive in daylight."] + COMMON_TIPS_EN,
            tips_te=["దారి పులుల అభయారణ్యం గుండా వెళ్తుంది, రాత్రి ప్రయాణంపై ఆంక్షలు ఉండవచ్చు; పగటిపూట చేరేలా ప్లాన్ చేయండి."] + COMMON_TIPS_TE,
            sources=[dict(title="Mallikarjuna Temple, Srisailam — Wikipedia", url=WIKI + "Mallikarjuna_Temple,_Srisailam"),
                     dict(title="Srisailam — Wikipedia", url=WIKI + "Srisailam")],
        ),
    ),
    dict(
        slug="jogulamba-alampur", name_en="Jogulamba Temple, Alampur", name_te="జోగులాంబ ఆలయం, అలంపూర్",
        alt_names=["Jogulamba", "Alampur", "Navabrahma temples", "Jogulamba Alampur"],
        summary="Shakti Peetha of Goddess Jogulamba, beside the early Chalukyan Navabrahma temples near the Tungabhadra.",
        description=("Alampur, near the meeting of the Tungabhadra and Krishna rivers, is home to the temple of Goddess "
                     "Jogulamba, revered as one of the eighteen Maha Shakti Peethas, and to the Navabrahma temples, a "
                     "group of early Chalukyan temples."),
        locality="Alampur", latitude=15.8794, longitude=78.1341,
        travel=dict(
            deity_en="Sri Jogulamba Devi and Sri Bala Brahmeswara Swamy", deity_te="శ్రీ జోగులాంబ దేవి, శ్రీ బాల బ్రహ్మేశ్వర స్వామి",
            district="Jogulamba Gadwal", state="Telangana",
            highlights_en=["One of the eighteen Maha Shakti Peethas", "The Navabrahma temples of the early Chalukya period",
                           "Near the confluence of the Tungabhadra and Krishna rivers"],
            highlights_te=["అష్టాదశ మహా శక్తి పీఠాలలో ఒకటి", "తొలి చాళుక్యుల కాలం నాటి నవబ్రహ్మ ఆలయాలు",
                           "తుంగభద్ర, కృష్ణా నదుల సంగమం సమీపంలో"],
            festivals=[dict(name_en="Dasara (Navaratri)", name_te="దసరా (నవరాత్రులు)", when="September–October")],
            tips_en=["Alampur is in Telangana, just across the state border from Kurnool."] + COMMON_TIPS_EN,
            tips_te=["అలంపూర్ తెలంగాణలో ఉంది, కర్నూలు నుండి రాష్ట్ర సరిహద్దు దాటగానే."] + COMMON_TIPS_TE,
            sources=[dict(title="Jogulamba Temple — Wikipedia", url=WIKI + "Jogulamba_Temple"),
                     dict(title="Alampur Navabrahma Temples — Wikipedia", url=WIKI + "Alampur_Navabrahma_Temples")],
        ),
    ),
]

TRIPS = [
    dict(slug="mantralayam-day-trip", sort_order=10, days=1, stops=["mantralayam"],
         title_en="Day trip to Mantralayam", title_te="మంత్రాలయం ఒక్క రోజు యాత్ర",
         summary_en="The nearest major pilgrimage from Pattikonda: darshan at Sri Raghavendra Swamy's Brindavana and the Tungabhadra ghats.",
         summary_te="పత్తికొండకు దగ్గరలోని ప్రధాన పుణ్యక్షేత్రం: శ్రీ రాఘవేంద్ర స్వామి బృందావన దర్శనం, తుంగభద్ర ఘాట్లు."),
    dict(slug="nandyal-temple-circuit", sort_order=20, days=2, stops=["yaganti", "mahanandi", "ahobilam"],
         title_en="Yaganti, Mahanandi and Ahobilam", title_te="యాగంటి, మహానంది, అహోబిలం",
         summary_en="Three of the best-known temples of Nandyal district in one trip: Shiva at Yaganti and Mahanandi, then Lord Narasimha at Ahobilam.",
         summary_te="నంద్యాల జిల్లాలోని మూడు ప్రసిద్ధ ఆలయాలు ఒకే యాత్రలో: యాగంటి, మహానందిలో శివుడు, అహోబిలంలో నరసింహ స్వామి.",
         notes_en="Ahobilam's nine shrines need most of a day on their own; many travellers stay a night nearby.",
         notes_te="అహోబిలంలోని తొమ్మిది క్షేత్రాలకే దాదాపు ఒక రోజు పడుతుంది; చాలామంది దగ్గరలో ఒక రాత్రి ఉంటారు."),
    dict(slug="srisailam-trip", sort_order=30, days=2, stops=["mahanandi", "srisailam"],
         title_en="Mahanandi and Srisailam", title_te="మహానంది, శ్రీశైలం",
         summary_en="Stop at Mahanandi on the way, then darshan of Sri Mallikarjuna and Bhramaramba at Srisailam.",
         summary_te="దారిలో మహానంది, తర్వాత శ్రీశైలంలో శ్రీ మల్లికార్జున, భ్రమరాంబ దర్శనం.",
         notes_en="The last part of the road runs through the Nallamala forest; plan to travel in daylight.",
         notes_te="చివరి దారి నల్లమల అడవి గుండా వెళ్తుంది; పగటిపూట ప్రయాణించండి."),
    dict(slug="mantralayam-alampur", sort_order=40, days=2, stops=["mantralayam", "jogulamba-alampur"],
         title_en="Mantralayam and Jogulamba (Alampur)", title_te="మంత్రాలయం, జోగులాంబ (అలంపూర్)",
         summary_en="Sri Raghavendra Swamy at Mantralayam, then the Shakti Peetha of Jogulamba and the Navabrahma temples at Alampur.",
         summary_te="మంత్రాలయంలో శ్రీ రాఘవేంద్ర స్వామి, తర్వాత అలంపూర్‌లో జోగులాంబ శక్తి పీఠం, నవబ్రహ్మ ఆలయాలు."),
]
