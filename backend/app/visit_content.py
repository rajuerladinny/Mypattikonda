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
    dict(
        slug="kasapuram", name_en="Kasapuram (Nettikanti Anjaneya Swamy)", name_te="కసాపురం (శ్రీ నెట్టికంటి ఆంజనేయ స్వామి)",
        alt_names=["Kasapuram", "Nettikanti Anjaneya Swamy", "Nettikanti Hanuman", "Guntakal Anjaneya temple"],
        summary="Sri Nettikanti Anjaneya Swamy temple, a much-visited Hanuman shrine near Guntakal.",
        description=("Kasapuram, a few kilometres from Guntakal, is home to the Sri Nettikanti Anjaneya Swamy temple, "
                     "one of the best-known Hanuman temples in the region. Tradition links the installation of the idol "
                     "to the saint Vyasaraya; accounts differ on the date."),
        locality="Kasapuram, near Guntakal", latitude=15.135, longitude=77.395,
        travel=dict(
            deity_en="Sri Nettikanti Anjaneya Swamy (Hanuman)", deity_te="శ్రీ నెట్టికంటి ఆంజనేయ స్వామి",
            district="Anantapur", state="Andhra Pradesh",
            highlights_en=["One of the best-known Hanuman temples in Rayalaseema",
                           "Tradition credits the saint Vyasaraya with installing the idol"],
            highlights_te=["రాయలసీమలో అత్యంత ప్రసిద్ధ ఆంజనేయ ఆలయాలలో ఒకటి",
                           "విగ్రహాన్ని వ్యాసరాయలు ప్రతిష్ఠించారని సంప్రదాయ కథనం"],
            festivals=[dict(name_en="Hanuman Jayanti", name_te="హనుమాన్ జయంతి"),
                       dict(name_en="Shravana masam Saturdays", name_te="శ్రావణ మాస శనివారాలు", when="July–August")],
            tips_en=["Saturdays and Shravana masam are especially crowded."] + COMMON_TIPS_EN,
            tips_te=["శనివారాలు, శ్రావణ మాసంలో రద్దీ ఎక్కువ."] + COMMON_TIPS_TE,
            sources=[dict(title="Anantapuramu district (official site) — Kasapuram", url="https://ananthapuramu.ap.gov.in/?p=40515"),
                     dict(title="Sri Nettikanti Anjaneya Swamy temple — vayusutha.in", url="https://vayusutha.in/vs4/temple31.html")],
        ),
    ),
    dict(
        slug="adoni-lakshmamma-avva", name_en="Sri Mahayogi Lakshmamma Avva, Adoni", name_te="శ్రీ మహాయోగి లక్ష్మమ్మ అవ్వ, ఆదోని",
        alt_names=["Lakshmamma Avva", "Laxmamma Avva", "Adoni Avva", "Avva temple Adoni"],
        summary="Samadhi shrine of Sri Mahayogi Lakshmamma Avva, the revered saint whom Adoni regards as its guardian.",
        description=("In Adoni stands the samadhi shrine of Sri Mahayogi Lakshmamma Avva, a revered saint (avadhoota) "
                     "known simply as Avva, \"grandmother\". Local accounts say she lived a wandering life in the town "
                     "and that the shrine stands where she lived; many residents regard her as the town's guardian."),
        locality="Adoni", latitude=15.628, longitude=77.275,
        travel=dict(
            deity_en="Sri Mahayogi Lakshmamma Avva (samadhi)", deity_te="శ్రీ మహాయోగి లక్ష్మమ్మ అవ్వ (సమాధి)",
            district="Kurnool", state="Andhra Pradesh",
            highlights_en=["The samadhi shrine of Avva, much loved by the people of Adoni",
                           "A granite welcome arch in her name stands on the Alur road side of Adoni"],
            highlights_te=["ఆదోని ప్రజలు ఎంతో ఆరాధించే అవ్వ సమాధి మందిరం", "ఆదోని ఆలూరు రోడ్డు వైపు అవ్వ పేరుతో రాతి స్వాగత తోరణం"],
            tips_en=["Adoni is a short trip from Pattikonda and combines well with Urukunda and Mantralayam."] + COMMON_TIPS_EN,
            tips_te=["ఆదోని పత్తికొండకు దగ్గర; ఉరుకుంద, మంత్రాలయంతో కలిపి వెళ్ళవచ్చు."] + COMMON_TIPS_TE,
            sources=[dict(title="Sri Mahayogi Laxmamma Avva Temple — Holidify (travel guide)",
                          url="https://www.holidify.com/places/kurnool/sri-mahayogi-laxmamma-avva-temple-sightseeing-122533.html"),
                     dict(title="Mahayogi Lakshmamma Avva samadhi, Adoni — Aalayam Kanden (blog)",
                          url="https://aalayamkanden.blogspot.com/2011/12/mahayogi-lakshmamma-avva-samadhi-adoni.html")],
        ),
    ),
    dict(
        slug="urukunda-eranna-swamy", name_en="Urukunda Eranna Swamy Temple", name_te="ఉరుకుంద శ్రీ ఈరన్న స్వామి ఆలయం",
        alt_names=["Urukunda", "Eranna Swamy", "Eeranna Swamy", "Veeranna Swamy", "Urukunda Lakshmi Narasimha"],
        summary="Temple of Sri Lakshmi Narasimha Swamy and Sri Eranna Swamy at Urukunda, thronged during Shravana masam.",
        description=("Urukunda, in Kowthalam mandal towards Mantralayam, is home to a temple run by the AP Endowments "
                     "department. Sri Lakshmi Narasimha Swamy is the main deity, and a silver idol of the sage "
                     "Sri Eranna (Eeranna) Swamy is also in the sanctum. Devotees come in large numbers during "
                     "Shravana masam, when special poojas are held for the whole month."),
        locality="Urukunda, Kowthalam mandal", latitude=None, longitude=None,
        travel=dict(
            deity_en="Sri Lakshmi Narasimha Swamy and Sri Eranna Swamy", deity_te="శ్రీ లక్ష్మీ నరసింహ స్వామి, శ్రీ ఈరన్న స్వామి",
            district="Kurnool", state="Andhra Pradesh",
            highlights_en=["Silver idol of Sri Eranna Swamy in the sanctum",
                           "A month of special poojas and abhishekams in Shravana masam"],
            highlights_te=["గర్భగుడిలో శ్రీ ఈరన్న స్వామి వెండి విగ్రహం", "శ్రావణ మాసం నెల రోజులు ప్రత్యేక పూజలు, అభిషేకాలు"],
            festivals=[dict(name_en="Shravana masam poojas", name_te="శ్రావణ మాస పూజలు", when="July–August, all month")],
            tips_en=["Shravana masam, and its Mondays in particular, draw very large crowds."] + COMMON_TIPS_EN,
            tips_te=["శ్రావణ మాసంలో, ముఖ్యంగా సోమవారాల్లో, భారీ రద్దీ ఉంటుంది."] + COMMON_TIPS_TE,
            sources=[dict(title="Utsav (Government of India) — Special pooja in Shravana masam, Urukunda",
                          url="https://utsav.gov.in/view-event/sri-lakshmi-narashima-swamy-temple-eranna-urukunda-v-kowthalam-m-special-pooja-in-sharavana-maasam")],
        ),
    ),
]

FORTS = [
    dict(
        slug="gooty-fort", name_en="Gooty Fort", name_te="గుత్తి కోట",
        alt_names=["Gooty", "Gutti fort", "Gutti kota", "Murari Rao fort"],
        summary="One of the old hill forts of Rayalaseema, held by Murari Rao and besieged by Hyder Ali in 1775.",
        description=("Gooty Fort crowns a rocky hill above the town of Gooty. The Maratha general Murari Rao took it "
                     "in the mid-18th century and made it his home; in 1775 Hyder Ali of Mysore besieged it, and "
                     "Murari Rao surrendered when the fort ran out of water. It later passed to the East India "
                     "Company. Sir Thomas Munro, Governor of Madras, who died at Pattikonda in 1827, is buried "
                     "in the cemetery at the foot of the hill."),
        locality="Gooty", latitude=15.118, longitude=77.640,
        travel=dict(
            district="Anantapur", state="Andhra Pradesh",
            highlights_en=["Fortifications climbing the hill in rings, with gateways along the path",
                           "Murari Rao's seat, a pavilion on the cliff edge with a view over Gooty",
                           "Sir Thomas Munro's grave in the cemetery at the foot of the hill, a link with Pattikonda's history"],
            highlights_te=["కొండపైకి వలయాలుగా ఎక్కే కోట గోడలు, దారిలో ద్వారాలు",
                           "కొండ అంచున మురారిరావు కూర్చునే మండపం — గుత్తి పట్టణం దృశ్యం",
                           "కొండ దిగువ స్మశానంలో సర్ థామస్ మన్రో సమాధి — పత్తికొండ చరిత్రతో సంబంధం"],
            tips_en=["The climb is long and steep with little shade: start early, wear good shoes and carry plenty of water.",
                     "Go with company and come down well before dark."],
            tips_te=["ఎక్కడం పొడవుగా, నిటారుగా ఉంటుంది, నీడ తక్కువ: ఉదయాన్నే బయలుదేరండి, మంచి చెప్పులు వేసుకోండి, సరిపడా నీళ్లు తీసుకెళ్లండి.",
                     "తోడుగా వెళ్ళండి, చీకటి పడక ముందే దిగండి."],
            sources=[dict(title="Gooty Fort — Wikipedia", url=WIKI + "Gooty_Fort"),
                     dict(title="Anantapuramu district (official site) — Gooty Fort", url="https://ananthapuramu.ap.gov.in/?p=40557")],
        ),
    ),
]

# Temples in Pattikonda town. Names come from unofficial directories, so they are seeded as
# DRAFTS for editors to check, complete (hours, deity, pujas, festivals) and publish.
TOWN_TEMPLES = [
    ("sri-kasi-visweswara-swamy-temple", "Sri Kasi Visweswara Swamy Temple", "శ్రీ కాశీ విశ్వేశ్వర స్వామి ఆలయం"),
    ("sri-ramalingeswara-swamy-temple", "Sri Ramalingeswara Swamy Temple", "శ్రీ రామలింగేశ్వర స్వామి ఆలయం"),
    ("sri-siddeswara-swamy-temple", "Sri Siddeswara Swamy Temple", "శ్రీ సిద్ధేశ్వర స్వామి ఆలయం"),
    ("sri-veerabhadra-swamy-temple", "Sri Veerabhadra Swamy Temple", "శ్రీ వీరభద్ర స్వామి ఆలయం"),
    ("sri-bhakta-anjaneya-swamy-temple", "Sri Bhakta Anjaneya Swamy Temple", "శ్రీ భక్త ఆంజనేయ స్వామి ఆలయం"),
    ("sri-rama-temple-pattikonda", "Sri Rama Temple", "శ్రీ రామాలయం"),
    ("sai-baba-temple-pattikonda", "Sai Baba Temple", "సాయిబాబా ఆలయం"),
]
TOWN_TEMPLE_SOURCE = ("Unofficial temple directories (shaivam.org, justdial, onefivenine, mapcarta); "
                      "check the name, location and whether it is in Pattikonda town before publishing")

TRIPS = [
    dict(slug="kasapuram-day-trip", sort_order=5, days=1, stops=["kasapuram"],
         title_en="Half-day trip to Kasapuram", title_te="కసాపురం అర్ధ రోజు యాత్ర",
         summary_en="The closest of the well-known temples: darshan of Sri Nettikanti Anjaneya Swamy near Guntakal.",
         summary_te="దగ్గరలోని ప్రసిద్ధ ఆలయం: గుంతకల్ సమీపంలో శ్రీ నెట్టికంటి ఆంజనేయ స్వామి దర్శనం."),
    dict(slug="kasapuram-gooty-fort", sort_order=7, days=1, stops=["kasapuram", "gooty-fort"],
         title_en="Kasapuram and Gooty Fort", title_te="కసాపురం, గుత్తి కోట",
         summary_en="Morning darshan of Sri Nettikanti Anjaneya Swamy at Kasapuram, then the climb to Gooty Fort and Sir Thomas Munro's grave below it.",
         summary_te="ఉదయం కసాపురంలో శ్రీ నెట్టికంటి ఆంజనేయ స్వామి దర్శనం, తర్వాత గుత్తి కోట ఎక్కడం, కొండ దిగువన సర్ థామస్ మన్రో సమాధి.",
         notes_en="Climb the fort early in the day; it is hot and exposed by noon.",
         notes_te="కోటను ఉదయాన్నే ఎక్కండి; మధ్యాహ్నానికి ఎండ ఎక్కువ, నీడ ఉండదు."),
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
    dict(slug="adoni-urukunda-mantralayam", sort_order=15, days=1,
         stops=["adoni-lakshmamma-avva", "urukunda-eranna-swamy", "mantralayam"],
         title_en="Adoni Avva, Urukunda and Mantralayam", title_te="ఆదోని అవ్వ, ఉరుకుంద, మంత్రాలయం",
         summary_en="A full day of darshan close to home: Lakshmamma Avva at Adoni, Sri Eranna Swamy at Urukunda, then Sri Raghavendra Swamy at Mantralayam.",
         summary_te="దగ్గరలోనే ఒక రోజు దర్శనం: ఆదోనిలో లక్ష్మమ్మ అవ్వ, ఉరుకుందలో శ్రీ ఈరన్న స్వామి, తర్వాత మంత్రాలయంలో శ్రీ రాఘవేంద్ర స్వామి.",
         notes_en="During Shravana masam Urukunda is very crowded; allow extra time.",
         notes_te="శ్రావణ మాసంలో ఉరుకుందలో చాలా రద్దీ ఉంటుంది; ఎక్కువ సమయం కేటాయించండి."),
    dict(slug="mantralayam-alampur", sort_order=40, days=2, stops=["mantralayam", "jogulamba-alampur"],
         title_en="Mantralayam and Jogulamba (Alampur)", title_te="మంత్రాలయం, జోగులాంబ (అలంపూర్)",
         summary_en="Sri Raghavendra Swamy at Mantralayam, then the Shakti Peetha of Jogulamba and the Navabrahma temples at Alampur.",
         summary_te="మంత్రాలయంలో శ్రీ రాఘవేంద్ర స్వామి, తర్వాత అలంపూర్‌లో జోగులాంబ శక్తి పీఠం, నవబ్రహ్మ ఆలయాలు."),
]


# Opening hours found on 24 Nov 2026. Shown with their source and check date; only Mantralayam's
# come from the institution itself. Specs use app.hours syntax.
TIMINGS_CHECKED = "2026-11-24"
TIMINGS = {
    "mantralayam": dict(
        spec="Daily 06:00-14:00, 16:00-20:30", official=True,
        source=dict(title="Sri Raghavendra Swamy Matha, Mantralayam (official site)", url="https://www.srsmatha.org/contact.php"),
        official_url="https://www.srsmatha.org/",
        note_en="Swamiji usually gives blessings around 10:00–11:30 am and 6:30–8:30 pm (official site).",
        note_te="స్వామీజీ సాధారణంగా ఉదయం 10:00–11:30, సాయంత్రం 6:30–8:30 మధ్య ఆశీర్వచనం ఇస్తారు (అధికారిక సైట్)."),
    "srisailam": dict(
        spec="Daily 04:30-15:30, 18:00-21:00",
        source=dict(title="Trawell and Yatradham temple guides (third-party)", url="https://trawell.in/andhra/srisailam/mallikarjuna-swamy-temple"),
        official_url="https://www.srisailadevasthanam.org/",
        note_en="The temple has recently revised some darshan slots, including Sparsha Darshan. Check the official site or aptemples.ap.gov.in before you go.",
        note_te="స్పర్శ దర్శనం సహా కొన్ని దర్శన సమయాలను ఆలయం ఇటీవల మార్చింది. వెళ్ళే ముందు అధికారిక సైట్ లేదా aptemples.ap.gov.in చూడండి."),
    "mahanandi": dict(
        spec="Daily 05:30-21:00", phone="08514 234726",
        source=dict(title="Temple guides (third-party; other listings differ)", url="https://hindupad.com/mahanandi-temple-timings-daily-pujas-sevas/"),
        note_en="Darshan and seva tickets are sold only at the temple counters; avoid touts.",
        note_te="దర్శన, సేవ టికెట్లు ఆలయ కౌంటర్లలోనే అమ్ముతారు; దళారులను నమ్మవద్దు."),
    "yaganti": dict(
        spec="Daily 06:00-13:00, 15:00-20:00",
        source=dict(title="Holidify, Trawell and Yatradham guides (third-party)", url="https://trawell.in/andhra/yaganti/uma-maheshwara-temple"),
        note_en="The caves may keep shorter hours than the temple.", note_te="గుహల సమయాలు ఆలయం కంటే తక్కువగా ఉండవచ్చు."),
    "ahobilam": dict(
        spec="Daily 06:30-13:00, 15:00-20:00",
        rows=[{"label": "Lower Ahobilam", "value": "6:30 am – 1:00 pm, 3:00 – 8:00 pm"},
              {"label": "Upper Ahobilam", "value": "7:00 am – 1:00 pm, 2:00 – 7:00 pm"},
              {"label": "Other Nava Narasimha shrines", "value": "about 9:00 am – 4:00 pm"}],
        official=True, checked="2026-12-22", replaces="https://www.holidify.com/places/anantapur/ahobilam-temple-sightseeing-4064.html",
        source=dict(title="Ahobilam temple, AP Endowments Department (official site)", url="https://tms.ap.gov.in/LNAHBM/cnt/about-temple"),
        official_url="https://tms.ap.gov.in/LNAHBM/cnt/about-temple",
        note_en="“Open now” follows Lower Ahobilam. Upper Ahobilam is about 8 km away and partly reached on foot.",
        note_te="“ఇప్పుడు తెరిచి ఉంది” దిగువ అహోబిలం ప్రకారం. ఎగువ అహోబిలం సుమారు 8 కి.మీ దూరం, కొంత దూరం నడవాలి."),
    "jogulamba-alampur": dict(
        spec="Daily 07:00-13:00, 14:00-20:30",
        source=dict(title="Trawell and Yatradham guides (third-party)", url="https://www.trawell.in/telangana/alampur/jogulamba-temple")),
    "kasapuram": dict(
        spec="Daily 04:30-12:30, 14:00-20:30",
        source=dict(title="Templesinindiainfo (third-party, single source)", url="https://templesinindiainfo.com/?p=15180")),
    "urukunda-eranna-swamy": dict(
        spec="Daily 04:00-20:00", phone="94910 00738",
        source=dict(title="Templesinindiainfo (third-party, single source)", url="https://templesinindiainfo.com/?p=16488"),
        note_en="Phone number from the Endowments department listing; call to confirm, especially in Shravana masam.",
        note_te="ఫోన్ నంబర్ దేవాదాయ శాఖ జాబితా నుండి; ముఖ్యంగా శ్రావణ మాసంలో కాల్ చేసి నిర్ధారించుకోండి."),
    "gooty-fort": dict(
        spec="Daily 06:00-18:00",
        source=dict(title="Gosahin and India-guide (third-party)", url="https://www.gosahin.com/places-to-visit/gooty-fort"),
        note_en="Listed entry fees differ between sources, so we don't show one.",
        note_te="ప్రవేశ రుసుము వివిధ ఆధారాల్లో వేరుగా ఉంది, కాబట్టి చూపించడం లేదు."),
}
