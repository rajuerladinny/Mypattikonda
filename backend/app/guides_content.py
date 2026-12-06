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

# Guides for every town (not one state's offices): money matters that work the same across India.
# They are "how-to" guides, not certificates, so the page uses different headings and its own check note.
# Sources (checked 6 Dec 2026): RBI Digital Payments - E-mandate Framework, 2026 (24-hour alert before each
# auto-debit; one-time approval when set up); NPCI "UPI Help" for managing UPI Autopay mandates.
HOWTO_CHECK = {
    "autopay": ("App menus and rules change. Check in your own app or bank before you cancel anything, especially a loan EMI or insurance payment.",
                "యాప్ మెనూలు, నియమాలు మారవచ్చు. ఏదైనా రద్దు చేసే ముందు, ముఖ్యంగా లోన్ EMI లేదా బీమా అయితే, మీ యాప్‌లో లేదా బ్యాంకులో నిర్ధారించుకోండి."),
}

NATIONAL_GUIDES = [
    dict(slug="autopay", icon="🔁", sort_order=70, directory_category=None,
         title_en="See and stop all your Autopays", title_te="మీ ఆటోపేలన్నీ చూడండి, అవసరం లేనివి ఆపండి",
         summary_en="Phone recharge, TV, OTT, insurance, loan EMIs and bills often take money by themselves. Here is how to find every one and stop the ones you no longer need.",
         summary_te="ఫోన్ రీఛార్జ్, టీవీ, OTT, బీమా, లోన్ EMIలు, బిల్లులు తరచూ వాటంతట అవే డబ్బు తీసుకుంటాయి. ప్రతి ఒక్కటీ ఎలా కనుక్కోవాలో, అవసరం లేనివి ఎలా ఆపాలో ఇక్కడ ఉంది.",
         where_en="On your own phone: each UPI app, NPCI's UPI Help website, and your card and bank apps. For loan EMIs, your bank branch.",
         where_te="మీ ఫోన్‌లోనే: ప్రతి UPI యాప్, NPCI యొక్క UPI Help వెబ్‌సైట్, మీ కార్డు, బ్యాంకు యాప్‌లు. లోన్ EMIలకు మీ బ్యాంకు బ్రాంచ్.",
         documents=[{"en": "Your phone with your UPI apps, and your UPI PIN", "te": "మీ UPI యాప్‌లు ఉన్న ఫోన్, మీ UPI PIN"},
                    {"en": "Your bank passbook or the last 3 months' statement", "te": "బ్యాంకు పాస్‌బుక్ లేదా గత 3 నెలల స్టేట్‌మెంట్"},
                    {"en": "Your debit and credit cards' app or net banking", "te": "మీ డెబిట్, క్రెడిట్ కార్డుల యాప్ లేదా నెట్ బ్యాంకింగ్"}],
         steps=[{"en": "Make a list from your statement: every amount that leaves on the same date each month or year. Look for entries marked autopay, mandate, ACH, NACH or SI.",
                 "te": "స్టేట్‌మెంట్ చూసి జాబితా రాయండి: ప్రతి నెలా లేదా ఏటా ఒకే తేదీన కట్ అయ్యే ప్రతి మొత్తం. autopay, mandate, ACH, NACH, SI అని ఉన్న ఎంట్రీలు చూడండి."},
                {"en": "UPI Autopay: open every UPI app you use (Google Pay, PhonePe, Paytm, BHIM and others) and look for \"Autopay\" or \"Mandates\" in the menu or profile. An Autopay may show only in the app where you set it up.",
                 "te": "UPI ఆటోపే: మీరు వాడే ప్రతి UPI యాప్ (Google Pay, PhonePe, Paytm, BHIM మొదలైనవి) తెరిచి మెనూ లేదా ప్రొఫైల్‌లో \"Autopay\" లేదా \"Mandates\" చూడండి. ఆటోపే మీరు పెట్టిన యాప్‌లోనే కనిపించవచ్చు."},
                {"en": "All UPI Autopays in one place: NPCI's UPI Help (upihelp.npci.org.in) lists UPI Autopays from every app, so you can pause, resume or cancel them; each change asks for your UPI PIN. It is still being rolled out, so if yours do not show yet, use step 2.",
                 "te": "అన్ని UPI ఆటోపేలు ఒకే చోట: NPCI యొక్క UPI Help (upihelp.npci.org.in)లో అన్ని యాప్‌ల ఆటోపేలు కనిపిస్తాయి; ఆపవచ్చు, మళ్లీ మొదలుపెట్టవచ్చు, రద్దు చేయవచ్చు. ప్రతి మార్పుకు UPI PIN అడుగుతుంది. ఇది ఇంకా అందరికీ రాలేదు, మీవి కనిపించకపోతే 2వ దశ వాడండి."},
                {"en": "Card Autopays (OTT, shopping memberships, insurance paid by card): open your card's app or net banking and look for \"standing instructions\" or \"e-mandates\".",
                 "te": "కార్డు ఆటోపేలు (OTT, షాపింగ్ మెంబర్‌షిప్‌లు, కార్డుతో కట్టే బీమా): కార్డు యాప్ లేదా నెట్ బ్యాంకింగ్‌లో \"standing instructions\" లేదా \"e-mandates\" చూడండి."},
                {"en": "Bank auto-debits (loan EMI, insurance, SIP; often called ECS or NACH): check net banking or ask at your branch. Close the loan or policy first; stopping only the payment can bring penalties.",
                 "te": "బ్యాంకు ఆటో-డెబిట్‌లు (లోన్ EMI, బీమా, SIP; ECS లేదా NACH అంటారు): నెట్ బ్యాంకింగ్‌లో చూడండి లేదా బ్రాంచ్‌లో అడగండి. ముందు లోన్ లేదా పాలసీ ముగించండి; చెల్లింపు మాత్రమే ఆపితే జరిమానాలు పడవచ్చు."},
                {"en": "Cancel inside the service too: stopping the payment does not always end the subscription. For apps paid through Google Play, open Play Store, then Payments and subscriptions.",
                 "te": "సేవలోనూ రద్దు చేయండి: చెల్లింపు ఆపినంత మాత్రాన సబ్‌స్క్రిప్షన్ ముగియకపోవచ్చు. Google Play ద్వారా కట్టే యాప్‌లకు Play Store తెరిచి, Payments and subscriptions చూడండి."},
                {"en": "Watch for the alert: your bank must send a message at least 24 hours before each Autopay, with the name, amount and date. That is your chance to stop one you do not want.",
                 "te": "హెచ్చరిక గమనించండి: ప్రతి ఆటోపేకు కనీసం 24 గంటల ముందు బ్యాంకు పేరు, మొత్తం, తేదీతో సందేశం పంపాలి. వద్దనుకున్నది ఆపడానికి అదే సమయం."}],
         tips_en="You never need your UPI PIN to receive money. Do not approve an Autopay request you do not recognise, and keep your list somewhere safe to look at every few months.",
         tips_te="డబ్బు అందుకోవడానికి UPI PIN ఎప్పుడూ అవసరం లేదు. గుర్తుపట్టని ఆటోపే అభ్యర్థనను ఆమోదించకండి. మీ జాబితాను దాచి, కొన్ని నెలలకొకసారి చూడండి.",
         online_url="https://upihelp.npci.org.in", online_label="UPI Help (NPCI, official)"),
]
