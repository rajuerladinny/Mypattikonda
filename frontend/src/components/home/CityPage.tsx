import { LIGHTS } from "../lightsTowns";
import { forApp } from "../../inApp";
import { usePhotos } from "../lowData";
import { withArea } from "../areaStore";
import { MyOoru } from "../MyOoru";
import { WeatherWarnings } from "../Weather";
import { HealthAlert } from "../HealthAlert";
import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { TownTicker } from "../TownTicker";
import { PriceCardButton } from "../PriceCardImage";
import { SearchBox } from "../SearchBox";
import { HeroSlides } from "../HeroSlides";
import { useLang, type Key } from "../../i18n";
import { TownGlance, useGlance } from "../TownGlance";
import { gamesPath, useSections } from "../../sections";
import { StudioTeaser } from "../studio";
import { ContestTeaser } from "../contest";
import { ForYou } from "../forYou";
import { ChannelNudge } from "../Footer";
import { HelpCheckCard } from "../../pages/HelpCheckCard";
import { districtLine, useOoru } from "../../ooru";
import { areaName, useAreas, useMyArea } from "../AreaBar";
import { byUse, usePopular } from "../popular";
import { PropertyStrip } from "../PropertyStrip";
import { SocialIcons } from "../SocialIcons";
import { FestivalCountdown, ScamAlert } from "../HomeCards";
import { TopNews } from "../TopNews";
import { newsName } from "../newsName";
import { DayStrip } from "./day";
import { AROUND, OnApproach, SectionHead, TownTitle, useHeroSlides } from "./parts";
import { SeasonCards, SimLink } from "./season";
import { HELP, QUICK, TOP } from "./sections";

/* The home page of a big city (Bengaluru, Hyderabad, Vijayawada, Visakhapatnam and Gurugram): search first, then what's
   happening now, then the way to everything else. Every other town has TownHome.tsx. */

const Bengaluru = lazy(() => import("../Bengaluru").then(m => ({ default: m.Bengaluru })));
// Every other city and town with a list of all its places: choose your area, then what is nearby.
const AreaLinks = lazy(() => import("../AreaLinks").then((m) => ({ default: m.AreaLinks })));
const NearYou = lazy(() => withArea(() => import("../NearYou"))().then(m => ({ default: m.NearYou })));
const CityHome = lazy(() => withArea(() => import("../CityHome"))().then(m => ({ default: m.CityHome })));

const LiveFeed = lazy(() => import("../LiveFeed").then((m) => ({ default: m.LiveFeed })));
// Only in a town that has one running.
const QuizTeaser = lazy(() => import("../quizTeaser").then((m) => ({ default: m.QuizTeaser })));
const InstaTeaser = lazy(() => import("../InstaTeaser").then((m) => ({ default: m.InstaTeaser })));
const CityLights = lazy(() => withArea(() => import("../CityLights"))());
const CHIP = "inline-flex min-h-10 items-center rounded-full border border-clay bg-cream px-4 text-sm font-semibold text-ink no-underline transition hover:border-leaf-200 hover:bg-leaf-50 hover:text-leaf-700";
const TINTS = ["bg-tomato-50", "bg-turmeric-50", "bg-leaf-50", "bg-sand"];

export function CityPage() {
  const { t, pick, lang } = useLang();
  const { town } = useOoru();
  const glance = useGlance();
  const [more, setMore] = useState(false);
  const { has } = useSections();
  // This town's busiest sections first and its quiet ones last (behind "All sections"), from visits.
  const popular = usePopular().data;
  const available = byUse(QUICK.filter((q) => has(q.to)), popular);
  const tiles = more ? available : available.slice(0, 8);

  return (
    <>
      {LIGHTS.has(town.slug) && town.city_list ? <LightsHero /> : <HomeHero />}
      <div className="wrap -mt-6 relative z-10"><TownTicker /><PriceCardButton compact /></div>
      <MyOoru />
      <SimLink />
      {has("/pilgrimage") && <div className="wrap mt-4">
        <Link to="/pilgrimage" className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 font-bold text-amber-950 no-underline ring-1 ring-amber-200 hover:bg-amber-50">
          <span>{lang === "te" ? "పుణ్యక్షేత్రాలు, ఉత్సవ సమాచారం" : lang === "kn" ? "ತೀರ್ಥಕ್ಷೇತ್ರಗಳು ಮತ್ತು ಉತ್ಸವ ಮಾಹಿತಿ" : "Pilgrimage & Festival Updates"}</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>}
      {town.slug === "bengaluru" && <Suspense fallback={<div className="wrap skeleton mt-6 min-h-96" aria-busy="true" />}><Bengaluru /></Suspense>}
      <div id={AROUND} className="scroll-mt-20">
        {town.city_list && town.slug !== "bengaluru" && !LIGHTS.has(town.slug) && <Suspense fallback={<div className="wrap skeleton mt-6 min-h-64" aria-busy="true" />}><CityHome /></Suspense>}
        {town.city_list && LIGHTS.has(town.slug) && <OnApproach><Suspense fallback={<div className="wrap skeleton mt-6 min-h-96" aria-busy="true" />}><CityHome /></Suspense></OnApproach>}
      </div>
      <WeatherWarnings compact className="wrap mt-4" />
      <HealthAlert className="wrap mt-4" />
      <TopNews className="wrap mt-4" />
      <TopGrid onAll={() => { setMore(true); document.getElementById("explore-h")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />

      {/* Wide screens: the feed and the everyday cards on the left, the help cards on the right.
          Phones keep the order: feed, help cards, everyday cards. */}
      <div className="wrap mt-6 grid gap-6 min-[900px]:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="contents min-[900px]:flex min-[900px]:min-w-0 min-[900px]:flex-col min-[900px]:gap-6">
          <Suspense fallback={<div className="skeleton min-h-96" data-tour="live" aria-busy="true" />}><LiveFeed /></Suspense>
          {/* Under the feed: two equal tiles, then full-width strips, so nothing is stretched or left half empty. */}
          <div className="order-3 grid gap-4 min-[900px]:order-none sm:grid-cols-2 sm:[&>.studio-teaser]:col-span-2">
            <Link to="/today" className="group relative flex h-full items-center gap-4 overflow-hidden rounded-3xl bg-gradient-to-br from-turmeric-100 via-turmeric-50 to-tomato-50 p-5 text-ink no-underline shadow-card ring-1 ring-turmeric-200 transition hover:-translate-y-0.5 hover:shadow-lift">
              <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white text-3xl shadow-sm">☀️</span>
              <span className="flex flex-col gap-1">
                <strong className="font-display text-lg leading-tight">{pick("Good morning, {town}", "శుభోదయం {townTe}")}</strong>
                <span className="text-sm text-ink-2">{pick("Today's prices, weather, notices and buses in one picture to forward", "నేటి ధరలు, వాతావరణం, ప్రకటనలు, బస్సులు ఒకే చిత్రంలో")}</span>
              </span>
              <span aria-hidden="true" className="ml-auto text-2xl text-tomato-600 transition group-hover:translate-x-1">›</span>
            </Link>
            <DayStrip />
            <StudioTeaser />
            <div className="rounded-3xl border border-clay bg-white p-5 shadow-card sm:col-span-2">
              <h2 className="mb-2 text-lg">{t("town.title")}</h2>
              {glance?.intro_en ? <div className="mb-4"><TownGlance data={glance} /></div> : (
                <p className="mb-3 text-sm text-ink-2">{pick("History, stories and photos of {town}, collected and checked by local editors.", "{townTe} చరిత్ర, కథలు, ఫోటోలు — స్థానిక ఎడిటర్లు సేకరించి పరిశీలించినవి.")}</p>)}
              <div className="flex flex-wrap gap-2">
                <Link className={CHIP} to="/about">{t("town.history")}</Link>
                <Link className={CHIP} to="/stories">{t("stories.title")}</Link>
              </div>
            </div>
          </div>
          <PropertyStrip inColumn />
        </div>
        <aside className="order-2 flex flex-col gap-4 min-[900px]:order-none" aria-label={pick("Quick help", "త్వరిత సహాయం")}>
          <FestivalCountdown />
          <ForYou />
          <ChannelNudge />
          <ScamAlert />
          <HelpCheckCard />
          {has("/play") && (
            <Link to="/play" className="pd-teaser">
              <span aria-hidden="true" className="pd-teaser-icon">🧩</span>
              <span><strong>{lang === "kn" ? "ಇಂದಿನ ಪದ ಬಂದಿದೆ" : pick("Today's word just dropped", "నేటి పదం వచ్చేసింది")}</strong>
                <span className="pd-teaser-sub">{lang === "kn" ? "ಪದ · ಸರಣಿ ಉಳಿಸಿ 🔥" : pick("Padham · keep your streak 🔥", "పదం · మీ వరుస కొనసాగించండి 🔥")}</span></span>
              <span aria-hidden="true">→</span>
            </Link>)}
          <Suspense fallback={null}>{has("/quiz") && <QuizTeaser />}</Suspense>
          {has("/photo-contest") && <ContestTeaser />}
          <Suspense fallback={null}>{has("/instagram") && <InstaTeaser />}</Suspense>
          <div className="rounded-3xl border border-clay bg-white p-5 shadow-card">
            <h2 className="mb-3 text-lg">{pick("Quick help", "త్వరిత సహాయం")}</h2>
            <ul className="m-0 grid list-none gap-1 p-0">
              {HELP.filter((h) => has(h.to)).map((h) => (
                <li key={h.to}>
                  <Link to={h.to} className={`group flex min-h-12 items-center gap-3 rounded-2xl px-2 font-semibold no-underline transition ${h.urgent ? "bg-tomato-50 text-tomato-700 hover:bg-tomato-100" : "text-ink hover:bg-sand"}`}>
                    <span aria-hidden="true" className={`grid size-9 place-items-center rounded-xl text-lg ${h.urgent ? "bg-white" : "bg-sand group-hover:bg-white"}`}>{h.icon}</span>
                    {pick(h.en, h.te)}
                    <span aria-hidden="true" className="ml-auto text-xl text-ink-2 transition group-hover:translate-x-0.5">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="relative flex flex-wrap content-center items-center gap-4 overflow-hidden rounded-3xl bg-gradient-to-br from-leaf-700 to-leaf-900 p-5 text-white shadow-card min-[900px]:flex-1">
            <span aria-hidden="true" className="pointer-events-none absolute -bottom-12 -right-10 size-32 rounded-full bg-turmeric-400/20" />
            <span aria-hidden="true" className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-white/15 text-2xl">🔔</span>
            <span className="relative flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
              <strong className="font-display text-lg leading-tight text-white">{pick("Never miss an update", "ఏ అప్‌డేట్‌నూ మిస్ అవ్వకండి")}</strong>
              <span className="text-sm text-white/85">{pick("Power cuts, prices, exam results and festivals, straight to your phone. Free, no sign-up.",
                "కరెంట్ కోతలు, ధరలు, పరీక్ష ఫలితాలు, పండుగలు — నేరుగా మీ ఫోన్‌కు. ఉచితం, సైన్-అప్ అవసరం లేదు.")}</span>
            </span>
            <Link className="relative inline-flex min-h-11 shrink-0 items-center rounded-full bg-turmeric-400 px-5 font-bold text-ink no-underline shadow-sm transition hover:bg-turmeric-200" to="/alerts">{t("alerts.short")} →</Link>
          </div>
        </aside>
      </div>

      <PropertyStrip />


      <section className="wrap pt-14" aria-labelledby="explore-h">
        <SectionHead id="explore-h" eyebrow={pick("Everything in one place", "అన్నీ ఒకే చోట")} title={t("home.explore")} />
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-4">
          {tiles.map((q, i) => (
            <li key={q.to}>
              <Link to={q.to} className="group flex h-full min-h-24 flex-col items-start gap-2.5 rounded-2xl border border-clay bg-white p-4 font-semibold leading-snug [overflow-wrap:break-word] sm:flex-row sm:items-center sm:gap-3 text-ink no-underline shadow-card transition hover:-translate-y-0.5 hover:border-leaf-200 hover:shadow-lift">
                <span aria-hidden="true" className={`grid size-12 shrink-0 place-items-center rounded-2xl text-2xl transition group-hover:scale-110 ${TINTS[i % TINTS.length]}`}>{q.icon}</span>
                <span>{q.to === "/news/cinema" ? newsName("cinema", t(q.key), town.second_lang, lang) : t(q.key)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {!more && available.length > 8 && (
          <button type="button" className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-full border border-clay bg-white px-5 font-semibold text-leaf-700 shadow-sm transition hover:bg-leaf-50" onClick={() => setMore(true)}>
            {pick(`All sections (${available.length})`, `అన్ని విభాగాలు (${available.length})`)} ↓</button>
        )}
      </section>

      {town.city_list && <Suspense fallback={null}><AreaLinks /></Suspense>}

    </>
  );
}

function TopGrid({ onAll }: { onAll: () => void }) {
  const { pick } = useLang();
  const { has } = useSections();
  const city = useOoru().town.slug === "bengaluru";
  const tile = "flex h-full min-h-[5.5rem] w-full flex-col items-center justify-start gap-1.5 rounded-2xl px-0.5 py-2 pt-3 text-center text-[0.78rem] font-semibold leading-tight no-underline transition hover:-translate-y-0.5 [overflow-wrap:normal]";
  return (
    <nav className="wrap mt-6" data-tour="grid" aria-label={pick("Main sections", "ముఖ్య విభాగాలు")}>
      <ul className="m-0 grid list-none grid-cols-4 gap-1 rounded-3xl border border-clay bg-white p-2 shadow-card sm:grid-cols-6 sm:gap-3 sm:p-4">
        {TOP.filter(x => !city || x.to !== "/tirumala").map((x) => (x.to === "games" ? { ...x, to: gamesPath(has) ?? "" } : x)).filter((x) => x.to && has(x.to)).map((x) => (
          <li key={x.to} data-tour={x.shop ? "shop" : undefined}>
            <Link to={x.to} className={`${tile} ${x.urgent ? "bg-tomato-50 text-tomato-700 hover:bg-tomato-100" : x.shop ? "bg-turmeric-50 text-ink ring-1 ring-turmeric-200 hover:bg-turmeric-100" : "text-ink hover:bg-sand"}`}>
              <span aria-hidden="true" className={`grid size-11 place-items-center rounded-2xl text-2xl ${x.urgent || x.shop ? "bg-white" : "bg-sand"}`}>{x.icon}</span>
              {city && x.to === "/local-news" ? "Local news" : pick(x.en, x.te)}
            </Link>
          </li>
        ))}
        <li>
          <button type="button" onClick={onAll} className={`${tile} cursor-pointer border-0 bg-transparent text-leaf-700 hover:bg-leaf-50`}>
            <span aria-hidden="true" className="grid size-11 place-items-center rounded-2xl bg-leaf-50 text-2xl">⊞</span>
            {pick("All sections", "అన్నీ")}
          </button>
        </li>
      </ul>
    </nav>
  );
}

const HERO_LINKS = forApp<{ to: string; key: Key; icon: string; urgent?: boolean }>([
  { to: "/emergency", key: "nav.emergency", icon: "🆘", urgent: true },
  { to: "/market-prices", key: "cat.prices", icon: "🍅" },
  { to: "/buses", key: "cat.buses", icon: "🚌" },
  { to: "/doctors", key: "doc.short", icon: "🩺" },
]);

/** First thing on the page: the city's name, what it is, and search, with its photo slider (credited). A city with no
 *  photo yet shows none, never another town's. */
function HomeHero() {
  const gallery = useHeroSlides();
  const { t, lang } = useLang();
  const { town } = useOoru();
  const { has } = useSections();
  const [areaSlug] = useMyArea();
  const areas = useAreas();
  const myArea = areas.find((a) => a.slug === areaSlug); // a city's chosen area, e.g. Whitefield
  // The photo slider: on the right on laptops and desktops, under the search on phones and tablets.
  const side = usePhotos() && gallery.length > 0;
  return (
    <section className="relative isolate overflow-hidden bg-leaf-900 text-white" aria-labelledby="hero-h">
      <div aria-hidden="true" className="absolute -left-24 -top-24 -z-10 size-80 rounded-full bg-turmeric-400/15 blur-3xl" />
      <div className={`wrap relative pb-8 pt-7 sm:pb-12 sm:pt-10 md:pb-20 md:pt-16${side ? " pb-12 sm:pb-14 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:items-center lg:gap-10 lg:pb-14 lg:pt-12" : ""}`}>
        <div className="min-w-0">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold ring-1 ring-white/20 backdrop-blur">
          <span aria-hidden="true">📍</span>{myArea ? `${areaName(myArea, lang)} · ` : ""}{districtLine(town, lang)}</p>
        <TownTitle />
        {town.city_list && <Suspense fallback={<div className="mb-3 min-h-11" aria-hidden="true" />}><NearYou /></Suspense>}
        <p className="mb-3 font-display max-[420px]:hidden text-[clamp(1.05rem,1vw+0.85rem,1.35rem)] font-semibold text-turmeric-200">{t("site.tagline")}</p>
        <p className="mb-6 hidden max-w-[46ch] text-[clamp(1.0625rem,1vw+0.8rem,1.25rem)] text-white/85 sm:block">{t("town.leadGeneric")}</p>
        <div className="max-w-2xl" data-tour="search"><SearchBox variant="hero" /></div>
        <ul className="m-0 mt-5 hidden list-none flex-wrap gap-2.5 p-0 sm:flex" aria-label={t("home.browse")}>
          {HERO_LINKS.filter((l) => has(l.to)).map((l) => (
            <li key={l.to}>
              <Link to={l.to} className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold no-underline shadow-sm transition hover:-translate-y-0.5 ${
                l.urgent ? "bg-white text-tomato-600 hover:bg-tomato-50" : "bg-white/10 text-white ring-1 ring-white/25 backdrop-blur hover:bg-white/20"}`}>
                <span aria-hidden="true">{l.icon}</span> {t(l.key)}</Link>
            </li>
          ))}
        </ul>
        <SeasonCards />
        <SocialIcons variant="hero" />
        </div>
        {side && <div className="town-gallery hero-side mt-6 shadow-lift ring-1 ring-white/15 lg:mt-0"><HeroSlides slides={gallery} /></div>}
      </div>
    </section>
  );
}

/** A city of lights: the name, the place this phone is at and the search, then the city itself. */
function LightsHero() {
  const { lang } = useLang();
  const { town } = useOoru();
  return (
    <section className="bg-[#04201a] text-white" aria-labelledby="hero-h">
      <div className="wrap pb-5 pt-6 sm:pt-9">
        <TownTitle />
        <Suspense fallback={<div className="mb-3 min-h-11" aria-hidden="true" />}><NearYou /></Suspense>
        <p className="mb-4 text-white/80">{districtLine(town, lang)}</p>
        <div className="max-w-2xl" data-tour="search"><SearchBox variant="hero" /></div>
      </div>
      <Suspense fallback={<div className="min-h-[56svh]" aria-busy="true" />}><CityLights /></Suspense>
    </section>
  );
}
