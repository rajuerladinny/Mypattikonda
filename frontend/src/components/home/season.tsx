import { Link } from "react-router-dom";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { BHOGI, LAST_DAY as SANKRANTI_ENDS } from "../../pages/sankranti/days";
import { SHIVARATRI, shivaratriSeason } from "../../pages/shivaratri/day";
import { TRIP_LIST } from "../../pages/trip/list";
import { UGADI, ugadiSeason } from "../../pages/ugadi/day";
import { simSeason } from "../../pages/whatsappSim/day";
import { todayIST } from "../../util";
import { trackTap, type LinkName } from "../shareCount";

/* What the season is about. Everything here comes and goes by its own dates: nobody has to take a banner down. */

type Words = [en: string, te: string, kn: string];
type Season = { id: "sankranti" | "shivaratri" | "ugadi"; on: (today: string) => boolean; day: string; icon: string;
  name: Words; title: Words; sub: Words; rangoli?: string };
export const SEASONS: Season[] = [
  { id: "sankranti", on: (d) => d <= SANKRANTI_ENDS, day: BHOGI, icon: "🌸", name: ["Sankranti", "సంక్రాంతి", "ಸಂಕ್ರಾಂತಿ"],
    title: ["Sankranti, 14–16 January", "సంక్రాంతి, జనవరి 14–16", "ಸಂಕ್ರಾಂತಿ, ಜನವರಿ 14–16"],
    sub: ["Greeting picture and muggulu contest", "శుభాకాంక్షల చిత్రం, ముగ్గుల పోటీ", "ಶುಭಾಶಯ ಚಿತ್ರ, ರಂಗೋಲಿ ಸ್ಪರ್ಧೆ"],
    rangoli: "Greeting picture and rangoli contest" }, // English readers in a Kannada town see rangoli, not muggulu
  { id: "shivaratri", on: shivaratriSeason, day: SHIVARATRI, icon: "🔱", name: ["Maha Shivaratri", "మహా శివరాత్రి", "ಮಹಾ ಶಿವರಾತ್ರಿ"],
    title: ["Maha Shivaratri, 6 March", "మహా శివరాత్రి, మార్చి 6", "ಮಹಾ ಶಿವರಾತ್ರಿ, ಮಾರ್ಚ್ 6"],
    sub: ["Greeting picture and Shiva temples", "శుభాకాంక్షల చిత్రం, శివాలయాలు", "ಶುಭಾಶಯ ಚಿತ್ರ, ಶಿವ ದೇವಾಲಯಗಳು"] },
  { id: "ugadi", on: ugadiSeason, day: UGADI, icon: "🌿", name: ["Ugadi", "ఉగాది", "ಯುಗಾದಿ"],
    title: ["Ugadi, 7 April", "ఉగాది, ఏప్రిల్ 7", "ಯುಗಾದಿ, ಏಪ್ರಿಲ್ 7"],
    sub: ["Greeting picture and the six tastes", "శుభాకాంక్షల చిత్రం, ఆరు రుచులు", "ಶುಭಾಶಯ ಚಿತ್ರ, ಆರು ರುಚಿಗಳು"] },
];
export const SIM = {
  on: simSeason,
  title: ["WhatsApp SIM rule from 1 January", "జనవరి 1 నుంచి వాట్సాప్ సిమ్ నియమం", "ಜನವರಿ 1ರಿಂದ ವಾಟ್ಸಾಪ್ ಸಿಮ್ ನಿಯಮ"] as Words,
  sub: ["What should I do? See your case", "నేను ఏం చేయాలి? మీ పరిస్థితి చూడండి", "ನಾನು ಏನು ಮಾಡಬೇಕು? ನಿಮ್ಮ ಸ್ಥಿತಿ ನೋಡಿ"] as Words,
};
export const seasonTap = (id: Season["id"]) => () => trackTap(`home-${id}` as LinkName);

/** The seasons that are on now, with their words in the reader's language. */
export function useSeasons() {
  const { pick, lang } = useLang();
  const kn = useOoru().town.second_lang === "kn";
  const say = ([en, te, k]: Words) => (lang === "kn" ? k : pick(en, te));
  return { say, seasons: SEASONS.filter((s) => s.on(todayIST())).map((s) => ({ ...s, name: say(s.name), title: say(s.title),
    sub: say([kn && s.rangoli ? s.rangoli : s.sub[0], s.sub[1], s.sub[2]]) })) };
}

const card = "flex min-h-14 items-center gap-3 rounded-2xl px-3.5 py-2.5 leading-snug text-leaf-900 no-underline transition";

/** The family trips: of this town when it has some, else all of them. */
export function TripCard({ className = "bg-white hover:bg-leaf-50" }: { className?: string }) {
  const { town } = useOoru();
  const { say } = useSeasons();
  const trip = TRIP_LIST.find((x) => x.slug === town.slug);
  return (
    <Link to={trip ? `/journey/${trip.slug}` : "/trips"} onClick={() => trackTap("home-trips")} className={`trip-strip ${card} ${className}`}>
      <span aria-hidden="true" className="text-2xl">🧳</span>
      <span className="min-w-0 flex-1"><b className="block">{say(trip ? trip.title : ["Family trips", "కుటుంబ యాత్రలు", "ಕುಟುಂಬ ಪ್ರವಾಸಗಳು"])}</b>
        <span className="block text-sm">{say(["Ready day plans for your family", "మీ కుటుంబం కోసం రోజువారీ ప్లాన్లు సిద్ధం", "ನಿಮ್ಮ ಕುಟುಂಬಕ್ಕೆ ದಿನದ ಯೋಜನೆಗಳು ಸಿದ್ಧ"])}</span></span>
      <b aria-hidden="true">→</b>
    </Link>
  );
}

/** A city's first screen, under the search: what the season is about and the family trips. */
export function SeasonCards() {
  const { seasons } = useSeasons();
  return (
    <div className="mt-4 grid max-w-2xl gap-2.5 sm:mt-5 sm:grid-cols-2">
      {seasons.map((s) => (
        <Link key={s.id} to={`/${s.id}`} onClick={seasonTap(s.id)} className={`${s.id}-strip ${card} bg-turmeric-400 hover:bg-turmeric-200`}>
          <span aria-hidden="true" className="text-2xl">{s.icon}</span>
          <span className="min-w-0 flex-1"><b className="block">{s.title}</b><span className="block text-sm">{s.sub}</span></span>
          <b aria-hidden="true">→</b>
        </Link>))}
      <TripCard />
    </div>
  );
}

/** The WhatsApp SIM rule, until mid-January. */
export function SimLink() {
  const { say } = useSeasons();
  if (!SIM.on(todayIST())) return null;
  return (
    <div className="wrap mt-4">
      <Link to="/whatsapp-sim" onClick={() => trackTap("home-sim")} className="sim-strip flex items-center gap-3 rounded-2xl bg-leaf-50 p-4 leading-snug text-leaf-900 no-underline ring-1 ring-leaf-700/25 hover:bg-white">
        <span aria-hidden="true" className="text-2xl">📱</span>
        <span className="min-w-0 flex-1"><b className="block">{say(SIM.title)}</b><span className="block text-sm">{say(SIM.sub)}</span></span>
        <b aria-hidden="true">→</b>
      </Link>
    </div>
  );
}
