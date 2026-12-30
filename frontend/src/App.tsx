import { IN_APP, isHealthPath } from "./inApp";
import { PostingHost } from "./components/PostingRules";
import { arrivedFrom } from "./arrival";
import { loadNewRelease } from "./components/release";
import { clearSaved } from "./components/savedCopy";
import { LowDataBar } from "./components/lowData";
import { LoadingPanel } from "./components/LoadingPanel";
import { Suspense, lazy, useEffect, type ReactNode } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { CanonicalInStep } from "./components/shareLink";
import { ConsentBanner } from "./components/ConsentBanner";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Footer } from "./components/Footer";
import { ScriptTyping } from "./components/ScriptTyping";
import { MyOoru } from "./components/MyOoru";
import { Header } from "./components/Header";
import { InstallPrompt } from "./components/InstallPrompt";
import { useLang } from "./i18n";
import { TownPicker } from "./components/TownPicker";
import { townPath, useOoru, withOoru } from "./ooru";
import { Home } from "./pages/Home";
import { NotInApp } from "./components/NotInApp";
import { NotFound } from "./pages/NotFound";
import { P, prefetchPath } from "./routes";
import { markSeen } from "./components/badges";

// Home and Not found ship with the first download; every other page is fetched when first opened
// (see routes.tsx), which keeps the first load small on rural mobile data.

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (loadNewRelease(pathname)) return; // counted once the new page is there
    countView(pathname);
    markSeen(pathname);
    clearSaved();
  }, [pathname]);
  useEffect(() => {
    if (!hash || hash.length < 2) { window.scrollTo(0, 0); return; }
    // A link to a section (e.g. /education#c-schools): wait for the page's data, then scroll to it.
    let tries = 0;
    let id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* a link cut short: the page still opens */ }
    const timer = setInterval(() => {
      const el = document.getElementById(id);
      if (el || ++tries > 30) {
        clearInterval(timer);
        el?.scrollIntoView({ block: "start" });
      }
    }, 100);
    return () => clearInterval(timer);
  }, [pathname, hash]);
  return null;
}

/** Privacy-friendly page count: sends only the path, plus once a day whether this phone has visited
 *  before, and with the first page the kind of site the link was on ("google"). The phone keeps its own first-visit date; nothing that identifies it is sent or stored. */
function dailyVisit(): "new" | "returning" | undefined {
  try {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const town = townPath("/");
    const suffix = town === "/" ? "" : ":" + town;
    const firstKey = "ptk-first-visit" + suffix, lastKey = "ptk-last-visit" + suffix;
    if (localStorage.getItem(lastKey) === today) return undefined;
    const first = localStorage.getItem(firstKey);
    localStorage.setItem(lastKey, today);
    if (!first) localStorage.setItem(firstKey, today);
    return first && first < today ? "returning" : "new";
  } catch { return undefined; }
}

function countView(path: string) {
  if (path.startsWith("/admin") || !import.meta.env.PROD) return;
  const visit = dailyVisit();
  const source = arrivedFrom();
  const body = JSON.stringify({ path, ...(visit && { visit }), ...(source && { source }) });
  try {
    if (!navigator.sendBeacon?.(withOoru("/api/stats/view"), new Blob([body], { type: "application/json" }))) {
      fetch(withOoru("/api/stats/view"), { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch { /* never block the page */ }
}

/** Around every page: a placeholder while its code downloads, and an error message (not a blank
 *  screen) if it breaks. */
const AreaFoot = lazy(() => import("./components/AreaFoot"));
const HAS_AREAS = /^\/(?:(?:shops|education|cinemas|places|visit|temples)\/[a-z0-9-]+|doctors|education|banks|shops|metro|about|visit)\/?$/;

function PageShell({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const { pick } = useLang();
  if (IN_APP && isHealthPath(pathname + search)) return <NotInApp />;
  return (
    <ErrorBoundary resetKey={pathname} fallback={(retry) => (
      <div className="wrap" role="alert" style={{ marginTop: 32 }}>
        <h1>{pick("Something went wrong on this page", "ఈ పేజీలో సమస్య వచ్చింది")}</h1>
        <p>{pick("Please try again. If it keeps happening, check your internet connection.", "మళ్ళీ ప్రయత్నించండి. మళ్ళీ వస్తే, ఇంటర్నెట్ కనెక్షన్ చూడండి.")}</p>
        <div className="btn-row"><button className="btn" onClick={retry}>{pick("Try again", "మళ్ళీ ప్రయత్నించండి")}</button>
          <a className="btn btn-secondary" href={townPath("/")}>{pick("Home", "హోమ్")}</a></div>
      </div>)}>
      <Suspense fallback={<div className="wrap mt-8"><LoadingPanel height={240} /></div>}>{children}</Suspense>
    </ErrorBoundary>
  );
}

/** Prefetch a page's code as soon as the visitor shows intent (touch, hover, keyboard focus) on any
 *  link to it, anywhere on the site. One listener instead of wiring every link. */
function usePrefetchOnIntent() {
  useEffect(() => {
    const onIntent = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.("a[href^='/']");
      if (a) prefetchPath(a.getAttribute("href")!);
    };
    const opts = { passive: true, capture: true } as const;
    for (const type of ["pointerover", "touchstart", "focusin"]) document.addEventListener(type, onIntent, opts);
    return () => { for (const type of ["pointerover", "touchstart", "focusin"]) document.removeEventListener(type, onIntent, opts); };
  }, []);
}

function DraftNotice() {
  const { town } = useOoru();
  const { lang, pick } = useLang();
  if (town.status !== "draft") return null;
  return (
    <aside className="bg-amber-50 text-sm text-amber-950" data-nosnippet="">
      <div className="wrap flex flex-wrap items-center justify-between gap-2 py-2">
        <strong>{lang === "kn" ? "ಮುನ್ನೋಟ · ಸ್ಥಳೀಯ ಮಾಹಿತಿ ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ" :
          pick("Preview · We’re checking local details", "ముందస్తు వీక్షణ · స్థానిక వివరాలను తనిఖీ చేస్తున్నాం")}</strong>
        <TownPicker />
      </div>
    </aside>
  );
}

export function App() {
  usePrefetchOnIntent();
  const { pathname } = useLocation();
  return (
    <>
      <ScrollToTop />
      <CanonicalInStep />
      <Header />
      <main id="main" tabIndex={-1}>
        <DraftNotice />
        <LowDataBar />
        <PageShell>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<P.About />} />
          <Route path="/stories" element={<P.Stories />} />
          <Route path="/contact" element={<P.Contact />} />
          <Route path="/report" element={<P.ReportProblem />} />
          <Route path="/instagram" element={<P.Instagram />} />
          <Route path="/search" element={<P.Search />} />
          <Route path="/shops" element={<P.Shops />} />
          <Route path="/shops/:slug" element={<P.PlacePage />} />
          <Route path="/education" element={<P.Education />} />
          <Route path="/education/:slug" element={<P.PlacePage />} />
          <Route path="/cinemas" element={<P.Cinemas />} />
          <Route path="/cinemas/:slug" element={<P.PlacePage />} />
          <Route path="/places/:slug" element={<P.PlacePage />} />
          <Route path="/buses" element={<P.Buses />} />
          <Route path="/help-check" element={<P.HelpCheck />} />
          <Route path="/sankranti" element={<P.Sankranti />} />
          <Route path="/whatsapp-sim" element={<P.WhatsappSim />} />
          <Route path="/shivaratri" element={<P.Shivaratri />} />
          <Route path="/ugadi" element={<P.Ugadi />} />
          <Route path="/distance" element={<P.Distance />} />
          <Route path="/distance/:slug" element={<P.Distance />} />
          <Route path="/trips" element={<P.Trips />} />
          <Route path="/trips/my" element={<P.MyTrip />} />
          <Route path="/journey/hyderabad" element={<P.Journey />} />
          <Route path="/journey/visakhapatnam" element={<P.Journey />} />
          <Route path="/journey/bengaluru" element={<P.Journey />} />
          <Route path="/journey/vijayawada" element={<P.Journey />} />
          <Route path="/journey" element={<P.Journey />} />
          <Route path="/gold" element={<P.Gold />} />
          <Route path="/links" element={<P.Links />} />
          <Route path="/add-place" element={<P.AddPlace />} />
          <Route path="/volunteer" element={<P.Volunteer />} />
          <Route path="/invite" element={<P.Invite />} />
          <Route path="/invite/:code" element={<P.Invited />} />
          <Route path="/buses/:slug" element={<P.BusRoutePage />} />
          <Route path="/news" element={<P.News />} />
          <Route path="/news/:section" element={<P.News />} />
          <Route path="/learn" element={<P.Learn />} />
          <Route path="/learn/:slug" element={<P.LearnArticle />} />
          <Route path="/market-prices" element={<P.MarketPrices />} />
          <Route path="/market-prices/:crop" element={<P.MarketPrices />} />
          <Route path="/temples" element={<P.Temples />} />
          <Route path="/temples/:slug" element={<P.PlacePage />} />
          <Route path="/visit" element={<P.Visit />} />
          <Route path="/visit/trips/:slug" element={<P.TripPage />} />
          <Route path="/visit/:slug" element={<P.VisitPlace />} />
          <Route path="/emergency" element={<P.Emergency />} />
          <Route path="/weather" element={<P.WeatherPage />} />
          <Route path="/doctors" element={<P.Doctors />} />
          <Route path="/events/submit" element={<P.SubmitEvent />} />
          <Route path="/privacy" element={<P.Privacy />} />
          <Route path="/delete-my-data" element={<P.DeleteMyData />} />
          <Route path="/services" element={<P.Services />} />
          <Route path="/notices" element={<P.Notices />} />
          <Route path="/updates" element={<P.AreaUpdates />} />
          <Route path="/alerts" element={<P.Alerts />} />
          <Route path="/events" element={<P.Events />} />
          <Route path="/jobs" element={<P.Jobs />} />
          <Route path="/jobs/post" element={<P.PostJob />} />
          <Route path="/neighbourhood" element={<P.Neighbourhood />} />
          <Route path="/near" element={<P.NearAll />} />
          <Route path="/near/:slug" element={<P.NearArea />} />
          <Route path="/near/:slug/:category" element={<P.NearArea />} />
          <Route path="/map" element={<P.MapPage />} />
          <Route path="/share-photos" element={<P.SharePhotos />} />
          <Route path="/list-your-shop" element={<P.ListYourShop />} />
          <Route path="/list-your-shop/preview/:token" element={<P.DraftPreview />} />
          <Route path="/terms" element={<P.Terms />} />
          <Route path="/posters" element={<P.Posters />} />
          <Route path="/today" element={<P.TodayCardPage />} />
          <Route path="/wishes" element={<P.Wishes />} />
          <Route path="/wishes/post" element={<P.PostWish />} />
          <Route path="/wishes/:id" element={<P.WishPage />} />
          <Route path="/local-news" element={<P.LocalNews />} />
          <Route path="/local-news/post" element={<P.PostStory />} />
          <Route path="/local-news/:id" element={<P.StoryPage />} />
          <Route path="/ask" element={<P.Ask />} />
          <Route path="/ask/new" element={<P.AskNew />} />
          <Route path="/ask/:id" element={<P.QuestionPage />} />
          <Route path="/missing" element={<P.MissingPage />} />
          <Route path="/missing/report" element={<P.ReportMissing />} />
          <Route path="/polls" element={<P.Polls />} />
          <Route path="/directory" element={<P.Directory />} />
          <Route path="/guides" element={<P.Guides />} />
          <Route path="/guides/:slug" element={<P.GuidePage />} />
          <Route path="/banks" element={<P.Banks />} />
          <Route path="/banks/:ifsc" element={<P.BankPage />} />
          <Route path="/weddings" element={<P.Weddings />} />
          <Route path="/farmers" element={<P.Farmers />} />
          <Route path="/farm-hire" element={<P.FarmHire />} />
          <Route path="/offers" element={<P.Offers />} />
          <Route path="/shopping-list" element={<P.ShoppingList />} />
          <Route path="/advertise" element={<P.Advertise />} />
          <Route path="/sports" element={<P.Sports />} />
          <Route path="/sports/scores" element={<P.OrganiserScores />} />
          <Route path="/sports/:slug" element={<P.TournamentPage />} />
          <Route path="/board" element={<P.Board />} />
          <Route path="/board/post" element={<P.PostBoard />} />
          <Route path="/board/manage" element={<P.ManageBoard />} />
          <Route path="/rentals" element={<P.Rentals />} />
          <Route path="/plots" element={<P.Plots />} />
          <Route path="/property" element={<P.Property />} />
          <Route path="/property/post" element={<P.PostProperty />} />
          <Route path="/property/manage" element={<P.ManageProperty />} />
          <Route path="/property/dealer" element={<P.DealerPortal />} />
          <Route path="/property/:id" element={<P.PropertyDetail />} />
          <Route path="/timings" element={<P.Timings />} />
          <Route path="/holidays" element={<P.Holidays />} />
          <Route path="/this-week" element={<P.ThisWeek />} />
          <Route path="/trains" element={<P.Trains />} />
          <Route path="/issues" element={<P.LocalIssues />} />
          <Route path="/issues/report" element={<P.ReportIssue />} />
          <Route path="/issues/mine" element={<P.MyIssues />} />
          <Route path="/issues/:id" element={<P.LocalIssue />} />
          <Route path="/temple-trip" element={<P.TempleTrip />} />
          <Route path="/pilgrimage" element={<P.Pilgrimage />} />
          <Route path="/tirumala" element={<P.Tirumala />} />
          <Route path="/mantralayam-route" element={<P.MantralayamRoute />} />
          <Route path="/tech" element={<P.TechHub />} />
          <Route path="/agri" element={<P.Agri />} />
          <Route path="/nipah" element={<P.Nipah />} />
          <Route path="/90s" element={<P.Nineties />} />
          <Route path="/home-services" element={<P.HomeServices />} />
          <Route path="/home-services/join" element={<P.JoinServices />} />
          <Route path="/home-services/my" element={<P.MyServices />} />
          <Route path="/home-services/w/:id" element={<P.ServiceWorkerPage />} />
          <Route path="/home-services/b/:ref" element={<P.ServiceBooking />} />
          <Route path="/feedback" element={<P.Feedback />} />
          <Route path="/deadlines" element={<P.Deadlines />} />
          <Route path="/metro" element={<P.Metro />} />
          <Route path="/metro/:slug" element={<P.MetroStation />} />
          <Route path="/play" element={<P.Play />} />
          <Route path="/get-a-website" element={<P.Studio />} />
          <Route path="/photo-contest" element={<P.PhotoContest />} />
          <Route path="/quiz" element={<P.Quiz />} />
          <Route path="/me" element={<P.Me />} />
          <Route path="/society" element={<P.Society />} />
          <Route path="/society/space" element={<P.SocietySpace />} />
          <Route path="/clinic-token" element={<P.ClinicToken />} />
          <Route path="/pin" element={<P.PinPlace />} />
          <Route path="/ad-report" element={<P.AdReport />} />
          <Route path="/rentals/post" element={<P.PostRental />} />
          <Route path="/blood" element={<P.Blood />} />
          <Route path="/schemes" element={<P.Schemes />} />
          <Route path="/schemes/:slug" element={<P.SchemePage />} />
          <Route path="/exams" element={<P.Exams />} />
          <Route path="/towns" element={<P.Towns />} />
          <Route path="/towns/:slug" element={<P.TownPage />} />
          <Route path="/owner" element={<P.OwnerPortal />} />
          <Route path="/send-timings" element={<P.SendTimings />} />
          <Route path="/send-timings/:id" element={<P.SendTimings />} />
          <Route path="/your-shop/:id" element={<P.YourShop />} />
          <Route path="/owner/card" element={<P.OwnerCard />} />
          <Route path="/admin" element={<P.Admin />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        {HAS_AREAS.test(pathname) && <Suspense fallback={null}><AreaFoot /></Suspense>}
        </PageShell>
      </main>
      <MyOoru navigationOnly />
      <Footer />
      <ScriptTyping />
      <ConsentBanner />
      <PostingHost />
      <InstallPrompt />
    </>
  );
}
