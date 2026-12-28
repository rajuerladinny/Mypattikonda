import { IN_APP } from "./inApp";
import { useLowData } from "./components/lowData";
import { CITY, KN, OTHER_TOWNS, SWITCH } from "./i18n_kn";
import { useOoru } from "./ooru";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/** English, or the town's own language: Telugu (Andhra towns) or Kannada (Bengaluru). */
export type Lang = "en" | "te" | "kn";
type Pref = "en" | "local";
const TELUGU_SCRIPT = /[\u0C00-\u0C7F]/;

/** Interface text in English and Telugu. Content from the database (names, history) carries
 *  its own Telugu fields; `pick()` chooses between them. Telugu strings should be reviewed by
 *  a native speaker before launch. */
/** The Android app has no health pages (inApp.ts), so these lines don't promise them there. */
const APP_WORDS: Partial<Record<Key, [string, string, string]>> = {
  "town.leadGeneric": ["Shops, temples, market prices, buses and town news, in English and Telugu.", "దుకాణాలు, దేవాలయాలు, మార్కెట్ ధరలు, బస్సులు, ఊరి వార్తలు — తెలుగు, ఇంగ్లీషుల్లో.", "ಅಂಗಡಿಗಳು, ದೇವಾಲಯಗಳು, ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು, ಬಸ್ಸುಗಳು, ಊರಿನ ಸುದ್ದಿ — ಕನ್ನಡ, ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ."],
  "town.lead": ["A market town known for its tomatoes. Shops, temples, market prices and buses, in English and Telugu.", "టమాటా మార్కెట్‌కు పేరొందిన పట్టణం. దుకాణాలు, దేవాలయాలు, మార్కెట్ ధరలు, బస్సులు — తెలుగు, ఇంగ్లీషులో.", "A market town known for its tomatoes. Shops, temples, market prices and buses."],
  "town.intro2": ["This site brings the town's everyday information together in English and Telugu: shops, temples, market prices, buses, notices and the stories of the area.", "ఊరి రోజువారీ సమాచారం — దుకాణాలు, దేవాలయాలు, మార్కెట్ ధరలు, బస్సులు, ప్రకటనలు, మన ప్రాంత కథలు — తెలుగు, ఇంగ్లీషులో ఒకే చోట.", "This site brings the town's everyday information together: shops, temples, market prices, buses, notices and the stories of the area."],
  "emg.local": ["Local police stations", "స్థానిక పోలీస్ స్టేషన్లు", "ಸ್ಥಳೀಯ ಪೊಲೀಸ್ ಠಾಣೆಗಳು"],
  "svc.intro": ["Government offices, banks and ATMs, with opening hours.", "ప్రభుత్వ కార్యాలయాలు, బ్యాంకులు, ATMలు — సమయాలతో.", "ಸರ್ಕಾರಿ ಕಚೇರಿಗಳು, ಬ್ಯಾಂಕುಗಳು, ಎಟಿಎಂಗಳು — ಸಮಯದೊಂದಿಗೆ."],
};

const STRINGS = {
  // header & footer
  "nav.home": ["Home", "హోమ్"],
  "nav.wishes": ["Wishes and condolences", "శుభాకాంక్షలు, శ్రద్ధాంజలి"],
  "nav.localNews": ["Local news", "మన ఊరి వార్తలు"],
  "nav.ask": ["Ask the town", "ఊరిని అడగండి"],
  "nav.missing": ["Missing person or animal", "తప్పిపోయినవారు"],
  "nav.polls": ["Town polls", "అభిప్రాయ సేకరణ"],
  "nav.directory": ["{town} at a glance", "{townTe} ఒక్క చూపులో"],
  "nav.guides": ["Certificates and documents", "సర్టిఫికెట్లు, పత్రాలు"],
  "nav.banks": ["Banks and IFSC codes", "బ్యాంకులు, IFSC కోడ్‌లు"],
  "nav.weddings": ["Weddings", "పెళ్లిళ్లు"],
  "nav.farmers": ["Farmer corner", "రైతు మూల"],
  "nav.farmHire": ["Farm hire and work", "అద్దె యంత్రాలు, పనులు"],
  "nav.offers": ["Shop offers", "దుకాణ ఆఫర్లు"],
  "nav.sports": ["Local tournaments", "స్థానిక టోర్నమెంట్లు"],
  "nav.today": ["Good morning card", "శుభోదయం కార్డు"],
  "nav.board": ["Lost & found, buy & sell", "పోయినవి, కొనుగోలు-అమ్మకం"],
  "nav.rentals": ["Houses and rooms to rent", "అద్దెకు ఇళ్లు, గదులు"],
  "nav.property": ["Property: buy, sell, rent", "ఇళ్లు, స్థలాలు: కొనడం, అమ్మడం, అద్దె"],
  "nav.timings": ["Rahu kalam today", "నేటి రాహుకాలం"],
  "nav.holidays": ["Holidays and festivals", "సెలవులు, పండుగలు"],
  "nav.thisWeek": ["This week", "ఈ వారం"],
  "nav.trains": ["Trains", "రైళ్లు"],
  "nav.trips": ["Family trips", "కుటుంబ యాత్రలు"],
  "nav.tirumala": ["Tirumala darshan and TTD news", "తిరుమల దర్శనం, టీటీడీ వార్తలు"],
  "ntc.societyAsk": ["Apartment or residents' association? Post water, power and meeting notices for your area.", "అపార్ట్‌మెంట్ లేదా నివాసితుల సంఘమా? మీ ప్రాంతానికి నీరు, కరెంటు, సమావేశ ప్రకటనలు పెట్టండి."],
  "ntc.societyJoin": ["Ask to join", "చేరడానికి అడగండి"],
  "nav.blood": ["Blood donors", "రక్తదాతలు"],
  "nav.schemes": ["Government schemes", "ప్రభుత్వ పథకాలు"],
  "nav.exams": ["Exams & results", "పరీక్షలు, ఫలితాలు"],
  "nav.deadlines": ["Last dates to apply", "దరఖాస్తు చివరి తేదీలు"],
  "search.didYouMean": ["Did you mean:", "మీరు వెతికింది ఇదేనా:"],
  "nav.metro": ["Namma Metro route", "నమ్మ మెట్రో మార్గం"],
  "nav.studio": ["💻 Websites, apps & AI projects", "💻 వెబ్‌సైట్లు, యాప్‌లు, AI ప్రాజెక్టులు"],
  "nav.me": ["🏅 My badges", "🏅 నా బ్యాడ్జ్‌లు"],
  "nav.quiz": ["🧠 Town quiz", "🧠 ఊరి క్విజ్"],
  "nav.contest": ["📸 Photo contest", "📸 ఫోటో పోటీ"],
  "nav.instagram": ["On Instagram", "ఇన్‌స్టాగ్రామ్‌లో"],
  "nav.play": ["🧩 Padham: daily word game", "🧩 పదం: రోజుకో పదం ఆట"],
  "nav.towns": ["Nearby towns", "చుట్టుపక్కల ఊళ్లు"],
  "nav.instaFollow": ["Follow on Instagram", "ఇన్‌స్టాగ్రామ్‌లో ఫాలో అవ్వండి"],
  "nav.links": ["All links", "అన్ని లింకులు"],
  "nav.waChannel": ["Follow on WhatsApp", "వాట్సాప్‌లో ఫాలో అవ్వండి"],
  "nav.waBot": ["Ask our WhatsApp bot", "మా వాట్సాప్ బాట్‌ను అడగండి"],
  "nav.about": ["About {town}", "{townTe} గురించి"],
  "nav.shops": ["Shop Listings", "దుకాణాలు"],
  "nav.contact": ["Contact Us", "సంప్రదించండి"],
  "nav.news": ["News", "వార్తలు"],
  "nav.learn": ["Learn", "నేర్చుకోండి"],
  "nav.tech": ["Tech & AI: free courses", "టెక్ & ఏఐ: ఉచిత కోర్సులు"],
  "nav.nineties": ["90s Memories", "90ల జ్ఞాపకాలు"],
  "nav.homeServices": ["Plumber & home services", "ప్లంబర్ & ఇంటి సేవలు"],
  "nav.agri": ["Modern farming", "ఆధునిక వ్యవసాయం"],
  "nav.feedback": ["Share feedback", "అభిప్రాయం చెప్పండి"],
  "nav.menu": ["Menu", "మెనూ"],
  "nav.skip": ["Skip to content", "విషయానికి వెళ్ళండి"],
  "lang.switch": ["తెలుగు", "English"],
  "lang.switchLabel": ["Read this site in Telugu", "Read this site in English"],
  "footer.tagline": ["Shops, schools, cinemas, buses, tomato prices and the town's history.", "దుకాణాలు, పాఠశాలలు, సినిమాలు, బస్సులు, టమాటా ధరలు, ఊరి చరిత్ర."],
  "footer.education": ["Education", "విద్య"],
  "footer.movies": ["Movies", "సినిమాలు"],
  "footer.buses": ["Buses", "బస్సులు"],
  "footer.prices": ["Market prices", "మార్కెట్ ధరలు"],
  "footer.listShop": ["List your shop", "మీ దుకాణం చేర్చండి"],
  "footer.addPlace": ["Add a missing shop", "లేని దుకాణం చేర్చండి"],
  "footer.journey": ["Plan a journey", "ప్రయాణం ప్లాన్"],
  "nav.gold": ["Gold & silver rate", "బంగారం, వెండి ధర"],
  "footer.invite": ["Invite neighbours", "ఇరుగుపొరుగును ఆహ్వానించండి"],
  "footer.volunteer": ["Become your town's editor", "మీ ఊరి ఎడిటర్ అవ్వండి"],
  "footer.posters": ["Posters to print", "ప్రింట్ పోస్టర్లు"],
  "footer.terms": ["Terms and complaints", "నిబంధనలు, ఫిర్యాదులు"],
  "footer.report": ["Report a change", "మార్పు తెలియజేయండి"],
  "footer.oldPhotos": ["Share old photos", "పాత ఫోటోలు పంపండి"],
  "offline": ["You're offline. Showing pages saved on this phone; they may be out of date.", "ఇంటర్నెట్ లేదు. ఈ ఫోన్‌లో సేవ్ అయిన పేజీలు చూపిస్తున్నాం; పాతవి కావచ్చు."],

  // search
  "search.label": ["Find a shop, place or bus route", "దుకాణం, ప్రదేశం లేదా బస్సు మార్గం వెతకండి"],
  "search.placeholder": ["e.g. near Ambedkar Circle, {townTe}, Kurnool bus", "ఉదా: అంబేద్కర్ సర్కిల్ దగ్గర, Kurnool bus"],
  "search.button": ["Search", "వెతకండి"],
  "search.hint": ["Search in English or Telugu, by name or nearby landmark.", "తెలుగు లేదా ఇంగ్లీష్‌లో, పేరు లేదా దగ్గరి గుర్తుతో వెతకండి."],
  "search.places": ["{n} places for “{q}”", "“{q}” కోసం {n} ప్రదేశాలు"],
  "search.none": ["Nothing matched. Try a nearby landmark, a different spelling, or the Telugu name.", "ఏమీ దొరకలేదు. దగ్గరి గుర్తు, వేరే స్పెల్లింగ్ లేదా తెలుగు పేరుతో ప్రయత్నించండి."],
  "search.suggest": ["Know a place we're missing? Suggest a listing.", "మాకు తెలియని ప్రదేశం ఉందా? తెలియజేయండి."],

  // home
  "home.fallbackTitle": ["Find shops, schools, films and buses in {town}", "{townTe}లో దుకాణాలు, పాఠశాలలు, సినిమాలు, బస్సులు"],
  "home.browse": ["Browse by category", "వర్గాల వారీగా చూడండి"],
  "cat.shops": ["Shops", "దుకాణాలు"],
  "cat.education": ["Education", "విద్య"],
  "cat.movies": ["Movies", "సినిమాలు"],
  "cat.buses": ["Buses", "బస్సులు"],
  "cat.prices": ["Market prices", "మార్కెట్ ధరలు"],
  "home.localShops": ["Local shops", "స్థానిక దుకాణాలు"],
  "home.allShops": ["All shop listings", "అన్ని దుకాణాలు"],
  "home.shopsEmpty": ["Shop listings are being checked. Check back soon.", "దుకాణాల వివరాలు పరిశీలనలో ఉన్నాయి."],
  "home.ownShop": ["Own a shop in {town}?", "{townTe}లో మీకు దుకాణం ఉందా?"],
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
  "price.market": ["{town} market · wholesale", "{townTe} మార్కెట్ · హోల్‌సేల్"],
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
  "price.chartLabel": ["Most common price each day, with the day's range shaded", "రోజువారీ ధర, ఆ రోజు కనిష్ఠ–గరిష్ఠ పరిధితో"],
  "price.table": ["Show prices as a table", "ధరలను పట్టికగా చూడండి"],
  "price.date": ["Date", "తేదీ"],
  "price.min": ["Min", "కనిష్ఠం"],
  "price.max": ["Max", "గరిష్ఠం"],
  "price.modal": ["Most common", "సాధారణ ధర"],
  "price.source": ["Source", "ఆధారం"],
  "price.disclaimer": ["Wholesale prices at the {town} market, entered by our editors from the market committee's daily rates. Retail prices are higher. Check at the market before selling.", "{townTe} మార్కెట్ హోల్‌సేల్ ధరలు, మార్కెట్ కమిటీ రోజువారీ ధరల నుండి మా ఎడిటర్లు నమోదు చేస్తారు. అమ్మే ముందు మార్కెట్‌లో నిర్ధారించుకోండి."],
  "price.seeAll": ["See price trend", "ధరల ట్రెండ్ చూడండి"],
  "price.perQuintal": ["per quintal", "క్వింటాల్‌కు"],
  "price.marketOf": ["{m} market · wholesale", "{m} మార్కెట్ · హోల్‌సేల్"],
  "price.markets": ["Markets", "మార్కెట్లు"],
  "price.share": ["Share on WhatsApp", "వాట్సాప్‌లో పంపండి"],
  "price.alertMe": ["Alert me when it changes", "ధర మారితే చెప్పండి"],
  "price.perKgShort": ["/kg", "/కిలో"],
  "price.perQuintalShort": ["/quintal", "/క్వింటాలు"],
  "price.shareText": ["{c} price at {m} market, {d}: {p} (range {r}).", "{m} మార్కెట్‌లో {c} ధర, {d}: {p} (పరిధి {r})."],
  "price.pageTitle": ["Market prices at {town}", "{townTe} మార్కెట్ ధరలు"],
  "price.cropTitle": ["{c} price", "{c} ధర"],
  "price.crops": ["Crops", "పంటలు"],
  "price.disclaimerAll": ["Wholesale prices at the {m} market from the market committee's rates (Agmarknet). Tomato and onion are shown per kg, other crops per quintal (100 kg). Check at the market before selling.", "{m} మార్కెట్ హోల్‌సేల్ ధరలు, మార్కెట్ కమిటీ ధరల (Agmarknet) నుండి. టమాటా, ఉల్లి కిలోకు; ఇతర పంటలు క్వింటాల్‌కు (100 కిలోలు). అమ్మే ముందు మార్కెట్‌లో నిర్ధారించుకోండి."],

  // shops
  "shops.title": ["Shop listings", "దుకాణాలు"],
  "shops.searchLabel": ["Find a shop by name or landmark", "పేరు లేదా దగ్గరి గుర్తుతో దుకాణం వెతకండి"],
  "shops.searchPlaceholder": ["e.g. Ambedkar Circle", "ఉదా: అంబేద్కర్ సర్కిల్"],
  "shops.filters": ["Filters", "ఫిల్టర్లు"],
  "shops.type": ["Shop type", "దుకాణం రకం"],
  "shops.openNow": ["Open now", "ఇప్పుడు తెరిచి ఉన్నవి"],
  "place.deliversTo": ["Delivers to", "డెలివరీ:"],
  "place.stale": ["Last checked over a year ago: call before you go.", "ఏడాది క్రితం సరిచూశాం: వెళ్ళే ముందు ఫోన్ చేయండి."],
  "emg.checked": ["Checked {d}", "{d}న సరిచూశాం"],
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
  "place.demo": ["Demo — this listing is fictional.", "నమూనా — ఈ జాబితా కల్పితం."],
  "place.demoText": ["It shows what a page for a shop, school, hotel or hall looks like. Hours, landmark and details are sample content.", "దుకాణం, పాఠశాల, హోటల్ లేదా హాల్ పేజీ ఎలా ఉంటుందో చూపిస్తుంది. వివరాలన్నీ నమూనా మాత్రమే."],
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
  "err.again": ["Try again", "మళ్లీ ప్రయత్నించండి"],
  "err.load": ["Couldn't load this page. Check your connection and try again.", "పేజీ లోడ్ కాలేదు. ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి."],

  // share photos
  "photos.title": ["Share old photos of {town}", "{townTe} పాత ఫోటోలు పంపండి"],
  "photos.intro": ["Do you have photos of the town from years ago — the market, the bus stand, temples, schools, festivals, family studio portraits? Send a photo or a phone picture of the print. We'll credit you by name.", "చాలా ఏళ్ళ క్రితం ఊరి ఫోటోలు — మార్కెట్, బస్టాండ్, గుడులు, బడులు, పండుగలు, కుటుంబ స్టూడియో ఫోటోలు — మీ దగ్గర ఉన్నాయా? ఫోటో లేదా ప్రింట్‌ను ఫోన్‌తో తీసి పంపండి. మీ పేరుతో క్రెడిట్ ఇస్తాం."],
  "photos.how": ["What happens next", "తర్వాత ఏమవుతుంది"],
  "photos.how1": ["Your photo is saved privately. It is not shown on the site yet.", "మీ ఫోటో ప్రైవేట్‌గా సేవ్ అవుతుంది. వెంటనే సైట్‌లో కనిపించదు."],
  "photos.how2": ["An editor may contact you to confirm the details and permission.", "వివరాలు, అనుమతి నిర్ధారించడానికి ఎడిటర్ మిమ్మల్ని సంప్రదించవచ్చు."],
  "photos.how3": ["Once approved it appears on About {town} with your name as credit.", "ఆమోదించాక మీ పేరుతో “{townTe} గురించి” పేజీలో కనిపిస్తుంది."],
  "photos.file": ["Photo", "ఫోటో"],
  "photos.fileHelp": ["JPG or PNG, up to 15 MB. A clear phone picture of a printed photo is fine.", "JPG లేదా PNG, 15 MB వరకు. ప్రింట్ ఫోటోను ఫోన్‌తో స్పష్టంగా తీసినా సరిపోతుంది."],
  "photos.tooBig": ["This file is larger than 15 MB. Please choose a smaller photo.", "ఈ ఫైల్ 15 MB కంటే పెద్దది. చిన్న ఫోటో ఎంచుకోండి."],
  "photos.description": ["What does the photo show?", "ఫోటోలో ఏముంది?"],
  "photos.descriptionHelp": ["e.g. “Weekly market near the old bus stand”", "ఉదా: “పాత బస్టాండ్ దగ్గర వారపు సంత”"],
  "photos.when": ["Roughly when was it taken?", "సుమారు ఎప్పుడు తీశారు?"],
  "photos.whenHelp": ["e.g. 1975, or “1960s”", "ఉదా: 1975, లేదా “1960లలో”"],
  "photos.where": ["Where in {town}?", "{townTe}లో ఎక్కడ?"],
  "photos.name": ["Your name, for the photo credit", "ఫోటో క్రెడిట్ కోసం మీ పేరు"],
  "photos.contact": ["Phone or email, so an editor can reach you", "ఎడిటర్ సంప్రదించడానికి ఫోన్ లేదా ఈమెయిల్"],
  "photos.contactHelp": ["Only editors see this. It's never published.", "ఇది ఎడిటర్లకు మాత్రమే కనిపిస్తుంది. ఎప్పుడూ ప్రచురించం."],
  "photos.consent": ["I took this photo or have the owner's permission, and I allow {town} to publish it with the credit above.", "ఈ ఫోటో నేను తీశాను లేదా యజమాని అనుమతి ఉంది. పై క్రెడిట్‌తో {townTe} సైట్‌లో ప్రచురించడానికి అంగీకరిస్తున్నాను."],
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
  "contact.intro": ["Send us a message, a question or an idea, suggest a place, correct a detail or offer a photo. We read every message. Email: contact@mana-ooru.com", "సందేశం, ప్రశ్న లేదా సూచన పంపండి, ప్రదేశం సూచించండి, వివరం సరిచేయండి లేదా ఫోటో పంపండి. ప్రతి సందేశం మేము చదువుతాం. ఈమెయిల్: contact@mana-ooru.com"],
  "contact.what": ["What would you like to do?", "మీరు ఏం చేయాలనుకుంటున్నారు?"],
  "contact.k.new_listing": ["Suggest a listing", "కొత్త ప్రదేశం సూచించండి"],
  "contact.k.correction": ["Correct a location or detail", "చిరునామా లేదా వివరం సరిచేయండి"],
  "contact.k.photo": ["Offer a landmark photo", "ప్రదేశం ఫోటో పంపండి"],
  "contact.k.other": ["Message, question or suggestion", "సందేశం, ప్రశ్న లేదా సూచన"],
  "contact.about": ["About listing:", "ఈ జాబితా గురించి:"],
  "contact.details": ["Details", "వివరాలు"],
  "contact.help.photo": ["Describe the photo and where it was taken. An editor will contact you about sending it and recording permission.", "ఫోటో ఏమిటో, ఎక్కడ తీశారో రాయండి. పంపడం, అనుమతి గురించి ఎడిటర్ సంప్రదిస్తారు."],
  "contact.help.correction": ["What has changed? A nearby landmark helps — e.g. “moved to near Ambedkar Circle”.", "ఏం మారింది? దగ్గరి గుర్తు చెప్పండి — ఉదా: “అంబేద్కర్ సర్కిల్ దగ్గరికి మారింది”."],
  "contact.help.history": ["What should we add or correct? Please name your source: a book, record, inscription, or the elder who told you.", "ఏం చేర్చాలి లేదా సరిచేయాలి? మీ ఆధారం చెప్పండి: పుస్తకం, రికార్డు, శాసనం లేదా చెప్పిన పెద్దలు."],
  "contact.help.default": ["Name, what it is and a nearby landmark.", "పేరు, అది ఏమిటి, దగ్గరి గుర్తు."],
  "contact.tooShort": ["Please add a few more details (at least 10 characters).", "ఇంకొన్ని వివరాలు రాయండి (కనీసం 10 అక్షరాలు)."],
  "contact.reply": ["Phone or email for a reply", "జవాబు కోసం ఫోన్ లేదా ఈమెయిల్"],
  "contact.replyHelp": ["Only editors see this. It's never published.", "ఇది ఎడిటర్లకు మాత్రమే కనిపిస్తుంది. ఎప్పుడూ ప్రచురించం."],
  "contact.send": ["Send message", "సందేశం పంపండి"],
  "contact.sending": ["Sending…", "పంపుతోంది…"],
  "contact.error": ["Couldn't save your message:", "మీ సందేశం సేవ్ కాలేదు:"],
  "contact.thanks": ["Thank you — we've saved your message", "ధన్యవాదాలు — మీ సందేశం అందింది"],
  "contact.ref": ["Your reference number:", "మీ రిఫరెన్స్ నంబర్:"],
  "contact.next": ["An editor will review it. Nothing changes on the site until it's checked and approved.", "ఎడిటర్ పరిశీలిస్తారు. ఆమోదించే వరకు సైట్‌లో ఏమీ మారదు."],
  "contact.oldPhotoLink": ["Sharing an old photo? Use the photo upload form.", "పాత ఫోటో పంపుతున్నారా? ఫోటో అప్‌లోడ్ ఫారం వాడండి."],

  // about
  "about.eyebrow": ["About {town}", "{townTe} గురించి"],
  "about.title": ["{town}, then and now", "{townTe} — అప్పుడు, ఇప్పుడు"],
  "about.intro": ["A town in Kurnool district, Andhra Pradesh, known today for its tomato market. Below is what we can document about its past. Every statement lists its sources and is labelled by how firmly it is supported.", "ఆంధ్రప్రదేశ్, కర్నూలు జిల్లాలోని పట్టణం — ఈరోజు టమాటా మార్కెట్‌కు ప్రసిద్ధి. దీని గతం గురించి ఆధారాలతో చెప్పగలిగినది కింద ఉంది. ప్రతి విషయానికి ఆధారాలు, అవి ఎంత బలమైనవో తెలిపే గుర్తు ఉన్నాయి."],
  "about.labels": ["How we label history", "చరిత్రను ఎలా గుర్తిస్తాం"],
  "about.name": ["How the name came", "పేరు ఎలా వచ్చింది"],
  "about.nameIntro": ["No source we have found settles where the name comes from. These are the accounts we know of.", "పేరు ఎలా వచ్చిందో ఖచ్చితంగా చెప్పే ఆధారం మాకు దొరకలేదు. మాకు తెలిసిన కథనాలు ఇవి."],
  "about.timeline": ["Through the years", "కాలక్రమం"],
  "about.undated": ["Undated", "తేదీ లేదు"],
  "shopSlide.label": ["Shops in town", "ఊరిలోని దుకాణాలు"],
  "shopSlide.featured": ["Local shop", "స్థానిక దుకాణం"],
  "shopSlide.view": ["View shop", "దుకాణం చూడండి"],
  "shopSlide.prev": ["Previous slide", "ముందు స్లైడ్"],
  "shopSlide.next": ["Next slide", "తర్వాతి స్లైడ్"],
  "shopSlide.listTitle": ["Get your shop online", "మీ దుకాణాన్ని ఆన్‌లైన్‌లో పెట్టండి"],
  "shopSlide.listText": ["A page with your photos, hours, call, WhatsApp and directions buttons, in English and Telugu. ₹499 a year.", "మీ ఫోటోలు, సమయాలు, కాల్, వాట్సాప్, దారి బటన్లతో తెలుగు, ఇంగ్లీషులో పేజీ. ఏడాదికి ₹499."],
  "shopSlide.demoTitle": ["See what a shop page looks like", "దుకాణ పేజీ ఎలా ఉంటుందో చూడండి"],
  "shopSlide.demoText": ["Share it on WhatsApp so customers can call you, find you and see what you sell.", "వాట్సాప్‌లో పంచుకోండి — కస్టమర్లు కాల్ చేయడానికి, మిమ్మల్ని కనుగొనడానికి."],
  "shopSlide.findTitle": ["Find shops near a landmark", "గుర్తు దగ్గరి దుకాణాలు కనుగొనండి"],
  "shopSlide.findText": ["Search by a place everyone knows, like the bus stand or the market, or open the map.", "బస్టాండ్, మార్కెట్ వంటి అందరికీ తెలిసిన చోటుతో వెతకండి, లేదా మ్యాప్ చూడండి."],
  "place.prevPhoto": ["Previous photo", "ముందు ఫోటో"],
  "place.nextPhoto": ["Next photo", "తర్వాతి ఫోటో"],
  "site.tagline": ["Our town, our information · మన ఊరు, మన సమాచారం", "మన ఊరు, మన సమాచారం · Our town, our information"],
  "hero.prev": ["Previous photo", "ముందు ఫోటో"],
  "hero.next": ["Next photo", "తర్వాతి ఫోటో"],
  "hero.pause": ["Pause photos", "ఫోటోలు ఆపండి"],
  "hero.play": ["Play photos", "ఫోటోలు చూపించండి"],
  "town.leadGeneric": ["Shops, temples, market prices, buses, doctors and town news, in English and Telugu.", "దుకాణాలు, దేవాలయాలు, మార్కెట్ ధరలు, బస్సులు, వైద్యులు, ఊరి వార్తలు — తెలుగు, ఇంగ్లీషుల్లో."],
  "town.lead": ["A market town known for its tomatoes. Shops, temples, market prices, buses and doctors, in English and Telugu.", "టమాటా మార్కెట్‌కు పేరొందిన పట్టణం. దుకాణాలు, దేవాలయాలు, మార్కెట్ ధరలు, బస్సులు, వైద్యులు — తెలుగు, ఇంగ్లీషులో."],
  "home.explore": ["Explore {town}", "{townTe}ను చూడండి"],
  "town.eyebrow": ["Welcome", "స్వాగతం"],
  "town.title": ["About {town}", "{townTe} గురించి"],
  "town.intro": ["Pattikonda (పత్తికొండ) is a market town in Kurnool district, in the Rayalaseema region of Andhra Pradesh. It is best known for its tomato market, where farmers from the surrounding villages sell their crop, and it is the centre for the mandal's offices, schools and buses.", "పత్తికొండ ఆంధ్రప్రదేశ్‌లోని రాయలసీమ ప్రాంతం, కర్నూలు జిల్లాలోని మార్కెట్ పట్టణం. చుట్టుపక్కల గ్రామాల రైతులు పంట అమ్ముకునే టమాటా మార్కెట్‌కు ఈ ఊరు ప్రసిద్ధి. మండల కార్యాలయాలు, పాఠశాలలు, బస్సులకు ఇదే కేంద్రం."],
  "town.intro2": ["This site brings the town's everyday information together in English and Telugu: shops, temples, market prices, buses, doctors, notices and the stories of the area.", "ఊరి రోజువారీ సమాచారం — దుకాణాలు, దేవాలయాలు, మార్కెట్ ధరలు, బస్సులు, వైద్యులు, ప్రకటనలు, మన ప్రాంత కథలు — తెలుగు, ఇంగ్లీషులో ఒకే చోట."],
  "town.factsLabel": ["{town} at a glance", "{townTe} ఒక్క చూపులో"],
  "town.fact1": ["Headquarters of Pattikonda mandal and, since April 2022, of Pattikonda revenue division", "పత్తికొండ మండల కేంద్రం; 2022 ఏప్రిల్ నుండి పత్తికొండ రెవెన్యూ డివిజన్ కేంద్రం కూడా"],
  "town.fact2": ["About 29,000 people in Pattikonda and 69,000 in the mandal (Census 2011)", "పత్తికొండలో సుమారు 29,000, మండలంలో 69,000 జనాభా (2011 జనగణన)"],
  "town.fact3": ["One of Andhra Pradesh's biggest tomato markets, reported as second only to Madanapalle", "రాష్ట్రంలోని పెద్ద టమాటా మార్కెట్లలో ఒకటి; మదనపల్లె తర్వాత రెండోదని వార్తా కథనాలు"],
  "town.fact4": ["Settled by the Vijayanagara era, as Telugu Wikipedia records; Sir Thomas Munro, Governor of Madras, died here in 1827", "తెలుగు వికీపీడియా ప్రకారం విజయనగర కాలం నాటి ఊరు; మద్రాసు గవర్నర్ సర్ థామస్ మన్రో 1827లో ఇక్కడే మరణించారు"],
  "town.fact5": ["Nearby: Ashoka's 2,200-year-old rock edicts, diamonds in the fields after the rains, and the Jonnagiri gold mine", "దగ్గరలో: 2,200 ఏళ్ళ నాటి అశోకుని శిలా శాసనాలు, వానల తర్వాత పొలాల్లో వజ్రాలు, జొన్నగిరి బంగారు గని"],
  "town.history": ["History of {town}", "{townTe} చరిత్ర"],
  "stories.title": ["Stories of our area", "మన ప్రాంత కథలు"],
  "stories.eyebrow": ["{town} and around", "{townTe}, చుట్టుపక్కల"],
  "stories.intro": ["Emperors' inscriptions, diamonds in the fields after the rains, and gold from the hills. Each story is labelled by how well it is supported, with its sources.", "చక్రవర్తుల శాసనాలు, వానల తర్వాత పొలాల్లో వజ్రాలు, కొండల నుండి బంగారం. ప్రతి కథకు ఎంత ఆధారం ఉందో గుర్తు, ఆధారాలు ఇచ్చాం."],
  "stories.teaser": ["Ashoka's edicts at Jonnagiri, the monsoon diamond hunt, and more.", "జొన్నగిరి అశోకుని శాసనాలు, వర్షాకాలపు వజ్రాల వేట, ఇంకా మరెన్నో."],
  "stories.tellTitle": ["Know a story? Tell us", "మీకు ఏదైనా కథ తెలుసా? మాకు చెప్పండి"],
  "stories.tellText": ["Stories such as the town's ooru vakili (old village gate), temple legends, or what elders remember about the market, deserve to be written down. Send us what you know and who told it to you; an editor will check it before it appears here.", "ఊరి వాకిలి కథ, దేవాలయాల ఐతిహ్యాలు, మార్కెట్ గురించి పెద్దల జ్ఞాపకాలు — ఇవన్నీ రాసి ఉంచాల్సినవే. మీకు తెలిసింది, ఎవరు చెప్పారో పంపండి; ఎడిటర్ సరిచూశాకే ఇక్కడ కనిపిస్తుంది."],
  "stories.tellCta": ["Send a story", "కథ పంపండి"],
  "place.photoSource": ["source and licence", "మూలం, లైసెన్సు"],
  "tn.title": ["Then and now", "అప్పుడు, ఇప్పుడు"],
  "tn.intro": ["The same place, years apart. Drag the line to compare.", "అదే ప్రదేశం, సంవత్సరాల తేడాతో. గీతను జరిపి పోల్చండి."],
  "tn.then": ["Then", "అప్పుడు"],
  "tn.now": ["Now", "ఇప్పుడు"],
  "tn.slider": ["Compare old and new photo", "పాత, కొత్త ఫోటో పోల్చండి"],
  "tn.value": ["{n}% old photo", "{n}% పాత ఫోటో"],
  "about.oldPhotos": ["Old photographs", "పాత ఫోటోలు"],
  "about.noPhotos": ["We haven't published any old photographs yet. We only show real photos whose owners have given permission.", "ఇంకా పాత ఫోటోలు ప్రచురించలేదు. యజమానుల అనుమతి ఉన్న నిజమైన ఫోటోలు మాత్రమే చూపిస్తాం."],
  "about.havePhotos": ["Do you have old photos of {town}?", "{townTe} పాత ఫోటోలు మీ దగ్గర ఉన్నాయా?"],
  "about.havePhotosText": ["The market, bus stand, temples, schools, festivals, family studio portraits — anything from years ago. We'll credit you by name.", "మార్కెట్, బస్టాండ్, గుడులు, బడులు, పండుగలు, కుటుంబ స్టూడియో ఫోటోలు — పాతవి ఏవైనా. మీ పేరుతో క్రెడిట్ ఇస్తాం."],
  "about.sharePhoto": ["Share an old photo", "పాత ఫోటో పంపండి"],
  "about.help": ["Help us get the history right", "చరిత్రను సరిగ్గా చెప్పడానికి సహాయం చేయండి"],
  "about.helpText": ["If you know the story of the name from elders, have a copy of an old record, or can point to an inscription or document, please tell us. An editor checks every contribution and cites it before anything changes here.", "పేరు వెనుక కథ పెద్దల నుండి తెలిసినా, పాత రికార్డు ఉన్నా, శాసనం లేదా పత్రం గురించి తెలిసినా మాకు చెప్పండి. ఎడిటర్ పరిశీలించి, ఆధారంతో మాత్రమే మారుస్తారు."],
  "about.sendSource": ["Send a correction or source", "సవరణ లేదా ఆధారం పంపండి"],
  "about.sources": ["Sources", "ఆధారాలు"],

  // Phase 2: emergency & services
  "nav.emergency": ["Emergency", "అత్యవసరం"],
  "emg.title": ["Emergency and helpline numbers", "అత్యవసర, హెల్ప్‌లైన్ నంబర్లు"],
  "emg.intro": ["Tap a number to call. In any emergency, 112 connects you to police, fire and ambulance.", "కాల్ చేయడానికి నంబర్‌పై నొక్కండి. ఏ అత్యవసరంలోనైనా 112 పోలీస్, అగ్నిమాపక, అంబులెన్స్‌ను కలుపుతుంది."],
  "emg.helplines": ["Helplines", "హెల్ప్‌లైన్లు"],
  "emg.local": ["Local hospitals, police and pharmacies", "స్థానిక ఆసుపత్రులు, పోలీస్, మందుల షాపులు"],
  "emg.pharmacyOpen": ["Pharmacies open now", "ఇప్పుడు తెరిచి ఉన్న మందుల షాపులు"],
  "emg.noPharmacy": ["No pharmacy is listed as open right now. In an emergency, call 108.", "ప్రస్తుతం తెరిచి ఉన్న మందుల షాపు నమోదు కాలేదు. అత్యవసరమైతే 108కి కాల్ చేయండి."],
  "emg.call": ["Call {n}", "{n}కి కాల్ చేయండి"],
  "emg.button": ["Emergency numbers", "అత్యవసర నంబర్లు"],
  "emg.check": ["Numbers are checked by editors. If one is wrong, please tell us.", "నంబర్లను ఎడిటర్లు పరిశీలిస్తారు. ఏదైనా తప్పుంటే మాకు తెలియజేయండి."],
  "svc.title": ["Offices and services", "కార్యాలయాలు, సేవలు"],
  "svc.intro": ["Government offices, banks and ATMs, hospitals and pharmacies, with opening hours.", "ప్రభుత్వ కార్యాలయాలు, బ్యాంకులు, ATMలు, ఆసుపత్రులు, మందుల షాపులు — సమయాలతో."],
  "svc.empty": ["Listings are being checked. Know one? Suggest it.", "వివరాలు పరిశీలనలో ఉన్నాయి. మీకు తెలిస్తే సూచించండి."],
  "svc.docsTip": ["Before visiting an office, call ahead or ask at your village/ward secretariat which documents to bring.", "కార్యాలయానికి వెళ్ళే ముందు ఏ పత్రాలు తేవాలో ఫోన్ చేసి లేదా గ్రామ/వార్డు సచివాలయంలో అడగండి."],

  // notices
  "ntc.title": ["Town notices", "ఊరి ప్రకటనలు"],
  "ntc.now": ["Now", "ఇప్పుడు"],
  "ntc.upcoming": ["Coming up", "రాబోయేవి"],
  "ntc.otherAreas": ["Notices for other areas", "ఇతర ప్రాంతాల ప్రకటనలు"],
  "ntc.none": ["No notices right now.", "ప్రస్తుతం ప్రకటనలు లేవు."],
  "ntc.until": ["until {t}", "{t} వరకు"],
  "ntc.from": ["from {t}", "{t} నుండి"],
  "ntc.area": ["Area", "ప్రాంతం"],
  "ntc.source": ["Source", "ఆధారం"],
  "ntc.k.power": ["Power", "కరెంటు"],
  "ntc.k.water": ["Water", "నీరు"],
  "ntc.k.road": ["Road", "రోడ్డు"],
  "ntc.k.health": ["Health", "ఆరోగ్యం"],
  "ntc.k.general": ["Notice", "ప్రకటన"],
  "ntc.k.exam": ["Exams & results", "పరీక్షలు, ఫలితాలు"],
  "read.listen": ["Listen", "వినండి"],
  "read.stop": ["Stop", "ఆపండి"],
  "read.noTe": ["This phone has no Telugu voice. Add Telugu in your phone's Settings → Text-to-speech (Google Speech Services), then try again.", "ఈ ఫోన్‌లో తెలుగు వాయిస్ లేదు. ఫోన్ సెట్టింగ్స్ → Text-to-speech (Google Speech Services) లో తెలుగు జోడించి మళ్ళీ ప్రయత్నించండి."],
  "read.noVoice": ["This phone has no voice for reading aloud.", "ఈ ఫోన్‌లో చదివి వినిపించే వాయిస్ లేదు."],
  "voice.start": ["Search by speaking", "మాట్లాడి వెతకండి"],
  "voice.stop": ["Stop listening", "వినడం ఆపండి"],
  "voice.listening": ["Listening… say a shop, place or bus route.", "వింటోంది… దుకాణం, ప్రదేశం లేదా బస్సు మార్గం చెప్పండి."],
  "voice.denied": ["Allow the microphone for this site to search by speaking.", "మాట్లాడి వెతకడానికి ఈ సైట్‌కు మైక్ అనుమతి ఇవ్వండి."],
  "voice.failed": ["Didn't catch that. Try again or type instead.", "సరిగ్గా వినపడలేదు. మళ్ళీ ప్రయత్నించండి లేదా టైప్ చేయండి."],
  "palert.title": ["Price alerts", "ధర అలర్ట్‌లు"],
  "palert.intro": ["Get a message on this phone when a crop's price at the market goes above or below the price you choose. Up to 5 alerts.", "మీరు ఎంచుకున్న ధర కంటే మార్కెట్ ధర పైకి లేదా కిందికి వెళ్తే ఈ ఫోన్‌కు సందేశం వస్తుంది. 5 అలర్ట్‌ల వరకు."],
  "palert.needAlerts": ["Turn on alerts above to set price alerts, like “tell me when tomato goes above ₹20/kg”.", "ధర అలర్ట్‌ల కోసం పైన అలర్ట్‌లు ఆన్ చేయండి — ఉదా: “టమాటా కిలో ₹20 దాటితే చెప్పండి”."],
  "palert.crop": ["Crop", "పంట"],
  "palert.market": ["Market", "మార్కెట్"],
  "palert.when": ["Tell me when the price goes", "ధర ఇలా అయితే చెప్పండి"],
  "palert.above": ["above", "పైకి"],
  "palert.below": ["below", "కిందికి"],
  "palert.amountKg": ["Price (₹ per kg)", "ధర (కిలోకు ₹)"],
  "palert.amountQuintal": ["Price (₹ per quintal)", "ధర (క్వింటాలుకు ₹)"],
  "palert.add": ["Add price alert", "ధర అలర్ట్ జోడించండి"],
  "palert.remove": ["Remove", "తీసివేయండి"],
  "palert.rowAbove": ["{c} at {m} goes above {p}", "{m}లో {c} {p} దాటితే"],
  "palert.rowBelow": ["{c} at {m} falls below {p}", "{m}లో {c} {p} కంటే తగ్గితే"],
  "alerts.title": ["Phone alerts", "ఫోన్ అలర్ట్‌లు"],
  "alerts.short": ["Alerts", "అలర్ట్‌లు"],
  "alerts.intro": ["Get a notification on this phone for power cuts, water timings, today's tomato price and festivals. No sign-up and no phone number needed. You can turn it off any time.", "కరెంట్ కోతలు, నీటి సమయాలు, నేటి టమాటా ధర, పండుగల గురించి ఈ ఫోన్‌కు నోటిఫికేషన్ పొందండి. పేరు నమోదు, ఫోన్ నంబర్ అవసరం లేదు. ఎప్పుడైనా ఆపేయవచ్చు."],
  "alerts.choose": ["Send me", "నాకు పంపండి"],
  "alerts.areaNote": ["With an area chosen, notices for other areas (a water cut elsewhere) aren't sent to you. Notices for the whole city always are. Press Save after changing it.",
    "ప్రాంతం ఎంచుకుంటే, వేరే ప్రాంతాల ప్రకటనలు (ఇంకో చోట నీటి కోత) మీకు రావు. నగరం మొత్తానికి సంబంధించినవి ఎప్పుడూ వస్తాయి. మార్చిన తర్వాత సేవ్ నొక్కండి."],
  "alerts.on": ["Turn on alerts", "అలర్ట్‌లు ఆన్ చేయండి"],
  "alerts.save": ["Save choices", "ఎంపికలు సేవ్ చేయండి"],
  "alerts.off": ["Turn off alerts", "అలర్ట్‌లు ఆపేయండి"],
  "alerts.isOn": ["Alerts are on for this phone.", "ఈ ఫోన్‌కు అలర్ట్‌లు ఆన్‌లో ఉన్నాయి."],
  "alerts.isOff": ["Alerts are off.", "అలర్ట్‌లు ఆఫ్‌లో ఉన్నాయి."],
  "alerts.saved": ["Saved.", "సేవ్ అయింది."],
  "alerts.unsupported": ["This browser can't show alerts. Try Chrome on Android.", "ఈ బ్రౌజర్ అలర్ట్‌లు చూపించలేదు. ఆండ్రాయిడ్‌లో Chrome ప్రయత్నించండి."],
  "alerts.iphone": ["On iPhone: tap Share, then “Add to Home Screen”, open {town} from the home screen and come back to this page.", "ఐఫోన్‌లో: షేర్ నొక్కి “Add to Home Screen” ఎంచుకోండి, హోమ్ స్క్రీన్ నుండి {townTe} తెరిచి ఈ పేజీకి రండి."],
  "alerts.denied": ["Notifications are blocked for this site. Allow them in your browser's site settings, then try again.", "ఈ సైట్‌కు నోటిఫికేషన్లు బ్లాక్ అయ్యాయి. బ్రౌజర్ సైట్ సెట్టింగ్స్‌లో అనుమతించి మళ్ళీ ప్రయత్నించండి."],
  "alerts.failed": ["Couldn't turn on alerts. Check your connection and try again.", "అలర్ట్‌లు ఆన్ కాలేదు. ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి."],
  "alerts.pickOne": ["Choose at least one.", "కనీసం ఒకటి ఎంచుకోండి."],
  "alerts.privacy": ["We only keep your browser's alert address and your choices, never your name or number.", "మీ బ్రౌజర్ అలర్ట్ చిరునామా, మీ ఎంపికలు మాత్రమే ఉంచుతాం; మీ పేరు, నంబర్ కాదు."],
  "alerts.cta": ["Get alerts on your phone", "మీ ఫోన్‌కు అలర్ట్‌లు పొందండి"],
  "ntc.all": ["All notices", "అన్ని ప్రకటనలు"],

  // events
  "evt.title": ["Events", "కార్యక్రమాలు"],
  "evt.intro": ["Festivals, school events, the market day and local sports.", "పండుగలు, బడి కార్యక్రమాలు, సంత రోజు, స్థానిక క్రీడలు."],
  "evt.none": ["No upcoming events listed.", "రాబోయే కార్యక్రమాలు లేవు."],
  "evt.weekly": ["Every week", "ప్రతి వారం"],
  "evt.allDay": ["All day", "రోజంతా"],
  "evt.today": ["Today", "ఈరోజు"],
  "evt.tomorrow": ["Tomorrow", "రేపు"],
  "evt.suggest": ["Organising something? Tell us about it.", "ఏదైనా కార్యక్రమం నిర్వహిస్తున్నారా? మాకు చెప్పండి."],
  "evt.upcoming": ["Upcoming events", "రాబోయే కార్యక్రమాలు"],
  "evt.k.festival": ["Festival", "పండుగ"],
  "evt.k.school": ["School", "బడి"],
  "evt.k.market": ["Market", "సంత"],
  "evt.k.sports": ["Sports", "క్రీడలు"],
  "evt.k.community": ["Community", "సామాజిక"],
  "evt.k.other": ["Event", "కార్యక్రమం"],

  // jobs
  "jobs.title": ["Local jobs", "స్థానిక ఉద్యోగాలు"],
  "jobs.intro": ["Vacancies in and around {town}, checked by editors before they appear.", "{townTe} చుట్టుపక్కల ఖాళీలు — ఎడిటర్లు పరిశీలించాకే కనిపిస్తాయి."],
  "jobs.none": ["No open vacancies right now.", "ప్రస్తుతం ఖాళీలు లేవు."],
  "jobs.post": ["Post a job", "ఉద్యోగం ప్రకటించండి"],
  "jobs.pay": ["Pay", "జీతం"],
  "jobs.until": ["Apply by {d}", "{d} లోపు దరఖాస్తు చేయండి"],
  "jobs.call": ["Call {n}", "{n}కి కాల్ చేయండి"],
  "jobs.safety": ["Never pay money to get a job. Report suspicious posts to us.", "ఉద్యోగం కోసం ఎప్పుడూ డబ్బు చెల్లించవద్దు. అనుమానాస్పద ప్రకటనలు మాకు తెలియజేయండి."],
  "jobs.f.title": ["Job title", "ఉద్యోగం పేరు"],
  "jobs.f.employer": ["Shop or employer name", "దుకాణం లేదా యజమాని పేరు"],
  "jobs.f.description": ["What the work involves, hours and requirements", "పని వివరాలు, సమయాలు, అర్హతలు"],
  "jobs.f.location": ["Where", "ఎక్కడ"],
  "jobs.f.pay": ["Pay", "జీతం"],
  "jobs.f.type": ["Type", "రకం"],
  "jobs.f.phone": ["Phone number for applicants", "దరఖాస్తుదారుల కోసం ఫోన్ నంబర్"],
  "jobs.f.phoneHelp": ["This number is shown publicly with the job.", "ఈ నంబర్ ఉద్యోగ ప్రకటనతో పాటు అందరికీ కనిపిస్తుంది."],
  "jobs.f.days": ["Show for how many days?", "ఎన్ని రోజులు చూపించాలి?"],
  "jobs.f.submit": ["Send for approval", "ఆమోదం కోసం పంపండి"],
  "jobs.thanks": ["Thanks — your job post is with our editors", "ధన్యవాదాలు — మీ ప్రకటన ఎడిటర్ల దగ్గర ఉంది"],
  "jobs.thanksText": ["It will appear once approved. Reference:", "ఆమోదించాక కనిపిస్తుంది. రిఫరెన్స్:"],
  "jobs.t.full-time": ["Full-time", "పూర్తి సమయం"],
  "jobs.t.part-time": ["Part-time", "పార్ట్ టైమ్"],
  "jobs.t.daily-wage": ["Daily wage", "రోజువారీ కూలీ"],
  "jobs.t.contract": ["Contract", "కాంట్రాక్ట్"],
  "jobs.t.internship": ["Internship", "ఇంటర్న్‌షిప్"],

  // map
  "map.title": ["Map", "మ్యాప్"],
  "map.nearMe": ["Near me", "నా దగ్గర"],
  "map.locating": ["Finding your location…", "మీ స్థానం కనుగొంటోంది…"],
  "map.denied": ["Location is off or not allowed, so places are listed by name.", "లొకేషన్ ఆఫ్‌లో ఉంది లేదా అనుమతి లేదు, కాబట్టి పేరు వారీగా చూపిస్తున్నాం."],
  "map.km": ["{d} km", "{d} కి.మీ"],
  "map.m": ["{d} m", "{d} మీ"],
  "map.all": ["All places", "అన్ని ప్రదేశాలు"],
  "map.notOnMap": ["Only places with a confirmed location appear on the map.", "నిర్ధారించిన లొకేషన్ ఉన్న ప్రదేశాలు మాత్రమే మ్యాప్‌లో కనిపిస్తాయి."],
  "map.attribution": ["Map data © OpenStreetMap contributors", "మ్యాప్ డేటా © OpenStreetMap contributors"],
  "map.privacy": ["Used only to find places near you. Our server is sent your position rounded to about 100 metres.", "మీ దగ్గరి చోట్లు చూపడానికే వాడతాం. మీ స్థానం సుమారు 100 మీటర్లకు సవరించి మా సర్వర్‌కు వెళుతుంది."],

  // home additions
  "home.more": ["More", "మరిన్ని"],
  "cat.services": ["Offices & services", "కార్యాలయాలు, సేవలు"],
  "cat.events": ["Events", "కార్యక్రమాలు"],
  "cat.jobs": ["Jobs", "ఉద్యోగాలు"],
  "nav.allAreas": ["All areas", "అన్ని ప్రాంతాలు"],
  "cat.map": ["Map", "మ్యాప్"],
  "cat.notices": ["Notices", "ప్రకటనలు"],
  "nav.issues": ["Local issues", "స్థానిక సమస్యలు"],
  "nav.updates": ["Area updates", "ప్రాంత సమాచారం"],

  // education, cinemas, buses
  "edu.title": ["Schools and colleges", "పాఠశాలలు, కళాశాలలు"],
  "edu.empty": ["Listings are being checked.", "వివరాలు పరిశీలనలో ఉన్నాయి."],
  "cin.title": ["Movies in {town}", "{townTe}లో సినిమాలు"],
  "cin.intro": ["Confirmed shows only. Past shows disappear automatically.", "నిర్ధారించిన షోలు మాత్రమే. అయిపోయిన షోలు ఆటోమేటిగ్గా తొలగిపోతాయి."],
  "cin.empty": ["Theatre listings are being checked.", "థియేటర్ల వివరాలు పరిశీలనలో ఉన్నాయి."],
  "cin.view": ["View theatre", "థియేటర్ చూడండి"],
  "cin.noShows": ["No confirmed shows listed.", "నిర్ధారించిన షోలు లేవు."],
  "bus.title": ["Buses from {town}", "{townTe} నుండి బస్సులు"],
  "bus.where": ["Where are you going?", "ఎక్కడికి వెళ్తున్నారు?"],
  "bus.placeholder": ["e.g. Kurnool, కర్నూలు", "ఉదా: కర్నూలు, Kurnool"],
  "bus.none": ["No routes found.", "మార్గాలు దొరకలేదు."],
  "bus.to": ["{a} to {b}", "{a} నుండి {b}"],
  "bus.board": ["Where to board", "ఎక్కడ ఎక్కాలి"],
  "bus.operator": ["Operator", "ఆపరేటర్"],
  "bus.lastChecked": ["Last checked {d}", "చివరిగా {d}న పరిశీలించాం"],
  "bus.confirmed": ["Locally confirmed departures", "స్థానికంగా నిర్ధారించిన బయలుదేరే సమయాలు"],
  "bus.confirmedNote": ["Times can change. Check the date you travel on the booking site.", "సమయాలు మారవచ్చు. ప్రయాణ తేదీకి బుకింగ్ సైట్‌లో చూడండి."],
  "bus.times": ["Departure times", "బయలుదేరే సమయాలు"],
  "bus.pickDate": ["Choose your travel date on the booking site to see services, fares and seats.", "సర్వీసులు, ఛార్జీలు, సీట్ల కోసం బుకింగ్ సైట్‌లో ప్రయాణ తేదీ ఎంచుకోండి."],
  "bus.check": ["Check services on {op}", "{op}లో సర్వీసులు చూడండి"],

  // list your shop & draft
  "ls.title": ["List your shop", "మీ దుకాణం చేర్చండి"],
  "ls.yourShop": ["Your shop", "మీ దుకాణం"],
  "ls.nameEn": ["Shop name (English)", "దుకాణం పేరు (ఇంగ్లీష్)"],
  "ls.nameTe": ["Shop name (Telugu)", "దుకాణం పేరు (తెలుగు)"],
  "ls.type": ["Shop type", "దుకాణం రకం"],
  "ls.choose": ["Choose…", "ఎంచుకోండి…"],
  "ls.landmark": ["Nearby landmark", "దగ్గరి గుర్తు"],
  "ls.landmarkHelp": ["e.g. Near Ambedkar Circle", "ఉదా: అంబేద్కర్ సర్కిల్ దగ్గర"],
  "ls.address": ["Address", "చిరునామా"],
  "ls.phone": ["Shop phone for customers", "కస్టమర్ల కోసం దుకాణం ఫోన్"],
  "ls.whatsapp": ["Shop WhatsApp number", "దుకాణం వాట్సాప్ నంబర్"],
  "ls.summary": ["One line about your shop", "మీ దుకాణం గురించి ఒక వాక్యం"],
  "ls.hours": ["Opening hours", "తెరిచే సమయాలు"],
  "ls.hoursHelp": ["One line each, e.g. “Mon–Sat: 9:30 am – 8:30 pm”.", "ఒక్కో లైన్‌లో ఒకటి, ఉదా: “సోమ–శని: ఉదయం 9:30 – రాత్రి 8:30”."],
  "ls.sell": ["What you sell", "మీరు అమ్మేవి"],
  "ls.sellHelp": ["One per line, e.g. “Cotton sarees”, “Handsets”, “Repairs”.", "ఒక్కో లైన్‌లో ఒకటి, ఉదా: “కాటన్ చీరలు”, “ఫోన్లు”, “రిపేర్లు”."],
  "ls.aboutYou": ["About you (private)", "మీ గురించి (ప్రైవేట్)"],
  "ls.aboutYouHelp": ["Editors use these to verify the listing. They're never shown on your page.", "జాబితాను నిర్ధారించడానికి ఎడిటర్లు వాడతారు. మీ పేజీలో ఎప్పుడూ కనిపించవు."],
  "ls.yourName": ["Your name", "మీ పేరు"],
  "ls.yourPhone": ["Your phone", "మీ ఫోన్"],
  "ls.yourEmail": ["Your email", "మీ ఈమెయిల్"],
  "ls.save": ["Save and preview my page", "సేవ్ చేసి నా పేజీ చూడండి"],
  "ls.saving": ["Saving…", "సేవ్ అవుతోంది…"],
  "ls.how": ["How it works", "ఇది ఎలా పనిచేస్తుంది"],
  "ls.how1": ["Send your details and preview a private draft.", "మీ వివరాలు పంపి ప్రైవేట్ డ్రాఫ్ట్ చూడండి."],
  "ls.how2": ["An editor checks your business contact and photo permissions.", "ఎడిటర్ మీ ఫోన్ నంబర్, ఫోటో అనుమతులు పరిశీలిస్తారు."],
  "ls.how3": ["Approve the draft and pay. We publish it and send you the link and renewal date.", "డ్రాఫ్ట్ ఆమోదించి చెల్లించండి. ప్రచురించి లింక్, రెన్యూవల్ తేదీ పంపుతాం."],
  "ls.offer": ["Pilot offer: ₹499 for 12 months — setup, up to five approved photos, your own link, category placement and corrections to hours or contact details. Renewal is optional.", "పైలట్ ఆఫర్: 12 నెలలకు ₹499 — సెటప్, ఐదు వరకు ఫోటోలు, మీ సొంత లింక్, వర్గంలో చోటు, సమయాలు/ఫోన్ సవరణలు. రెన్యూవల్ ఐచ్ఛికం."],
  "ls.noBadge": ["Paying doesn't add a “checked” label; that comes only from an editor's review.", "చెల్లించడం వల్ల “పరిశీలించారు” గుర్తు రాదు; అది ఎడిటర్ పరిశీలనతోనే వస్తుంది."],
  "ls.seeDemo": ["See the demo shop", "నమూనా దుకాణం చూడండి"],
  "dp.title": ["Your private draft", "మీ ప్రైవేట్ డ్రాఫ్ట్"],
  "dp.live": ["Your page is live", "మీ పేజీ ప్రచురితమైంది"],
  "dp.keep": ["Keep this link to check progress.", "పురోగతి చూడడానికి ఈ లింక్ దాచుకోండి."],
  "dp.publicLink": ["Your public link:", "మీ పబ్లిక్ లింక్:"],
  "dp.s1": ["Details received", "వివరాలు అందాయి"],
  "dp.s2": ["Business contact verified by an editor", "ఎడిటర్ ఫోన్ నంబర్ నిర్ధారించారు"],
  "dp.s3": ["Photo permissions checked", "ఫోటో అనుమతులు పరిశీలించారు"],
  "dp.s4": ["You approved this draft", "మీరు ఈ డ్రాఫ్ట్ ఆమోదించారు"],
  "dp.s5": ["Payment confirmed and page published ({p} for {m} months)", "చెల్లింపు నిర్ధారించి పేజీ ప్రచురించారు ({m} నెలలకు {p})"],
  "dp.approve": ["The details below are correct — approve draft", "కింది వివరాలు సరైనవి — డ్రాఫ్ట్ ఆమోదించండి"],
  "dp.waiting": ["Thanks. An editor will contact you about payment.", "ధన్యవాదాలు. చెల్లింపు గురించి ఎడిటర్ సంప్రదిస్తారు."],
  "dp.change": ["Need a change? Reply to the editor or send a correction.", "మార్పు కావాలా? ఎడిటర్‌కు జవాబివ్వండి లేదా సవరణ పంపండి."],

  // about: guide section
  "about.guide": ["About this guide", "ఈ గైడ్ గురించి"],
  "about.who": ["Who maintains it", "దీన్ని ఎవరు నడుపుతారు"],
  "about.whoText": ["A small team of local volunteers and editors. Editors review every listing and every suggestion before anything is published.", "స్థానిక వాలంటీర్లు, ఎడిటర్ల చిన్న బృందం. ప్రచురించే ముందు ప్రతి జాబితా, ప్రతి సూచనను ఎడిటర్లు పరిశీలిస్తారు."],
  "about.area": ["Area covered", "పరిధి"],
  "about.areaText": ["{town} town and the roads leading into it. Nearby villages are added when residents suggest places and an editor can check them.", "{townTe} పట్టణం, దానికి వచ్చే రోడ్లు. నివాసులు సూచించి, ఎడిటర్ నిర్ధారించగలిగితే చుట్టుపక్కల గ్రామాలు చేరుస్తాం."],
  "about.checked": ["How listings are checked", "జాబితాలను ఎలా పరిశీలిస్తాం"],
  "about.checked1": ["An editor confirms each listing against a local source — a visit, a phone call to the business, or a public notice.", "ప్రతి జాబితాను ఎడిటర్ స్థానిక ఆధారంతో నిర్ధారిస్తారు — సందర్శన, ఫోన్ కాల్ లేదా పబ్లిక్ నోటీసు."],
  "about.checked2": ["Each page shows a last-checked date. “Checked by editors” appears only after that review.", "ప్రతి పేజీలో చివరిగా పరిశీలించిన తేదీ ఉంటుంది. ఆ పరిశీలన తర్వాతే “ఎడిటర్లు పరిశీలించారు” కనిపిస్తుంది."],
  "about.checked3": ["Shop owners can pay for a maintained page. Payment never earns a “checked” label on its own.", "దుకాణదారులు పేజీ కోసం చెల్లించవచ్చు. చెల్లింపు వల్ల మాత్రమే “పరిశీలించారు” గుర్తు రాదు."],
  "about.checked4": ["Photos appear only with the photographer's recorded permission and credit.", "ఫోటోగ్రాఫర్ అనుమతి, క్రెడిట్ ఉన్న ఫోటోలు మాత్రమే కనిపిస్తాయి."],
  "about.contribute": ["How to contribute", "ఎలా సహకరించాలి"],
  "about.suggest": ["Suggest a listing", "జాబితా సూచించండి"],
  "about.correct": ["Correct a location", "చిరునామా సరిచేయండి"],
  "about.offerPhoto": ["Offer a landmark photo", "ప్రదేశం ఫోటో పంపండి"],

  // ads & privacy
  "ad.sponsored": ["Sponsored", "ప్రాయోజిత"],
  "ad.by": ["Ad by {a}", "{a} ప్రకటన"],
  "ad.advertise": ["Advertise here", "ఇక్కడ ప్రకటించండి"],
  "consent.text": ["We show Google ads to keep this site free. Google uses cookies to show and measure ads. Allow them?", "ఈ సైట్‌ను ఉచితంగా ఉంచడానికి Google ప్రకటనలు చూపిస్తాం. ప్రకటనలు చూపించడానికి, కొలవడానికి Google కుకీలు వాడుతుంది. అనుమతిస్తారా?"],
  "consent.accept": ["Allow", "అనుమతించు"],
  "consent.decline": ["No thanks", "వద్దు"],
  "consent.more": ["Privacy policy", "గోప్యతా విధానం"],
  "privacy.title": ["Privacy policy", "గోప్యతా విధానం"],
  "privacy.updated": ["Last updated: {d}", "చివరి మార్పు: {d}"],
  "privacy.intro": ["{town} is a community guide. We collect as little as possible, and never sell personal information.", "{townTe} ఒక సామాజిక గైడ్. వీలైనంత తక్కువ సమాచారం సేకరిస్తాం, వ్యక్తిగత సమాచారాన్ని ఎప్పుడూ అమ్మం."],
  "privacy.h1": ["What we count", "మేం ఏం లెక్కిస్తాం"],
  "privacy.p1": ["Daily totals of page views and searches, and views and clicks on sponsored ads. We don't use cookies for this and don't store IP addresses or anything that identifies you. To count how many people come back, your phone keeps the date of your first visit on the phone itself and tells us once a day only “new” or “returning”. If you came from a search engine or an app, we count its name (for example \"Google\"), not the page you were on or what you searched for. If you tap an alert, we add one to the day's total for that page, not which phone it was. The same goes for our links to the family trips and Sankranti.", "పేజీ చూపులు, వెతుకులాటలు, ప్రాయోజిత ప్రకటనల చూపులు, క్లిక్‌ల రోజువారీ మొత్తాలు మాత్రమే. దీనికి కుకీలు వాడం, IP అడ్రస్ లేదా మిమ్మల్ని గుర్తించే వివరాలు నిల్వ చేయం. ఎంతమంది మళ్లీ వస్తున్నారో లెక్కించడానికి, మీ మొదటి సందర్శన తేదీని మీ ఫోన్‌లోనే ఉంచి, రోజుకు ఒకసారి “కొత్త” లేదా “మళ్లీ” అని మాత్రమే మాకు చెబుతుంది. మీరు సెర్చ్ ఇంజిన్ లేదా యాప్ నుండి వస్తే, దాని పేరు మాత్రమే (ఉదాహరణకు \"Google\") లెక్కిస్తాం; మీరు ఉన్న పేజీని లేదా వెతికిన మాటలను కాదు. మీరు అలర్ట్‌ను నొక్కితే ఆ పేజీ రోజువారీ మొత్తానికి ఒకటి కలుపుతాం; ఏ ఫోనో లెక్కించం. కుటుంబ యాత్రలు, సంక్రాంతి లింక్‌లకూ ఇదే పద్ధతి."],
  "privacy.h2": ["What you send us", "మీరు పంపేవి"],
  "privacy.p2": ["Messages, photos, job posts and shop applications are seen by our editors. A phone number or email you give for a reply is never published. A job's contact number is published with the job, as the form says. Photos are published only with your permission and credit.", "సందేశాలు, ఫోటోలు, ఉద్యోగ ప్రకటనలు, దుకాణ దరఖాస్తులను మా ఎడిటర్లు చూస్తారు. జవాబు కోసం ఇచ్చిన ఫోన్ లేదా ఈమెయిల్ ఎప్పుడూ ప్రచురించం. ఫారంలో చెప్పినట్టు, ఉద్యోగ ప్రకటనతో ఫోన్ నంబర్ కనిపిస్తుంది. ఫోటోలు మీ అనుమతి, క్రెడిట్‌తోనే ప్రచురిస్తాం."],
  "privacy.h3": ["Your device", "మీ పరికరం"],
  "privacy.p3": ["Your language choice and ad choice are saved on your phone. Pages you visit may be saved on your phone for offline use. If you use your location to find places near you, your exact position stays on your phone. Our server is sent the position rounded to about 100 metres. If you mark where a place is, the exact position you send is saved for that place.", "మీ భాష ఎంపిక, ప్రకటనల ఎంపిక మీ ఫోన్‌లో సేవ్ అవుతాయి. ఆఫ్‌లైన్ కోసం చూసిన పేజీలు ఫోన్‌లో సేవ్ కావచ్చు. దగ్గరి చోట్ల కోసం మీ లొకేషన్ వాడితే, మీ కచ్చితమైన స్థానం ఫోన్‌లోనే ఉంటుంది. మా సర్వర్‌కు సుమారు 100 మీటర్లకు సవరించిన స్థానం మాత్రమే వెళుతుంది. ఒక చోటు ఎక్కడుందో మీరు గుర్తిస్తే, మీరు పంపిన కచ్చితమైన స్థానం ఆ చోటుకు సేవ్ అవుతుంది."],
  "privacy.h4": ["Ads", "ప్రకటనలు"],
  "privacy.p4": ["Sponsored ads are sold directly to local businesses and are always labelled. They don't use cookies.", "ప్రాయోజిత ప్రకటనలు స్థానిక వ్యాపారాలకు నేరుగా అమ్మబడతాయి, ఎప్పుడూ గుర్తు ఉంటుంది. వీటికి కుకీలు ఉండవు."],
  "privacy.p4google": ["If you allow it, Google AdSense may also show ads. Google and its partners use cookies to show ads based on your visits to this and other sites. You can change your choice below, and manage Google ad settings at adssettings.google.com.", "మీరు అనుమతిస్తే Google AdSense ప్రకటనలు కూడా కనిపించవచ్చు. ఈ సైట్, ఇతర సైట్ల సందర్శనల ఆధారంగా ప్రకటనలు చూపడానికి Google, దాని భాగస్వాములు కుకీలు వాడతారు. మీ ఎంపికను కింద మార్చవచ్చు; Google ప్రకటన సెట్టింగ్‌లు adssettings.google.com లో."],
  "privacy.choice": ["Your current choice for Google ads: {c}", "Google ప్రకటనలపై మీ ప్రస్తుత ఎంపిక: {c}"],
  "privacy.allowed": ["allowed", "అనుమతించారు"],
  "privacy.declined": ["declined", "నిరాకరించారు"],
  "privacy.unset": ["not chosen yet", "ఇంకా ఎంచుకోలేదు"],
  "privacy.h5": ["Contact and removal", "సంప్రదింపు, తొలగింపు"],
  "privacy.p5": ["To correct or remove something you sent us, or a photo or listing about you, use the contact form. An editor will act on it.", "మీరు పంపినది లేదా మీ గురించిన ఫోటో, జాబితా సరిచేయాలన్నా తొలగించాలన్నా సంప్రదింపు ఫారం వాడండి. ఎడిటర్ చర్య తీసుకుంటారు."],
  // places to visit
  "nav.visit": ["Visit", "యాత్రలు"],
  "nav.temples": ["Temples", "దేవాలయాలు"],
  "tmp.title": ["Temples in {town}", "{townTe}లోని దేవాలయాలు"],
  "tmp.intro": ["Temples in town with their darshan hours, daily pujas and festivals. Hours are kept up to date by our editors; on festival days they can change.", "పట్టణంలోని ఆలయాలు — దర్శన సమయాలు, నిత్య పూజలు, పండుగలతో. సమయాలను మా ఎడిటర్లు నవీకరిస్తారు; పండుగ రోజుల్లో మారవచ్చు."],
  "tmp.empty": ["We're checking the temple list with local people before publishing it. Know a temple's timings? Tell us.", "ప్రచురించే ముందు ఆలయాల జాబితాను స్థానికులతో సరిచూస్తున్నాం. ఏదైనా ఆలయ సమయాలు తెలుసా? మాకు చెప్పండి."],
  "tmp.festivals": ["Upcoming festivals and jataras", "రాబోయే పండుగలు, జాతరలు"],
  "tmp.noFestivals": ["No festivals listed for the coming weeks.", "రాబోయే వారాల్లో పండుగలు నమోదు కాలేదు."],
  "tmp.nearby": ["Temples to visit nearby", "దగ్గరలో దర్శించదగిన ఆలయాలు"],
  "tmp.suggest": ["Suggest a temple or correct timings", "ఆలయాన్ని సూచించండి లేదా సమయాలు సరిచేయండి"],
  "tmp.rituals": ["Daily pujas and sevas", "నిత్య పూజలు, సేవలు"],
  "visit.title": ["Places to visit near {town}", "{townTe} చుట్టూ దర్శనీయ స్థలాలు"],
  "visit.intro": ["Temples, forts and pilgrimage places within a day's reach, with suggested trips. Distances are approximate straight-line figures from {town}; the road is longer.", "ఒక్క రోజులో చేరగల ఆలయాలు, కోటలు, పుణ్యక్షేత్రాలు, సూచించిన యాత్రలతో. దూరాలు {townTe} నుండి సుమారు సరళ రేఖ దూరాలు; రోడ్డు దూరం ఎక్కువ."],
  "visit.homeTitle": ["Places to visit nearby", "దగ్గరలో దర్శనీయ స్థలాలు"],
  "visit.all": ["All places to visit", "అన్ని దర్శనీయ స్థలాలు"],
  "visit.about": ["about {k} km away", "సుమారు {k} కి.మీ దూరం"],
  "visit.road": ["{k} km by road", "రోడ్డు మార్గంలో {k} కి.మీ"],
  "visit.straight": ["about {k} km away in a straight line (by road it's farther)", "సరళ రేఖలో సుమారు {k} కి.మీ (రోడ్డు దూరం ఎక్కువ)"],
  "visit.deity": ["Deity", "దైవం"],
  "visit.district": ["District", "జిల్లా"],
  "visit.highlights": ["Why visit", "ఎందుకు దర్శించాలి"],
  "visit.festivals": ["Main festivals", "ముఖ్య పండుగలు"],
  "visit.tips": ["Before you go", "వెళ్ళే ముందు"],
  "visit.directions": ["Directions from {town}", "{townTe} నుండి దారి"],
  "visit.official": ["Official temple website", "ఆలయ అధికారిక వెబ్‌సైట్"],
  "visit.nearby": ["Also nearby", "దగ్గరలో ఇంకా"],
  "visit.fromHere": ["{k} km from here", "ఇక్కడి నుండి {k} కి.మీ"],
  "visit.trips": ["Suggested trips", "సూచించిన యాత్రలు"],
  "visit.days": ["{n} day", "{n} రోజు"],
  "visit.daysN": ["{n} days", "{n} రోజులు"],
  "visit.stops": ["{n} stops", "{n} క్షేత్రాలు"],
  "visit.stop1": ["1 stop", "1 క్షేత్రం"],
  "visit.timingsGeneral": ["Opening hours and entry rules can change; check before you go.", "తెరిచే సమయాలు, ప్రవేశ నియమాలు మారవచ్చు; వెళ్ళే ముందు నిర్ధారించుకోండి."],
  "hours.title": ["Darshan hours", "దర్శన సమయాలు"],
  "hours.titleGeneral": ["Opening hours", "తెరిచే సమయాలు"],
  "hours.sourceOfficial": ["From {s}, checked {d}.", "{s} నుండి, {d}న సరిచూశాం."],
  "hours.source": ["As listed by {s}, checked {d}; not confirmed by the temple.", "{s} ప్రకారం, {d}న సరిచూశాం; ఆలయం నిర్ధారించలేదు."],
  "hours.sourceGeneral": ["As listed by {s}, checked {d}.", "{s} ప్రకారం, {d}న సరిచూశాం."],
  "hours.festival": ["Hours often change on festival days.", "పండుగ రోజుల్లో సమయాలు తరచుగా మారుతాయి."],
  "hours.unknown": ["Timings not confirmed yet. Please check locally, and tell us if you know them.", "సమయాలు ఇంకా నిర్ధారించలేదు. స్థానికంగా అడగండి; మీకు తెలిస్తే మాకు చెప్పండి."],
  "hours.official": ["Official", "అధికారిక"],
  "day.Daily": ["Daily", "ప్రతిరోజూ"],
  "visit.noLocation": ["Exact location being confirmed; directions open by name.", "కచ్చితమైన లొకేషన్ నిర్ధారణలో ఉంది; పేరుతో దారి చూపిస్తుంది."],
  "visit.route": ["Open route in Google Maps", "గూగుల్ మ్యాప్స్‌లో దారి చూడండి"],
  "visit.shareTrip": ["Share this trip on WhatsApp", "ఈ యాత్రను వాట్సాప్‌లో పంచుకోండి"],
  "visit.totalKm": ["About {k} km in all, in straight lines from {town} and back; the road distance is more.", "{townTe} నుండి వెళ్ళి రావడానికి సరళ రేఖలో మొత్తం సుమారు {k} కి.మీ; రోడ్డు దూరం ఎక్కువ."],
  "visit.leg": ["{k} km from the previous stop", "ముందు క్షేత్రం నుండి {k} కి.మీ"],
  "visit.legFirst": ["{k} km from {town}", "{townTe} నుండి {k} కి.మీ"],
  "visit.timingsNote": ["Timings, fees and darshan rules change; always confirm with the temple.", "సమయాలు, రుసుములు, దర్శన నియమాలు మారుతుంటాయి; ఆలయం వద్ద తప్పక నిర్ధారించుకోండి."],
  "visit.notChecked": ["Compiled from public sources and not yet checked locally. Spotted a mistake? Tell us.", "ప్రచురిత ఆధారాల నుండి సేకరించాం, ఇంకా స్థానికంగా సరిచూడలేదు. తప్పు కనిపిస్తే మాకు చెప్పండి."],
  "visit.sources": ["Sources", "ఆధారాలు"],
  "visit.buses": ["Buses from {town}", "{townTe} నుండి బస్సులు"],
  "visit.events": ["Festivals and events calendar", "పండుగలు, కార్యక్రమాల క్యాలెండర్"],
  "visit.inTrip": ["Part of these trips", "ఈ యాత్రల్లో భాగం"],
  "visit.share": ["Share on WhatsApp", "వాట్సాప్‌లో పంచుకోండి"],
  "visit.state": ["{d} district, {s}", "{d} జిల్లా, {s}"],
  // weather
  "wx.title": ["Weather in {town}", "{townTe} వాతావరణం"],
  "wx.short": ["Weather", "వాతావరణం"],
  "wx.now": ["Now", "ఇప్పుడు"],
  "wx.today": ["Today", "ఈరోజు"],
  "wx.rainAlert": ["Rain likely on {d}. Plan harvesting and transport accordingly.", "{d}న వర్షం పడే అవకాశం. కోత, రవాణా తదనుగుణంగా ప్లాన్ చేసుకోండి."],
  "wx.humidity": ["Humidity {h}%", "తేమ {h}%"],
  "wx.wind": ["Wind {w} km/h", "గాలి {w} కి.మీ/గం"],
  "wx.rain": ["Rain {mm} mm", "వర్షం {mm} మి.మీ"],
  "wx.chance": ["{p}% chance", "{p}% అవకాశం"],
  "wx.week": ["Next 7 days", "రాబోయే 7 రోజులు"],
  "wx.updated": ["Updated {t}", "{t} నవీకరించబడింది"],
  "wx.stale": ["Couldn't refresh just now; showing the last forecast.", "ఇప్పుడే నవీకరించలేకపోయాం; చివరి అంచనా చూపిస్తున్నాం."],
  "wx.unavailable": ["The forecast isn't available right now.", "ప్రస్తుతం వాతావరణ అంచనా అందుబాటులో లేదు."],
  "wx.note": ["Forecasts are estimates for the {town} area and can change. For official warnings, follow IMD and district announcements.", "ఇవి {townTe} ప్రాంతానికి అంచనాలు మాత్రమే, మారవచ్చు. అధికారిక హెచ్చరికల కోసం IMD, జిల్లా ప్రకటనలు చూడండి."],
  "air.title": ["Air quality", "గాలి నాణ్యత"],
  "air.nearest": ["Nearest station: {s}, {km} km away", "దగ్గరి కేంద్రం: {s}, {km} కి.మీ."],
  "air.main": ["Main pollutant: {p}", "ప్రధాన కాలుష్యం: {p}"],
  "air.others": ["Other stations nearby", "దగ్గర్లోని ఇతర కేంద్రాలు"],
  "air.note": ["National Air Quality Index from the pollution board's monitoring station, updated hourly. A station shows the air around it; your street may differ.",
    "కాలుష్య నియంత్రణ మండలి పర్యవేక్షణ కేంద్రం ఇచ్చే జాతీయ గాలి నాణ్యత సూచీ, గంటకోసారి. కేంద్రం చుట్టూ ఉన్న గాలిని చూపుతుంది; మీ వీధిలో వేరుగా ఉండవచ్చు."],
  "wx.full": ["7-day forecast", "7 రోజుల అంచనా"],
  "wx.clear": ["Clear", "నిర్మలం"],
  "wx.fair": ["Mostly clear", "ఎక్కువగా నిర్మలం"],
  "wx.partly": ["Partly cloudy", "అక్కడక్కడ మేఘాలు"],
  "wx.cloudy": ["Cloudy", "మేఘావృతం"],
  "wx.fog": ["Fog", "పొగమంచు"],
  "wx.lightrain": ["Light rain", "తేలికపాటి వర్షం"],
  "wx.showers": ["Showers", "జల్లులు"],
  "wx.rainy": ["Rain", "వర్షం"],
  "wx.heavyrain": ["Heavy rain", "భారీ వర్షం"],
  "wx.thunder": ["Thunderstorms", "ఉరుములతో వర్షం"],

  // doctors
  "doc.title": ["Doctors and OPD timings", "వైద్యులు, OPD సమయాలు"],
  "doc.short": ["Doctors", "వైద్యులు"],
  "doc.intro": ["When local doctors see patients. Timings change; call the clinic before you go. In an emergency, call 108.", "స్థానిక వైద్యులు రోగులను చూసే సమయాలు. సమయాలు మారవచ్చు; వెళ్ళే ముందు క్లినిక్‌కు కాల్ చేయండి. అత్యవసరమైతే 108కి కాల్ చేయండి."],
  "doc.all": ["All", "అన్నీ"],
  "doc.inOpd": ["In OPD now", "ఇప్పుడు OPDలో ఉన్నారు"],
  "doc.nowOnly": ["Only doctors seeing patients now", "ఇప్పుడు రోగులను చూస్తున్న వైద్యులు మాత్రమే"],
  "doc.nowNote": ["(from their OPD timings; call before you go)", "(వారి OPD సమయాల ప్రకారం; వెళ్ళే ముందు ఫోన్ చేయండి)"],
  "doc.noneNow": ["No listed doctor is in OPD right now. Untick the box to see everyone, or go to the emergency page.", "ఇప్పుడు నమోదైన వైద్యులెవరూ OPDలో లేరు. అందరినీ చూడటానికి టిక్ తీసేయండి, లేదా అత్యవసర పేజీ చూడండి."],
  "doc.noneArea": ["No doctor's clinic is listed in this area yet. Choose the whole city to see everyone.", "ఈ ప్రాంతంలో ఇంకా ఏ వైద్యుని క్లినిక్ నమోదు కాలేదు. అందరినీ చూడటానికి మొత్తం నగరం ఎంచుకోండి."],
  "doc.notOpd": ["Not in OPD now", "ఇప్పుడు OPDలో లేరు"],
  "doc.none": ["No doctors listed yet for this speciality. Know one? Tell us.", "ఈ విభాగంలో ఇంకా వైద్యులు నమోదు కాలేదు. మీకు తెలిస్తే చెప్పండి."],
  "doc.call": ["Call clinic", "క్లినిక్‌కు కాల్"],
  "doc.languages": ["Speaks", "మాట్లాడే భాషలు"],
  "doc.checked": ["Timings checked {d}", "సమయాలు {d}న సరిచూశాం"],
  "doc.suggest": ["Suggest a doctor or correct timings", "వైద్యుడిని సూచించండి లేదా సమయాలు సరిచేయండి"],
  "sp.general": ["General physician", "సాధారణ వైద్యులు"],
  "sp.paediatrics": ["Children", "పిల్లల వైద్యం"],
  "sp.gynaecology": ["Women's health", "స్త్రీ వైద్యం"],
  "sp.orthopaedics": ["Bones and joints", "ఎముకలు, కీళ్ళు"],
  "sp.dental": ["Dental", "దంత వైద్యం"],
  "sp.eye": ["Eye", "కంటి వైద్యం"],
  "sp.ent": ["Ear, nose and throat", "చెవి, ముక్కు, గొంతు"],
  "sp.skin": ["Skin", "చర్మ వైద్యం"],
  "sp.cardiology": ["Heart", "గుండె వైద్యం"],
  "sp.surgery": ["Surgery", "శస్త్రచికిత్స"],
  "sp.psychiatry": ["Mental health", "మానసిక ఆరోగ్యం"],
  "sp.ayush": ["Ayurveda / Homeopathy", "ఆయుర్వేదం / హోమియో"],

  // event submissions
  "evs.title": ["Tell us about an event", "కార్యక్రమం గురించి తెలియజేయండి"],
  "evs.what": ["Event name", "కార్యక్రమం పేరు"],
  "evs.where": ["Where", "ఎక్కడ"],
  "evs.details": ["Details", "వివరాలు"],
  "evs.contact": ["Your phone or email, for the editor", "ఎడిటర్ కోసం మీ ఫోన్ లేదా ఈమెయిల్"],
  "evs.contactHelp": ["Only editors see this.", "ఇది ఎడిటర్లకు మాత్రమే కనిపిస్తుంది."],
  "evs.send": ["Send for approval", "ఆమోదం కోసం పంపండి"],
  "evs.thanks": ["Thanks — an editor will check your event", "ధన్యవాదాలు — ఎడిటర్ మీ కార్యక్రమాన్ని పరిశీలిస్తారు"],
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
  "news.tech": ["Tech & AI", "టెక్ & ఏఐ"],
  "news.jobs": ["Job notifications", "ఉద్యోగ నోటిఫికేషన్లు"],
  "news.agri": ["Farming", "వ్యవసాయం"],
  "news.health": ["Health alerts", "ఆరోగ్య హెచ్చరికలు"],
  "news.all": ["All", "అన్నీ"],
  "news.english": ["English", "English"],
  "news.telugu": ["తెలుగు", "తెలుగు"],
  "news.language": ["Language", "భాష"],
  "news.note": ["Headlines link to the original publishers. {town} doesn't write or check these stories.", "శీర్షికలు అసలు ప్రచురణకర్తల సైట్లకు వెళ్తాయి. ఈ వార్తలను {townTe} రాయదు, పరిశీలించదు."],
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

/** The visitor's choice is "English" or "the town's own language", so it carries over between a
 *  Telugu town and a Kannada one. */
function initialPref(): Pref {
  const local = (v: string | null) => v === "te" || v === "kn" || v === "local";
  // A ?lang= address (used by search engines and shared links) wins.
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("lang");
    if (fromUrl === "en") return "en";
    if (local(fromUrl)) return "local";
  } catch { /* no window */ }
  try {
    const saved = localStorage.getItem(STORE);
    if (saved === "en") return "en";
    if (local(saved)) return "local";
  } catch { /* storage unavailable */ }
  const nav = typeof navigator !== "undefined" ? navigator.language?.toLowerCase() ?? "" : "";
  return nav.startsWith("te") || nav.startsWith("kn") ? "local" : "en";
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [pref, setPref] = useState<Pref>(initialPref);
  const { town } = useOoru();
  const local: "te" | "kn" = town.second_lang === "kn" ? "kn" : "te";
  const englishOnly = town.second_lang === "hi"; // Hindi names, but no Hindi pages yet
  const lang: Lang = pref === "en" || englishOnly ? "en" : local;
  const saving = useLowData();
  const city = town.kind === "city";
  useEffect(() => {
    // The letters' font only while reading in that language (see fonts/telugu.css).
    if (saving) return;
    if (lang === "kn") void import("./fonts/kannada.css");
    else if (lang === "te") void import("./fonts/telugu.css");
  }, [lang, saving]);
  const kannadaTown = town.second_lang === "kn";
  const withTown = useCallback((raw: string) => {
    let text = raw.includes("{town")
      ? raw.replaceAll("{townTe}", town.name_te || town.name_en).replaceAll("{town}", town.name_en) : raw;
    // In a Kannada town the "other language" is Kannada: "in English and Telugu" reads "in English and Kannada".
    if (kannadaTown) text = text.replace(/\bTelugu\b/g, "Kannada");
    if (englishOnly) text = text.replace(/\b(?:Telugu (?:and|or) English|English (?:and|or) Telugu)\b/g, "English").replace(" or the Telugu name", " or its Hindi name").replaceAll("Telugu cinema", "Cinema");
    return text;
  }, [town, kannadaTown, englishOnly]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  /** "en", or any local language ("te"/"kn") meaning the town's own language. */
  const setLang = useCallback((l: Lang) => {
    const next: Pref = l === "en" ? "en" : "local";
    setPref(next);
    try { localStorage.setItem(STORE, next === "en" ? "en" : "local"); } catch { /* ignore */ }
    // Keep the address in step, so a shared link opens in the same language.
    try {
      const url = new URL(window.location.href);
      if (next === "local") url.searchParams.set("lang", local); else url.searchParams.delete("lang");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    } catch { /* ignore */ }
  }, [local]);
  const value = useMemo<Ctx>(() => ({
    lang,
    setLang,
    locale: lang === "te" ? "te-IN" : lang === "kn" ? "kn-IN" : "en-IN",
    t: (key, vars) => {
      let s: string;
      const app = IN_APP ? APP_WORDS[key] : undefined;
      if (app) s = app[lang === "en" ? 0 : lang === "te" ? 1 : 2];
      else if (city && CITY[key]) s = CITY[key][lang === "en" ? 0 : lang === "te" ? 1 : 2];
      else if (englishOnly && key === "site.tagline") s = "Our town, our information";
      else if (englishOnly && key === "nav.metro") s = "Metro stations";
      else if (local === "kn" && key === "site.tagline") s = KN[key]; // bilingual line: Kannada half, never Telugu
      else if (key === "lang.switch") s = lang === "en" ? SWITCH[local].label : "English";
      else if (key === "lang.switchLabel") s = lang === "en" ? SWITCH[local].aria : "Read this site in English";
      else if (lang === "kn") s = KN[key] ?? STRINGS[key][0]; // missing Kannada falls back to English, never Telugu
      else if (town.slug !== "pattikonda" && OTHER_TOWNS[key]) s = OTHER_TOWNS[key][lang === "te" ? 1 : 0];
      else s = STRINGS[key][lang === "te" ? 1 : 0];
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return withTown(s);
    },
    // Interface text written as "{town}" / "{townTe}" shows the current town's name. Only these
    // tokens are replaced, so names and text from the database are never changed.
    // The second argument is the town's own language: Telugu interface text, or the database's local
    // field (Kannada for Bengaluru). In a Kannada town, Telugu text is skipped for English.
    pick: (en, te) => withTown(lang === "en" || !te || (lang === "kn" && TELUGU_SCRIPT.test(te)) ? en : te),
  }), [lang, local, englishOnly, city, town.slug, setLang, withTown]);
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
  const part = lang === "kn"
    ? (h < 5 ? "ಮುಂಜಾನೆ" : h < 12 ? "ಬೆಳಿಗ್ಗೆ" : h < 16 ? "ಮಧ್ಯಾಹ್ನ" : h < 19 ? "ಸಂಜೆ" : "ರಾತ್ರಿ")
    : (h < 5 ? "తెల్లవారుజాము" : h < 12 ? "ఉదయం" : h < 16 ? "మధ్యాహ్నం" : h < 19 ? "సాయంత్రం" : "రాత్రి");
  return `${part} ${clock}`;
}

export function dayName(weekday: number, lang: Lang): string {
  return (lang === "te" ? TE_DAYS : EN_DAYS)[weekday];
}
