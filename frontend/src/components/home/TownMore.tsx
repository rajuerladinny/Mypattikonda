import { VillagesNear } from "../villages";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { gamesPath, useSections } from "../../sections";
import { AreaLinks } from "../AreaLinks";
import { withArea } from "../areaStore";
import { ContestTeaser } from "../contest";
import { ChannelNudge } from "../Footer";
import { ForYou } from "../forYou";
import { MyOoru } from "../MyOoru";
import { newsName } from "../newsName";
import { Picture } from "../Picture";
import { byUse, usePopular } from "../popular";
import { PropertyStrip } from "../PropertyStrip";
import { TopNews } from "../TopNews";
import { TownGlance, useGlance, type Glance } from "../TownGlance";
import { HelpCheckCard } from "../../pages/HelpCheckCard";
import { AROUND, MantralayamStrip, OnApproach, useGallery } from "./parts";
import { TripCard } from "./season";
import { everySection } from "./sections";

/* The rest of a town's home page (TownHome.tsx): what is close, places to go, the town in a few facts, the news in short,
   things for the family, and the way to every section. */

const NearCard = lazy(() => withArea(() => import("./NearCard"))().then((m) => ({ default: m.NearCard })));
const InstaTeaser = lazy(() => import("../InstaTeaser").then((m) => ({ default: m.InstaTeaser }))); // only where there is one
const wait = <div className="wrap skeleton mt-6 min-h-96" aria-busy="true" />;

export default function TownMore({ mine, sections }: { mine: boolean; sections: { open: boolean; onOpen: () => void } }) {
  const { town } = useOoru();
  const { has } = useSections();
  const glance = useGlance();
  return (
    <>
      <div id={AROUND} className="scroll-mt-20">{town.city_list && <OnApproach ahead="60px"><Suspense fallback={wait}><NearCard /></Suspense></OnApproach>}</div>
      <Places roads={glance?.roads ?? []} />
      <VillagesNear />
      <About glance={glance} />
      <News />
      <Family />
      <div className="wrap town-extras">
        {has("/photo-contest") && <ContestTeaser />}
        {has("/instagram") && <Suspense fallback={null}><InstaTeaser /></Suspense>}
        <ForYou />
        <HelpCheckCard />
        <ChannelNudge />
      </div>
      {mine && <MyOoru />}
      <PropertyStrip invite={false} />
      <AllSections {...sections} />
      {town.city_list && <AreaLinks />}
    </>
  );
}

/** "Mantralayam: 70 km by road" when the road distance to that town is known, "Gooty 37 km" for a place in one of them. */
export function roadTo(title: string, roads: Glance["roads"]): { km: number; road: Glance["roads"][number]; same: boolean } | null {
  const road = roads.find((r) => title === r.name_en || title.startsWith(r.name_en + " "));
  return road ? { km: road.km, road, same: title === road.name_en } : null;
}

/** Draws a photo once its card comes on the screen: the browser's own "lazy" fetches a whole row far too early. */
function InView({ children }: { children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (seen || !box.current) return;
    const watch = new IntersectionObserver((e) => { if (e.at(-1)!.isIntersecting) setSeen(true); }, { rootMargin: "250px" });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [seen]);
  return seen ? children : <span ref={box} className="absolute inset-0" />;
}

function Places({ roads }: { roads: Glance["roads"] }) {
  const { t, pick } = useLang();
  const { has } = useSections();
  // The places first; the banner already shows the first picture of a town whose photos aren't of places to go.
  const all = useGallery();
  const photos = [...all.filter((x) => x.place_path.startsWith("/visit/")), ...all.filter((x) => !x.place_path.startsWith("/visit/") && x.photo.kind !== "illustration")];
  const far = (title: string) => {
    const r = roadTo(title, roads);
    return r && `${r.same ? "" : `${pick(r.road.name_en, r.road.name_te)} `}${r.km} ${pick("km by road", "కి.మీ. రోడ్డు దూరం")}`;
  };
  return (
    <section className="town-part" aria-labelledby="go-h">
      <div className="wrap town-head"><h2 id="go-h">{pick("Places to go", "చూడదగ్గ చోట్లు")}</h2>
        {has("/visit") && <Link to="/visit">{pick("See all", "అన్నీ చూడండి")} →</Link>}</div>
      {photos.length > 0 && <ul className="go-row">
        {photos.map((x) => (
          <li key={x.place_path + x.photo.id}><Link to={x.place_path}>
            <InView><Picture photo={x.photo} alt="" sizes="180px" /></InView>
            <span className="go-words"><b>{pick(x.title_en, x.title_te)}</b>{far(x.title_en) && <span>{far(x.title_en)}</span>}<small>{t("place.photo")}: {x.photo.credit}</small></span>
          </Link></li>))}
      </ul>}
      <div className="wrap mt-3"><TripCard className="bg-white ring-1 ring-clay hover:bg-leaf-50" /></div>
      {has("/mantralayam-route") && <MantralayamStrip />}
    </section>
  );
}

function About({ glance }: { glance: Glance | undefined }) {
  const { t, pick } = useLang();
  const chip = "inline-flex min-h-11 items-center rounded-full bg-white/15 px-4 text-sm font-semibold text-white no-underline hover:bg-white/25";
  return (
    <section className="wrap town-part" aria-labelledby="glance-h">
      <div className="glance-box">
        <h2 id="glance-h">{pick("{town} at a glance", "{townTe} గురించి")}</h2>
        {glance?.intro_en ? <TownGlance data={glance} night /> : <p className="text-white/85">{pick("History, stories and photos of {town}, collected and checked by local editors.", "{townTe} చరిత్ర, కథలు, ఫోటోలు — స్థానిక ఎడిటర్లు సేకరించి పరిశీలించినవి.")}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link className={chip} to="/about">{t("town.history")} →</Link>
          <Link className={chip} to="/stories">{t("stories.title")} →</Link>
        </div>
      </div>
    </section>
  );
}

function News() {
  const { lang, pick } = useLang();
  const { has } = useSections();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  return (
    <div className="wrap town-part" data-tour="live">
      <Link to="/report" className="tell-town">
        <span aria-hidden="true">📣</span>
        <span><b>{say("Power cut? Road blocked?", "కరెంట్ పోయిందా? రోడ్డు మూసారా?", "ಕರೆಂಟ್ ಹೋಗಿದೆಯೇ? ರಸ್ತೆ ಮುಚ್ಚಿದೆಯೇ?")}</b>
          <small>{say("Tell the town. An editor checks it first.", "ఊరికి చెప్పండి. ముందు ఎడిటర్ చూస్తారు.", "ಊರಿಗೆ ತಿಳಿಸಿ. ಮೊದಲು ಎಡಿಟರ್ ನೋಡುತ್ತಾರೆ.")}</small></span>
        <span aria-hidden="true">→</span>
      </Link>
      <TopNews townFirst />
      {has("/local-news") && <p className="mt-2"><Link to="/local-news">📰 {say("News from our own town", "మన ఊరి వార్తలు", "ನಮ್ಮ ಊರಿನ ಸುದ್ದಿ")} →</Link></p>}
    </div>
  );
}

function Family() {
  const { lang, pick } = useLang();
  const { has } = useSections();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const game = gamesPath(has);
  const tiles = [
    game === "/play" ? { to: game, icon: "🧩", look: "plum", words: say("Today's word game", "నేటి పద ఆట", "ಇಂದಿನ ಪದ ಆಟ") }
      : game ? { to: game, icon: "🎮", look: "plum", words: say("Games", "ఆటలు", "ಆಟಗಳು") }
        : { to: "/90s", icon: "📼", look: "plum", words: say("Remember the 90s?", "90లు గుర్తున్నాయా?", "90ರ ದಶಕ ನೆನಪಿದೆಯೇ?") },
    { to: "/today", icon: "☀️", look: "rust", words: say("Good morning picture", "శుభోదయం చిత్రం", "ಶುಭೋದಯ ಚಿತ್ರ") },
    { to: "/list-your-shop", icon: "🏪", look: "leaf", words: say("Add your shop, free", "మీ షాపు చేర్చండి, ఉచితం", "ನಿಮ್ಮ ಅಂಗಡಿ ಸೇರಿಸಿ, ಉಚಿತ") },
    { to: "/alerts", icon: "🔔", look: "blue", words: say("Alerts on your phone", "ఫోన్‌కు అలర్ట్‌లు", "ಫೋನ್‌ಗೆ ಎಚ್ಚರಿಕೆಗಳು") },
    { to: "/property/post", icon: "🏡", look: "gold", words: say("Sell or rent out a house or plot, free", "ఇల్లు, స్థలం అమ్మండి, అద్దెకివ్వండి, ఉచితం", "ಮನೆ, ನಿವೇಶನ ಮಾರಿ ಅಥವಾ ಬಾಡಿಗೆಗೆ ಕೊಡಿ, ಉಚಿತ") },
  ];
  return (
    <section className="wrap town-part" aria-labelledby="family-h">
      <h2 id="family-h">{say("For you and your family", "మీకు, మీ కుటుంబానికి", "ನಿಮಗೆ, ನಿಮ್ಮ ಕುಟುಂಬಕ್ಕೆ")}</h2>
      <ul className="family-grid">{tiles.map((x) => (
        <li key={x.to} data-tour={x.to === "/list-your-shop" ? "shop" : undefined}><Link to={x.to} className={x.look}><span aria-hidden="true">{x.icon}</span>{x.words}</Link></li>))}</ul>
    </section>
  );
}

const FEW = 12;

/** Every section with something in it, this town's busiest first: a dozen, then all of them after a tap here or on the
 *  button under "What do you need?". The rest are in the page all along, for search engines and for finding in the page. */
function AllSections({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  const { t, pick, lang } = useLang();
  const { town } = useOoru();
  const { has } = useSections();
  const all = byUse(everySection(has, t, pick), usePopular().data);
  return (
    <section className="wrap town-part" aria-labelledby="explore-h">
      <h2 id="explore-h" className="scroll-mt-20">{pick("All sections", "అన్ని విభాగాలు")}</h2>
      <ul className="all-sections">{all.map((x, i) => (
        <li key={x.to} hidden={!open && i >= FEW}><Link to={x.to}><span aria-hidden="true">{x.icon}</span>{x.to === "/news/cinema" ? newsName("cinema", x.name, town.second_lang, lang) : x.name}</Link></li>))}</ul>
      {!open && all.length > FEW && <button type="button" className="need-all" onClick={onOpen}>{pick(`All sections (${all.length})`, `అన్ని విభాగాలు (${all.length})`)} ↓</button>}
    </section>
  );
}
