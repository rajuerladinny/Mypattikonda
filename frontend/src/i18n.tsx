import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Lang = "en" | "te";

/** Interface text in English and Telugu. Content from the database (names, history) carries
 *  its own Telugu fields; `pick()` chooses between them. Telugu strings should be reviewed by
 *  a native speaker before launch. */
const STRINGS = {
  // header & footer
  "nav.home": ["Home", "హోమ్"],
  "nav.about": ["About Us", "మా గురించి"],
  "nav.shops": ["Shop Listings", "దుకాణాలు"],
  "nav.contact": ["Contact Us", "సంప్రదించండి"],
  "nav.news": ["News", "వార్తలు"],
  "nav.learn": ["Learn", "నేర్చుకోండి"],
  "nav.menu": ["Menu", "మెనూ"],
  "nav.skip": ["Skip to content", "విషయానికి వెళ్ళండి"],
  "lang.switch": ["తెలుగు", "English"],
  "lang.switchLabel": ["Read this site in Telugu", "Read this site in English"],
  "footer.tagline": ["Shops, schools, cinemas, buses, tomato prices and the town's history.", "దుకాణాలు, పాఠశాలలు, సినిమాలు, బస్సులు, టమాటా ధరలు, ఊరి చరిత్ర."],
  "footer.education": ["Education", "విద్య"],
  "footer.movies": ["Movies", "సినిమాలు"],
  "footer.buses": ["Buses", "బస్సులు"],
  "footer.prices": ["Tomato prices", "టమాటా ధరలు"],
  "footer.listShop": ["List your shop", "మీ దుకాణం చేర్చండి"],
  "footer.report": ["Report a change", "మార్పు తెలియజేయండి"],
  "footer.oldPhotos": ["Share old photos", "పాత ఫోటోలు పంపండి"],
  "offline": ["You're offline. Showing pages saved on this phone; they may be out of date.", "ఇంటర్నెట్ లేదు. ఈ ఫోన్‌లో సేవ్ అయిన పేజీలు చూపిస్తున్నాం; పాతవి కావచ్చు."],

  // search
  "search.label": ["Find a shop, place or bus route", "దుకాణం, ప్రదేశం లేదా బస్సు మార్గం వెతకండి"],
  "search.placeholder": ["e.g. near Ambedkar Circle, పత్తికొండ, Kurnool bus", "ఉదా: అంబేద్కర్ సర్కిల్ దగ్గర, Kurnool bus"],
  "search.button": ["Search", "వెతకండి"],
  "search.hint": ["Search in English or Telugu, by name or nearby landmark.", "తెలుగు లేదా ఇంగ్లీష్‌లో, పేరు లేదా దగ్గరి గుర్తుతో వెతకండి."],
  "search.places": ["{n} places for “{q}”", "“{q}” కోసం {n} ప్రదేశాలు"],
  "search.none": ["Nothing matched. Try a nearby landmark, a different spelling, or the Telugu name.", "ఏమీ దొరకలేదు. దగ్గరి గుర్తు, వేరే స్పెల్లింగ్ లేదా తెలుగు పేరుతో ప్రయత్నించండి."],
  "search.suggest": ["Know a place we're missing? Suggest a listing.", "మాకు తెలియని ప్రదేశం ఉందా? తెలియజేయండి."],

  // home
  "home.fallbackTitle": ["Find shops, schools, films and buses in Pattikonda", "పత్తికొండలో దుకాణాలు, పాఠశాలలు, సినిమాలు, బస్సులు"],
  "home.browse": ["Browse by category", "వర్గాల వారీగా చూడండి"],
  "cat.shops": ["Shops", "దుకాణాలు"],
  "cat.education": ["Education", "విద్య"],
  "cat.movies": ["Movies", "సినిమాలు"],
  "cat.buses": ["Buses", "బస్సులు"],
  "cat.prices": ["Tomato prices", "టమాటా ధరలు"],
  "home.localShops": ["Local shops", "స్థానిక దుకాణాలు"],
  "home.allShops": ["All shop listings", "అన్ని దుకాణాలు"],
  "home.shopsEmpty": ["Shop listings are being checked. Check back soon.", "దుకాణాల వివరాలు పరిశీలనలో ఉన్నాయి."],
  "home.ownShop": ["Own a shop in Pattikonda?", "పత్తికొండలో మీకు దుకాణం ఉందా?"],
  "home.ownShopText": ["Get a page you can share with customers.", "కస్టమర్లతో పంచుకునే మీ సొంత పేజీ పొందండి."],
  "home.listShop": ["List your shop", "మీ దుకాణం చేర్చండి"],
  "home.demoShop": ["View demo shop", "నమూనా దుకాణం చూడండి"],
  "home.movies": ["Today's movies", "ఈరోజు సినిమాలు"],
  "home.allShows": ["All theatres and shows", "అన్ని థియేటర్లు, షోలు"],
  "home.noShows": ["No confirmed screenings right now.", "ప్రస్తుతం నిర్ధారించిన షోలు లేవు."],
  "home.theatreDir": ["See the theatre directory", "థియేటర్ల జాబితా చూడండి"],
  "home.buses": ["Bus routes", "బస్సు మార్గాలు"],
  "home.busesEmpty": ["Routes are being checked.", "మార్గాలు పరిశీలనలో ఉన్నాయి."],
  "home.busNote": ["Departure dates, fares and seats are on the booking provider's site.", "తేదీలు, ఛార్జీలు, సీట్లు బుకింగ్ సైట్‌లో చూడండి."],

  // prices
  "price.title": ["Today's tomato price", "ఈరోజు టమాటా ధర"],
  "price.market": ["Pattikonda market · wholesale", "పత్తికొండ మార్కెట్ · హోల్‌సేల్"],
  "price.perKg": ["per kg", "కిలోకు"],
  "price.mostCommon": ["Most common price", "ఎక్కువగా పలికిన ధర"],
  "price.range": ["Range {min} – {max}", "కనిష్ఠం {min} – గరిష్ఠం {max}"],
  "price.up": ["Up {d} from {date}", "{date} కంటే {d} పెరిగింది"],
  "price.down": ["Down {d} from {date}", "{date} కంటే {d} తగ్గింది"],
  "price.same": ["Same as {date}", "{date} లాగే ఉంది"],
  "price.updated": ["Price for {date}", "{date} ధర"],
  "price.stale": ["Today's price hasn't been entered yet. Showing the latest available.", "ఈరోజు ధర ఇంకా నమోదు కాలేదు. తాజా ధర చూపిస్తున్నాం."],
  "price.none": ["No prices have been entered yet.", "ఇంకా ధరలు నమోదు కాలేదు."],
  "price.trend": ["Last 30 days", "గత 30 రోజులు"],
  "price.chartLabel": ["Most common tomato price per kg, with the day's range shaded", "రోజువారీ టమాటా ధర (కిలోకు)"],
  "price.table": ["Show prices as a table", "ధరలను పట్టికగా చూడండి"],
  "price.date": ["Date", "తేదీ"],
  "price.min": ["Min", "కనిష్ఠం"],
  "price.max": ["Max", "గరిష్ఠం"],
  "price.modal": ["Most common", "సాధారణ ధర"],
  "price.source": ["Source", "ఆధారం"],
  "price.disclaimer": ["Wholesale prices at the Pattikonda market, entered by our editors from the market committee's daily rates. Retail prices are higher. Check at the market before selling.", "పత్తికొండ మార్కెట్ హోల్‌సేల్ ధరలు, మార్కెట్ కమిటీ రోజువారీ ధరల నుండి మా ఎడిటర్లు నమోదు చేస్తారు. అమ్మే ముందు మార్కెట్‌లో నిర్ధారించుకోండి."],
  "price.seeAll": ["See price trend", "ధరల ట్రెండ్ చూడండి"],

  // shops
  "shops.title": ["Shop listings", "దుకాణాలు"],
  "shops.searchLabel": ["Find a shop by name or landmark", "పేరు లేదా దగ్గరి గుర్తుతో దుకాణం వెతకండి"],
  "shops.searchPlaceholder": ["e.g. Ambedkar Circle", "ఉదా: అంబేద్కర్ సర్కిల్"],
  "shops.filters": ["Filters", "ఫిల్టర్లు"],
  "shops.type": ["Shop type", "దుకాణం రకం"],
  "shops.openNow": ["Open now", "ఇప్పుడు తెరిచి ఉన్నవి"],
  "shops.clear": ["Clear filters", "ఫిల్టర్లు తీసేయండి"],
  "shops.count": ["{n} shops", "{n} దుకాణాలు"],
  "shops.count1": ["1 shop", "1 దుకాణం"],
  "shops.matching": ["matching “{q}”", "“{q}” కి సరిపోయేవి"],
  "shops.empty": ["No shops match yet. Try another landmark or spelling.", "సరిపోయే దుకాణాలు లేవు. వేరే గుర్తు లేదా స్పెల్లింగ్ ప్రయత్నించండి."],
  "shops.suggest": ["Suggest a shop", "దుకాణం సూచించండి"],
  "shops.cta": ["a maintained page you can share on WhatsApp.", "వాట్సాప్‌లో పంచుకునే మీ దుకాణం పేజీ."],
  "loading": ["Loading…", "లోడ్ అవుతోంది…"],
  "sample": ["Sample", "నమూనా"],

  // open status
  "open.now": ["Open now", "ఇప్పుడు తెరిచి ఉంది"],
  "open.closes": ["closes {t}", "{t}కి మూసివేస్తారు"],
  "open.closed": ["Closed", "మూసి ఉంది"],
  "open.opensToday": ["opens {t}", "{t}కి తెరుస్తారు"],
  "open.opensTomorrow": ["opens tomorrow {t}", "రేపు {t}కి తెరుస్తారు"],
  "open.opensDay": ["opens {d} {t}", "{d} {t}కి తెరుస్తారు"],

  // place page
  "place.demo": ["Demo — this shop is fictional.", "నమూనా — ఈ దుకాణం కల్పితం."],
  "place.demoText": ["It shows what a shop owner's page looks like. Hours, landmark and products are sample content.", "దుకాణదారుకు వచ్చే పేజీ ఎలా ఉంటుందో చూపిస్తుంది. వివరాలన్నీ నమూనా మాత్రమే."],
  "place.preview": ["Private preview.", "ప్రైవేట్ ప్రివ్యూ."],
  "place.previewText": ["Only people with this link can see the draft. It is not in the directory yet.", "ఈ లింక్ ఉన్నవారు మాత్రమే చూడగలరు. ఇంకా జాబితాలో లేదు."],
  "place.checked": ["Checked by editors", "ఎడిటర్లు పరిశీలించారు"],
  "place.sampleListing": ["Sample listing", "నమూనా జాబితా"],
  "place.photo": ["Photo", "ఫోటో"],
  "place.photos": ["Photos", "ఫోటోలు"],
  "place.find": ["What you'll find", "ఇక్కడ దొరికేవి"],
  "place.shows": ["Upcoming shows", "రాబోయే షోలు"],
  "place.noShows": ["No confirmed shows listed. Check at the theatre.", "నిర్ధారించిన షోలు లేవు. థియేటర్‌లో అడగండి."],
  "place.visit": ["Plan your visit", "సందర్శన వివరాలు"],
  "place.landmark": ["Nearby landmark", "దగ్గరి గుర్తు"],
  "place.address": ["Address", "చిరునామా"],
  "place.hours": ["Hours", "సమయాలు"],
  "place.phone": ["Phone", "ఫోన్"],
  "place.lastChecked": ["Last checked", "చివరిగా పరిశీలించింది"],
  "place.call": ["Call", "కాల్ చేయండి"],
  "place.whatsapp": ["WhatsApp", "వాట్సాప్"],
  "place.directions": ["Directions", "దారి చూపు"],
  "place.share": ["Share on WhatsApp", "వాట్సాప్‌లో పంచుకోండి"],
  "place.near": ["Near", "దగ్గర"],
  "place.demoButtons": ["On a live page these buttons work once the shop supplies a phone number, WhatsApp number and map location.", "దుకాణం ఫోన్, వాట్సాప్ నంబర్, మ్యాప్ లొకేషన్ ఇస్తే ఈ బటన్లు పనిచేస్తాయి."],
  "place.noContact": ["Contact details haven't been supplied yet.", "ఫోన్ వివరాలు ఇంకా ఇవ్వలేదు."],
  "place.wrong": ["Something wrong?", "ఏదైనా తప్పు ఉందా?"],

  // not found / errors
  "nf.title": ["We couldn't find that page", "ఆ పేజీ దొరకలేదు"],
  "nf.text": ["It may have moved or not be published yet. Try searching, or suggest it.", "అది మారి ఉండవచ్చు లేదా ఇంకా ప్రచురించలేదు. వెతకండి లేదా మాకు తెలియజేయండి."],
  "err.load": ["Couldn't load this page. Check your connection and try again.", "పేజీ లోడ్ కాలేదు. ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి."],

  // share photos
  "photos.title": ["Share old photos of Pattikonda", "పత్తికొండ పాత ఫోటోలు పంపండి"],
  "photos.intro": ["Do you have photos of the town from years ago — the market, the bus stand, temples, schools, festivals, family studio portraits? Send a photo or a phone picture of the print. We'll credit you by name.", "చాలా ఏళ్ళ క్రితం ఊరి ఫోటోలు — మార్కెట్, బస్టాండ్, గుడులు, బడులు, పండుగలు, కుటుంబ స్టూడియో ఫోటోలు — మీ దగ్గర ఉన్నాయా? ఫోటో లేదా ప్రింట్‌ను ఫోన్‌తో తీసి పంపండి. మీ పేరుతో క్రెడిట్ ఇస్తాం."],
  "photos.how": ["What happens next", "తర్వాత ఏమవుతుంది"],
  "photos.how1": ["Your photo is saved privately. It is not shown on the site yet.", "మీ ఫోటో ప్రైవేట్‌గా సేవ్ అవుతుంది. వెంటనే సైట్‌లో కనిపించదు."],
  "photos.how2": ["An editor may contact you to confirm the details and permission.", "వివరాలు, అనుమతి నిర్ధారించడానికి ఎడిటర్ మిమ్మల్ని సంప్రదించవచ్చు."],
  "photos.how3": ["Once approved it appears on About Us with your name as credit.", "ఆమోదించాక మీ పేరుతో “మా గురించి” పేజీలో కనిపిస్తుంది."],
  "photos.file": ["Photo", "ఫోటో"],
  "photos.fileHelp": ["JPG or PNG, up to 15 MB. A clear phone picture of a printed photo is fine.", "JPG లేదా PNG, 15 MB వరకు. ప్రింట్ ఫోటోను ఫోన్‌తో స్పష్టంగా తీసినా సరిపోతుంది."],
  "photos.tooBig": ["This file is larger than 15 MB. Please choose a smaller photo.", "ఈ ఫైల్ 15 MB కంటే పెద్దది. చిన్న ఫోటో ఎంచుకోండి."],
  "photos.description": ["What does the photo show?", "ఫోటోలో ఏముంది?"],
  "photos.descriptionHelp": ["e.g. “Weekly market near the old bus stand”", "ఉదా: “పాత బస్టాండ్ దగ్గర వారపు సంత”"],
  "photos.when": ["Roughly when was it taken?", "సుమారు ఎప్పుడు తీశారు?"],
  "photos.whenHelp": ["e.g. 1975, or “1960s”", "ఉదా: 1975, లేదా “1960లలో”"],
  "photos.where": ["Where in Pattikonda?", "పత్తికొండలో ఎక్కడ?"],
  "photos.name": ["Your name, for the photo credit", "ఫోటో క్రెడిట్ కోసం మీ పేరు"],
  "photos.contact": ["Phone or email, so an editor can reach you", "ఎడిటర్ సంప్రదించడానికి ఫోన్ లేదా ఈమెయిల్"],
  "photos.contactHelp": ["Only editors see this. It's never published.", "ఇది ఎడిటర్లకు మాత్రమే కనిపిస్తుంది. ఎప్పుడూ ప్రచురించం."],
  "photos.consent": ["I took this photo or have the owner's permission, and I allow Pattikonda to publish it with the credit above.", "ఈ ఫోటో నేను తీశాను లేదా యజమాని అనుమతి ఉంది. పై క్రెడిట్‌తో పత్తికొండ సైట్‌లో ప్రచురించడానికి అంగీకరిస్తున్నాను."],
  "photos.send": ["Send photo", "ఫోటో పంపండి"],
  "photos.sending": ["Sending…", "పంపుతోంది…"],
  "photos.thanks": ["Thank you — we've received your photo", "ధన్యవాదాలు — మీ ఫోటో అందింది"],
  "photos.ref": ["Your reference number:", "మీ రిఫరెన్స్ నంబర్:"],
  "photos.another": ["Send another photo", "మరో ఫోటో పంపండి"],
  "photos.optional": ["(optional)", "(ఐచ్ఛికం)"],
  "photos.error": ["Couldn't send the photo:", "ఫోటో పంపలేకపోయాం:"],
  "optional": ["(optional)", "(ఐచ్ఛికం)"],

  // contact
  "contact.title": ["Contact us", "మమ్మల్ని సంప్రదించండి"],
  "contact.intro": ["Suggest a place, correct a location or offer a landmark photo. Editors read every message.", "ప్రదేశం సూచించండి, చిరునామా సరిచేయండి లేదా ఫోటో పంపండి. ప్రతి సందేశం ఎడిటర్లు చదువుతారు."],
  "contact.what": ["What would you like to do?", "మీరు ఏం చేయాలనుకుంటున్నారు?"],
  "contact.k.new_listing": ["Suggest a listing", "కొత్త ప్రదేశం సూచించండి"],
  "contact.k.correction": ["Correct a location or detail", "చిరునామా లేదా వివరం సరిచేయండి"],
  "contact.k.photo": ["Offer a landmark photo", "ప్రదేశం ఫోటో పంపండి"],
  "contact.k.other": ["Something else", "ఇంకేదైనా"],
  "contact.about": ["About listing:", "ఈ జాబితా గురించి:"],
  "contact.details": ["Details", "వివరాలు"],
  "contact.help.photo": ["Describe the photo and where it was taken. An editor will contact you about sending it and recording permission.", "ఫోటో ఏమిటో, ఎక్కడ తీశారో రాయండి. పంపడం, అనుమతి గురించి ఎడిటర్ సంప్రదిస్తారు."],
  "contact.help.correction": ["What has changed? A nearby landmark helps — e.g. “moved to near Ambedkar Circle”.", "ఏం మారింది? దగ్గరి గుర్తు చెప్పండి — ఉదా: “అంబేద్కర్ సర్కిల్ దగ్గరికి మారింది”."],
  "contact.help.history": ["What should we add or correct? Please name your source: a book, record, inscription, or the elder who told you.", "ఏం చేర్చాలి లేదా సరిచేయాలి? మీ ఆధారం చెప్పండి: పుస్తకం, రికార్డు, శాసనం లేదా చెప్పిన పెద్దలు."],
  "contact.help.default": ["Name, what it is and a nearby landmark.", "పేరు, అది ఏమిటి, దగ్గరి గుర్తు."],
  "contact.tooShort": ["Please add a few more details (at least 10 characters).", "ఇంకొన్ని వివరాలు రాయండి (కనీసం 10 అక్షరాలు)."],
  "contact.reply": ["Phone or email for a reply", "జవాబు కోసం ఫోన్ లేదా ఈమెయిల్"],
  "contact.replyHelp": ["Only editors see this. It's never published.", "ఇది ఎడిటర్లకు మాత్రమే కనిపిస్తుంది. ఎప్పుడూ ప్రచురించం."],
  "contact.send": ["Send to editors", "ఎడిటర్లకు పంపండి"],
  "contact.sending": ["Sending…", "పంపుతోంది…"],
  "contact.error": ["Couldn't save your message:", "మీ సందేశం సేవ్ కాలేదు:"],
  "contact.thanks": ["Thank you — we've saved your message", "ధన్యవాదాలు — మీ సందేశం అందింది"],
  "contact.ref": ["Your reference number:", "మీ రిఫరెన్స్ నంబర్:"],
  "contact.next": ["An editor will review it. Nothing changes on the site until it's checked and approved.", "ఎడిటర్ పరిశీలిస్తారు. ఆమోదించే వరకు సైట్‌లో ఏమీ మారదు."],
  "contact.oldPhotoLink": ["Sharing an old photo? Use the photo upload form.", "పాత ఫోటో పంపుతున్నారా? ఫోటో అప్‌లోడ్ ఫారం వాడండి."],

  // about
  "about.eyebrow": ["About Pattikonda", "పత్తికొండ గురించి"],
  "about.title": ["Pattikonda, then and now", "పత్తికొండ — అప్పుడు, ఇప్పుడు"],
  "about.intro": ["A town in Kurnool district, Andhra Pradesh, known today for its tomato market. Below is what we can document about its past. Every statement lists its sources and is labelled by how firmly it is supported.", "ఆంధ్రప్రదేశ్, కర్నూలు జిల్లాలోని పట్టణం — ఈరోజు టమాటా మార్కెట్‌కు ప్రసిద్ధి. దీని గతం గురించి ఆధారాలతో చెప్పగలిగినది కింద ఉంది. ప్రతి విషయానికి ఆధారాలు, అవి ఎంత బలమైనవో తెలిపే గుర్తు ఉన్నాయి."],
  "about.labels": ["How we label history", "చరిత్రను ఎలా గుర్తిస్తాం"],
  "about.name": ["How the name came", "పేరు ఎలా వచ్చింది"],
  "about.nameIntro": ["No source we have found settles where the name comes from. These are the accounts we know of.", "పేరు ఎలా వచ్చిందో ఖచ్చితంగా చెప్పే ఆధారం మాకు దొరకలేదు. మాకు తెలిసిన కథనాలు ఇవి."],
  "about.timeline": ["Through the years", "కాలక్రమం"],
  "about.undated": ["Undated", "తేదీ లేదు"],
  "about.oldPhotos": ["Old photographs", "పాత ఫోటోలు"],
  "about.noPhotos": ["We haven't published any old photographs yet. We only show real photos whose owners have given permission.", "ఇంకా పాత ఫోటోలు ప్రచురించలేదు. యజమానుల అనుమతి ఉన్న నిజమైన ఫోటోలు మాత్రమే చూపిస్తాం."],
  "about.havePhotos": ["Do you have old photos of Pattikonda?", "పత్తికొండ పాత ఫోటోలు మీ దగ్గర ఉన్నాయా?"],
  "about.havePhotosText": ["The market, bus stand, temples, schools, festivals, family studio portraits — anything from years ago. We'll credit you by name.", "మార్కెట్, బస్టాండ్, గుడులు, బడులు, పండుగలు, కుటుంబ స్టూడియో ఫోటోలు — పాతవి ఏవైనా. మీ పేరుతో క్రెడిట్ ఇస్తాం."],
  "about.sharePhoto": ["Share an old photo", "పాత ఫోటో పంపండి"],
  "about.help": ["Help us get the history right", "చరిత్రను సరిగ్గా చెప్పడానికి సహాయం చేయండి"],
  "about.helpText": ["If you know the story of the name from elders, have a copy of an old record, or can point to an inscription or document, please tell us. An editor checks every contribution and cites it before anything changes here.", "పేరు వెనుక కథ పెద్దల నుండి తెలిసినా, పాత రికార్డు ఉన్నా, శాసనం లేదా పత్రం గురించి తెలిసినా మాకు చెప్పండి. ఎడిటర్ పరిశీలించి, ఆధారంతో మాత్రమే మారుస్తారు."],
  "about.sendSource": ["Send a correction or source", "సవరణ లేదా ఆధారం పంపండి"],
  "about.sources": ["Sources", "ఆధారాలు"],
  "conf.recorded": ["Recorded", "నమోదైనది"],
  "conf.reported": ["Reported", "ప్రచురితం"],
  "conf.tradition": ["Local tradition", "స్థానిక కథనం"],
  "conf.recorded.help": ["Found in official records, gazetteers or government notifications.", "అధికారిక రికార్డులు, గెజెటీర్లు లేదా ప్రభుత్వ ఉత్తర్వుల్లో ఉంది."],
  "conf.reported.help": ["From published secondary sources; not yet checked against primary records.", "ప్రచురిత ద్వితీయ ఆధారాల నుండి; ఇంకా మూల రికార్డులతో సరిచూడలేదు."],
  "conf.tradition.help": ["A popular or oral account without a documentary source.", "పత్రాధారం లేని ప్రచారంలోని లేదా మౌఖిక కథనం."],
  "back.home": ["Back to Home", "హోమ్‌కి వెళ్ళండి"],

  // news
  "news.title": ["News", "వార్తలు"],
  "news.cricket": ["Cricket", "క్రికెట్"],
  "news.cinema": ["Telugu cinema", "తెలుగు సినిమా"],
  "news.trending": ["Trending", "ట్రెండింగ్"],
  "news.all": ["All", "అన్నీ"],
  "news.english": ["English", "English"],
  "news.telugu": ["తెలుగు", "తెలుగు"],
  "news.language": ["Language", "భాష"],
  "news.note": ["Headlines link to the original publishers. Pattikonda doesn't write or check these stories.", "శీర్షికలు అసలు ప్రచురణకర్తల సైట్లకు వెళ్తాయి. ఈ వార్తలను పత్తికొండ రాయదు, పరిశీలించదు."],
  "news.updated": ["Updated {t}", "{t} నవీకరించబడింది"],
  "news.empty": ["No headlines right now. Check back soon.", "ప్రస్తుతం వార్తలు లేవు. కాసేపటి తర్వాత చూడండి."],
  "news.opens": ["opens the publisher's site", "ప్రచురణకర్త సైట్‌లో తెరుచుకుంటుంది"],
  "news.latest": ["Latest news", "తాజా వార్తలు"],
  "news.more": ["More {s} news", "మరిన్ని {s} వార్తలు"],
  "news.sections": ["News sections", "వార్తా విభాగాలు"],

  // learn
  "learn.title": ["Learn", "నేర్చుకోండి"],
  "learn.intro": ["Short, plain-language guides to AI, staying safe online and making sense of what's trending. Written by our team in English and Telugu.", "AI, ఆన్‌లైన్ భద్రత, ట్రెండింగ్ విషయాలను అర్థం చేసుకోవడంపై సులభమైన చిన్న గైడ్‌లు. మా బృందం ఇంగ్లీష్, తెలుగులో రాసింది."],
  "learn.minutes": ["{n} min read", "{n} నిమిషాల చదువు"],
  "learn.read": ["Read", "చదవండి"],
  "learn.all": ["All guides", "అన్ని గైడ్‌లు"],
  "learn.otherLang": ["తెలుగులో చదవండి", "Read in English"],
  "learn.sources": ["Sources", "ఆధారాలు"],
  "learn.suggest": ["Want a guide on another topic? Tell us.", "మరో విషయంపై గైడ్ కావాలా? మాకు చెప్పండి."],
} as const satisfies Record<string, readonly [string, string]>;

export type Key = keyof typeof STRINGS;

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: Key, vars?: Record<string, string | number>) => string;
  pick: (en: string, te?: string | null) => string;
  locale: string;
}

const LangContext = createContext<Ctx | null>(null);
const STORE = "ptk-lang";

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORE);
    if (saved === "en" || saved === "te") return saved;
  } catch { /* storage unavailable */ }
  return typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("te") ? "te" : "en";
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem(STORE, l); } catch { /* ignore */ }
  }, []);
  const value = useMemo<Ctx>(() => ({
    lang,
    setLang,
    locale: lang === "te" ? "te-IN" : "en-IN",
    t: (key, vars) => {
      let s: string = STRINGS[key][lang === "te" ? 1 : 0];
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    },
    pick: (en, te) => (lang === "te" && te ? te : en),
  }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): Ctx {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang outside LangProvider");
  return ctx;
}

const TE_DAYS = ["సోమవారం", "మంగళవారం", "బుధవారం", "గురువారం", "శుక్రవారం", "శనివారం", "ఆదివారం"];
const EN_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "16:00" -> "4:00 pm" or "సాయంత్రం 4:00". */
export function formatTime(hhmm: string, lang: Lang): string {
  const [h, m] = hhmm.split(":").map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const clock = `${h12}:${String(m).padStart(2, "0")}`;
  if (lang === "en") return `${clock} ${h < 12 ? "am" : "pm"}`;
  const part = h < 5 ? "తెల్లవారుజాము" : h < 12 ? "ఉదయం" : h < 16 ? "మధ్యాహ్నం" : h < 19 ? "సాయంత్రం" : "రాత్రి";
  return `${part} ${clock}`;
}

export function dayName(weekday: number, lang: Lang): string {
  return (lang === "te" ? TE_DAYS : EN_DAYS)[weekday];
}
