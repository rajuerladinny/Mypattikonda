import type { Key } from "../../i18n";
import { gamesPath } from "../../sections";

/* The lists behind every home page: which sections there are, their icon and their words. One copy for all towns. */

export const QUICK: { to: string; key: Key; icon: string }[] = [
  { to: "/market-prices", key: "cat.prices", icon: "🍅" },
  { to: "/home-services", key: "nav.homeServices", icon: "🔧" },
  { to: "/news/trending", key: "news.trending", icon: "🔥" },
  { to: "/gold", key: "nav.gold", icon: "🪙" },
  { to: "/property", key: "nav.property", icon: "🏡" },
  { to: "/shops", key: "cat.shops", icon: "🛍️" },
  { to: "/tech", key: "nav.tech", icon: "🤖" },
  { to: "/90s", key: "nav.nineties", icon: "📼" },
  { to: "/agri", key: "nav.agri", icon: "🌱" },
  { to: "/temples", key: "nav.temples", icon: "🛕" },
  { to: "/wishes", key: "nav.wishes", icon: "🎂" },
  { to: "/local-news", key: "nav.localNews", icon: "📰" },
  { to: "/sports", key: "nav.sports", icon: "🏆" },
  { to: "/offers", key: "nav.offers", icon: "🏷️" },
  { to: "/weddings", key: "nav.weddings", icon: "💐" },
  { to: "/banks", key: "nav.banks", icon: "🏦" },
  { to: "/directory", key: "nav.directory", icon: "🧭" },
  { to: "/ask", key: "nav.ask", icon: "🙋" },
  { to: "/polls", key: "nav.polls", icon: "🗳️" },
  { to: "/missing", key: "nav.missing", icon: "🔎" },
  { to: "/guides", key: "nav.guides", icon: "📄" },
  { to: "/farmers", key: "nav.farmers", icon: "👨‍🌾" },
  { to: "/farm-hire", key: "nav.farmHire", icon: "🚜" },
  { to: "/board", key: "nav.board", icon: "📌" },
  { to: "/exams", key: "nav.exams", icon: "📝" },
  { to: "/visit", key: "visit.homeTitle", icon: "🧭" },
  { to: "/trips", key: "nav.trips", icon: "🧳" },
  { to: "/services", key: "cat.services", icon: "🏢" },
  { to: "/stories", key: "stories.title", icon: "📜" },
  { to: "/schemes", key: "nav.schemes", icon: "📋" },
  { to: "/blood", key: "nav.blood", icon: "🩸" },
  { to: "/doctors", key: "doc.short", icon: "🩺" },
  { to: "/weather", key: "wx.short", icon: "🌦️" },
  { to: "/buses", key: "cat.buses", icon: "🚌" },
  { to: "/cinemas", key: "cat.movies", icon: "🎬" },
  { to: "/news/cricket", key: "news.cricket", icon: "🏏" },
  { to: "/news/cinema", key: "news.cinema", icon: "🎞️" },
  { to: "/events", key: "cat.events", icon: "🎉" },
  { to: "/jobs", key: "cat.jobs", icon: "💼" },
  { to: "/map", key: "cat.map", icon: "🗺️" },
  { to: "/education", key: "cat.education", icon: "🎓" },
  { to: "/learn", key: "nav.learn", icon: "💡" },
  { to: "/towns", key: "nav.towns", icon: "🏘️" },
];

export const HELP = [
  { to: "/emergency", icon: "🆘", en: "Emergency numbers", te: "అత్యవసర నంబర్లు", urgent: true },
  { to: "/doctors", icon: "🩺", en: "Doctors open now", te: "ఇప్పుడు అందుబాటులో వైద్యులు" },
  { to: "/blood", icon: "🩸", en: "Need blood", te: "రక్తం కావాలి" },
  { to: "/metro", icon: "🚇", en: "Metro stations and lines", te: "మెట్రో: మార్గం, ఎక్కడ మారాలి" },
  { to: "/buses", icon: "🚌", en: "Buses", te: "బస్సులు" },
  { to: "/schemes", icon: "📋", en: "Government schemes", te: "ప్రభుత్వ పథకాలు" },
  { to: "/banks", icon: "🏦", en: "Bank IFSC codes", te: "బ్యాంక్ IFSC కోడ్‌లు" },
  { to: "/guides", icon: "📄", en: "Certificates: how to apply", te: "సర్టిఫికెట్లు: ఎలా దరఖాస్తు" },
  { to: "/tirumala", icon: "🛕", en: "Tirumala darshan: how to book", te: "తిరుమల దర్శనం: ఎలా బుక్ చేయాలి" },
  { to: "/deadlines", icon: "⏳", en: "Last dates to apply", te: "దరఖాస్తు చివరి తేదీలు" },
  { to: "/directory", icon: "🧭", en: "PIN code, offices, services", te: "పిన్ కోడ్, కార్యాలయాలు, సేవలు" },
  { to: "/contact", icon: "📩", en: "Contact us / send a message", te: "మమ్మల్ని సంప్రదించండి" },
];

/** The everyday sections, as an app-style grid right under the search, so nobody has to scroll to
 *  the footer to find them. Empty sections hide themselves (useSections); "All" opens the full list. */
export const TOP: { to: string; icon: string; en: string; te: string; urgent?: boolean; shop?: boolean }[] = [
  { to: "/emergency", icon: "🆘", en: "Emergency", te: "అత్యవసరం", urgent: true },
  { to: "/market-prices", icon: "🍅", en: "Prices", te: "ధరలు" },
  { to: "/weather", icon: "🌦️", en: "Weather", te: "వాతావరణం" },
  { to: "/buses", icon: "🚌", en: "Buses", te: "బస్సులు" },
  { to: "/doctors", icon: "🩺", en: "Doctors", te: "డాక్టర్లు" },
  { to: "/tirumala", icon: "🛕", en: "Tirumala", te: "తిరుమల" },
  { to: "/shops", icon: "🛍️", en: "Shops", te: "షాపులు" },
  { to: "/property", icon: "🏡", en: "Homes & plots", te: "ఇళ్లు, స్థలాలు" },
  { to: "/local-news", icon: "📰", en: "Town news", te: "ఊరి వార్తలు" },
  { to: "games", icon: "🎮", en: "Games", te: "ఆటలు" },
  { to: "/list-your-shop", icon: "🏪", en: "Add your shop", te: "దుకాణం చేర్చండి", shop: true },
  { to: "/report", icon: "📣", en: "Report a problem", te: "సమస్య చెప్పండి" },
  { to: "/contact", icon: "📩", en: "Contact us", te: "సంప్రదించండి" },
];

/** The big buttons of a town's home page: the first eight that have something in this town. */
export const NEED: { to: string; icon: string; en: string; te: string; kn: string; urgent?: boolean }[] = [
  { to: "/emergency", icon: "🆘", en: "Emergency", te: "అత్యవసరం", kn: "ತುರ್ತು", urgent: true },
  { to: "/doctors", icon: "🩺", en: "Doctors", te: "డాక్టర్లు", kn: "ವೈದ್ಯರು" },
  { to: "/buses", icon: "🚌", en: "Buses", te: "బస్సులు", kn: "ಬಸ್ಸುಗಳು" },
  { to: "/shops", icon: "🛍️", en: "Shops", te: "షాపులు", kn: "ಅಂಗಡಿಗಳು" },
  { to: "/banks", icon: "🏦", en: "Banks", te: "బ్యాంకులు", kn: "ಬ್ಯಾಂಕ್" },
  { to: "/temples", icon: "🛕", en: "Temples", te: "గుడులు", kn: "ದೇವಾಲಯಗಳು" },
  { to: "/education", icon: "🎓", en: "Schools", te: "బడులు", kn: "ಶಾಲೆಗಳು" },
  { to: "/services", icon: "🏢", en: "Services", te: "సేవలు", kn: "ಸೇವೆಗಳು" },
  // instead of one that is still empty in a town, or isn't in the Android app
  { to: "/market-prices", icon: "🍅", en: "Prices", te: "ధరలు", kn: "ಬೆಲೆಗಳು" },
  { to: "/weather", icon: "🌦️", en: "Weather", te: "వాతావరణం", kn: "ಹವಾಮಾನ" },
  { to: "/schemes", icon: "📋", en: "Schemes", te: "పథకాలు", kn: "ಯೋಜನೆಗಳು" },
  { to: "/visit", icon: "🧭", en: "Visit", te: "చూడదగ్గవి", kn: "ಪ್ರವಾಸ" },
];

/** Pages that only had a card of their own on the home page. */
const MORE: { to: string; icon: string; en: string; te: string }[] = [
  { to: "/today", icon: "☀️", en: "Good morning picture", te: "శుభోదయం చిత్రం" },
  { to: "/timings", icon: "🕉️", en: "Rahu kalam and timings", te: "రాహు కాలం, సమయాలు" },
  { to: "/holidays", icon: "🎉", en: "Festivals and holidays", te: "పండుగలు, సెలవులు" },
  { to: "/this-week", icon: "🗞️", en: "This week", te: "ఈ వారం" },
  { to: "/pilgrimage", icon: "🛕", en: "Pilgrimage & Festival Updates", te: "పుణ్యక్షేత్రాలు, ఉత్సవ సమాచారం" },
  { to: "/mantralayam-route", icon: "🛣️", en: "On the way to Mantralayam", te: "మంత్రాలయం దారిలో" },
  { to: "/whatsapp-sim", icon: "📱", en: "WhatsApp SIM rule", te: "వాట్సాప్ సిమ్ నియమం" },
  { to: "/learn/spot-upi-and-online-scams", icon: "⚠️", en: "Scam alerts", te: "మోసాల హెచ్చరికలు" },
  { to: "/quiz", icon: "🧠", en: "Town quiz", te: "ఊరి క్విజ్" },
  { to: "/photo-contest", icon: "📸", en: "Photo contest", te: "ఫోటో పోటీ" },
  { to: "/get-a-website", icon: "🌐", en: "Get a website", te: "వెబ్‌సైట్ కావాలా" },
  { to: "/alerts", icon: "🔔", en: "Alerts on your phone", te: "ఫోన్‌కు అలర్ట్‌లు" },
  { to: "/about", icon: "🏘️", en: "About the town", te: "ఊరి గురించి" },
];

export type SectionLink = { to: string; icon: string; name: string };

/** Every section with something in it, once each: what the home page leads to at the least. */
export function everySection(has: (path: string) => boolean, t: (key: Key) => string, pick: (en: string, te: string) => string): SectionLink[] {
  const out = new Map<string, SectionLink>();
  const add = (to: string, icon: string, name: string) => { if (to && has(to) && !out.has(to)) out.set(to, { to, icon, name }); };
  for (const q of QUICK) add(q.to, q.icon, t(q.key));
  for (const x of [...TOP, ...HELP, ...MORE]) add(x.to === "games" ? gamesPath(has) ?? "" : x.to, x.icon, pick(x.en, x.te));
  return [...out.values()];
}
