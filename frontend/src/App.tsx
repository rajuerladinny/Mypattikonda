import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { ConsentBanner } from "./components/ConsentBanner";
import { InstallPrompt } from "./components/InstallPrompt";
import { Terms } from "./pages/Terms";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { Stories } from "./pages/Stories";
import { About } from "./pages/About";
import { BusRoutePage, Buses } from "./pages/Buses";
import { Cinemas } from "./pages/Cinemas";
import { Contact } from "./pages/Contact";
import { DraftPreview } from "./pages/DraftPreview";
import { Education } from "./pages/Education";
import { Home } from "./pages/Home";
import { ListYourShop } from "./pages/ListYourShop";
import { WeatherPage } from "./components/Weather";
import { Doctors } from "./pages/Doctors";
import { Emergency } from "./pages/Emergency";
import { SubmitEvent } from "./pages/SubmitEvent";
import { Events } from "./pages/Events";
import { Jobs, PostJob } from "./pages/Jobs";
import { Learn, LearnArticle } from "./pages/Learn";
import { Notices } from "./pages/Notices";
import { Alerts } from "./pages/Alerts";
import { Services } from "./pages/Services";
import { Temples } from "./pages/Temples";
import { TripPage, Visit, VisitPlace } from "./pages/Visit";
import { MarketPrices } from "./pages/MarketPrices";
import { News } from "./pages/News";
import { NotFound } from "./pages/NotFound";
import { PlacePage } from "./pages/PlacePage";
import { Privacy } from "./pages/Privacy";
import { Search } from "./pages/Search";
import { SharePhotos } from "./pages/SharePhotos";
import { Shops } from "./pages/Shops";

// Loaded only when visited: keeps the editor tools and the map library out of everyone else's download.
const Admin = lazy(() => import("./pages/admin/Admin").then((m) => ({ default: m.Admin })));
const Blood = lazy(() => import("./pages/Community").then((m) => ({ default: m.Blood })));
const Board = lazy(() => import("./pages/Community").then((m) => ({ default: m.Board })));
const Exams = lazy(() => import("./pages/Community").then((m) => ({ default: m.Exams })));
const ManageBoard = lazy(() => import("./pages/Community").then((m) => ({ default: m.ManageBoard })));
const OwnerPortal = lazy(() => import("./pages/Community").then((m) => ({ default: m.OwnerPortal })));
const PostBoard = lazy(() => import("./pages/Community").then((m) => ({ default: m.PostBoard })));
const SchemePage = lazy(() => import("./pages/Community").then((m) => ({ default: m.SchemePage })));
const Schemes = lazy(() => import("./pages/Community").then((m) => ({ default: m.Schemes })));
const TownPage = lazy(() => import("./pages/Community").then((m) => ({ default: m.TownPage })));
const Towns = lazy(() => import("./pages/Community").then((m) => ({ default: m.Towns })));
const Wishes = lazy(() => import("./pages/Wishes").then((m) => ({ default: m.Wishes })));
const WishPage = lazy(() => import("./pages/Wishes").then((m) => ({ default: m.WishPage })));
const LocalNews = lazy(() => import("./pages/LocalNews").then((m) => ({ default: m.LocalNews })));
const StoryPage = lazy(() => import("./pages/LocalNews").then((m) => ({ default: m.StoryPage })));
const PostStory = lazy(() => import("./pages/LocalNews").then((m) => ({ default: m.PostStory })));
const Ask = lazy(() => import("./pages/Ask").then((m) => ({ default: m.Ask })));
const AskNew = lazy(() => import("./pages/Ask").then((m) => ({ default: m.AskNew })));
const QuestionPage = lazy(() => import("./pages/Ask").then((m) => ({ default: m.QuestionPage })));
const MissingPage = lazy(() => import("./pages/Ask").then((m) => ({ default: m.MissingPage })));
const ReportMissing = lazy(() => import("./pages/Ask").then((m) => ({ default: m.ReportMissing })));
const Polls = lazy(() => import("./pages/Ask").then((m) => ({ default: m.Polls })));
const Directory = lazy(() => import("./pages/Directory").then((m) => ({ default: m.Directory })));
const Guides = lazy(() => import("./pages/Directory").then((m) => ({ default: m.Guides })));
const GuidePage = lazy(() => import("./pages/Directory").then((m) => ({ default: m.GuidePage })));
const Banks = lazy(() => import("./pages/Banks").then((m) => ({ default: m.Banks })));
const BankPage = lazy(() => import("./pages/Banks").then((m) => ({ default: m.BankPage })));
const Weddings = lazy(() => import("./pages/Weddings").then((m) => ({ default: m.Weddings })));
const Farmers = lazy(() => import("./pages/Farm").then((m) => ({ default: m.Farmers })));
const FarmHire = lazy(() => import("./pages/Farm").then((m) => ({ default: m.FarmHire })));
const Offers = lazy(() => import("./pages/Business").then((m) => ({ default: m.Offers })));
const Advertise = lazy(() => import("./pages/Business").then((m) => ({ default: m.Advertise })));
const Sports = lazy(() => import("./pages/Sports").then((m) => ({ default: m.Sports })));
const TournamentPage = lazy(() => import("./pages/Sports").then((m) => ({ default: m.TournamentPage })));
const OrganiserScores = lazy(() => import("./pages/Sports").then((m) => ({ default: m.OrganiserScores })));
const PostWish = lazy(() => import("./pages/Wishes").then((m) => ({ default: m.PostWish })));
const Posters = lazy(() => import("./pages/Posters").then((m) => ({ default: m.Posters })));
const TodayCardPage = lazy(() => import("./pages/TodayCard").then((m) => ({ default: m.TodayCardPage })));
const MapPage = lazy(() => import("./pages/MapPage").then((m) => ({ default: m.MapPage })));

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    countView(pathname);
  }, [pathname]);
  useEffect(() => {
    if (!hash || hash.length < 2) { window.scrollTo(0, 0); return; }
    // A link to a section (e.g. /education#c-schools): wait for the page's data, then scroll to it.
    let tries = 0;
    const id = decodeURIComponent(hash.slice(1));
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
 *  before. The phone keeps its own first-visit date; nothing that identifies it is sent or stored. */
function dailyVisit(): "new" | "returning" | undefined {
  try {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    if (localStorage.getItem("ptk-last-visit") === today) return undefined;
    const first = localStorage.getItem("ptk-first-visit");
    localStorage.setItem("ptk-last-visit", today);
    if (!first) localStorage.setItem("ptk-first-visit", today);
    return first && first < today ? "returning" : "new";
  } catch { return undefined; }
}

function countView(path: string) {
  if (path.startsWith("/admin") || !import.meta.env.PROD) return;
  const visit = dailyVisit();
  const body = JSON.stringify(visit ? { path, visit } : { path });
  try {
    if (!navigator.sendBeacon?.("/api/stats/view", new Blob([body], { type: "application/json" }))) {
      fetch("/api/stats/view", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch { /* never block the page */ }
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="wrap skeleton" style={{ height: 240, marginTop: 32 }} />}>{children}</Suspense>;
}

export function App() {
  return (
    <>
      <ScrollToTop />
      <Header />
      <main id="main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/stories" element={<Stories />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/search" element={<Search />} />
          <Route path="/shops" element={<Shops />} />
          <Route path="/shops/:slug" element={<PlacePage />} />
          <Route path="/education" element={<Education />} />
          <Route path="/education/:slug" element={<PlacePage />} />
          <Route path="/cinemas" element={<Cinemas />} />
          <Route path="/cinemas/:slug" element={<PlacePage />} />
          <Route path="/places/:slug" element={<PlacePage />} />
          <Route path="/buses" element={<Buses />} />
          <Route path="/buses/:slug" element={<BusRoutePage />} />
          <Route path="/news" element={<News />} />
          <Route path="/news/:section" element={<News />} />
          <Route path="/learn" element={<Learn />} />
          <Route path="/learn/:slug" element={<LearnArticle />} />
          <Route path="/market-prices" element={<MarketPrices />} />
          <Route path="/temples" element={<Temples />} />
          <Route path="/temples/:slug" element={<PlacePage />} />
          <Route path="/visit" element={<Visit />} />
          <Route path="/visit/trips/:slug" element={<TripPage />} />
          <Route path="/visit/:slug" element={<VisitPlace />} />
          <Route path="/emergency" element={<Emergency />} />
          <Route path="/weather" element={<WeatherPage />} />
          <Route path="/doctors" element={<Doctors />} />
          <Route path="/events/submit" element={<SubmitEvent />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/services" element={<Services />} />
          <Route path="/notices" element={<Notices />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/events" element={<Events />} />
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/jobs/post" element={<PostJob />} />
          <Route path="/map" element={<Suspense fallback={<div className="wrap skeleton" style={{ height: 400, marginTop: 32 }} />}><MapPage /></Suspense>} />
          <Route path="/share-photos" element={<SharePhotos />} />
          <Route path="/list-your-shop" element={<ListYourShop />} />
          <Route path="/list-your-shop/preview/:token" element={<DraftPreview />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/posters" element={<Lazy><Posters /></Lazy>} />
          <Route path="/today" element={<Lazy><TodayCardPage /></Lazy>} />
          <Route path="/wishes" element={<Lazy><Wishes /></Lazy>} />
          <Route path="/wishes/post" element={<Lazy><PostWish /></Lazy>} />
          <Route path="/wishes/:id" element={<Lazy><WishPage /></Lazy>} />
          <Route path="/local-news" element={<Lazy><LocalNews /></Lazy>} />
          <Route path="/local-news/post" element={<Lazy><PostStory /></Lazy>} />
          <Route path="/local-news/:id" element={<Lazy><StoryPage /></Lazy>} />
          <Route path="/ask" element={<Lazy><Ask /></Lazy>} />
          <Route path="/ask/new" element={<Lazy><AskNew /></Lazy>} />
          <Route path="/ask/:id" element={<Lazy><QuestionPage /></Lazy>} />
          <Route path="/missing" element={<Lazy><MissingPage /></Lazy>} />
          <Route path="/missing/report" element={<Lazy><ReportMissing /></Lazy>} />
          <Route path="/polls" element={<Lazy><Polls /></Lazy>} />
          <Route path="/directory" element={<Lazy><Directory /></Lazy>} />
          <Route path="/guides" element={<Lazy><Guides /></Lazy>} />
          <Route path="/guides/:slug" element={<Lazy><GuidePage /></Lazy>} />
          <Route path="/banks" element={<Lazy><Banks /></Lazy>} />
          <Route path="/banks/:ifsc" element={<Lazy><BankPage /></Lazy>} />
          <Route path="/weddings" element={<Lazy><Weddings /></Lazy>} />
          <Route path="/farmers" element={<Lazy><Farmers /></Lazy>} />
          <Route path="/farm-hire" element={<Lazy><FarmHire /></Lazy>} />
          <Route path="/offers" element={<Lazy><Offers /></Lazy>} />
          <Route path="/advertise" element={<Lazy><Advertise /></Lazy>} />
          <Route path="/sports" element={<Lazy><Sports /></Lazy>} />
          <Route path="/sports/scores" element={<Lazy><OrganiserScores /></Lazy>} />
          <Route path="/sports/:slug" element={<Lazy><TournamentPage /></Lazy>} />
          <Route path="/board" element={<Lazy><Board /></Lazy>} />
          <Route path="/board/post" element={<Lazy><PostBoard /></Lazy>} />
          <Route path="/board/manage" element={<Lazy><ManageBoard /></Lazy>} />
          <Route path="/blood" element={<Lazy><Blood /></Lazy>} />
          <Route path="/schemes" element={<Lazy><Schemes /></Lazy>} />
          <Route path="/schemes/:slug" element={<Lazy><SchemePage /></Lazy>} />
          <Route path="/exams" element={<Lazy><Exams /></Lazy>} />
          <Route path="/towns" element={<Lazy><Towns /></Lazy>} />
          <Route path="/towns/:slug" element={<Lazy><TownPage /></Lazy>} />
          <Route path="/owner" element={<Lazy><OwnerPortal /></Lazy>} />
          <Route path="/admin" element={<Suspense fallback={<div className="wrap skeleton" style={{ height: 240, marginTop: 32 }} />}><Admin /></Suspense>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      <ConsentBanner />
      <InstallPrompt />
    </>
  );
}
