import { LIGHTS } from "../components/lightsTowns";
import { trackTap } from "../components/shareCount";
import { appCut, appWords, forApp } from "../inApp";
import { usePhotos } from "../components/lowData";
import { withArea } from "../components/areaStore";
import { MyOoru } from "../components/MyOoru";
import { dayTitle, inDays, nm, SPECIAL_ICON, usePanchang, useSpecialDays } from "../components/Panchang";
import { WeatherWarnings } from "../components/Weather";
import { HealthAlert } from "../components/HealthAlert";
import { dTitle, left, urgency, type Deadline } from "../components/Deadline";
import { useIsFetching, useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, request } from "../api";
import type { Slide } from "../api";
import { AdSlot } from "../components/AdSlot";
import { LiveFeed } from "../components/LiveFeed";
import { WelcomeTour } from "../components/WelcomeTour";
import { TownTicker } from "../components/TownTicker";
import { PriceCardButton } from "../components/PriceCardImage";
import { SearchBox } from "../components/SearchBox";
import { HeroSlides, type HeroSlide } from "../components/HeroSlides";
import { formatTime, useLang, type Key } from "../i18n";
import { TownGlance, useGlance } from "../components/TownGlance";
import { todayIST, useTitle } from "../util";
import { gamesPath, useSections } from "../sections";
import { StudioTeaser } from "../components/studio";
import { ContestTeaser } from "../components/contest";
import { QuizTeaser } from "../components/quizTeaser";
import { InstaTeaser } from "../components/InstaTeaser";
import { ForYou } from "../components/forYou";
import { ChannelNudge } from "../components/Footer";
import { HelpCheckCard } from "./HelpCheckCard";
import { FirstTown } from "../components/FirstTown";
import { askForTown, DEFAULT_OORU, districtLine, useOoru } from "../ooru";
import { areaName, useAreas, useMyArea } from "../components/AreaBar";
import { byUse, usePopular } from "../components/popular";
import { TownPicker } from "../components/TownPicker";
import { NearDoor } from "../components/NearDoor";
import { PropertyStrip } from "../components/PropertyStrip";
import { FeedbackForm } from "./Feedback";
import { SocialIcons } from "../components/SocialIcons";
import { FestivalCountdown, ScamAlert } from "../components/HomeCards";
import { TopNews } from "../components/TopNews";
import { newsName } from "../components/newsName";
import { TRIP_LIST } from "./trip/list";
import { shivaratriSeason } from "./shivaratri/day";
import { ugadiSeason } from "./ugadi/day";
import { simSeason } from "./whatsappSim/day";
import { LAST_DAY as SANKRANTI_ENDS } from "./sankranti/days";

const QUICK: { to: string; key: Key; icon: string }[] = [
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

/** Home: search first, then what's happening now, then the way to everything else. Detail lives on
 *  the section pages; weather sits in the header on every page. */
/** "🕉️ Rahu kalam today 10:45 am – 12:10 pm" and, within two weeks, the next holiday. */
function DayStrip() {
  const { lang, t, pick } = useLang();
  const { data: sections, has } = useSections();
  const tm = useQuery({ queryKey: ["timings", 1], queryFn: () => request<{ days: { rahu: { start: string; end: string }; sunrise: string; sunset: string }[] }>("/timings", { params: { days: 1 } }), staleTime: 3_600_000 });
  const hol = useQuery({ queryKey: ["holidays", "next"], queryFn: () => request<{ next: { name_en: string; name_te: string | null } | null; next_in_days: number | null }>("/holidays"), staleTime: 3_600_000 });
  const pq = usePanchang(1);
  const dl = useQuery({ queryKey: ["deadlines", "soon"], queryFn: () => request<Deadline[]>("/deadlines/soon"), staleTime: 3_600_000 });
  const ld = dl.data?.find((x) => x.days_left <= 7);
  const pd = pq.data?.enabled ? pq.data.days[0] : undefined;
  const sq = useSpecialDays(3);
  const sd = sq.data?.enabled ? sq.data.days.find((x) => x.in_days <= 1) : undefined;
  const d = tm.data?.days[0];
  const nx = hol.data?.next && hol.data.next_in_days != null && hol.data.next_in_days <= 14 ? hol.data : null;
  if (!d) return null;
  const T = (en: string, te: string, kn: string) => (lang === "en" ? en : lang === "te" ? te : kn);
  const when = (n: number) => (n === 0 ? T("today", "ఈరోజు", "ಇಂದು") : n === 1 ? T("tomorrow", "రేపు", "ನಾಳೆ") : T(`in ${n} days`, `${n} రోజుల్లో`, `${n} ದಿನಗಳಲ್ಲಿ`));
  return (
    <div className="flex flex-col justify-center gap-2 rounded-3xl border border-clay bg-white p-4 shadow-card">
      <Link to="/timings" className="flex items-center gap-3 text-ink no-underline">
        <span aria-hidden="true" className="text-2xl">🕉️</span>
        <span><span className="small muted block">{t("nav.timings")}</span>
          <strong>{formatTime(d.rahu.start, lang)} – {formatTime(d.rahu.end, lang)}</strong>
          <span className="small muted"> · {T("Sunrise", "సూర్యోదయం", "ಸೂರ್ಯೋದಯ")} {formatTime(d.sunrise, lang)}</span>
          {pd && <span className="small block">📿 {dayTitle(pd, lang)} · {nm(pd.nakshatra.name, lang)}</span>}
          {sd && <span className="small block font-semibold">{SPECIAL_ICON[sd.kind]} {inDays(sd.in_days, lang)}: {nm(sd.name, lang)}</span>}</span>
        <span aria-hidden="true" className="ml-auto text-xl text-ink-2">›</span>
      </Link>
      {nx?.next && (
        <Link to="/holidays" className="flex items-center gap-3 border-t border-clay pt-2 text-ink no-underline">
          <span aria-hidden="true" className="text-2xl">🎉</span>
          <span><span className="small muted block">{T("Next holiday", "తదుపరి సెలవు", "ಮುಂದಿನ ರಜೆ")}</span>
            <strong>{lang === "en" ? nx.next.name_en : nx.next.name_te || nx.next.name_en}</strong> <span className="small muted">· {when(nx.next_in_days!)}</span></span>
          <span aria-hidden="true" className="ml-auto text-xl text-ink-2">›</span>
        </Link>)}
      {ld && (
        <Link to="/deadlines" className="flex items-center gap-3 border-t border-clay pt-2 text-ink no-underline">
          <span aria-hidden="true" className="text-2xl">⏳</span>
          <span><span className="small muted block">{T("Last date to apply", "దరఖాస్తు చివరి తేదీ", "ಅರ್ಜಿಯ ಕೊನೆಯ ದಿನಾಂಕ")}</span>
            <strong>{dTitle(ld, lang)}</strong> <span className={`ml-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${urgency(ld.days_left)}`}>{left(ld.days_left, lang)}</span>
            {dl.data!.length > 1 && <span className="small muted block">+{dl.data!.length - 1} {T("more", "ఇంకా", "ಇನ್ನೂ")}</span>}</span>
          <span aria-hidden="true" className="ml-auto text-xl text-ink-2">›</span>
        </Link>)}
      {sections && has("/this-week") && (
        <Link to="/this-week" className="flex items-center gap-3 border-t border-clay pt-2 text-ink no-underline">
          <span aria-hidden="true" className="text-2xl">📰</span>
          <span><strong>{pick("This week in {town}", "ఈ వారం {townTe}")}</strong>
            <span className="small muted block">{T("Last dates, weather and events, ready to forward", "చివరి తేదీలు, వాతావరణం, కార్యక్రమాలు, పంపడానికి సిద్ధం", "ಕೊನೆಯ ದಿನಾಂಕಗಳು, ಹವಾಮಾನ, ಕಾರ್ಯಕ್ರಮಗಳು, ಕಳುಹಿಸಲು ಸಿದ್ಧ")}</span></span>
          <span aria-hidden="true" className="ml-auto text-xl text-ink-2">›</span>
        </Link>)}
    </div>
  );
}

const Bengaluru = lazy(() => import("../components/Bengaluru").then(m => ({ default: m.Bengaluru })));
// Every other city and town with a list of all its places: choose your area, then what is nearby.
const AreaLinks = lazy(() => import("../components/AreaLinks").then((m) => ({ default: m.AreaLinks })));
const NearYou = lazy(() => withArea(() => import("../components/NearYou"))().then(m => ({ default: m.NearYou })));
const CityHome = lazy(() => withArea(() => import("../components/CityHome"))().then(m => ({ default: m.CityHome })));

const CityLights = lazy(() => withArea(() => import("../components/CityLights"))());
const AROUND = "around-you"; // where the "Near ..." button in the banner goes (NearYou)

/** Holds back a block below the first screen until the reader is about to reach it, so the first visit stays light. */
function OnApproach({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");
  const [inView, setInView] = useState(false);
  const loading = useIsFetching() > 0;
  useEffect(() => {
    if (near || !box.current) return;
    const watch = new IntersectionObserver((seen) => setInView(seen.at(-1)!.isIntersecting), { rootMargin: "300px" });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [near]);
  useEffect(() => {
    if (near || !inView) return;
    const show = () => setNear(true);
    if (scrollY > 0) { show(); return; }
    // The page is short while the parts above are still loading, so without a scroll it has to stay in view after they
    // have come, however slow the line is. An answer that never comes doesn't hold it back for good.
    const wait = setTimeout(show, loading ? 15_000 : 1000);
    addEventListener("scroll", show, { once: true, passive: true });
    return () => { clearTimeout(wait); removeEventListener("scroll", show); };
  }, [near, inView, loading]);
  return near ? children : <div ref={box} className="wrap skeleton mt-6 min-h-96" data-testid="town-list-soon" aria-hidden="true" />;
}

export function Home() {
  const { t, pick, lang } = useLang();
  const { town } = useOoru();
  useTitle("");
  const glance = useGlance();
  const slides = useQuery({ queryKey: ["slides"], queryFn: api.slides });
  const history = useQuery({ queryKey: ["history"], queryFn: api.history });
  const destinations = slides.data ?? [];
  const usedPhotos = new Set(destinations.map((slide) => slide.photo.id));
  const heritage = (history.data?.stories ?? []).flatMap((story) => {
    if (!story.photo || usedPhotos.has(story.photo.id)) return [];
    usedPhotos.add(story.photo.id);
    return [{ title_en: story.title_en, title_te: story.title_te, photo: story.photo,
      caption: null, place_path: `/stories#story-${story.id}` }];
  });
  const gallery = [...heritage, ...destinations];
  const [more, setMore] = useState(false);
  const { has } = useSections();
  // This town's busiest sections first and its quiet ones last (behind "All sections"), from visits.
  const popular = usePopular().data;
  const available = byUse(QUICK.filter((q) => has(q.to)), popular);
  const tiles = more ? available : available.slice(0, 8);
  const [firstTime] = useState(askForTown);

  return (
    <>
      {firstTime ? <FirstTown /> : <WelcomeTour />}
      {LIGHTS.has(town.slug) && town.city_list ? <LightsHero /> : <HomeHero gallery={gallery} />}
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
        {town.city_list && town.kind === "city" && town.slug !== "bengaluru" && !LIGHTS.has(town.slug) && <Suspense fallback={<div className="wrap skeleton mt-6 min-h-64" aria-busy="true" />}><CityHome /></Suspense>}
        {town.city_list && (town.kind !== "city" || LIGHTS.has(town.slug)) && <OnApproach><Suspense fallback={<div className="wrap skeleton mt-6 min-h-96" aria-busy="true" />}><CityHome /></Suspense></OnApproach>}
      </div>
      <WeatherWarnings compact className="wrap mt-4" />
      <HealthAlert className="wrap mt-4" />
      <TopNews className="wrap mt-4" />
      <TopGrid onAll={() => { setMore(true); document.getElementById("explore-h")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
      {has("/mantralayam-route") && <MantralayamStrip />}

      {/* Wide screens: the feed and the everyday cards on the left, the help cards on the right.
          Phones keep the order: feed, help cards, everyday cards. */}
      <div className="wrap mt-6 grid gap-6 min-[900px]:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="contents min-[900px]:flex min-[900px]:min-w-0 min-[900px]:flex-col min-[900px]:gap-6">
          <LiveFeed />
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
                <p className="mb-3 text-sm text-ink-2">{town.slug === DEFAULT_OORU ? t("town.intro")
                : pick("History, stories and photos of {town}, collected and checked by local editors.", "{townTe} చరిత్ర, కథలు, ఫోటోలు — స్థానిక ఎడిటర్లు సేకరించి పరిశీలించినవి.")}</p>)}
              <div className="flex flex-wrap gap-2">
                <Link className={chip} to="/about">{t("town.history")}</Link>
                <Link className={chip} to="/stories">{t("stories.title")}</Link>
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
          {has("/quiz") && <QuizTeaser />}
          {has("/photo-contest") && <ContestTeaser />}
          {has("/instagram") && <InstaTeaser />}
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

      <section className="wrap pt-10" aria-label="Feedback"><FeedbackForm compact /></section>

      <div className="wrap"><AdSlot placement="home" /></div>
    </>
  );
}

const chip = "inline-flex min-h-10 items-center rounded-full border border-clay bg-cream px-4 text-sm font-semibold text-ink no-underline transition hover:border-leaf-200 hover:bg-leaf-50 hover:text-leaf-700";
const TINTS = ["bg-tomato-50", "bg-turmeric-50", "bg-leaf-50", "bg-sand"];

/** A section title with a small coloured label above it. */
function SectionHead({ id, eyebrow, title }: { id: string; eyebrow: string; title: string }) {
  return (
    <div className="mb-5">
      <p className="mb-1 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-tomato-600">
        <span aria-hidden="true" className="h-0.5 w-6 rounded-full bg-turmeric-400" />{eyebrow}
      </p>
      <h2 id={id} className="m-0">{title}</h2>
    </div>
  );
}

const HELP = [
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
const TOP: { to: string; icon: string; en: string; te: string; urgent?: boolean; shop?: boolean }[] = [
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

/** First thing on the page: the town's name, what it is, and search. The town's own picture sits
 *  behind the text on wide screens and below it on phones: Pattikonda's market painting, or another
 *  town's first slider photo (credited). A town with no photo yet shows none, never another town's. */
/** For pilgrims from Bengaluru and Karnataka passing through on the way to Mantralayam: the strip greets
 *  them in Kannada first, since most of them read it, and opens the travellers' page. */
function MantralayamStrip() {
  const { pick } = useLang();
  return (
    <div className="wrap mt-4">
      <Link to="/mantralayam-route" className="group flex flex-wrap items-center gap-x-4 gap-y-1 rounded-3xl bg-gradient-to-r from-turmeric-100 via-turmeric-50 to-tomato-50 px-5 py-4 text-ink no-underline shadow-card ring-1 ring-turmeric-200 transition hover:-translate-y-0.5 hover:shadow-lift">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-2xl shadow-sm">🛕</span>
        <span className="flex min-w-0 flex-1 basis-60 flex-col">
          <strong className="font-display text-lg leading-tight">{pick("Going to Mantralayam?", "మంత్రాలయం వెళ్తున్నారా?")} <span lang="kn" className="font-semibold text-tomato-700">· ಮಂತ್ರಾಲಯಕ್ಕೆ ಹೋಗುತ್ತಿದ್ದೀರಾ?</span></strong>
          <span className="text-sm text-ink-2">{pick(appWords("Food, fuel, ATMs, hospitals and buses on your way through Pattikonda, in Kannada too.", "Food, fuel, ATMs and buses on your way through Pattikonda, in Kannada too."),
            appCut("పత్తికొండ మీదుగా వెళ్లేవారికి భోజనం, ఇంధనం, ఏటీఎంలు, ఆసుపత్రులు, బస్సులు — కన్నడలో కూడా.", " ఆసుపత్రులు,"))}</span>
        </span>
        <span aria-hidden="true" className="ml-auto text-2xl text-tomato-600 transition group-hover:translate-x-1">›</span>
      </Link>
    </div>
  );
}

const MARKET_SLIDE = {
  title_en: "Pattikonda tomato market", title_te: "పత్తికొండ టమాటా మార్కెట్", caption: null, place_path: "/market-prices",
  photo: { id: -1, kind: "illustration", src: "/assets/pattikonda-market.webp", variants: [], width: 1440, height: 480,
    alt: "", caption: null, credit: "Mana Ooru (illustration)", focal_x: 0.9, focal_y: 0.5 },
};

// Old Pattikonda photos shared by a resident (town gate and four-pillar mandapam, side by side);
// they come right after the market painting.
const OLD_TOWN_SLIDE: HeroSlide = {
  fit: "whole", // the whole picture, so neither photo is cut
  title_en: "Old Pattikonda: the town gate and the four-pillar mandapam", title_te: "పాత పత్తికొండ: ఊరి ద్వారం, నాలుగు స్తంభాల మండపం",
  caption: null, place_path: "/90s",
  photo: { id: -2, kind: "photo", src: "/assets/pattikonda-old-memories.webp", variants: [], width: 1600, height: 880,
    alt: "Two old photos of Pattikonda: the town gate with people walking through it, and the stone four-pillar mandapam under big trees",
    caption: null, credit: "Old photo, shared by Raju", focal_x: 0.5, focal_y: 0 },
};

/** The WhatsApp SIM rule, until mid-January. */
function SimLink() {
  const { lang } = useLang();
  if (!simSeason(todayIST())) return null;
  const i = lang === "te" ? 1 : lang === "kn" ? 2 : 0;
  return (
    <div className="wrap mt-4">
      <Link to="/whatsapp-sim" onClick={() => trackTap("home-sim")} className="sim-strip flex items-center gap-3 rounded-2xl bg-leaf-50 p-4 leading-snug text-leaf-900 no-underline ring-1 ring-leaf-700/25 hover:bg-white">
        <span aria-hidden="true" className="text-2xl">📱</span>
        <span className="min-w-0 flex-1"><b className="block">{["WhatsApp SIM rule from 1 January", "జనవరి 1 నుంచి వాట్సాప్ సిమ్ నియమం", "ಜನವರಿ 1ರಿಂದ ವಾಟ್ಸಾಪ್ ಸಿಮ್ ನಿಯಮ"][i]}</b>
          <span className="block text-sm">{["What should I do? See your case", "నేను ఏం చేయాలి? మీ పరిస్థితి చూడండి", "ನಾನು ಏನು ಮಾಡಬೇಕು? ನಿಮ್ಮ ಸ್ಥಿತಿ ನೋಡಿ"][i]}</span></span>
        <b aria-hidden="true">→</b>
      </Link>
    </div>
  );
}

/** On the first screen, under the search: what the season is about (Sankranti until it is over) and the family trips.
 *  Two cards at most, so the search stays the main thing; the next festival takes Sankranti's place. */
function SeasonCards() {
  const { pick, lang } = useLang();
  const { town } = useOoru();
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  const kn = town.second_lang === "kn"; // English readers in a Kannada town see rangoli, not muggulu
  const trip = TRIP_LIST.find((x) => x.slug === town.slug);
  const card = "flex min-h-14 items-center gap-3 rounded-2xl px-3.5 py-2.5 leading-snug text-leaf-900 no-underline transition";
  return (
    <div className="mt-4 grid max-w-2xl gap-2.5 sm:mt-5 sm:grid-cols-2">
      {todayIST() <= SANKRANTI_ENDS && (
        <Link to="/sankranti" onClick={() => trackTap("home-sankranti")} className={`sankranti-strip ${card} bg-turmeric-400 hover:bg-turmeric-200`}>
          <span aria-hidden="true" className="text-2xl">🌸</span>
          <span className="min-w-0 flex-1"><b className="block">{say("Sankranti, 14–16 January", "సంక్రాంతి, జనవరి 14–16", "ಸಂಕ್ರಾಂತಿ, ಜನವರಿ 14–16")}</b>
            <span className="block text-sm">{say(kn ? "Greeting picture and rangoli contest" : "Greeting picture and muggulu contest", "శుభాకాంక్షల చిత్రం, ముగ్గుల పోటీ", "ಶುಭಾಶಯ ಚಿತ್ರ, ರಂಗೋಲಿ ಸ್ಪರ್ಧೆ")}</span></span>
          <b aria-hidden="true">→</b>
        </Link>
      )}
      {shivaratriSeason(todayIST()) && (
        <Link to="/shivaratri" onClick={() => trackTap("home-shivaratri")} className={`shivaratri-strip ${card} bg-turmeric-400 hover:bg-turmeric-200`}>
          <span aria-hidden="true" className="text-2xl">🔱</span>
          <span className="min-w-0 flex-1"><b className="block">{say("Maha Shivaratri, 6 March", "మహా శివరాత్రి, మార్చి 6", "ಮಹಾ ಶಿವರಾತ್ರಿ, ಮಾರ್ಚ್ 6")}</b>
            <span className="block text-sm">{say("Greeting picture and Shiva temples", "శుభాకాంక్షల చిత్రం, శివాలయాలు", "ಶುಭಾಶಯ ಚಿತ್ರ, ಶಿವ ದೇವಾಲಯಗಳು")}</span></span>
          <b aria-hidden="true">→</b>
        </Link>
      )}
      {ugadiSeason(todayIST()) && (
        <Link to="/ugadi" onClick={() => trackTap("home-ugadi")} className={`ugadi-strip ${card} bg-turmeric-400 hover:bg-turmeric-200`}>
          <span aria-hidden="true" className="text-2xl">🌿</span>
          <span className="min-w-0 flex-1"><b className="block">{say("Ugadi, 7 April", "ఉగాది, ఏప్రిల్ 7", "ಯುಗಾದಿ, ಏಪ್ರಿಲ್ 7")}</b>
            <span className="block text-sm">{say("Greeting picture and the six tastes", "శుభాకాంక్షల చిత్రం, ఆరు రుచులు", "ಶುಭಾಶಯ ಚಿತ್ರ, ಆರು ರುಚಿಗಳು")}</span></span>
          <b aria-hidden="true">→</b>
        </Link>
      )}
      <Link to={trip ? `/journey/${trip.slug}` : "/trips"} onClick={() => trackTap("home-trips")} className={`trip-strip ${card} bg-white hover:bg-leaf-50`}>
        <span aria-hidden="true" className="text-2xl">🧳</span>
        <span className="min-w-0 flex-1"><b className="block">{trip ? say(...trip.title) : say("Family trips", "కుటుంబ యాత్రలు", "ಕುಟುಂಬ ಪ್ರವಾಸಗಳು")}</b>
          <span className="block text-sm">{say("Ready day plans for your family", "మీ కుటుంబం కోసం రోజువారీ ప్లాన్లు సిద్ధం", "ನಿಮ್ಮ ಕುಟುಂಬಕ್ಕೆ ದಿನದ ಯೋಜನೆಗಳು ಸಿದ್ಧ")}</span></span>
        <b aria-hidden="true">→</b>
      </Link>
    </div>
  );
}

function HomeHero({ gallery }: { gallery: Pick<Slide, "photo" | "place_path" | "title_en" | "title_te" | "caption">[] }) {
  const { t, lang } = useLang();
  const { town } = useOoru();
  const { has } = useSections();
  const [areaSlug] = useMyArea();
  const areas = useAreas();
  const myArea = areas.find((a) => a.slug === areaSlug); // a city's chosen area, e.g. Whitefield
  const shown = usePhotos();
  // Only until Pattikonda has photos. Other towns' photos come with the slider, never as a background too.
  const art = !shown ? "hidden" : town.slug === DEFAULT_OORU ? "bg-[url(/assets/pattikonda-market.webp)] bg-cover bg-no-repeat" : "hidden";
  // A town with photos shows its photo slider in the banner instead of the painted background:
  // on the right on laptops and desktops, under the search on phones and tablets.
  const side = shown && gallery.length > 0;
  // Pattikonda's tomato-market painting stays the first thing visitors see: it opens the slider,
  // followed by the old town photos.
  const sideSlides = town.slug === DEFAULT_OORU ? [MARKET_SLIDE, OLD_TOWN_SLIDE, ...gallery] : gallery;
  return (
    <section className="relative isolate overflow-hidden bg-leaf-900 text-white" aria-labelledby="hero-h">
      {shown && !side && <div aria-hidden="true" className={`absolute inset-0 -z-10 hidden bg-[position:right_center] md:block ${art}`} />}
      {shown && !side && <div aria-hidden="true" className="absolute inset-0 -z-10 hidden bg-gradient-to-r from-leaf-900 via-leaf-900/85 via-45% to-transparent to-80% md:block" />}
      <div aria-hidden="true" className="absolute -left-24 -top-24 -z-10 size-80 rounded-full bg-turmeric-400/15 blur-3xl" />
      <div className={`wrap relative pb-8 pt-7 sm:pb-12 sm:pt-10 md:pb-20 md:pt-16${side ? " pb-12 sm:pb-14 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:items-center lg:gap-10 lg:pb-14 lg:pt-12" : ""}`}>
        <div className="min-w-0">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold ring-1 ring-white/20 backdrop-blur">
          <span aria-hidden="true">📍</span>{myArea ? `${areaName(myArea, lang)} · ` : ""}{districtLine(town, lang)}</p>
        <div className="relative mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 id="hero-h" className="text-[clamp(2.5rem,6vw+0.5rem,4.25rem)] font-extrabold leading-none text-white">
            {lang === "en" ? town.name_en : town.name_te}{" "}
            <span className="whitespace-nowrap font-te text-[0.5em] font-semibold text-turmeric-200" lang={lang === "en" ? town.second_lang ?? "te" : "en"}>{lang === "en" ? town.name_te : town.name_en}</span>
          </h1>
          <TownPicker onHome />
        </div>
        {town.city_list && <Suspense fallback={<div className="mb-3 min-h-11" aria-hidden="true" />}>{town.kind === "city" ? <NearYou /> : <NearDoor key={town.slug} />}</Suspense>}
        <p className="mb-3 font-display text-[clamp(1.05rem,1vw+0.85rem,1.35rem)] font-semibold text-turmeric-200">{t("site.tagline")}</p>
        <p className="mb-6 hidden max-w-[46ch] text-[clamp(1.0625rem,1vw+0.8rem,1.25rem)] text-white/85 sm:block">{t(town.slug === "pattikonda" ? "town.lead" : "town.leadGeneric")}</p>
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
        {side && <div className="town-gallery hero-side mt-6 shadow-lift ring-1 ring-white/15 lg:mt-0"><HeroSlides slides={sideSlides} /></div>}
      </div>
      {shown && !side && <div aria-hidden="true" className={`h-[clamp(110px,30vw,240px)] bg-[position:right_55%] md:hidden ${art}`} />}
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
        <div className="relative mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 id="hero-h" className="text-[clamp(2.5rem,6vw+0.5rem,4.25rem)] font-extrabold leading-none text-white">
            {town.name_en}{" "}<span className="whitespace-nowrap font-te text-[0.5em] font-semibold text-turmeric-200" lang={town.second_lang}>{town.name_te}</span></h1>
          <TownPicker onHome />
        </div>
        <Suspense fallback={<div className="mb-3 min-h-11" aria-hidden="true" />}><NearYou /></Suspense>
        <p className="mb-4 text-white/80">{districtLine(town, lang)}</p>
        <div className="max-w-2xl" data-tour="search"><SearchBox variant="hero" /></div>
      </div>
      <Suspense fallback={<div className="min-h-[56svh]" aria-busy="true" />}><CityLights /></Suspense>
    </section>
  );
}
