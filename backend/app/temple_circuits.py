"""Temple circuits for every town and city.

One regional list of well-known temples (Pattikonda's sourced destinations in app/visit_content.py, plus
the ones below for Anantapur district and around Bengaluru) and a list of circuits made of them. Each
town gets the circuits whose temples are all within reach (MAX_KM in a straight line), with the stops
ordered nearest-first from that town and the number of days worked out from the distance. The temples
are added to the town as "places to visit" with their sources, like Pattikonda's. Nothing is ever
overwritten: a circuit or temple an editor has changed (or hidden) stays as they left it, and
Pattikonda keeps its own hand-written circuits.

Descriptions keep to what the cited pages state. Coordinates are approximate (for distances only);
darshan timings are not given for the new temples, visitors are asked to check with the temple.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from .visit_content import COMMON_TIPS_EN, COMMON_TIPS_TE, DESTINATIONS, WIKI

MAX_KM = 220  # farthest stop from the town, straight line
ROAD_FACTOR = 1.3  # roads are longer than the straight line
ONE_DAY_ROAD_KM = 450
SOURCE = "Public references (see sources on the page); not yet checked locally"

# Temples the other towns need. Kannada names for Bengaluru's pages (its second language).
MORE_TEMPLES: list[dict] = [
    dict(
        slug="lepakshi", name_en="Veerabhadra Temple, Lepakshi", name_te="లేపాక్షి వీరభద్ర ఆలయం", name_kn="ಲೇಪಾಕ್ಷಿ ವೀರಭದ್ರ ದೇವಾಲಯ",
        alt_names=["Lepakshi", "Lepakshi temple", "Veerabhadra temple"],
        summary="16th-century Vijayanagara-style temple of Veerabhadra, with a large monolithic Nandi nearby.",
        description=("The Veerabhadra temple at Lepakshi is dedicated to Veerabhadra, a fierce form of Shiva. It was built "
                     "in the 16th century in the Vijayanagara style. About 200 m from the temple is a large Nandi carved "
                     "from a single block of stone."),
        locality="Lepakshi", latitude=13.8018, longitude=77.6095,
        travel=dict(
            deity_en="Veerabhadra (a form of Shiva)", deity_te="వీరభద్ర స్వామి (శివుని రూపం)",
            district="Sri Sathya Sai", state="Andhra Pradesh",
            highlights_en=["The 16th-century Vijayanagara-style temple", "The large monolithic Nandi, about 200 m away"],
            highlights_te=["16వ శతాబ్దపు విజయనగర శైలి ఆలయం", "సుమారు 200 మీటర్ల దూరంలో ఏకశిలా పెద్ద నంది"],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Veerabhadra Temple, Lepakshi — Wikipedia", url=WIKI + "Veerabhadra_Temple,_Lepakshi")],
        ),
    ),
    dict(
        slug="tadipatri-bugga-ramalingeswara", name_en="Bugga Ramalingeswara Swamy Temple, Tadipatri",
        name_te="బుగ్గ రామలింగేశ్వర స్వామి ఆలయం, తాడిపత్రి",
        alt_names=["Bugga Ramalingeswara", "Tadipatri Shiva temple"],
        summary="Shiva temple in Tadipatri built around 1490–1509, known for its musical pillars.",
        description=("A temple of Shiva in Tadipatri, built between about 1490 and 1509 by Pemmasani Ramalinga Nayudu I. "
                     "The linga is held to be swayambhu (self-manifested). Seven of its pillars give musical notes when "
                     "struck; the gopurams were never finished."),
        locality="Tadipatri", latitude=14.9184, longitude=78.0101,
        travel=dict(
            deity_en="Sri Ramalingeswara Swamy (Shiva)", deity_te="శ్రీ రామలింగేశ్వర స్వామి",
            district="Anantapur", state="Andhra Pradesh",
            highlights_en=["Seven pillars that give musical notes (saptaswara) when struck", "Unfinished gopurams"],
            highlights_te=["తడితే సప్తస్వరాలు పలికే ఏడు స్తంభాలు", "పూర్తికాని గోపురాలు"],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Bugga Ramalingeswara Swamy Temple — Wikipedia", url=WIKI + "Bugga_Ramalingeswara_Swamy_Temple")],
        ),
    ),
    dict(
        slug="tadipatri-chintalarayaswami", name_en="Chintala Venkataramana Temple, Tadipatri",
        name_te="చింతల వెంకటరమణ ఆలయం, తాడిపత్రి",
        alt_names=["Chintalarayaswami Temple", "Chintala Venkataramana"],
        summary="Mid-16th-century Vijayanagara temple of Venkateswara in Tadipatri.",
        description=("A temple of Venkateswara (a form of Vishnu), also called Chintala Venkataramana, built in the mid-16th "
                     "century during the Vijayanagara empire by Pemmasani Timmanayudu II, in the Dravidian style. Its "
                     "Garuda Mandapa has carved granite wheels."),
        locality="Tadipatri", latitude=None, longitude=None,
        travel=dict(
            deity_en="Sri Venkateswara (Chintala Venkataramana)", deity_te="శ్రీ వెంకటేశ్వర స్వామి (చింతల వెంకటరమణ)",
            district="Anantapur", state="Andhra Pradesh",
            highlights_en=["The Garuda Mandapa with its carved granite wheels", "Vijayanagara-era entrance towers"],
            highlights_te=["రాతి చక్రాలు చెక్కిన గరుడ మండపం", "విజయనగర కాలపు ప్రవేశ గోపురాలు"],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Chintalarayaswami Temple — Wikipedia", url=WIKI + "Chintalarayaswami_Temple")],
        ),
    ),
    dict(
        slug="bhoga-nandeeshwara", name_en="Bhoga Nandeeshwara Temple, Nandi", name_te="భోగ నందీశ్వర ఆలయం, నంది",
        name_kn="ಭೋಗ ನಂದೀಶ್ವರ ದೇವಾಲಯ, ನಂದಿ",
        alt_names=["Bhoganandishwara", "Nandi temple", "Nandi Hills temple"],
        summary="9th–10th-century Shiva temple at Nandi village, at the foot of Nandi Hills.",
        description=("Twin Shiva temples at Nandi village in Chikkaballapura district, variously dated to the 9th–10th "
                     "century. It is described as the oldest surviving temple in the Nolambavadi style in Karnataka."),
        locality="Nandi", latitude=13.3868, longitude=77.6980,
        travel=dict(
            deity_en="Shiva (Bhoga Nandeeshwara and Arunachaleswara)", deity_te="శివుడు (భోగ నందీశ్వర, అరుణాచలేశ్వర)",
            district="Chikkaballapura", state="Karnataka",
            highlights_en=["Twin shrines of Bhoga Nandeeshwara and Arunachaleswara", "The large sabha-mandapa"],
            highlights_te=["భోగ నందీశ్వర, అరుణాచలేశ్వర జంట ఆలయాలు", "విశాలమైన సభా మండపం"],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Bhoganandishwara Temple — Wikipedia", url=WIKI + "Bhoganandishwara_Temple")],
        ),
    ),
    dict(
        slug="ghati-subramanya", name_en="Ghati Subramanya", name_te="ఘాటి సుబ్రహ్మణ్య", name_kn="ಘಾಟಿ ಸುಬ್ರಹ್ಮಣ್ಯ",
        alt_names=["Ghati Subramanya temple", "Ghati"],
        summary="Temple of Lord Subramanya near Doddaballapura, with Lord Narasimha on the rear of the idol.",
        description=("A temple of Lord Subramanya (Karthikeya) near Doddaballapura, with a recorded history of more than "
                     "600 years. The idol shows Subramanya with a seven-headed cobra and Lord Narasimha on its rear side. "
                     "A cattle fair is held here in December."),
        locality="Ghati Subramanya", latitude=13.4086, longitude=77.5286,
        travel=dict(
            deity_en="Sri Subramanya, with Sri Narasimha", deity_te="శ్రీ సుబ్రహ్మణ్య స్వామి, శ్రీ నరసింహ స్వామి",
            district="Bengaluru North", state="Karnataka",
            highlights_en=["The idol of Subramanya with Narasimha on its rear side", "The December cattle fair"],
            highlights_te=["వెనుక వైపు నరసింహ స్వామితో సుబ్రహ్మణ్య విగ్రహం", "డిసెంబర్‌లో పశువుల జాతర"],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Ghati Subramanya — Wikipedia", url=WIKI + "Ghati_Subramanya")],
        ),
    ),
    dict(
        slug="melukote-cheluvanarayana", name_en="Cheluvanarayana Swamy Temple, Melukote", name_te="చెలువనారాయణ స్వామి ఆలయం, మేలుకోటె",
        name_kn="ಚೆಲುವನಾರಾಯಣ ಸ್ವಾಮಿ ದೇವಾಲಯ, ಮೇಲುಕೋಟೆ",
        alt_names=["Melukote", "Melkote", "Cheluvanarayana"],
        summary="Temple of Cheluvanarayana Swamy, a form of Vishnu, at Melukote in Mandya district.",
        description=("A temple of Cheluvanarayana Swamy, a form of Vishnu, at Melukote (Melkote) in Mandya district. It "
                     "dates from the early 12th century, in the time of the Hoysala king Vishnuvardhana, and is counted "
                     "among the 108 Abhimana Kshethrams."),
        locality="Melukote", latitude=12.6602, longitude=76.6475,
        travel=dict(
            deity_en="Sri Cheluvanarayana Swamy (Vishnu)", deity_te="శ్రీ చెలువనారాయణ స్వామి (విష్ణువు)",
            district="Mandya", state="Karnataka",
            highlights_en=["One of the 108 Abhimana Kshethrams"], highlights_te=["108 అభిమాన క్షేత్రాలలో ఒకటి"],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Cheluvanarayana Swamy Temple — Wikipedia", url=WIKI + "Cheluvanarayana_Swamy_Temple")],
        ),
    ),
    dict(
        slug="srirangapatna-ranganathaswamy", name_en="Ranganathaswamy Temple, Srirangapatna",
        name_te="రంగనాథస్వామి ఆలయం, శ్రీరంగపట్నం", name_kn="ರಂಗನಾಥಸ್ವಾಮಿ ದೇವಾಲಯ, ಶ್ರೀರಂಗಪಟ್ಟಣ",
        alt_names=["Srirangapatna", "Srirangapatna temple", "Ranganatha"],
        summary="Temple of Lord Ranganatha at Srirangapatna, first built in 894 CE.",
        description=("A temple of Lord Ranganatha, a form of Vishnu, at Srirangapatna in Mandya district. An inscription at "
                     "the temple records that it was built in 894 CE by a chief under the Western Ganga dynasty; later "
                     "rulers added to it, and its entrance tower is in the Vijayanagara style."),
        locality="Srirangapatna", latitude=12.4248, longitude=76.6797,
        travel=dict(
            deity_en="Sri Ranganatha (Vishnu)", deity_te="శ్రీ రంగనాథ స్వామి (విష్ణువు)",
            district="Mandya", state="Karnataka",
            highlights_en=["The 894 CE foundation inscription", "The Vijayanagara-style entrance gopura"],
            highlights_te=["క్రీ.శ. 894 నాటి శాసనం", "విజయనగర శైలి ప్రవేశ గోపురం"],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Ranganathaswamy Temple, Srirangapatna — Wikipedia", url=WIKI + "Ranganathaswamy_Temple,_Srirangapatna")],
        ),
    ),
    dict(
        slug="kanaka-durga-vijayawada", name_en="Kanaka Durga Temple, Vijayawada", name_te="కనకదుర్గ ఆలయం, విజయవాడ",
        alt_names=["Kanaka Durga", "Durga temple Vijayawada", "Indrakeeladri", "Sri Durga Malleswara Swamyvarla Devasthanam"],
        summary="Temple of Goddess Kanaka Durga on Indrakeeladri hill, on the banks of the Krishna in Vijayawada.",
        description=("Officially Sri Durga Malleswara Swamyvarla Devasthanam, the temple is dedicated to Kanaka Durga and "
                     "stands on the Indrakeeladri hill on the banks of the Krishna River in Vijayawada. The deity is "
                     "shown in her eight-armed form, standing over the demon Mahishasura."),
        locality="Vijayawada", latitude=16.5190, longitude=80.6215,
        travel=dict(
            deity_en="Goddess Kanaka Durga", deity_te="శ్రీ కనకదుర్గ అమ్మవారు",
            district="NTR", state="Andhra Pradesh",
            highlights_en=["Indrakeeladri hill above the Krishna River", "The eight-armed form of the goddess"],
            highlights_te=["కృష్ణా నది ఒడ్డున ఇంద్రకీలాద్రి కొండ", "ఎనిమిది చేతుల అమ్మవారి రూపం"],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Kanaka Durga Temple — Wikipedia", url=WIKI + "Kanaka_Durga_Temple")],
        ),
    ),
    dict(
        slug="simhachalam", name_en="Varaha Lakshmi Narasimha Temple, Simhachalam",
        name_te="శ్రీ వరాహ లక్ష్మీ నరసింహ స్వామి ఆలయం, సింహాచలం",
        alt_names=["Simhachalam", "Simhachalam temple", "Varaha Narasimha"],
        summary="13th-century temple of Varaha Narasimha on the Simhachalam hills in Visakhapatnam.",
        description=("A temple of Vishnu, worshipped as Varaha Narasimha, on the Simhachalam hill range in Visakhapatnam. "
                     "The present temple was built in the Kalinga style in the 13th century under the Eastern Ganga king "
                     "Narasingha Deva I and consecrated in 1268. Except on Akshaya Tritiya, the idol is covered with "
                     "sandalwood paste all year."),
        locality="Visakhapatnam", latitude=17.7664, longitude=83.2505,
        travel=dict(
            deity_en="Sri Varaha Lakshmi Narasimha Swamy (Vishnu)", deity_te="శ్రీ వరాహ లక్ష్మీ నరసింహ స్వామి",
            district="Visakhapatnam", state="Andhra Pradesh",
            highlights_en=["The 13th-century Kalinga-style temple", "Nijaroopa darshan on Akshaya Tritiya, when the sandalwood paste is removed"],
            highlights_te=["13వ శతాబ్దపు కళింగ శైలి ఆలయం", "అక్షయ తృతీయ నాడు చందనం తీసి నిజరూప దర్శనం"],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Varaha Lakshmi Narasimha temple, Simhachalam — Wikipedia",
                          url=WIKI + "Varaha_Lakshmi_Narasimha_temple,_Simhachalam")],
        ),
    ),
    dict(
        slug="annavaram-satyanarayana", name_en="Sri Veera Venkata Satyanarayana Swamy Temple, Annavaram",
        name_te="శ్రీ వీర వెంకట సత్యనారాయణ స్వామి ఆలయం, అన్నవరం",
        alt_names=["Annavaram", "Annavaram temple", "Satyanarayana Swamy temple"],
        summary="Temple of Lord Satyanarayana on Ratnagiri hill at Annavaram, known for the Satyanarayana Vratam.",
        description=("The temple of Lord Satyanarayana, a form of Vishnu, stands on Ratnagiri hill at Annavaram in "
                     "Kakinada district. It was first built in 1891 and rebuilt in 1933–34. Its collective Satyanarayana "
                     "Vratam draws thousands of devotees, above all in the month of Karthika. Annavaram is about 120 km "
                     "from Visakhapatnam on National Highway 16 and has a railway station."),
        locality="Annavaram", latitude=17.28336, longitude=82.40253,
        travel=dict(
            deity_en="Sri Veera Venkata Satyanarayana Swamy (Vishnu)", deity_te="శ్రీ వీర వెంకట సత్యనారాయణ స్వామి",
            district="Kakinada", state="Andhra Pradesh",
            highlights_en=["Ratnagiri hill", "The collective Satyanarayana Vratam, busiest in Karthika masam"],
            highlights_te=["రత్నగిరి కొండ", "సామూహిక సత్యనారాయణ వ్రతం, కార్తీక మాసంలో ఎక్కువ రద్దీ"],
            tips_en=COMMON_TIPS_EN, tips_te=COMMON_TIPS_TE,
            sources=[dict(title="Annavaram — Wikipedia", url=WIKI + "Annavaram")],
        ),
    ),
]

# Kannada names of temples that are within reach of a Kannada-speaking town.
KN_NAMES: dict[str, str] = {}

# A circuit: slug, stops (temple slugs), smallest number of days, titles and a summary that doesn't
# depend on where you start. The slugs of the first six are Pattikonda's, so it never gets a copy.
CIRCUITS: list[dict] = [
    dict(slug="mantralayam-day-trip", stops=["mantralayam"], days=1, sort_order=10,
         title_en="Day trip to Mantralayam", title_te="మంత్రాలయం ఒక్క రోజు యాత్ర",
         summary_en="Darshan at the Brindavana of Sri Raghavendra Swamy and the Tungabhadra ghats.",
         summary_te="శ్రీ రాఘవేంద్ర స్వామి బృందావన దర్శనం, తుంగభద్ర ఘాట్లు."),
    dict(slug="kasapuram-day-trip", stops=["kasapuram"], days=1, sort_order=5,
         title_en="Trip to Kasapuram", title_te="కసాపురం యాత్ర",
         summary_en="Darshan of Sri Nettikanti Anjaneya Swamy at Kasapuram, near Guntakal.",
         summary_te="గుంతకల్ సమీపంలో కసాపురంలో శ్రీ నెట్టికంటి ఆంజనేయ స్వామి దర్శనం."),
    dict(slug="adoni-urukunda-mantralayam", stops=["adoni-lakshmamma-avva", "urukunda-eranna-swamy", "mantralayam"], days=1, sort_order=15,
         title_en="Adoni Avva, Urukunda and Mantralayam", title_te="ఆదోని అవ్వ, ఉరుకుంద, మంత్రాలయం",
         summary_en="Lakshmamma Avva at Adoni, Sri Eranna Swamy at Urukunda and Sri Raghavendra Swamy at Mantralayam.",
         summary_te="ఆదోనిలో లక్ష్మమ్మ అవ్వ, ఉరుకుందలో శ్రీ ఈరన్న స్వామి, మంత్రాలయంలో శ్రీ రాఘవేంద్ర స్వామి.",
         notes_en="During Shravana masam Urukunda is very crowded; allow extra time.",
         notes_te="శ్రావణ మాసంలో ఉరుకుందలో చాలా రద్దీ ఉంటుంది; ఎక్కువ సమయం కేటాయించండి."),
    dict(slug="nandyal-temple-circuit", stops=["yaganti", "mahanandi", "ahobilam"], days=2, sort_order=20,
         title_en="Yaganti, Mahanandi and Ahobilam", title_te="యాగంటి, మహానంది, అహోబిలం",
         summary_en="Shiva at Yaganti and Mahanandi, and Lord Narasimha at Ahobilam: three of Nandyal district's best-known temples.",
         summary_te="యాగంటి, మహానందిలో శివుడు, అహోబిలంలో నరసింహ స్వామి: నంద్యాల జిల్లాలోని మూడు ప్రసిద్ధ ఆలయాలు.",
         notes_en="Ahobilam's nine shrines need most of a day on their own; many travellers stay a night nearby.",
         notes_te="అహోబిలంలోని తొమ్మిది క్షేత్రాలకే దాదాపు ఒక రోజు పడుతుంది; చాలామంది దగ్గరలో ఒక రాత్రి ఉంటారు."),
    dict(slug="srisailam-trip", stops=["mahanandi", "srisailam"], days=2, sort_order=30,
         title_en="Mahanandi and Srisailam", title_te="మహానంది, శ్రీశైలం",
         summary_en="Mahanandi, then darshan of Sri Mallikarjuna and Bhramaramba at Srisailam.",
         summary_te="మహానంది, తర్వాత శ్రీశైలంలో శ్రీ మల్లికార్జున, భ్రమరాంబ దర్శనం.",
         notes_en="The last part of the road runs through the Nallamala forest; plan to travel in daylight.",
         notes_te="చివరి దారి నల్లమల అడవి గుండా వెళ్తుంది; పగటిపూట ప్రయాణించండి."),
    dict(slug="mantralayam-alampur", stops=["mantralayam", "jogulamba-alampur"], days=2, sort_order=40,
         title_en="Mantralayam and Jogulamba (Alampur)", title_te="మంత్రాలయం, జోగులాంబ (అలంపూర్)",
         summary_en="Sri Raghavendra Swamy at Mantralayam, then the Shakti Peetha of Jogulamba and the Navabrahma temples at Alampur.",
         summary_te="మంత్రాలయంలో శ్రీ రాఘవేంద్ర స్వామి, తర్వాత అలంపూర్‌లో జోగులాంబ శక్తి పీఠం, నవబ్రహ్మ ఆలయాలు."),
    dict(slug="lepakshi-day-trip", stops=["lepakshi"], days=1, sort_order=50,
         title_en="Day trip to Lepakshi", title_te="లేపాక్షి ఒక్క రోజు యాత్ర", title_kn="ಲೇಪಾಕ್ಷಿಗೆ ಒಂದು ದಿನದ ಪ್ರವಾಸ",
         summary_en="The 16th-century Veerabhadra temple and the great monolithic Nandi.",
         summary_te="16వ శతాబ్దపు వీరభద్ర ఆలయం, ఏకశిలా పెద్ద నంది.",
         summary_kn="16ನೇ ಶತಮಾನದ ವೀರಭದ್ರ ದೇವಾಲಯ ಮತ್ತು ಏಕಶಿಲೆಯ ದೊಡ್ಡ ನಂದಿ."),
    dict(slug="tadipatri-temples", stops=["tadipatri-bugga-ramalingeswara", "tadipatri-chintalarayaswami"], days=1, sort_order=55,
         title_en="Tadipatri's two temples", title_te="తాడిపత్రి రెండు ఆలయాలు",
         summary_en="Bugga Ramalingeswara, with its musical pillars, and the Vijayanagara temple of Chintala Venkataramana.",
         summary_te="సప్తస్వర స్తంభాల బుగ్గ రామలింగేశ్వర ఆలయం, విజయనగర కాలపు చింతల వెంకటరమణ ఆలయం."),
    dict(slug="nandi-ghati-subramanya", stops=["bhoga-nandeeshwara", "ghati-subramanya"], days=1, sort_order=60,
         title_en="Bhoga Nandeeshwara and Ghati Subramanya", title_te="భోగ నందీశ్వర, ఘాటి సుబ్రహ్మణ్య",
         title_kn="ಭೋಗ ನಂದೀಶ್ವರ ಮತ್ತು ಘಾಟಿ ಸುಬ್ರಹ್ಮಣ್ಯ",
         summary_en="The old Shiva temples at Nandi village, then Lord Subramanya at Ghati.",
         summary_te="నంది గ్రామంలోని పురాతన శివాలయాలు, తర్వాత ఘాటిలో సుబ్రహ్మణ్య స్వామి.",
         summary_kn="ನಂದಿ ಗ್ರಾಮದ ಪುರಾತನ ಶಿವ ದೇವಾಲಯಗಳು, ನಂತರ ಘಾಟಿಯಲ್ಲಿ ಸುಬ್ರಹ್ಮಣ್ಯ ಸ್ವಾಮಿ."),
    dict(slug="srirangapatna-melukote", stops=["srirangapatna-ranganathaswamy", "melukote-cheluvanarayana"], days=1, sort_order=65,
         title_en="Srirangapatna and Melukote", title_te="శ్రీరంగపట్నం, మేలుకోటె", title_kn="ಶ್ರೀರಂಗಪಟ್ಟಣ ಮತ್ತು ಮೇಲುಕೋಟೆ",
         summary_en="Lord Ranganatha at Srirangapatna, then Cheluvanarayana Swamy at Melukote.",
         summary_te="శ్రీరంగపట్నంలో రంగనాథ స్వామి, తర్వాత మేలుకోటెలో చెలువనారాయణ స్వామి.",
         summary_kn="ಶ್ರೀರಂಗಪಟ್ಟಣದಲ್ಲಿ ರಂಗನಾಥ ಸ್ವಾಮಿ, ನಂತರ ಮೇಲುಕೋಟೆಯಲ್ಲಿ ಚೆಲುವನಾರಾಯಣ ಸ್ವಾಮಿ."),
    dict(slug="kanaka-durga-darshan", stops=["kanaka-durga-vijayawada"], days=1, sort_order=70,
         title_en="Kanaka Durga on Indrakeeladri", title_te="ఇంద్రకీలాద్రిపై కనకదుర్గ దర్శనం",
         summary_en="Darshan of Goddess Kanaka Durga on Indrakeeladri hill, above the Krishna at Vijayawada.",
         summary_te="విజయవాడలో కృష్ణా నది పైన ఇంద్రకీలాద్రి కొండపై శ్రీ కనకదుర్గ అమ్మవారి దర్శనం."),
    dict(slug="simhachalam-annavaram", stops=["simhachalam", "annavaram-satyanarayana"], days=1, sort_order=75,
         title_en="Simhachalam and Annavaram", title_te="సింహాచలం, అన్నవరం",
         summary_en="Varaha Narasimha at Simhachalam, then Lord Satyanarayana on Ratnagiri hill at Annavaram.",
         summary_te="సింహాచలంలో వరాహ నరసింహ స్వామి, తర్వాత అన్నవరం రత్నగిరిపై శ్రీ సత్యనారాయణ స్వామి.",
         notes_en="Annavaram is busiest in Karthika masam; allow extra time.",
         notes_te="కార్తీక మాసంలో అన్నవరంలో రద్దీ ఎక్కువ; ఎక్కువ సమయం కేటాయించండి."),
]


def catalogue() -> dict[str, dict]:
    """Every temple circuits can use, by slug (Pattikonda's temple destinations and the ones above)."""
    out = {d["slug"]: d for d in DESTINATIONS if d.get("latitude") is not None or d["slug"] == "urukunda-eranna-swamy"}
    out.update({d["slug"]: d for d in MORE_TEMPLES})
    return out


def _km(a: tuple[float, float], b: tuple[float, float]) -> float:
    from .services import haversine_km

    return haversine_km(a[0], a[1], b[0], b[1])


def plan_for(lat: float, lng: float) -> list[dict]:
    """The circuits within reach of a point, with stops nearest-first and days from the distance."""
    temples = catalogue()
    out = []
    for c in CIRCUITS:
        stops = [temples[s] for s in c["stops"] if s in temples]
        if len(stops) != len(c["stops"]):
            continue
        located = [s for s in stops if s.get("latitude") is not None]
        if not located or max(_km((lat, lng), (s["latitude"], s["longitude"])) for s in located) > MAX_KM:
            continue
        # Nearest-first. A stop without a known location travels with the stop written before it
        # (or after it, when it comes first), so Urukunda stays between Adoni and Mantralayam.
        groups: list[list[dict]] = []
        for st in stops:
            if st.get("latitude") is None and groups:
                groups[-1].append(st)
            else:
                groups.append([st])
        if groups[0][0].get("latitude") is None and len(groups) > 1:
            groups[1] = groups[0] + groups[1]
            groups.pop(0)
        anchor = lambda g: next(x for x in g if x.get("latitude") is not None)  # noqa: E731
        order, here = [], (lat, lng)
        while groups:
            g = min(groups, key=lambda g: _km(here, (anchor(g)["latitude"], anchor(g)["longitude"])))
            groups.remove(g)
            order += g
            here = (anchor(g)["latitude"], anchor(g)["longitude"])
        loop, here = 0.0, (lat, lng)
        for s in order:
            if s.get("latitude") is not None:
                loop += _km(here, (s["latitude"], s["longitude"]))
                here = (s["latitude"], s["longitude"])
        loop += _km(here, (lat, lng))
        days = max(c["days"], 1 if loop * ROAD_FACTOR <= ONE_DAY_ROAD_KM else 2)
        out.append({**c, "stops": [s["slug"] for s in order], "days": days})
    return out


def _temple_row(data: dict, second_lang: str) -> dict:
    """A catalogue temple as Place fields for a town. Kannada towns get the Kannada name and no Telugu text."""
    d = {k: v for k, v in data.items() if k not in ("name_kn",)}
    if second_lang == "kn":
        d["name_te"] = data.get("name_kn") or KN_NAMES.get(data["slug"])
        travel = dict(d.get("travel") or {})
        for k in [k for k in travel if k.endswith("_te")]:
            travel.pop(k)
        for f in travel.get("festivals", []) or []:
            f.pop("name_te", None)
        d["travel"] = travel
    return d


def seed(db: Session) -> None:
    """Add each town's temple circuits (and their temples) if they're missing."""
    from . import locations
    from .models import Category, Place, TripPlan
    from .seed import _seed_timings

    cat = db.scalar(select(Category).where(Category.slug == "temples"))
    if cat is None:
        return
    temples = catalogue()
    for town in locations.everywhere():
        if town.latitude is None or town.longitude is None:
            continue
        with locations.using(town):
            for c in plan_for(town.latitude, town.longitude):
                if db.scalar(select(TripPlan.id).where(TripPlan.slug == c["slug"])):
                    continue
                for slug in c["stops"]:
                    if not db.scalar(select(Place.id).where(Place.slug == slug)):
                        db.add(Place(category=cat, status="published", source=SOURCE, **_temple_row(temples[slug], town.second_lang)))
                db.flush()
                kn = town.second_lang == "kn"
                db.add(TripPlan(slug=c["slug"], title_en=c["title_en"], title_te=c.get("title_kn") if kn else c["title_te"],
                                summary_en=c["summary_en"], summary_te=c.get("summary_kn") if kn else c["summary_te"],
                                notes_en=c.get("notes_en"), notes_te=c.get("notes_kn") if kn else c.get("notes_te"),
                                days=c["days"], stops=c["stops"], sort_order=c["sort_order"], status="published"))
            db.flush()
            _seed_timings(db)
    db.commit()
