"""Original beginner articles for the Learn tab, in English and Telugu.

Body format: paragraphs separated by blank lines; "## " starts a heading; "- " starts a list item.
"""

ARTICLES = [
    dict(
        slug="what-is-ai", topic="AI", sort_order=10, reading_minutes=4,
        title_en="What is AI? A plain-language introduction",
        title_te="AI అంటే ఏమిటి? సులభమైన పరిచయం",
        summary_en="Artificial intelligence explained without jargon: what it is, where you already use it, and what it can't do.",
        summary_te="కృత్రిమ మేధ (AI) అంటే ఏమిటి, మీరు ఇప్పటికే ఎక్కడ వాడుతున్నారు, దాని పరిమితులు ఏమిటి — సులభంగా.",
        body_en="""Artificial intelligence (AI) means computer programs that do tasks we usually connect with human thinking: recognising faces in photos, understanding speech, translating languages or writing text.

## How it learns
Most modern AI learns from examples rather than from rules written by a programmer. A program shown millions of photos labelled "tomato" or "not tomato" slowly adjusts itself until it can tell them apart in new photos. This is called machine learning.

## Where you already use it
- Voice typing and voice search on your phone
- Google Maps estimating traffic and travel time
- YouTube and Instagram choosing which videos to show you next
- Translating a WhatsApp message from English to Telugu
- Spam filters in your email

## Chatbots
Tools like ChatGPT, Gemini and Claude are "large language models". They have learned patterns from a huge amount of text, so they can answer questions, explain topics, draft letters and translate. They predict likely words; they do not "know" things the way a person does.

## What AI can't do well
- It can state wrong facts confidently. Always check important answers.
- It may not know about recent events.
- It can reflect unfair patterns in the data it learned from.
- It has no common sense or responsibility. Decisions about health, money or law should involve a qualified person.

## The short version
AI is a powerful tool for finding patterns and producing text, images or speech. Used carefully, it can save time and help you learn. Treat it like a fast, well-read assistant who sometimes makes things up.""",
        body_te="""కృత్రిమ మేధ (Artificial Intelligence – AI) అంటే మనిషి ఆలోచనతో చేసే పనులను చేసే కంప్యూటర్ ప్రోగ్రాములు: ఫోటోల్లో ముఖాలను గుర్తించడం, మాటలను అర్థం చేసుకోవడం, భాషలను అనువదించడం, రాయడం వంటివి.

## ఇది ఎలా నేర్చుకుంటుంది
ఇప్పటి AI ఎక్కువగా ప్రోగ్రామర్ రాసిన నియమాల నుండి కాకుండా ఉదాహరణల నుండి నేర్చుకుంటుంది. “టమాటా”, “టమాటా కాదు” అని గుర్తు పెట్టిన లక్షల ఫోటోలు చూపిస్తే, కొత్త ఫోటోల్లో కూడా తేడా గుర్తించేలా ప్రోగ్రామ్ తనను తాను సర్దుకుంటుంది. దీన్నే మెషిన్ లెర్నింగ్ అంటారు.

## మీరు ఇప్పటికే ఎక్కడ వాడుతున్నారు
- ఫోన్‌లో వాయిస్ టైపింగ్, వాయిస్ సెర్చ్
- గూగుల్ మ్యాప్స్ ట్రాఫిక్, ప్రయాణ సమయం అంచనా వేయడం
- యూట్యూబ్, ఇన్‌స్టాగ్రామ్ తర్వాత ఏ వీడియో చూపించాలో ఎంచుకోవడం
- వాట్సాప్ సందేశాన్ని ఇంగ్లీష్ నుండి తెలుగులోకి అనువదించడం
- ఈమెయిల్‌లో స్పామ్ ఫిల్టర్లు

## చాట్‌బాట్‌లు
ChatGPT, Gemini, Claude వంటివి “లార్జ్ లాంగ్వేజ్ మోడల్స్”. ఇవి చాలా పెద్ద మొత్తంలో రాతల నుండి నమూనాలు నేర్చుకున్నాయి కాబట్టి ప్రశ్నలకు జవాబులు, వివరణలు, ఉత్తరాలు, అనువాదాలు ఇవ్వగలవు. ఇవి తర్వాత వచ్చే పదాన్ని ఊహిస్తాయి; మనిషిలా “తెలుసుకుని” చెప్పవు.

## AI బాగా చేయలేనివి
- తప్పు విషయాలను కూడా నమ్మకంగా చెప్పగలదు. ముఖ్యమైన జవాబులు తప్పకుండా సరిచూసుకోండి.
- ఇటీవలి సంఘటనలు దానికి తెలియకపోవచ్చు.
- నేర్చుకున్న డేటాలోని పక్షపాతాలను ప్రతిబింబించవచ్చు.
- దానికి కామన్ సెన్స్, బాధ్యత ఉండవు. ఆరోగ్యం, డబ్బు, చట్టం విషయాల్లో నిపుణులను సంప్రదించండి.

## క్లుప్తంగా
AI నమూనాలు కనుగొనడానికి, రాత, బొమ్మలు, మాటలు తయారు చేయడానికి శక్తివంతమైన సాధనం. జాగ్రత్తగా వాడితే సమయం ఆదా చేసి, నేర్చుకోవడానికి సహాయపడుతుంది. అప్పుడప్పుడు కల్పించి చెప్పే వేగవంతమైన సహాయకుడిలా దీన్ని చూడండి.""",
        sources=[],
    ),
    dict(
        slug="using-ai-chatbots-safely", topic="AI", sort_order=20, reading_minutes=4,
        title_en="Using AI chatbots: what they're good at and what to check",
        title_te="AI చాట్‌బాట్‌లు వాడటం: ఏం బాగా చేస్తాయి, ఏం సరిచూడాలి",
        summary_en="Practical ways to use ChatGPT, Gemini or Claude for study and work, and the habits that keep you safe.",
        summary_te="చదువుకు, పనికి చాట్‌బాట్‌లను ఉపయోగకరంగా, సురక్షితంగా వాడే మార్గాలు.",
        body_en="""AI chatbots are free or low-cost apps you can type or speak to. Used well, they are like a patient tutor available at any hour.

## Good uses
- Explaining a school or college topic in simple words, or in Telugu
- Drafting a letter, application or shop announcement for you to edit
- Translating between English and Telugu
- Summarising a long document you paste in
- Brainstorming names, ideas or a study plan
- Practising English conversation or interview questions

## How to ask
Be specific. Instead of "Tell me about photosynthesis", try "Explain photosynthesis for a 10th class student in 5 short points, in Telugu." If the answer isn't right, tell it what to change.

## Always check
- Facts, dates, prices and phone numbers. Chatbots can invent them.
- Medical, legal and money advice. Use it to prepare questions, then ask a doctor, lawyer or bank.
- Exam answers. Using AI to understand is fine; copying its answer usually isn't allowed.

## Keep your information private
- Never type your Aadhaar number, bank details, passwords, OTPs or UPI PIN into a chatbot.
- Avoid sharing other people's private details or photos.
- Remember that what you type may be stored by the company that runs the app.""",
        body_te="""AI చాట్‌బాట్‌లు టైప్ చేసి లేదా మాట్లాడి వాడే ఉచిత లేదా తక్కువ ఖర్చు యాప్‌లు. సరిగ్గా వాడితే ఎప్పుడైనా అందుబాటులో ఉండే ఓపికగల ట్యూటర్ లాంటివి.

## మంచి ఉపయోగాలు
- బడి లేదా కాలేజీ పాఠాన్ని సులభమైన మాటల్లో, తెలుగులో వివరించమని అడగడం
- ఉత్తరం, దరఖాస్తు లేదా దుకాణం ప్రకటన మొదటి ప్రతి రాయించుకుని మీరు సరిదిద్దడం
- ఇంగ్లీష్–తెలుగు అనువాదం
- పెద్ద పత్రాన్ని పేస్ట్ చేసి సారాంశం అడగడం
- పేర్లు, ఆలోచనలు, చదువు ప్రణాళిక కోసం సూచనలు
- ఇంగ్లీష్ మాట్లాడటం, ఇంటర్వ్యూ ప్రశ్నలు సాధన చేయడం

## ఎలా అడగాలి
స్పష్టంగా అడగండి. “కిరణజన్య సంయోగక్రియ గురించి చెప్పు” బదులు “10వ తరగతి విద్యార్థికి కిరణజన్య సంయోగక్రియను 5 చిన్న పాయింట్లలో తెలుగులో వివరించు” అని అడగండి. జవాబు సరిగ్గా లేకపోతే ఏం మార్చాలో చెప్పండి.

## తప్పకుండా సరిచూడండి
- వాస్తవాలు, తేదీలు, ధరలు, ఫోన్ నంబర్లు. చాట్‌బాట్‌లు వీటిని కల్పించగలవు.
- ఆరోగ్యం, చట్టం, డబ్బు సలహాలు. ప్రశ్నలు సిద్ధం చేసుకోవడానికి వాడండి, తర్వాత డాక్టర్, లాయర్ లేదా బ్యాంకును అడగండి.
- పరీక్ష జవాబులు. అర్థం చేసుకోవడానికి AI వాడటం మంచిదే; దాని జవాబు కాపీ చేయడం సాధారణంగా అనుమతించరు.

## మీ వివరాలు రహస్యంగా ఉంచండి
- ఆధార్ నంబర్, బ్యాంకు వివరాలు, పాస్‌వర్డ్‌లు, OTP, UPI PIN ఎప్పుడూ చాట్‌బాట్‌లో టైప్ చేయవద్దు.
- ఇతరుల వ్యక్తిగత వివరాలు, ఫోటోలు పంచుకోవద్దు.
- మీరు టైప్ చేసేది యాప్ నడిపే కంపెనీ దగ్గర నిల్వ అవ్వచ్చని గుర్తుంచుకోండి.""",
        sources=[],
    ),
    dict(
        slug="spot-upi-and-online-scams", topic="Online safety", sort_order=30, reading_minutes=3,
        title_en="Spot UPI and online payment scams",
        title_te="UPI, ఆన్‌లైన్ చెల్లింపు మోసాలను గుర్తించండి",
        summary_en="The tricks scammers use most often, five rules that stop them, and where to report fraud quickly.",
        summary_te="మోసగాళ్లు ఎక్కువగా వాడే ఉపాయాలు, వాటిని ఆపే ఐదు నియమాలు, మోసం జరిగితే వెంటనే ఎక్కడ ఫిర్యాదు చేయాలి.",
        body_en="""Most payment fraud works by rushing you or by getting you to share a secret. Knowing the common tricks protects you and your family.

## Common tricks
- A "collect request" or QR code sent to you, saying you will receive money. Scanning or approving it actually sends money away.
- Calls pretending to be from your bank, KYC team, electricity office or courier, asking for an OTP or to install a "support" app.
- Messages saying you have won a prize or a loan is approved, if you pay a small fee first.
- Fake customer-care numbers found through internet search.
- Someone saying they sent money "by mistake" and asking you to return it, when no money arrived.

## Five rules
- You never need to enter your UPI PIN or scan a QR code to receive money.
- Never share an OTP, UPI PIN, card number or password with anyone, including people who say they are from a bank.
- Don't install screen-sharing or "remote support" apps because a caller asked.
- Check your bank or UPI app yourself before believing any "money sent" message.
- Get customer-care numbers only from the official app or website.

## If you've been cheated
Act quickly. Call the national cyber-crime helpline 1930, or report at cybercrime.gov.in. Also call your bank to block the transaction or account. Keep screenshots of messages and transaction IDs.""",
        body_te="""ఎక్కువ చెల్లింపు మోసాలు మిమ్మల్ని తొందరపెట్టి లేదా రహస్య వివరం చెప్పించి జరుగుతాయి. సాధారణ ఉపాయాలు తెలిస్తే మిమ్మల్ని, మీ కుటుంబాన్ని కాపాడుకోవచ్చు.

## సాధారణ ఉపాయాలు
- మీకు డబ్బు వస్తుందని చెప్పి “కలెక్ట్ రిక్వెస్ట్” లేదా QR కోడ్ పంపడం. దాన్ని స్కాన్ చేసినా, ఆమోదించినా మీ డబ్బే పోతుంది.
- బ్యాంకు, KYC, కరెంటు ఆఫీసు లేదా కొరియర్ నుండి అని చెప్పి OTP అడగడం లేదా “సపోర్ట్” యాప్ ఇన్‌స్టాల్ చేయమనడం.
- బహుమతి గెలిచారని లేదా లోన్ మంజూరైందని, ముందు చిన్న ఫీజు కట్టమని సందేశాలు.
- ఇంటర్నెట్ సెర్చ్‌లో కనిపించే నకిలీ కస్టమర్ కేర్ నంబర్లు.
- “పొరపాటున డబ్బు పంపాను, తిరిగి పంపండి” అని అడగడం — నిజానికి డబ్బు రాకపోయినా.

## ఐదు నియమాలు
- డబ్బు అందుకోవడానికి UPI PIN వేయాల్సిన అవసరం గానీ, QR స్కాన్ చేయాల్సిన అవసరం గానీ ఎప్పుడూ ఉండదు.
- OTP, UPI PIN, కార్డు నంబర్, పాస్‌వర్డ్ ఎవరికీ చెప్పవద్దు — బ్యాంకు నుండి అని చెప్పినా సరే.
- కాల్ చేసినవారు అడిగారని స్క్రీన్ షేరింగ్ లేదా “రిమోట్ సపోర్ట్” యాప్‌లు ఇన్‌స్టాల్ చేయవద్దు.
- “డబ్బు పంపాం” సందేశాన్ని నమ్మే ముందు మీ బ్యాంకు లేదా UPI యాప్‌లో మీరే చూసుకోండి.
- కస్టమర్ కేర్ నంబర్లు అధికారిక యాప్ లేదా వెబ్‌సైట్ నుండే తీసుకోండి.

## మోసపోతే
వెంటనే స్పందించండి. జాతీయ సైబర్ క్రైమ్ హెల్ప్‌లైన్ 1930కి కాల్ చేయండి, లేదా cybercrime.gov.in లో ఫిర్యాదు చేయండి. లావాదేవీ లేదా ఖాతా ఆపమని మీ బ్యాంకుకు కూడా కాల్ చేయండి. సందేశాల స్క్రీన్‌షాట్‌లు, లావాదేవీ ID లు దాచుకోండి.""",
        sources=[{"title": "National Cyber Crime Reporting Portal (helpline 1930)", "url": "https://cybercrime.gov.in/", "note": None}],
    ),
    dict(
        slug="check-before-you-forward", topic="Trending & news", sort_order=40, reading_minutes=3,
        title_en="Trending on WhatsApp? Check before you forward",
        title_te="వాట్సాప్‌లో ఫార్వర్డ్ చేసే ముందు సరిచూడండి",
        summary_en="How to tell whether a viral message, photo or video is real, in under two minutes.",
        summary_te="వైరల్ సందేశం, ఫోటో లేదా వీడియో నిజమో కాదో రెండు నిమిషాల్లో ఎలా తెలుసుకోవాలి.",
        body_en="""Trending topics spread fast, and false ones spread fastest. A few quick checks stop you passing on something untrue.

## Warning signs
- "Forwarded many times" label on WhatsApp
- Strong emotion: shock, anger or fear, with "share before it's deleted"
- No date, no place, or no named source
- Too-good-to-be-true offers, free recharges or government schemes you can't find on an official site

## Quick checks
- Search the main claim in Google or Google News. If it's real and big, trusted newspapers or TV channels will have it.
- For photos, do a reverse image search (Google Lens: long-press the image). Old photos are often reused for new events.
- For government announcements, check the official department website or its verified social media account.
- Look at the website address. Fake sites often copy a real name with a small spelling change.

## AI-made content
AI can now create realistic photos, voices and videos. Look for odd hands or text, mismatched lip movement, or a voice that sounds flat. If a video shows a famous person saying something surprising, look for it on their official channels.

## When unsure, don't forward
Not sharing is always safe. If you've already forwarded something false, a short correction in the same group helps.""",
        body_te="""ట్రెండింగ్ విషయాలు వేగంగా వ్యాపిస్తాయి, తప్పుడువి మరింత వేగంగా. కొన్ని చిన్న తనిఖీలు అబద్ధాన్ని ముందుకు పంపకుండా ఆపుతాయి.

## హెచ్చరిక గుర్తులు
- వాట్సాప్‌లో “Forwarded many times” గుర్తు
- షాక్, కోపం, భయం కలిగించేలా ఉండి “తొలగించక ముందే షేర్ చేయండి” అని ఉండటం
- తేదీ, ప్రదేశం లేదా ఆధారం పేరు లేకపోవడం
- నమ్మశక్యం కాని ఆఫర్లు, ఉచిత రీఛార్జ్‌లు, అధికారిక సైట్‌లో దొరకని ప్రభుత్వ పథకాలు

## త్వరిత తనిఖీలు
- ముఖ్యమైన విషయాన్ని Google లేదా Google News లో వెతకండి. నిజమైన పెద్ద వార్త అయితే నమ్మదగిన పత్రికలు, టీవీ ఛానెళ్లలో ఉంటుంది.
- ఫోటోల కోసం రివర్స్ ఇమేజ్ సెర్చ్ చేయండి (Google Lens: ఫోటోపై లాంగ్ ప్రెస్). పాత ఫోటోలను కొత్త సంఘటనలకు వాడటం సాధారణం.
- ప్రభుత్వ ప్రకటనల కోసం అధికారిక శాఖ వెబ్‌సైట్ లేదా ధృవీకరించిన సోషల్ మీడియా ఖాతా చూడండి.
- వెబ్‌సైట్ అడ్రస్ చూడండి. నకిలీ సైట్లు అసలు పేరును చిన్న స్పెల్లింగ్ మార్పుతో కాపీ చేస్తాయి.

## AI తయారు చేసిన కంటెంట్
AI ఇప్పుడు నిజమైనట్టు కనిపించే ఫోటోలు, గొంతులు, వీడియోలు తయారు చేయగలదు. విచిత్రమైన చేతులు లేదా అక్షరాలు, పెదవుల కదలిక సరిపోకపోవడం, చప్పగా ఉండే గొంతు గమనించండి. ప్రముఖ వ్యక్తి ఆశ్చర్యకరమైనది చెబుతున్న వీడియో వస్తే, వారి అధికారిక ఛానెళ్లలో వెతకండి.

## అనుమానం ఉంటే ఫార్వర్డ్ చేయవద్దు
షేర్ చేయకపోవడం ఎప్పుడూ సురక్షితం. ఇప్పటికే తప్పుడు విషయం ఫార్వర్డ్ చేసి ఉంటే, అదే గ్రూపులో చిన్న సవరణ పంపడం సహాయపడుతుంది.""",
        sources=[],
    ),
]

# Public RSS feeds (headline + link only). Editors can disable, remove or add feeds in /admin.
# Check each publisher's terms for headline use before launch.
# (section, name, url, language, state). State None = shown in every town; Telugu feeds and Telugu
# cinema only in Andhra towns; Kannada cinema only in Karnataka (Bengaluru).
AP, KA = "Andhra Pradesh", "Karnataka"
FEEDS = [
    ("cricket", "Google News · Cricket (English)", "https://news.google.com/rss/search?q=cricket+India&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    ("cricket", "Google News · క్రికెట్ (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%95%E0%B1%8D%E0%B0%B0%E0%B0%BF%E0%B0%95%E0%B1%86%E0%B0%9F%E0%B1%8D&hl=te&gl=IN&ceid=IN:te", "te", AP),
    ("cinema", "Google News · Telugu cinema (English)", "https://news.google.com/rss/search?q=Tollywood+OR+%22Telugu+movie%22&hl=en-IN&gl=IN&ceid=IN:en", "en", AP),
    ("cinema", "Google News · తెలుగు సినిమా (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%A4%E0%B1%86%E0%B0%B2%E0%B1%81%E0%B0%97%E0%B1%81+%E0%B0%B8%E0%B0%BF%E0%B0%A8%E0%B0%BF%E0%B0%AE%E0%B0%BE&hl=te&gl=IN&ceid=IN:te", "te", AP),
    ("cinema", "Google News · Kannada cinema (English)", "https://news.google.com/rss/search?q=%22Kannada+film%22+OR+%22Kannada+movie%22+OR+%22Kannada+cinema%22+OR+%22Kannada+actor%22&hl=en-IN&gl=IN&ceid=IN:en", "en", KA),
    ("trending", "Google News · Top stories India (English)", "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    ("trending", "Google News · ముఖ్య వార్తలు (Telugu)", "https://news.google.com/rss?hl=te&gl=IN&ceid=IN:te", "te", AP),
    # Tirumala (also added by migration 0045 on existing sites)
    ("tirumala", "TTD official news (news.tirumala.org)", "https://news.tirumala.org/feed/", "en", None),
    ("tirumala", "Google News · TTD Tirumala (English)", "https://news.google.com/rss/search?q=TTD+Tirumala&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    # AI and technology news, and job notifications (also added by migration 0063 on existing sites)
    ("tech", "Google News · AI and technology (English)", "https://news.google.com/rss/search?q=%22artificial+intelligence%22+OR+%22AI+tools%22+OR+ChatGPT+OR+Gemini+AI&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    ("tech", "Google News · కృత్రిమ మేధ (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%95%E0%B1%83%E0%B0%A4%E0%B1%8D%E0%B0%B0%E0%B0%BF%E0%B0%AE+%E0%B0%AE%E0%B1%87%E0%B0%A7+OR+%E0%B0%8F%E0%B0%90+OR+%E0%B0%9A%E0%B0%BE%E0%B0%9F%E0%B1%8D%E2%80%8C%E0%B0%9C%E0%B1%80%E0%B0%AA%E0%B1%80%E0%B0%9F%E0%B1%80&hl=te&gl=IN&ceid=IN:te", "te", AP),
    ("jobs", "Google News · AP job notifications (English)", "https://news.google.com/rss/search?q=%22Andhra+Pradesh%22+recruitment+notification+jobs&hl=en-IN&gl=IN&ceid=IN:en", "en", AP),
    ("jobs", "Google News · ఉద్యోగ నోటిఫికేషన్లు (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%89%E0%B0%A6%E0%B1%8D%E0%B0%AF%E0%B1%8B%E0%B0%97+%E0%B0%A8%E0%B1%8B%E0%B0%9F%E0%B0%BF%E0%B0%AB%E0%B0%BF%E0%B0%95%E0%B1%87%E0%B0%B7%E0%B0%A8%E0%B1%8D+OR+%E0%B0%89%E0%B0%A6%E0%B1%8D%E0%B0%AF%E0%B1%8B%E0%B0%97%E0%B0%BE%E0%B0%B2%E0%B1%81+%E0%B0%AD%E0%B0%B0%E0%B1%8D%E0%B0%A4%E0%B1%80&hl=te&gl=IN&ceid=IN:te", "te", AP),
    ("jobs", "Google News · Karnataka job notifications (English)", "https://news.google.com/rss/search?q=Karnataka+recruitment+notification+jobs&hl=en-IN&gl=IN&ceid=IN:en", "en", KA),
    ("jobs", "Google News · Central government recruitment (English)", "https://news.google.com/rss/search?q=recruitment+%22apply+online%22+vacancies&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    ("tirumala", "Google News · తిరుమల (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%A4%E0%B0%BF%E0%B0%B0%E0%B1%81%E0%B0%AE%E0%B0%B2+%E0%B0%9F%E0%B1%80%E0%B0%9F%E0%B1%80%E0%B0%A1%E0%B1%80&hl=te&gl=IN&ceid=IN:te", "te", AP),
    # Farming trends, natural and organic farming (also added by migration 0066 on existing sites)
    ("agri", "Google News · Natural farming and agritech (English)", "https://news.google.com/rss/search?q=%22natural+farming%22+OR+%22organic+farming%22+OR+agritech+OR+%22agri+startup%22+India&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    ("agri", "Google News · ప్రకృతి వ్యవసాయం (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%AA%E0%B1%8D%E0%B0%B0%E0%B0%95%E0%B1%83%E0%B0%A4%E0%B0%BF+%E0%B0%B5%E0%B1%8D%E0%B0%AF%E0%B0%B5%E0%B0%B8%E0%B0%BE%E0%B0%AF%E0%B0%82+OR+%E0%B0%B8%E0%B1%87%E0%B0%82%E0%B0%A6%E0%B1%8D%E0%B0%B0%E0%B0%BF%E0%B0%AF+%E0%B0%B5%E0%B1%8D%E0%B0%AF%E0%B0%B5%E0%B0%B8%E0%B0%BE%E0%B0%AF%E0%B0%82+OR+%E0%B0%B5%E0%B1%8D%E0%B0%AF%E0%B0%B5%E0%B0%B8%E0%B0%BE%E0%B0%AF+%E0%B0%A1%E0%B1%8D%E0%B0%B0%E0%B1%8B%E0%B0%A8%E0%B1%8D&hl=te&gl=IN&ceid=IN:te", "te", AP),
    ("agri", "Google News · Karnataka farming (English)", "https://news.google.com/rss/search?q=Karnataka+%22organic+farming%22+OR+%22natural+farming%22+OR+farmers&hl=en-IN&gl=IN&ceid=IN:en", "en", KA),
    # Health alerts: Nipah (also added by migration 0067). The Nipah page and ticker line show while these have fresh news.
    ("health", "Google News · Nipah virus (English)", "https://news.google.com/rss/search?q=Nipah+virus+India&hl=en-IN&gl=IN&ceid=IN:en", "en", None),
    ("health", "Google News · నిపా వైరస్ (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%A8%E0%B0%BF%E0%B0%AA%E0%B0%BE+%E0%B0%B5%E0%B1%88%E0%B0%B0%E0%B0%B8%E0%B1%8D&hl=te&gl=IN&ceid=IN:te", "te", AP),
    # State news in Trending, so a big regional story isn't lost among national headlines (also added by migration 0068)
    ("trending", "Google News · Andhra Pradesh (English)", "https://news.google.com/rss/search?q=%22Andhra+Pradesh%22&hl=en-IN&gl=IN&ceid=IN:en", "en", AP),
    ("trending", "Google News · Telangana (English)", "https://news.google.com/rss/search?q=Telangana&hl=en-IN&gl=IN&ceid=IN:en", "en", AP),
    ("trending", "Google News · ఆంధ్రప్రదేశ్, తెలంగాణ (Telugu)", "https://news.google.com/rss/search?q=%E0%B0%86%E0%B0%82%E0%B0%A7%E0%B1%8D%E0%B0%B0%E0%B0%AA%E0%B1%8D%E0%B0%B0%E0%B0%A6%E0%B1%87%E0%B0%B6%E0%B1%8D+OR+%E0%B0%A4%E0%B1%86%E0%B0%B2%E0%B0%82%E0%B0%97%E0%B0%BE%E0%B0%A3&hl=te&gl=IN&ceid=IN:te", "te", AP),
    ("trending", "Google News · Karnataka (English)", "https://news.google.com/rss/search?q=Karnataka&hl=en-IN&gl=IN&ceid=IN:en", "en", KA),
]
