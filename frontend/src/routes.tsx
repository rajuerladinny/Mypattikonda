import { lazy, type ComponentType } from "react";

/* Every page except Home is its own download, fetched the first time it's needed. Each page module has
   one loader here, used both by React.lazy and by prefetchPath(): when a visitor touches, hovers or
   focuses a link, the page's code starts downloading before the tap completes, so navigation still
   feels instant on slow mobile data. Vite turns each import() below into a separate chunk. */

type Module = Record<string, unknown>;
type Loader = () => Promise<Module>;

const load = {
  about: () => import("./pages/About"),
  stories: () => import("./pages/Stories"),
  contact: () => import("./pages/Contact"),
  search: () => import("./pages/Search"),
  shops: () => import("./pages/Shops"),
  place: () => import("./pages/PlacePage"),
  education: () => import("./pages/Education"),
  cinemas: () => import("./pages/Cinemas"),
  buses: () => import("./pages/Buses"),
  news: () => import("./pages/News"),
  learn: () => import("./pages/Learn"),
  prices: () => import("./pages/MarketPrices"),
  temples: () => import("./pages/Temples"),
  visit: () => import("./pages/Visit"),
  emergency: () => import("./pages/Emergency"),
  weather: () => import("./components/Weather"),
  doctors: () => import("./pages/Doctors"),
  submitEvent: () => import("./pages/SubmitEvent"),
  privacy: () => import("./pages/Privacy"),
  services: () => import("./pages/Services"),
  notices: () => import("./pages/Notices"),
  alerts: () => import("./pages/Alerts"),
  events: () => import("./pages/Events"),
  jobs: () => import("./pages/Jobs"),
  sharePhotos: () => import("./pages/SharePhotos"),
  listShop: () => import("./pages/ListYourShop"),
  draft: () => import("./pages/DraftPreview"),
  terms: () => import("./pages/Terms"),
  community: () => import("./pages/Community"),
  rentals: () => import("./pages/Rentals"),
  timings: () => import("./pages/Timings"),
  holidays: () => import("./pages/Holidays"),
  clinicToken: () => import("./pages/ClinicToken"),
  thisWeek: () => import("./pages/ThisWeek"),
  adReport: () => import("./pages/AdReport"),
  wishes: () => import("./pages/Wishes"),
  localNews: () => import("./pages/LocalNews"),
  ask: () => import("./pages/Ask"),
  directory: () => import("./pages/Directory"),
  banks: () => import("./pages/Banks"),
  weddings: () => import("./pages/Weddings"),
  farm: () => import("./pages/Farm"),
  business: () => import("./pages/Business"),
  sports: () => import("./pages/Sports"),
  posters: () => import("./pages/Posters"),
  today: () => import("./pages/TodayCard"),
  map: () => import("./pages/MapPage"),
  admin: () => import("./pages/admin/Admin"),
} satisfies Record<string, Loader>;

function page(loader: Loader, name: string) {
  return lazy(() => loader().then((m) => ({ default: m[name] as ComponentType })));
}

export const P = {
  About: page(load.about, "About"),
  Stories: page(load.stories, "Stories"),
  Contact: page(load.contact, "Contact"),
  Search: page(load.search, "Search"),
  Shops: page(load.shops, "Shops"),
  PlacePage: page(load.place, "PlacePage"),
  Education: page(load.education, "Education"),
  Cinemas: page(load.cinemas, "Cinemas"),
  Buses: page(load.buses, "Buses"),
  BusRoutePage: page(load.buses, "BusRoutePage"),
  News: page(load.news, "News"),
  Learn: page(load.learn, "Learn"),
  LearnArticle: page(load.learn, "LearnArticle"),
  MarketPrices: page(load.prices, "MarketPrices"),
  Temples: page(load.temples, "Temples"),
  Visit: page(load.visit, "Visit"),
  VisitPlace: page(load.visit, "VisitPlace"),
  TripPage: page(load.visit, "TripPage"),
  Emergency: page(load.emergency, "Emergency"),
  WeatherPage: page(load.weather, "WeatherPage"),
  Doctors: page(load.doctors, "Doctors"),
  SubmitEvent: page(load.submitEvent, "SubmitEvent"),
  Privacy: page(load.privacy, "Privacy"),
  Services: page(load.services, "Services"),
  Notices: page(load.notices, "Notices"),
  Alerts: page(load.alerts, "Alerts"),
  Events: page(load.events, "Events"),
  Jobs: page(load.jobs, "Jobs"),
  PostJob: page(load.jobs, "PostJob"),
  SharePhotos: page(load.sharePhotos, "SharePhotos"),
  ListYourShop: page(load.listShop, "ListYourShop"),
  DraftPreview: page(load.draft, "DraftPreview"),
  Terms: page(load.terms, "Terms"),
  Blood: page(load.community, "Blood"),
  Board: page(load.community, "Board"),
  Rentals: page(load.rentals, "Rentals"),
  PostRental: page(load.rentals, "PostRental"),
  Timings: page(load.timings, "Timings"),
  Holidays: page(load.holidays, "Holidays"),
  ClinicToken: page(load.clinicToken, "ClinicToken"),
  ThisWeek: page(load.thisWeek, "ThisWeek"),
  AdReport: page(load.adReport, "AdReport"),
  Exams: page(load.community, "Exams"),
  ManageBoard: page(load.community, "ManageBoard"),
  OwnerPortal: page(load.community, "OwnerPortal"),
  PostBoard: page(load.community, "PostBoard"),
  SchemePage: page(load.community, "SchemePage"),
  Schemes: page(load.community, "Schemes"),
  TownPage: page(load.community, "TownPage"),
  Towns: page(load.community, "Towns"),
  Wishes: page(load.wishes, "Wishes"),
  WishPage: page(load.wishes, "WishPage"),
  PostWish: page(load.wishes, "PostWish"),
  LocalNews: page(load.localNews, "LocalNews"),
  StoryPage: page(load.localNews, "StoryPage"),
  PostStory: page(load.localNews, "PostStory"),
  Ask: page(load.ask, "Ask"),
  AskNew: page(load.ask, "AskNew"),
  QuestionPage: page(load.ask, "QuestionPage"),
  MissingPage: page(load.ask, "MissingPage"),
  ReportMissing: page(load.ask, "ReportMissing"),
  Polls: page(load.ask, "Polls"),
  Directory: page(load.directory, "Directory"),
  Guides: page(load.directory, "Guides"),
  GuidePage: page(load.directory, "GuidePage"),
  Banks: page(load.banks, "Banks"),
  BankPage: page(load.banks, "BankPage"),
  Weddings: page(load.weddings, "Weddings"),
  Farmers: page(load.farm, "Farmers"),
  FarmHire: page(load.farm, "FarmHire"),
  Offers: page(load.business, "Offers"),
  Advertise: page(load.business, "Advertise"),
  Sports: page(load.sports, "Sports"),
  TournamentPage: page(load.sports, "TournamentPage"),
  OrganiserScores: page(load.sports, "OrganiserScores"),
  Posters: page(load.posters, "Posters"),
  TodayCardPage: page(load.today, "TodayCardPage"),
  MapPage: page(load.map, "MapPage"),
  Admin: page(load.admin, "Admin"),
};

/** First part of the address -> the code that page needs. */
const BY_SECTION: Record<string, Loader> = {
  about: load.about, stories: load.stories, contact: load.contact, search: load.search, shops: load.shops,
  places: load.place, education: load.education, cinemas: load.cinemas, buses: load.buses, news: load.news,
  learn: load.learn, "market-prices": load.prices, temples: load.temples, visit: load.visit,
  emergency: load.emergency, weather: load.weather, doctors: load.doctors, privacy: load.privacy,
  services: load.services, notices: load.notices, alerts: load.alerts, events: load.events, jobs: load.jobs,
  "share-photos": load.sharePhotos, "list-your-shop": load.listShop, terms: load.terms, board: load.community,
  blood: load.community, schemes: load.community, exams: load.community, towns: load.community,
  owner: load.community, wishes: load.wishes, "local-news": load.localNews, ask: load.ask, missing: load.ask,
  polls: load.ask, directory: load.directory, guides: load.directory, banks: load.banks,
  weddings: load.weddings, farmers: load.farm, "farm-hire": load.farm, offers: load.business,
  rentals: load.rentals, timings: load.timings, holidays: load.holidays, "this-week": load.thisWeek, "clinic-token": load.clinicToken, "ad-report": load.adReport, advertise: load.business, sports: load.sports, posters: load.posters, today: load.today, map: load.map,
};
const started = new Set<Loader>();

/** Start downloading a page's code (once). Skipped when the visitor asked to save data. */
export function prefetchPath(path: string) {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  const loader = BY_SECTION[path.split(/[/?#]/)[1] ?? ""];
  if (!loader || started.has(loader)) return;
  started.add(loader);
  loader().catch(() => started.delete(loader)); // try again next time
}
