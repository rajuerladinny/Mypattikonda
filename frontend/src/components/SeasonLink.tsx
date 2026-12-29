import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useSections } from "../sections";
import { LAST_DAY as SANKRANTI_ENDS } from "../pages/sankranti/days";
import { shivaratriSeason } from "../pages/shivaratri/day";
import { ugadiSeason } from "../pages/ugadi/day";
import { todayIST } from "../util";
import { trackTap, type LinkName } from "./shareCount";

/* One small link to the family trips or the Sankranti page, for pages where people are already planning something.
   At most one of each on a page. The Sankranti one goes away by itself after the festival. */

const LOOK = "flex items-center gap-3 rounded-2xl p-3.5 leading-snug text-leaf-900 no-underline ring-1";
type T3 = [string, string, string];

function Card({ name, to, icon, look, title, more }: { name: LinkName; to: string; icon: string; look: string; title: string; more: string }) {
  return (
    <Link to={to} onClick={() => trackTap(name)} className={`season-link ${LOOK} ${look}`}>
      <span aria-hidden="true" className="text-2xl">{icon}</span>
      <span className="min-w-0 flex-1"><b className="block">{title}</b><span className="block text-sm">{more}</span></span>
      <b aria-hidden="true">→</b>
    </Link>
  );
}

const TRAVEL: { to: string; title: T3; more: T3 } = { to: "/trips", title: ["Travelling with family?", "కుటుంబంతో వెళ్తున్నారా?", "ಕುಟುಂಬದೊಂದಿಗೆ ಹೋಗುತ್ತೀರಾ?"],
  more: ["See ready trips, or plan your own", "సిద్ధమైన యాత్రలు చూడండి, లేదా మీ సొంతది ప్లాన్ చేయండి", "ಸಿದ್ಧ ಪ್ರವಾಸಗಳನ್ನು ನೋಡಿ, ಅಥವಾ ನಿಮ್ಮದೇ ಯೋಜಿಸಿ"] };

const TRIPS: Record<"holidays" | "buses" | "trains" | "temples", { to: string; title: T3; more: T3 }> = {
  holidays: { to: "/trips", title: ["Going out in the holidays?", "సెలవుల్లో ఎక్కడికైనా వెళ్తున్నారా?", "ರಜೆಯಲ್ಲಿ ಎಲ್ಲಿಗಾದರೂ ಹೋಗುತ್ತೀರಾ?"],
    more: ["Ready day plans for your family", "మీ కుటుంబం కోసం రోజువారీ ప్లాన్లు సిద్ధం", "ನಿಮ್ಮ ಕುಟುಂಬಕ್ಕೆ ದಿನದ ಯೋಜನೆಗಳು ಸಿದ್ಧ"] },
  buses: TRAVEL, trains: TRAVEL,
  temples: { to: "/trips/my", title: ["Visiting more than one temple?", "ఒకటి కంటే ఎక్కువ ఆలయాలు చూస్తారా?", "ಒಂದಕ್ಕಿಂತ ಹೆಚ್ಚು ದೇವಾಲಯ ನೋಡುತ್ತೀರಾ?"],
    more: ["Make your own trip with times for each stop", "ప్రతి చోటుకు సమయాలతో మీ సొంత యాత్ర చేయండి", "ಪ್ರತಿ ಸ್ಥಳಕ್ಕೆ ಸಮಯದೊಂದಿಗೆ ನಿಮ್ಮದೇ ಪ್ರವಾಸ ಮಾಡಿ"] },
};

export function TripsLink({ on }: { on: keyof typeof TRIPS }) {
  const { lang } = useLang();
  const i = lang === "te" ? 1 : lang === "kn" ? 2 : 0;
  const { town } = useOoru();
  // Far from the south the ready trips are the city's own.
  const x = town.second_lang === "hi" && on !== "temples" ? { to: "/visit", title: ["Going out?", "", ""], more: ["Places to visit, with a ready day plan", "", ""] } : TRIPS[on];
  return <Card name={`${on}-trips`} to={x.to} icon="🧳" look="bg-white ring-leaf-700/25 hover:bg-leaf-50" title={x.title[i]} more={x.more[i]} />;
}

/** The festival people are getting ready for now: Sankranti, Maha Shivaratri from February, Ugadi from mid-March. */
export function FestivalLink({ on }: { on: "holidays" | "events" }) {
  const { lang } = useLang();
  const { has } = useSections();
  const say = (en: string, te: string, kn: string) => (lang === "te" ? te : lang === "kn" ? kn : en);
  if (!has("/sankranti")) return null; // far from the states that keep these festivals
  if (ugadiSeason(todayIST())) return <Card name={`${on}-ugadi`} to="/ugadi" icon="🌿" look="bg-turmeric-50 ring-turmeric-400 hover:bg-turmeric-100"
    title={say("Ugadi, 7 April", "ఉగాది, ఏప్రిల్ 7", "ಯುಗಾದಿ, ಏಪ್ರಿಲ್ 7")}
    more={say("Greeting picture and the six tastes", "శుభాకాంక్షల చిత్రం, ఆరు రుచులు", "ಶುಭಾಶಯ ಚಿತ್ರ, ಆರು ರುಚಿಗಳು")} />;
  if (!shivaratriSeason(todayIST())) return <SankrantiLink on={on} />;
  return <Card name={`${on}-shivaratri`} to="/shivaratri" icon="🔱" look="bg-turmeric-50 ring-turmeric-400 hover:bg-turmeric-100"
    title={say("Maha Shivaratri, 6 March", "మహా శివరాత్రి, మార్చి 6", "ಮಹಾ ಶಿವರಾತ್ರಿ, ಮಾರ್ಚ್ 6")}
    more={say("Greeting picture and Shiva temples", "శుభాకాంక్షల చిత్రం, శివాలయాలు", "ಶುಭಾಶಯ ಚಿತ್ರ, ಶಿವ ದೇವಾಲಯಗಳು")} />;
}

function SankrantiLink({ on }: { on: "holidays" | "events" }) {
  const { lang } = useLang();
  const { town } = useOoru();
  if (todayIST() > SANKRANTI_ENDS) return null;
  const say = (en: string, te: string, kn: string) => (lang === "te" ? te : lang === "kn" ? kn : en);
  return <Card name={`${on}-sankranti`} to="/sankranti" icon="🌸" look="bg-turmeric-50 ring-turmeric-400 hover:bg-turmeric-100"
    title={say("Sankranti, 14–16 January", "సంక్రాంతి, జనవరి 14–16", "ಸಂಕ್ರಾಂತಿ, ಜನವರಿ 14–16")}
    more={say(town.second_lang === "kn" ? "Greeting picture and rangoli contest" : "Greeting picture and muggulu contest",
      "శుభాకాంక్షల చిత్రం, ముగ్గుల పోటీ", "ಶುಭಾಶಯ ಚಿತ್ರ, ರಂಗೋಲಿ ಸ್ಪರ್ಧೆ")} />;
}
