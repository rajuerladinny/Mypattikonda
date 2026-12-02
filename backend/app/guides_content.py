"""Starting how-to guides for documents and certificates (Milestone 7).

Kept to what is well established. Fees, timelines and the exact document list change and differ by
case, so each guide sends people to their village/ward secretariat (Sachivalayam) to confirm, and
editors should check each guide there before relying on it. Official websites only.
"""

CHECK_EN = "Fees, timelines and the documents asked for can change. Confirm at your village or ward secretariat before you go."
CHECK_TE = "రుసుములు, సమయం, అడిగే పత్రాలు మారవచ్చు. వెళ్లే ముందు మీ గ్రామ/వార్డు సచివాలయంలో నిర్ధారించుకోండి."

AADHAAR = {"en": "Aadhaar card", "te": "ఆధార్ కార్డు"}
RATION = {"en": "Rice / ration card (if you have one)", "te": "బియ్యం / రేషన్ కార్డు (ఉంటే)"}
PHOTO = {"en": "Passport-size photo", "te": "పాస్‌పోర్ట్ సైజు ఫోటో"}
MOBILE = {"en": "Your mobile phone (for the OTP and the status message)", "te": "మీ మొబైల్ ఫోన్ (OTP, స్థితి సందేశం కోసం)"}

GUIDES = [
    dict(slug="income-certificate", icon="💰", sort_order=10, directory_category="sachivalayam",
         title_en="Income certificate", title_te="ఆదాయ ధృవీకరణ పత్రం",
         summary_en="Needed for scholarships, fee reimbursement, some schemes and reservations.",
         summary_te="స్కాలర్‌షిప్‌లు, ఫీజు రీయింబర్స్‌మెంట్, కొన్ని పథకాలు, రిజర్వేషన్లకు అవసరం.",
         where_en="Your village or ward secretariat (Sachivalayam), or a MeeSeva centre.",
         where_te="మీ గ్రామ/వార్డు సచివాలయం, లేదా మీసేవ కేంద్రం.",
         documents=[AADHAAR, RATION, {"en": "Application form (given at the counter)", "te": "దరఖాస్తు ఫారం (కౌంటర్‌లో ఇస్తారు)"},
                    {"en": "Proof or declaration of family income", "te": "కుటుంబ ఆదాయ రుజువు లేదా స్వీయ ప్రకటన"}, PHOTO, MOBILE],
         steps=[{"en": "Go to the secretariat with the documents and fill in the form.", "te": "పత్రాలతో సచివాలయానికి వెళ్లి ఫారం నింపండి."},
                {"en": "Pay the service fee at the counter and keep the receipt with its application number.", "te": "కౌంటర్‌లో సేవా రుసుము చెల్లించి, దరఖాస్తు నంబర్ ఉన్న రసీదు దాచుకోండి."},
                {"en": "The revenue staff check it; you get an SMS when it is approved.", "te": "రెవెన్యూ సిబ్బంది పరిశీలిస్తారు; ఆమోదించగానే SMS వస్తుంది."},
                {"en": "Collect the certificate at the secretariat, or download it from the official website.", "te": "సర్టిఫికెట్‌ను సచివాలయంలో తీసుకోండి, లేదా అధికారిక వెబ్‌సైట్ నుండి డౌన్‌లోడ్ చేసుకోండి."}],
         online_url="https://vswsonline.ap.gov.in", online_label="Village/Ward Secretariat services (official)"),
    dict(slug="caste-certificate", icon="📜", sort_order=20, directory_category="sachivalayam",
         title_en="Caste certificate", title_te="కుల ధృవీకరణ పత్రం",
         summary_en="Needed for admissions, scholarships, jobs and schemes under reserved categories.",
         summary_te="రిజర్వేషన్ వర్గాల కింద అడ్మిషన్లు, స్కాలర్‌షిప్‌లు, ఉద్యోగాలు, పథకాలకు అవసరం.",
         where_en="Your village or ward secretariat (Sachivalayam), or a MeeSeva centre.",
         where_te="మీ గ్రామ/వార్డు సచివాలయం, లేదా మీసేవ కేంద్రం.",
         documents=[AADHAAR, RATION,
                    {"en": "A parent's or sibling's caste certificate, or a school record showing your caste", "te": "తల్లిదండ్రులు / తోబుట్టువుల కుల పత్రం, లేదా కులం ఉన్న పాఠశాల రికార్డు"},
                    PHOTO, MOBILE],
         steps=[{"en": "Apply at the secretariat with the documents; keep the receipt.", "te": "పత్రాలతో సచివాలయంలో దరఖాస్తు చేసి రసీదు దాచుకోండి."},
                {"en": "Revenue staff may visit or call to confirm the details.", "te": "వివరాల నిర్ధారణకు రెవెన్యూ సిబ్బంది రావచ్చు లేదా ఫోన్ చేయవచ్చు."},
                {"en": "Collect the certificate, or download it from the official website, once you get the SMS.", "te": "SMS వచ్చాక సర్టిఫికెట్ తీసుకోండి లేదా అధికారిక వెబ్‌సైట్ నుండి డౌన్‌లోడ్ చేసుకోండి."}],
         online_url="https://vswsonline.ap.gov.in", online_label="Village/Ward Secretariat services (official)"),
    dict(slug="aadhaar-update", icon="🪪", sort_order=30, directory_category="meeseva-aadhaar",
         title_en="Update Aadhaar (address, mobile number, photo)", title_te="ఆధార్ అప్‌డేట్ (చిరునామా, మొబైల్, ఫోటో)",
         summary_en="Address can be updated online; mobile number, photo and fingerprints only at an Aadhaar centre.",
         summary_te="చిరునామా ఆన్‌లైన్‌లో మార్చవచ్చు; మొబైల్ నంబర్, ఫోటో, వేలిముద్రలు ఆధార్ కేంద్రంలో మాత్రమే.",
         where_en="Online at myAadhaar for address; for mobile number, photo or fingerprints, an Aadhaar enrolment/update centre (often at banks, post offices or MeeSeva).",
         where_te="చిరునామాకు myAadhaar వెబ్‌సైట్; మొబైల్, ఫోటో, వేలిముద్రలకు ఆధార్ నమోదు/అప్‌డేట్ కేంద్రం (బ్యాంకులు, పోస్టాఫీసులు, మీసేవల్లో ఉంటాయి).",
         documents=[AADHAAR, {"en": "Proof of the new address (for an address change), in your own name", "te": "కొత్త చిరునామా రుజువు (చిరునామా మార్పుకు), మీ పేరు మీద"}, MOBILE],
         steps=[{"en": "Address: log in at myAadhaar with the OTP on your registered mobile, upload the address proof and pay online.", "te": "చిరునామా: నమోదైన మొబైల్‌కు వచ్చే OTPతో myAadhaarలో లాగిన్ అయి, రుజువు అప్‌లోడ్ చేసి ఆన్‌లైన్‌లో చెల్లించండి."},
                {"en": "Mobile, photo or fingerprints: go to an Aadhaar centre in person; your fingerprint is taken there.", "te": "మొబైల్, ఫోటో, వేలిముద్రలు: స్వయంగా ఆధార్ కేంద్రానికి వెళ్లండి; అక్కడ వేలిముద్ర తీసుకుంటారు."},
                {"en": "Keep the update request number (URN) to check the status.", "te": "స్థితి చూడడానికి అప్‌డేట్ రిక్వెస్ట్ నంబర్ (URN) దాచుకోండి."}],
         tips_en="Never share your Aadhaar OTP with anyone who calls you.", tips_te="ఫోన్ చేసిన ఎవరికీ ఆధార్ OTP చెప్పకండి.",
         online_url="https://myaadhaar.uidai.gov.in", online_label="myAadhaar (UIDAI, official)"),
    dict(slug="birth-certificate", icon="👶", sort_order=40, directory_category="sachivalayam",
         title_en="Birth certificate", title_te="జనన ధృవీకరణ పత్రం",
         summary_en="Register every birth within 21 days. Births in hospitals are usually reported by the hospital.",
         summary_te="ప్రతి జననాన్ని 21 రోజుల్లో నమోదు చేయండి. ఆసుపత్రిలో జన్మిస్తే సాధారణంగా ఆసుపత్రి నమోదు చేస్తుంది.",
         where_en="The gram panchayat or municipality where the birth happened (ask at your secretariat which office).",
         where_te="జననం జరిగిన గ్రామ పంచాయతీ లేదా మున్సిపాలిటీ (ఏ కార్యాలయమో సచివాలయంలో అడగండి).",
         documents=[{"en": "Hospital discharge summary or birth report", "te": "ఆసుపత్రి డిశ్చార్జ్ సమ్మరీ లేదా జనన నివేదిక"},
                    {"en": "Parents' Aadhaar cards", "te": "తల్లిదండ్రుల ఆధార్ కార్డులు"}, MOBILE],
         steps=[{"en": "Report the birth within 21 days; registration in time is free.", "te": "21 రోజుల్లో జననాన్ని నమోదు చేయండి; సకాలంలో నమోదు ఉచితం."},
                {"en": "Check that names and the date are spelled correctly before you leave.", "te": "వెళ్లే ముందు పేర్లు, తేదీ సరిగ్గా ఉన్నాయో చూసుకోండి."},
                {"en": "Late registration needs extra papers and permission; ask at the panchayat or municipality.", "te": "ఆలస్య నమోదుకు అదనపు పత్రాలు, అనుమతి అవసరం; పంచాయతీ లేదా మున్సిపాలిటీలో అడగండి."}],
         online_url="https://crsorgi.gov.in", online_label="Civil Registration System (official)"),
    dict(slug="death-certificate", icon="🕯️", sort_order=50, directory_category="sachivalayam",
         title_en="Death certificate", title_te="మరణ ధృవీకరణ పత్రం",
         summary_en="Needed for pensions, insurance, bank accounts and land records. Register within 21 days.",
         summary_te="పెన్షన్, బీమా, బ్యాంకు ఖాతాలు, భూమి రికార్డులకు అవసరం. 21 రోజుల్లో నమోదు చేయండి.",
         where_en="The gram panchayat or municipality where the death happened.", where_te="మరణం జరిగిన గ్రామ పంచాయతీ లేదా మున్సిపాలిటీ.",
         documents=[{"en": "Hospital record, or a doctor's certificate of the cause of death if available", "te": "ఆసుపత్రి రికార్డు, లేదా ఉంటే మరణ కారణం గురించి వైద్యుని సర్టిఫికెట్"},
                    {"en": "Aadhaar of the person who died, and of the family member applying", "te": "మరణించిన వారి, దరఖాస్తు చేసే కుటుంబ సభ్యుని ఆధార్"}, MOBILE],
         steps=[{"en": "Report the death within 21 days; registration in time is free.", "te": "21 రోజుల్లో మరణాన్ని నమోదు చేయండి; సకాలంలో నమోదు ఉచితం."},
                {"en": "Ask for several copies: banks, insurance and pension offices each keep one.", "te": "కొన్ని కాపీలు అడగండి: బ్యాంకు, బీమా, పెన్షన్ కార్యాలయాలు ఒక్కొక్కటి తీసుకుంటాయి."}],
         online_url="https://crsorgi.gov.in", online_label="Civil Registration System (official)"),
    dict(slug="land-records", icon="🌾", sort_order=60, directory_category="sachivalayam",
         title_en="Land records (1-B, Adangal)", title_te="భూమి రికార్డులు (1-బి, అడంగల్)",
         summary_en="See your land records online for free; get certified copies when an office or bank needs them.",
         summary_te="మీ భూమి రికార్డులు ఆన్‌లైన్‌లో ఉచితంగా చూడండి; కార్యాలయం లేదా బ్యాంకుకు కావాలంటే ధృవీకృత కాపీలు తీసుకోండి.",
         where_en="Online on MeeBhoomi to view; certified copies at your secretariat or a MeeSeva centre.",
         where_te="చూడడానికి MeeBhoomi వెబ్‌సైట్; ధృవీకృత కాపీలు సచివాలయం లేదా మీసేవలో.",
         documents=[{"en": "Survey number and village name, or your Aadhaar / account (khata) number", "te": "సర్వే నంబర్, గ్రామం పేరు, లేదా ఆధార్ / ఖాతా నంబర్"}],
         steps=[{"en": "On MeeBhoomi choose the district (Kurnool), mandal and village, then search by survey number, account number or Aadhaar.", "te": "MeeBhoomiలో జిల్లా (కర్నూలు), మండలం, గ్రామం ఎంచుకుని సర్వే నంబర్, ఖాతా నంబర్ లేదా ఆధార్‌తో వెతకండి."},
                {"en": "If something is wrong, ask at the secretariat how to apply for a correction (mutation).", "te": "తప్పు ఉంటే సవరణ (మ్యుటేషన్) కోసం ఎలా దరఖాస్తు చేయాలో సచివాలయంలో అడగండి."}],
         online_url="https://meebhoomi.ap.gov.in", online_label="MeeBhoomi (AP land records, official)"),
]
