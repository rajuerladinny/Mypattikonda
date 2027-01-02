"""Starter content for round 8: government schemes and nearby towns.

Schemes: amounts and rules were checked against the official portals and news reports on
25 Nov 2026 (see docs/SCHEMES.md for the sources). Governments change amounts often, so every
scheme shows its "checked on" date and its official link, and the page tells people to confirm at
the village/ward secretariat. Editors re-check these under Editor → Schemes.

Towns: only names and the mandal they belong to, which are well established. Distances and
descriptions stay empty until an editor checks them locally; towns start as drafts.
"""

from __future__ import annotations

from datetime import date

from sqlalchemy import null, select
from sqlalchemy.orm import Session

from .models import Scheme, Town

CHECKED = date(2026, 11, 25)
SECRETARIAT_EN = "Ask at your village or ward secretariat (Grama/Ward Sachivalayam), which helps with applications and status checks."
SECRETARIAT_TE = "మీ గ్రామ/వార్డు సచివాలయంలో అడగండి — దరఖాస్తు, స్థితి తెలుసుకోవడంలో వారు సహాయం చేస్తారు."

SCHEMES: list[dict] = [
    dict(slug="annadata-sukhibhava", level="state", topic="farmers", sort_order=1,
         name_en="PM-Kisan – Annadata Sukhibhava", name_te="పీఎం కిసాన్ – అన్నదాత సుఖీభవ",
         benefit_en="₹20,000 a year for each farming family: ₹6,000 from the central PM-Kisan scheme plus ₹14,000 from the state, paid in three instalments into the bank account.",
         benefit_te="ప్రతి రైతు కుటుంబానికి ఏడాదికి ₹20,000: కేంద్ర పీఎం కిసాన్ నుంచి ₹6,000, రాష్ట్రం నుంచి ₹14,000 — మూడు విడతల్లో బ్యాంకు ఖాతాలో జమ.",
         who_en="Land-owning farmer families in Andhra Pradesh. Tenant farmers can get the state's share if they hold a CCRC (tenant cultivator) card. Income-tax payers and government employees are excluded.",
         who_te="ఆంధ్రప్రదేశ్‌లో భూమి ఉన్న రైతు కుటుంబాలు. సీసీఆర్‌సీ (కౌలు రైతు) కార్డు ఉన్న కౌలు రైతులకు రాష్ట్ర వాటా వస్తుంది. ఆదాయపు పన్ను చెల్లించేవారు, ప్రభుత్వ ఉద్యోగులు అర్హులు కారు.",
         how_en="Registration is done through the Rythu Seva Kendram (RSK) and the village secretariat. Make sure your bank account is linked to Aadhaar and your PM-Kisan e-KYC is complete. " + SECRETARIAT_EN,
         how_te="రైతు సేవా కేంద్రం (ఆర్‌ఎస్‌కే), గ్రామ సచివాలయం ద్వారా నమోదు. బ్యాంకు ఖాతా ఆధార్‌తో లింక్ అయి ఉండాలి, పీఎం కిసాన్ ఈ-కేవైసీ పూర్తి చేయాలి. " + SECRETARIAT_TE,
         documents=["Aadhaar", "Pattadar passbook or CCRC card", "Bank passbook (Aadhaar-linked)"],
         official_url="https://www.apagrisnet.gov.in/"),
    dict(slug="pm-kisan", level="central", topic="farmers", sort_order=2,
         name_en="PM-Kisan Samman Nidhi", name_te="పీఎం కిసాన్ సమ్మాన్ నిధి",
         benefit_en="₹6,000 a year, in three instalments of ₹2,000, paid straight into the bank account. In Andhra Pradesh it is paid together with Annadata Sukhibhava.",
         benefit_te="ఏడాదికి ₹6,000 — ₹2,000 చొప్పున మూడు విడతలు, నేరుగా బ్యాంకు ఖాతాలో. ఆంధ్రప్రదేశ్‌లో అన్నదాత సుఖీభవతో కలిపి వస్తుంది.",
         who_en="Farmer families who own cultivable land. Not for income-tax payers, government employees, professionals such as doctors and lawyers, or pensioners getting ₹10,000 a month or more.",
         who_te="సాగు భూమి ఉన్న రైతు కుటుంబాలు. ఆదాయపు పన్ను చెల్లించేవారు, ప్రభుత్వ ఉద్యోగులు, డాక్టర్లు/లాయర్లు వంటి వృత్తి నిపుణులు, నెలకు ₹10,000 పైగా పింఛను పొందేవారు అర్హులు కారు.",
         how_en="Check your status or do e-KYC on pmkisan.gov.in ('Know your status'), or at the Rythu Seva Kendram.",
         how_te="pmkisan.gov.in లో 'Know your status' ద్వారా స్థితి చూడండి లేదా ఈ-కేవైసీ చేయండి, లేదా రైతు సేవా కేంద్రంలో అడగండి.",
         documents=["Aadhaar", "Land records", "Bank account linked to Aadhaar"],
         official_url="https://pmkisan.gov.in/"),
    dict(slug="pmfby-crop-insurance", level="central", topic="farmers", sort_order=3,
         name_en="Crop insurance (PM Fasal Bima Yojana)", name_te="పంటల బీమా (పీఎం ఫసల్ బీమా యోజన)",
         benefit_en="Insurance against crop loss from drought, flood, pests and other natural causes. The farmer pays a small share of the premium; the governments pay the rest.",
         benefit_te="కరువు, వరద, తెగుళ్లు వంటి ప్రకృతి కారణాల వల్ల పంట నష్టానికి బీమా. ప్రీమియంలో చిన్న భాగం రైతు చెల్లిస్తారు, మిగిలినది ప్రభుత్వాలు భరిస్తాయి.",
         who_en="Farmers, including tenant farmers, growing notified crops in notified areas.",
         who_te="నోటిఫై చేసిన ప్రాంతాల్లో నోటిఫై చేసిన పంటలు వేసే రైతులు, కౌలు రైతులు కూడా.",
         how_en="Enrol before the season's cut-off date at your bank, the Rythu Seva Kendram or pmfby.gov.in. Report crop loss within 72 hours on the Crop Insurance app or helpline 14447.",
         how_te="సీజన్ గడువు లోపు బ్యాంకు, రైతు సేవా కేంద్రం లేదా pmfby.gov.in లో నమోదు చేసుకోండి. పంట నష్టాన్ని 72 గంటల్లో Crop Insurance యాప్ లేదా 14447 హెల్ప్‌లైన్‌కు తెలపండి.",
         documents=["Aadhaar", "Land records or tenancy card", "Bank passbook", "Sowing details"],
         official_url="https://pmfby.gov.in/"),
    dict(slug="ntr-bharosa-pensions", level="state", topic="pensions", sort_order=4,
         name_en="NTR Bharosa pensions", name_te="ఎన్టీఆర్ భరోసా పింఛన్లు",
         benefit_en="Monthly pension for eligible residents. The amount varies by category. Confirm the current rate with your village or ward secretariat.",
         benefit_te="అర్హులైన వారికి నెలవారీ పింఛను. విభాగాన్ని బట్టి మొత్తం మారుతుంది. ప్రస్తుత మొత్తాన్ని మీ గ్రామ లేదా వార్డు సచివాలయంలో నిర్ధారించుకోండి.",
         who_en="Residents of Andhra Pradesh in one of the pension categories, from poor households (as per the secretariat's eligibility rules). Old-age pension usually starts at 60.",
         who_te="పింఛను విభాగాల్లో ఒకదానికి చెందిన పేద కుటుంబాల ఆంధ్రప్రదేశ్ నివాసులు (సచివాలయ అర్హత నియమాల ప్రకారం). వృద్ధాప్య పింఛను సాధారణంగా 60 ఏళ్ల నుంచి.",
         how_en=SECRETARIAT_EN,
         how_te=SECRETARIAT_TE,
         documents=["Aadhaar", "Rice card", "Age proof", "Disability (SADAREM) certificate, if applying as disabled", "Death certificate of spouse, for widows"],
         official_url="https://sspensions.ap.gov.in/ssp/home/about"),
    dict(slug="talliki-vandanam", level="state", topic="students", sort_order=5,
         name_en="Talliki Vandanam (school fee support)", name_te="తల్లికి వందనం",
         benefit_en="₹15,000 a year for every school-going child from Class 1 to 12. ₹13,000 goes to the mother's bank account; ₹2,000 goes to school maintenance. There is no limit on the number of children.",
         benefit_te="1 నుంచి 12వ తరగతి వరకు చదివే ప్రతి బిడ్డకు ఏడాదికి ₹15,000. ఇందులో ₹13,000 తల్లి బ్యాంకు ఖాతాలో, ₹2,000 పాఠశాల నిర్వహణకు. పిల్లల సంఖ్యపై పరిమితి లేదు.",
         who_en="Mothers (or guardians) of children studying in government, aided and private schools and junior colleges in Andhra Pradesh, from eligible households. Attendance rules apply.",
         who_te="ఆంధ్రప్రదేశ్‌లో ప్రభుత్వ, ఎయిడెడ్, ప్రైవేట్ పాఠశాలలు, జూనియర్ కళాశాలల్లో చదివే పిల్లల తల్లులు/సంరక్షకులు (అర్హత ఉన్న కుటుంబాలు). హాజరు నియమాలు వర్తిస్తాయి.",
         how_en="No separate application in most cases: the school and secretariat prepare the list. The mother's bank account must be linked to Aadhaar and enabled for government payments (NPCI). " + SECRETARIAT_EN,
         how_te="చాలా సందర్భాల్లో వేరే దరఖాస్తు అవసరం లేదు — పాఠశాల, సచివాలయం జాబితా తయారు చేస్తాయి. తల్లి బ్యాంకు ఖాతా ఆధార్‌తో లింక్ అయి, ప్రభుత్వ చెల్లింపులకు (ఎన్‌పీసీఐ) ఎనేబుల్ అయి ఉండాలి. " + SECRETARIAT_TE,
         documents=["Mother's Aadhaar", "Child's Aadhaar", "Rice card", "Bank account linked to Aadhaar (NPCI)"],
         official_url="https://en.vikaspedia.in/viewcontent/schemesall/state-specific-schemes/welfare-schemes-of-andhra-pradesh/thalliki-vandanam-scheme?lgn=en"),
    dict(slug="stree-shakti-free-bus", level="state", topic="women", sort_order=6,
         name_en="Stree Shakti: free bus travel for women", name_te="స్త్రీ శక్తి: మహిళలకు ఉచిత బస్సు ప్రయాణం",
         benefit_en="Free travel anywhere in Andhra Pradesh on APSRTC Palle Velugu, Ultra Palle Velugu, City Ordinary, Metro Express and Express buses. The conductor gives a zero-fare ticket. AC, Super Luxury, non-stop and interstate buses are not included.",
         benefit_te="ఏపీఎస్‌ఆర్టీసీ పల్లెవెలుగు, అల్ట్రా పల్లెవెలుగు, సిటీ ఆర్డినరీ, మెట్రో ఎక్స్‌ప్రెస్, ఎక్స్‌ప్రెస్ బస్సుల్లో రాష్ట్రమంతా ఉచిత ప్రయాణం. కండక్టర్ జీరో-ఫేర్ టికెట్ ఇస్తారు. ఏసీ, సూపర్ లగ్జరీ, నాన్‌స్టాప్, అంతర్రాష్ట్ర బస్సులకు వర్తించదు.",
         who_en="Girls, women and transgender persons living in Andhra Pradesh.",
         who_te="ఆంధ్రప్రదేశ్‌లో నివసించే బాలికలు, మహిళలు, ట్రాన్స్‌జెండర్లు.",
         how_en="No application. Show an original government photo ID with your Andhra Pradesh address (Aadhaar or voter ID is safest) to the conductor. APSRTC helpline: 0866-2570005.",
         how_te="దరఖాస్తు అవసరం లేదు. ఆంధ్రప్రదేశ్ చిరునామా ఉన్న అసలు ప్రభుత్వ ఫోటో గుర్తింపు కార్డు (ఆధార్ లేదా ఓటర్ ఐడీ ఉత్తమం) కండక్టర్‌కు చూపండి. ఏపీఎస్‌ఆర్టీసీ హెల్ప్‌లైన్: 0866-2570005.",
         documents=["Aadhaar or voter ID (original)"],
         official_url="https://en.vikaspedia.in/viewcontent/schemesall/state-specific-schemes/welfare-schemes-of-andhra-pradesh/stree-shakti-scheme?lgn=en"),
    dict(slug="ayushman-bharat-pmjay", level="central", topic="health", sort_order=7,
         name_en="Ayushman Bharat PM-JAY and Dr NTR Vaidya Seva", name_te="ఆయుష్మాన్ భారత్ పీఎం-జేఏవై, డా. ఎన్టీఆర్ వైద్య సేవ",
         benefit_en="Free hospital treatment (cashless) at listed government and private hospitals, up to ₹5 lakh per family per year under PM-JAY. In Andhra Pradesh it works together with the state's Dr NTR Vaidya Seva scheme. Everyone aged 70 or over can get the Ayushman Vay Vandana card, whatever their income.",
         benefit_te="జాబితాలోని ప్రభుత్వ, ప్రైవేట్ ఆసుపత్రుల్లో నగదు లేకుండా ఉచిత చికిత్స — పీఎం-జేఏవై కింద ఒక్కో కుటుంబానికి ఏడాదికి ₹5 లక్షల వరకు. ఆంధ్రప్రదేశ్‌లో రాష్ట్ర డా. ఎన్టీఆర్ వైద్య సేవతో కలిసి పనిచేస్తుంది. 70 ఏళ్లు పైబడిన అందరికీ ఆదాయంతో సంబంధం లేకుండా ఆయుష్మాన్ వయ వందన కార్డు.",
         who_en="Eligible poor and vulnerable families (as per government lists), and all people aged 70 and above.",
         who_te="ప్రభుత్వ జాబితాల ప్రకారం అర్హత ఉన్న పేద కుటుంబాలు, 70 ఏళ్లు పైబడిన అందరూ.",
         how_en="Check eligibility at beneficiary.nha.gov.in or the Ayushman app, or ask the Aarogyamitra desk at any listed hospital. Free helpline: 14555.",
         how_te="beneficiary.nha.gov.in లేదా ఆయుష్మాన్ యాప్‌లో అర్హత చూడండి, లేదా జాబితాలోని ఆసుపత్రిలో ఆరోగ్యమిత్రను అడగండి. ఉచిత హెల్ప్‌లైన్: 14555.",
         documents=["Aadhaar", "Rice card"],
         official_url="https://pmjay.gov.in/"),
    dict(slug="pm-ujjwala", level="central", topic="women", sort_order=8,
         name_en="PM Ujjwala Yojana (free gas connection)", name_te="పీఎం ఉజ్వల యోజన (ఉచిత గ్యాస్ కనెక్షన్)",
         benefit_en="A free LPG connection, with the first refill and stove, for women from poor households.",
         benefit_te="పేద కుటుంబాల మహిళలకు ఉచిత ఎల్‌పీజీ కనెక్షన్, మొదటి రీఫిల్, స్టవ్.",
         who_en="Adult women from poor households that don't already have an LPG connection.",
         who_te="ఇంతవరకు ఎల్‌పీజీ కనెక్షన్ లేని పేద కుటుంబాల వయోజన మహిళలు.",
         how_en="Apply at any LPG distributor (HP, Bharat, Indane) or on pmuy.gov.in.",
         how_te="ఏదైనా గ్యాస్ డీలర్ (హెచ్‌పీ, భారత్, ఇండేన్) వద్ద లేదా pmuy.gov.in లో దరఖాస్తు చేయండి.",
         documents=["Aadhaar", "Rice card", "Bank account details", "Passport photo"],
         official_url="https://www.pmuy.gov.in/"),
    dict(slug="pmay-housing", level="central", topic="housing", sort_order=9,
         name_en="PM Awas Yojana (housing)", name_te="పీఎం ఆవాస్ యోజన (గృహ నిర్మాణం)",
         benefit_en="Money to build a pucca house: PMAY-Gramin in villages, PMAY-Urban in towns. Paid in stages as the house is built.",
         benefit_te="పక్కా ఇల్లు కట్టుకోవడానికి ఆర్థిక సహాయం: గ్రామాల్లో పీఎంఏవై-గ్రామీణ్, పట్టణాల్లో పీఎంఏవై-అర్బన్. ఇల్లు కడుతున్న దశలను బట్టి విడతల్లో చెల్లింపు.",
         who_en="Families without a pucca house, as per the government's survey and income limits.",
         who_te="ప్రభుత్వ సర్వే, ఆదాయ పరిమితుల ప్రకారం పక్కా ఇల్లు లేని కుటుంబాలు.",
         how_en="Villages: through the gram panchayat and village secretariat. Towns: apply on pmay-urban.gov.in or at the municipality / ward secretariat.",
         how_te="గ్రామాలు: గ్రామ పంచాయతీ, గ్రామ సచివాలయం ద్వారా. పట్టణాలు: pmay-urban.gov.in లో లేదా మున్సిపాలిటీ/వార్డు సచివాలయంలో దరఖాస్తు.",
         documents=["Aadhaar", "Rice card", "Income certificate", "Land/site documents", "Bank passbook"],
         official_url="https://pmayg.nic.in/"),
    dict(slug="mgnregs", level="central", topic="jobs", sort_order=10,
         name_en="MGNREGS (rural job guarantee)", name_te="ఉపాధి హామీ పథకం (ఎంజీఎన్‌ఆర్‌ఈజీఎస్)",
         benefit_en="Up to 100 days of paid manual work a year for each rural household, near home. Wages are paid into the bank account.",
         benefit_te="ప్రతి గ్రామీణ కుటుంబానికి ఏడాదికి 100 రోజుల వరకు ఇంటి దగ్గరే వేతన పని. కూలీ బ్యాంకు ఖాతాలో జమ.",
         who_en="Adults in rural households willing to do unskilled manual work.",
         who_te="నైపుణ్యం అవసరం లేని శారీరక పని చేయడానికి సిద్ధంగా ఉన్న గ్రామీణ కుటుంబాల వయోజనులు.",
         how_en="Get a job card from the gram panchayat, then ask for work in writing. Work should be given within 15 days.",
         how_te="గ్రామ పంచాయతీ నుంచి జాబ్ కార్డు పొందండి, తర్వాత లిఖితపూర్వకంగా పని అడగండి. 15 రోజుల్లో పని ఇవ్వాలి.",
         documents=["Aadhaar", "Passport photo", "Bank account"],
         official_url="https://nrega.dord.gov.in/"),
    dict(slug="pm-vishwakarma", level="central", topic="jobs", sort_order=11,
         name_en="PM Vishwakarma (artisans and craftspeople)", name_te="పీఎం విశ్వకర్మ (చేతివృత్తుల వారికి)",
         benefit_en="For carpenters, smiths, potters, tailors, barbers, washermen and other traditional trades: free training with a stipend, a ₹15,000 toolkit voucher, and collateral-free loans of up to ₹3 lakh at low interest.",
         benefit_te="వడ్రంగి, కమ్మరి, కుమ్మరి, దర్జీ, క్షురకులు, రజకులు వంటి సంప్రదాయ వృత్తుల వారికి: స్టైపెండ్‌తో ఉచిత శిక్షణ, ₹15,000 పనిముట్ల వోచర్, తక్కువ వడ్డీకి ష్యూరిటీ లేకుండా ₹3 లక్షల వరకు రుణం.",
         who_en="Artisans aged 18 or over working in one of the 18 listed trades. One person per family.",
         who_te="జాబితాలోని 18 వృత్తుల్లో ఒకదానిలో పనిచేసే 18 ఏళ్లు పైబడిన చేతివృత్తుల వారు. కుటుంబానికి ఒకరు.",
         how_en="Register at a Common Service Centre (CSC / Meeseva) or on pmvishwakarma.gov.in.",
         how_te="కామన్ సర్వీస్ సెంటర్ (సీఎస్‌సీ/మీసేవ) లేదా pmvishwakarma.gov.in లో నమోదు చేసుకోండి.",
         documents=["Aadhaar", "Mobile linked to Aadhaar", "Bank account", "Rice card"],
         official_url="https://pmvishwakarma.gov.in/"),
    dict(slug="national-scholarships", level="central", topic="students", sort_order=12,
         name_en="National Scholarship Portal", name_te="నేషనల్ స్కాలర్‌షిప్ పోర్టల్",
         benefit_en="One place to apply for central government scholarships for school, college and professional courses (pre-matric, post-matric, merit-cum-means and others).",
         benefit_te="పాఠశాల, కళాశాల, వృత్తి విద్యా కోర్సులకు కేంద్ర ప్రభుత్వ స్కాలర్‌షిప్‌లన్నింటికీ ఒకే చోట దరఖాస్తు (ప్రీ-మెట్రిక్, పోస్ట్-మెట్రిక్, మెరిట్-కమ్-మీన్స్ మొదలైనవి).",
         who_en="Students who meet each scholarship's rules (category, marks and family income).",
         who_te="ప్రతి స్కాలర్‌షిప్ నియమాలకు (వర్గం, మార్కులు, కుటుంబ ఆదాయం) సరిపోయే విద్యార్థులు.",
         how_en="Open the student section of the National Scholarship Portal. Check the deadline and instructions for your scholarship before registering.",
         how_te="జాతీయ స్కాలర్‌షిప్ పోర్టల్‌లో విద్యార్థుల విభాగాన్ని తెరవండి. నమోదు చేసుకునే ముందు మీ ఉపకార వేతనానికి వర్తించే గడువు, సూచనలు చూడండి.",
         documents=["Aadhaar", "Income certificate", "Caste certificate (if applicable)", "Previous marks memo", "Bank account"],
         official_url="https://scholarships.gov.in/Students"),
]

TOWNS: list[dict] = [
    dict(slug="tuggali", name_en="Tuggali", name_te="తుగ్గలి", kind="mandal", mandal="Tuggali", sort_order=1),
    dict(slug="jonnagiri", name_en="Jonnagiri", name_te="జొన్నగిరి", kind="village", mandal="Tuggali", sort_order=2,
         summary_en="Known for the Ashokan rock edicts nearby and for gold mining, old and new. Read the stories on this site.",
         summary_te="సమీపంలోని అశోకుని శిలాశాసనాలు, పాత-కొత్త బంగారు గనులకు ప్రసిద్ధి. ఈ సైట్‌లో కథలు చదవండి."),
    dict(slug="maddikera", name_en="Maddikera", name_te="మద్దికెర", kind="mandal", mandal="Maddikera East", sort_order=3),
    dict(slug="devanakonda", name_en="Devanakonda", name_te="దేవనకొండ", kind="mandal", mandal="Devanakonda", sort_order=4),
    dict(slug="aspari", name_en="Aspari", name_te="ఆస్పరి", kind="mandal", mandal="Aspari", sort_order=5),
    dict(slug="krishnagiri", name_en="Krishnagiri", name_te="కృష్ణగిరి", kind="mandal", mandal="Krishnagiri", sort_order=6),
    dict(slug="veldurthi", name_en="Veldurthi", name_te="వెల్దుర్తి", kind="mandal", mandal="Veldurthi", sort_order=7),
    dict(slug="adoni", name_en="Adoni", name_te="ఆదోని", kind="town", mandal="Adoni", sort_order=8,
         summary_en="Large market town with one of the region's main cotton and groundnut markets. Prices are on the Market prices page.",
         summary_te="ప్రాంతంలోని ప్రధాన పత్తి, వేరుశనగ మార్కెట్లలో ఒకటి ఉన్న పెద్ద వ్యాపార పట్టణం. ధరలు మార్కెట్ ధరల పేజీలో."),
    dict(slug="hosur", name_en="Hosur", name_te="హోసూరు", kind="village", mandal="Pattikonda", sort_order=9),
    dict(slug="kodumur", name_en="Kodumur", name_te="కోడుమూరు", kind="mandal", mandal="Kodumur", sort_order=10),
    dict(slug="dhone", name_en="Dhone", name_te="డోన్", kind="town", mandal="Dhone", sort_order=11),
]


# Replace only exact starter values on existing installs. Keep editorial changes and checked_on.
_LEGACY_SOURCES = {
    "mgnregs": {"official_url": "https://nrega.nic.in/"},
    "pm-ujjwala": {"official_url": "https://pmuy.gov.in/"},
    "ntr-bharosa-pensions": {
        "benefit_en": "A monthly pension delivered at home by secretariat staff: ₹4,000 for the elderly, widows, single women, weavers, fishermen, toddy tappers and transgender persons; ₹6,000 for people with disabilities; ₹10,000 for some serious illnesses; ₹15,000 for people who are fully disabled or bedridden.",
        "benefit_te": "సచివాలయ సిబ్బంది ఇంటికి వచ్చి ఇచ్చే నెలవారీ పింఛను: వృద్ధులు, వితంతువులు, ఒంటరి మహిళలు, చేనేత, మత్స్యకారులు, గీత కార్మికులు, ట్రాన్స్‌జెండర్లకు ₹4,000; దివ్యాంగులకు ₹6,000; కొన్ని తీవ్ర వ్యాధులకు ₹10,000; పూర్తిగా మంచానికే పరిమితమైనవారికి ₹15,000.",
        "how_en": "Apply at the village or ward secretariat when new applications are open. Check status on sspensions.ap.gov.in.",
        "how_te": "కొత్త దరఖాస్తులు తెరిచినప్పుడు గ్రామ/వార్డు సచివాలయంలో దరఖాస్తు చేయండి. స్థితి sspensions.ap.gov.in లో చూడండి.",
        "official_url": "https://sspensions.ap.gov.in/",
    },
    "national-scholarships": {
        "how_en": "Register on scholarships.gov.in with Aadhaar before the deadline (usually between July and October). Your school or college verifies the application.",
        "how_te": "గడువులోపు (సాధారణంగా జూలై–అక్టోబర్) ఆధార్‌తో scholarships.gov.in లో నమోదు చేసుకోండి. మీ పాఠశాల/కళాశాల దరఖాస్తును ధృవీకరిస్తుంది.",
        "official_url": "https://scholarships.gov.in/",
    },
}


def seed_round8(db: Session) -> None:
    for d in SCHEMES:
        existing = db.scalar(select(Scheme).where(Scheme.slug == d["slug"]).execution_options(all_locations=True))
        if existing:
            for field, original in _LEGACY_SOURCES.get(d["slug"], {}).items():
                if getattr(existing, field) == original:
                    setattr(existing, field, d[field])
            # Also upgrade the district source installed by the first Play correction.
            if d["slug"] == "ntr-bharosa-pensions" and existing.official_url == "https://eluru.ap.gov.in/scheme/ntr-bharosa-pension-scheme/":
                existing.official_url = d["official_url"]
            # Only the unmodified national student guide was checked for use outside AP.
            # Other starter guides can include local offices, even for central programmes.
            if (d["slug"] == "national-scholarships" and existing.state == "Andhra Pradesh"
                    and all(getattr(existing, k) == v for k, v in d.items() if k != "sort_order")):
                existing.state = None
        else:
            row = Scheme(**d, checked_on=CHECKED, status="published",
                         state=None if d["level"] == "central" else "Andhra Pradesh")
            if d["slug"] == "national-scholarships":
                # Python None on INSERT invokes StateScoped's town default. Force SQL NULL.
                row.state = null()
            db.add(row)
    for d in TOWNS:
        if not db.scalar(select(Town).where(Town.slug == d["slug"])):
            db.add(Town(**d, source="Mandal names: Government of Andhra Pradesh. Check details locally.",
                        status="published" if d.get("summary_en") else "draft"))
