"""Telugu for the one-line summaries of places to visit: slug → (the English it translates, Telugu). It is used only
while the English is still the one here, so an editor's new summary is never shown beside an old translation.
Waiting for a native reader."""

SUMMARY: dict[str, tuple[str, str]] = {
    "adoni-lakshmamma-avva": (
        "Samadhi shrine of Sri Mahayogi Lakshmamma Avva, the revered saint whom Adoni regards as its guardian.",
        "ఆదోని ప్రజలు తమ రక్షకురాలిగా కొలిచే సాధ్వి శ్రీ మహాయోగి లక్ష్మమ్మ అవ్వ సమాధి మందిరం."),
    "ahobilam": (
        "Nine shrines of Lord Narasimha (Nava Narasimha) in the forests of the Nallamala hills.",
        "నల్లమల కొండల అడవుల్లో తొమ్మిది నరసింహ స్వామి ఆలయాలు (నవ నరసింహులు)."),
    "jogulamba-alampur": (
        "Shakti Peetha of Goddess Jogulamba, beside the early Chalukyan Navabrahma temples near the Tungabhadra.",
        "జోగులాంబ అమ్మవారి శక్తిపీఠం. తుంగభద్ర నది దగ్గర, తొలి చాళుక్యుల నాటి నవబ్రహ్మ ఆలయాల పక్కనే ఉంది."),
    "kasapuram": (
        "Sri Nettikanti Anjaneya Swamy temple, a much-visited Hanuman shrine near Guntakal.",
        "గుంతకల్లు దగ్గర ఉన్న శ్రీ నెట్టికంటి ఆంజనేయ స్వామి ఆలయం. భక్తులు ఎక్కువగా వచ్చే హనుమాన్ క్షేత్రం."),
    "lepakshi": (
        "16th-century Vijayanagara-style temple of Veerabhadra, with a large monolithic Nandi nearby.",
        "16వ శతాబ్దపు విజయనగర శైలి వీరభద్ర ఆలయం. దగ్గరలోనే పెద్ద ఏకశిలా నంది ఉంది."),
    "mahanandi": (
        "Mahanandeeswara Swamy temple with spring-fed temple tanks of clear water, at the foot of the Nallamala hills.",
        "నల్లమల కొండల దిగువన మహానందీశ్వర స్వామి ఆలయం. ఊట నీటితో నిండే స్వచ్ఛమైన కోనేర్లు ఉన్నాయి."),
    "mantralayam": (
        "Home of the Brindavana of Sri Raghavendra Swamy, on the banks of the Tungabhadra.",
        "తుంగభద్ర నది ఒడ్డున శ్రీ రాఘవేంద్ర స్వామి బృందావనం ఉన్న క్షేత్రం."),
    "srisailam": (
        "Sri Bhramaramba Mallikarjuna Swamy temple: a Jyotirlinga and a Shakti Peetha, above the Krishna river.",
        "శ్రీ భ్రమరాంబ మల్లికార్జున స్వామి ఆలయం. కృష్ణా నది పైన ఉన్న జ్యోతిర్లింగం, శక్తిపీఠం."),
    "tadipatri-bugga-ramalingeswara": (
        "Shiva temple in Tadipatri built around 1490–1509, known for its musical pillars.",
        "తాడిపత్రిలో సుమారు 1490–1509 మధ్య కట్టిన శివాలయం. సంగీత స్తంభాలకు ప్రసిద్ధి."),
    "tadipatri-chintalarayaswami": (
        "Mid-16th-century Vijayanagara temple of Venkateswara in Tadipatri.",
        "తాడిపత్రిలో 16వ శతాబ్దం మధ్యలో కట్టిన విజయనగర కాలపు వేంకటేశ్వర ఆలయం."),
    "urukunda-eranna-swamy": (
        "Temple of Sri Lakshmi Narasimha Swamy and Sri Eranna Swamy at Urukunda, thronged during Shravana masam.",
        "ఉరుకుందలో శ్రీ లక్ష్మీ నరసింహ స్వామి, శ్రీ ఈరన్న స్వామి ఆలయం. శ్రావణ మాసంలో భక్తులు పెద్ద సంఖ్యలో వస్తారు."),
    "yaganti": (
        "Shiva temple of Sri Uma Maheswara among caves and hills in the Erramala range.",
        "ఎర్రమల కొండల్లో, గుహల మధ్య ఉన్న శ్రీ ఉమా మహేశ్వర స్వామి శివాలయం."),
    "bhoga-nandeeshwara": (
        "9th–10th-century Shiva temple at Nandi village, at the foot of Nandi Hills.",
        "నంది కొండల దిగువన నంది గ్రామంలో ఉన్న 9–10వ శతాబ్దాల శివాలయం."),
    "ghati-subramanya": (
        "Temple of Lord Subramanya near Doddaballapura, with Lord Narasimha on the rear of the idol.",
        "దొడ్డబళ్లాపుర దగ్గర సుబ్రహ్మణ్య స్వామి ఆలయం. విగ్రహం వెనుక వైపు నరసింహ స్వామి ఉంటారు."),
    "gooty-fort": (
        "One of the old hill forts of Rayalaseema, held by Murari Rao and besieged by Hyder Ali in 1775.",
        "రాయలసీమ పాత కొండ కోటల్లో ఒకటి. మురారి రావు ఆధీనంలో ఉండేది; 1775లో హైదర్ అలీ ముట్టడించాడు."),
    "birla-mandir": (
        "A hilltop temple dedicated to Venkateswara.",
        "కొండపై ఉన్న వేంకటేశ్వర స్వామి ఆలయం."),
    "charminar": (
        "A four-minaret monument in the Old City.",
        "పాతబస్తీలోని నాలుగు మినార్ల కట్టడం."),
    "chowmahalla-palace": (
        "A former seat of the Nizams.",
        "ఒకప్పటి నిజాంల నివాస ప్యాలెస్."),
    "golconda-fort": (
        "A hill fortress in western Hyderabad.",
        "హైదరాబాద్ పశ్చిమాన ఉన్న కొండ కోట."),
    "hussain-sagar-lake": (
        "A lake with a standing Buddha statue.",
        "నిలబడిన బుద్ధ విగ్రహం ఉన్న సరస్సు."),
    "nehru-zoological-park": (
        "A wildlife park in Hyderabad.",
        "హైదరాబాద్‌లోని జంతు ప్రదర్శనశాల."),
    "ntr-gardens": (
        "Gardens near Hussain Sagar.",
        "హుస్సేన్ సాగర్ దగ్గర ఉన్న ఉద్యానవనం."),
    "paigah-tombs": (
        "The tombs of the Paigah nobles.",
        "పైగా వంశ ప్రభువుల సమాధులు."),
    "qutub-shahi-tombs": (
        "The tombs of the Golconda kings, near the fort.",
        "కోట దగ్గర ఉన్న గోల్కొండ సుల్తానుల సమాధులు."),
    "salarjung-museum": (
        "An art collection on the south bank of the Musi.",
        "మూసీ నది దక్షిణ ఒడ్డున ఉన్న కళాఖండాల మ్యూజియం."),
    "konda-reddy-fort": (
        "The old fort tower in the middle of Kurnool, about 2 km from the railway station.",
        "కర్నూలు నడిబొడ్డున ఉన్న పాత కోట బురుజు. రైల్వే స్టేషన్ నుండి సుమారు 2 కి.మీ."),
    "akkanna-madanna-caves": (
        "Rock-cut Shiva cave temples of the 7th century, at the foot of Indrakeeladri hill.",
        "ఇంద్రకీలాద్రి కొండ దిగువన ఉన్న 7వ శతాబ్దపు రాతి గుహ శివాలయాలు."),
    "kanaka-durga-vijayawada": (
        "Temple of Goddess Kanaka Durga on Indrakeeladri hill, on the banks of the Krishna in Vijayawada.",
        "విజయవాడలో కృష్ణా నది ఒడ్డున, ఇంద్రకీలాద్రి కొండపై ఉన్న కనకదుర్గ అమ్మవారి ఆలయం."),
    "kondapalli-fort": (
        "A 14th-century hill fort of the Reddi kings, west of Kondapalli town.",
        "కొండపల్లి ఊరికి పశ్చిమాన ఉన్న రెడ్డి రాజుల 14వ శతాబ్దపు కొండ కోట."),
    "mangalagiri-lakshmi-narasimha-temple": (
        "The Narasimha temple at the foot of Mangalagiri hill, with an eleven-storey gopuram 153 feet high.",
        "మంగళగిరి కొండ దిగువన ఉన్న నరసింహ స్వామి ఆలయం. 153 అడుగుల ఎత్తైన పదకొండు అంతస్తుల గోపురం ఉంది."),
    "mogalrajapuram-caves": (
        "Five rock-cut shrines from about the 5th century, inside the city.",
        "నగరం లోపలే ఉన్న, సుమారు 5వ శతాబ్దపు ఐదు రాతి గుహాలయాలు."),
    "undavalli-caves": (
        "Rock-cut caves of the 4th and 5th centuries in a sandstone hill, across the Krishna in Guntur district.",
        "కృష్ణా నదికి అవతల, గుంటూరు జిల్లాలో ఇసుకరాతి కొండలో తొలిచిన 4–5వ శతాబ్దాల గుహలు."),
    "annavaram-satyanarayana": (
        "Temple of Lord Satyanarayana on Ratnagiri hill at Annavaram, known for the Satyanarayana Vratam.",
        "అన్నవరం రత్నగిరి కొండపై ఉన్న సత్యనారాయణ స్వామి ఆలయం. సత్యనారాయణ వ్రతానికి ప్రసిద్ధి."),
    "bavikonda": (
        "Ruins of a Buddhist monastery from about the 3rd century BCE, on a hill about 16 km from the city.",
        "నగరానికి సుమారు 16 కి.మీ. దూరంలో కొండపై ఉన్న, సుమారు క్రీ.పూ. 3వ శతాబ్దపు బౌద్ధ ఆరామ శిథిలాలు."),
    "dolphins-nose": (
        "The rocky headland south of the harbour, shaped like a dolphin's nose, with a lighthouse that guides ships.",
        "నౌకాశ్రయానికి దక్షిణాన డాల్ఫిన్ ముక్కు ఆకారంలో ఉన్న రాతి కొండ. ఓడలకు దారి చూపే లైట్‌హౌస్ ఇక్కడ ఉంది."),
    "erra-matti-dibbalu": (
        "Red sand hills by the sea towards Bheemili, a National Geological Monument.",
        "భీమిలి వైపు సముద్రం పక్కన ఉన్న ఎర్ర ఇసుక దిబ్బలు. ఇది జాతీయ భూవారసత్వ స్థలం."),
    "kailasagiri": (
        "A hilltop park above the sea with giant statues of Shiva and Parvati and wide views of the coast.",
        "సముద్రం పైన కొండ మీద ఉన్న పార్కు. పెద్ద శివపార్వతుల విగ్రహాలు, తీరం విశాల దృశ్యాలు ఉన్నాయి."),
    "kambalakonda": (
        "A forest sanctuary at the edge of the city, with walking trails, spotted deer and a small lake.",
        "నగరం అంచున ఉన్న అటవీ అభయారణ్యం. నడక దారులు, చుక్కల జింకలు, చిన్న సరస్సు ఉన్నాయి."),
    "mudasarlova-park": (
        "A park beside the Mudasarlova reservoir, in a valley about 10 km from the city.",
        "నగరానికి సుమారు 10 కి.మీ. దూరంలో లోయలో, ముడసర్లోవ జలాశయం పక్కన ఉన్న పార్కు."),
    "ramakrishna-beach": (
        "The city's best-known beach, on Beach Road, named after the Ramakrishna Mission ashram that overlooks it.",
        "బీచ్ రోడ్డులో ఉన్న, నగరంలో అందరికీ తెలిసిన బీచ్. ఎదురుగా ఉన్న రామకృష్ణ మిషన్ ఆశ్రమం పేరు దీనికి వచ్చింది."),
    "ross-hill": (
        "A Catholic church on a hill by the harbour. The next two hills have a mosque with a saint's tomb, and a Venkateswara temple.",
        "నౌకాశ్రయం పక్కన కొండపై ఉన్న క్యాథలిక్ చర్చి. పక్క రెండు కొండలపై ఒక సాధువు సమాధి ఉన్న మసీదు, వేంకటేశ్వర ఆలయం ఉన్నాయి."),
    "rushikonda-beach": (
        "A golden beach about 8 km from the city, known for swimming and wind surfing.",
        "నగరానికి సుమారు 8 కి.మీ. దూరంలో ఉన్న బంగారు రంగు ఇసుక బీచ్. ఈత, విండ్ సర్ఫింగ్‌కు పేరుంది."),
    "simhachalam": (
        "13th-century temple of Varaha Narasimha on the Simhachalam hills in Visakhapatnam.",
        "విశాఖపట్నంలో సింహాచలం కొండలపై ఉన్న 13వ శతాబ్దపు వరాహ నరసింహ స్వామి ఆలయం."),
    "submarine-museum": (
        "A real Indian Navy submarine, now a museum on the sands of RK Beach.",
        "నిజమైన భారత నౌకాదళ జలాంతర్గామి. ఇప్పుడు ఆర్కే బీచ్ ఇసుకపై మ్యూజియంగా ఉంది."),
    "thotlakonda": (
        "The remains of a Buddhist monastery on a hill above the sea, about 15 km from the city.",
        "నగరానికి సుమారు 15 కి.మీ. దూరంలో, సముద్రం పైన కొండ మీద ఉన్న బౌద్ధ ఆరామ శిథిలాలు."),
    "tu-142-aircraft-museum": (
        "An Indian Navy TU-142M aircraft, now a museum opposite the submarine on Beach Road.",
        "భారత నౌకాదళ TU-142M విమానం. ఇప్పుడు బీచ్ రోడ్డులో జలాంతర్గామి ఎదురుగా మ్యూజియంగా ఉంది."),
    "victory-at-sea-memorial": (
        "A memorial on Beach Road to the Indian Navy's victory at sea in 1971.",
        "1971లో సముద్రంలో భారత నౌకాదళం సాధించిన విజయానికి బీచ్ రోడ్డులో కట్టిన స్మారకం."),
    "visakha-museum": (
        "A museum of the city's history and culture, opened in 1991.",
        "నగర చరిత్ర, సంస్కృతిని చూపే మ్యూజియం. 1991లో ప్రారంభమైంది."),
    "visakhapatnam-zoo": (
        "A 625-acre zoo beside the Kambalakonda forest, open since 1977.",
        "కంబాలకొండ అడవి పక్కన 625 ఎకరాల్లో ఉన్న జూ. 1977 నుండి ఉంది."),
    "vuda-park": (
        "A large seaside park on Beach Road with lawns and play areas.",
        "బీచ్ రోడ్డులో సముద్రం పక్కన ఉన్న పెద్ద పార్కు. పచ్చిక మైదానాలు, పిల్లలు ఆడుకునే చోట్లు ఉన్నాయి."),
    "yarada-beach": (
        "A quiet beach with hills on three sides and the Bay of Bengal on the fourth.",
        "మూడు వైపులా కొండలు, నాలుగో వైపు బంగాళాఖాతం ఉన్న ప్రశాంతమైన బీచ్."),
}
