import { NOT_IN_APP, withoutHealth } from "./inApp";
import { noteAnswer } from "./components/savedCopy";
import { agreeFirst, seenByOthers, withoutHidden } from "./components/posting";
import { ooruSlug } from "./ooru";
export type Group = "shops" | "education" | "movies" | "landmarks" | "services" | "visit";

export interface PhotoVariant { width: number; height: number; url: string }
export interface Photo {
  id: number;
  kind: string;
  src: string;
  variants: PhotoVariant[];
  width: number;
  height: number;
  alt: string;
  caption: string | null;
  credit: string;
  focal_x: number;
  focal_y: number;
  taken_label?: string | null;
  source_url?: string | null;
}
export interface CategoryRef { slug: string; group: Group; name_en: string; name_te: string | null }
export interface Category extends CategoryRef { place_count: number }
export interface HoursRow { label: string; value: string }
export interface Offering { title: string; description?: string | null; items: string[]; photo_id?: number | null }
export interface OpenStatus {
  is_open: boolean;
  closes: string | null;
  next_open: { in_days: number; weekday: number; time: string } | null;
}
export interface PlaceCardGeo { latitude?: number | null; longitude?: number | null; distance_km?: number | null; town_km?: number | null; road_km?: number | null }
export interface Festival { name_en: string; name_te?: string | null; when?: string | null }
export interface TravelInfo {
  deity_en?: string | null; deity_te?: string | null; district?: string | null; state?: string | null;
  highlights_en?: string[]; highlights_te?: string[]; festivals?: Festival[]; tips_en?: string[]; tips_te?: string[]; rituals_en?: string[]; rituals_te?: string[];
  timings_source?: { title: string; url?: string | null } | null; timings_checked?: string | null; timings_official?: boolean; timings_told?: boolean;
  timings_note_en?: string | null; timings_note_te?: string | null;
  official_url?: string | null; road_km?: number | null; sources?: { title: string; url?: string | null }[];
}
export interface TripBus { slug: string; destination: string; destination_te: string | null; km_to_stop: number | null }
export interface TripLeg { place: PlaceCard; km_from_previous: number | null; road_km?: number | null; buses?: TripBus[] }
export interface TripWeather {
  stops: { slug: string; name_en: string; name_te: string | null; days: WeatherDay[]; warnings: WeatherWarning[] }[];
  stale: boolean; attribution: string;
}
export interface Trip {
  slug: string; title_en: string; title_te: string | null; summary_en: string; summary_te: string | null; days: number;
  notes_en: string | null; notes_te: string | null; stops: TripLeg[]; total_km: number | null; maps_url: string | null;
  road_total_km?: number | null; heading_en?: string | null; heading_te?: string | null; page_title_en?: string | null; page_title_te?: string | null;
  road_en?: string | null; road_te?: string | null; day_plan?: boolean;
  other_towns?: { slug: string; name_en: string; name_te: string | null; path: string; km: number | null }[];
}
export interface PlaceCard extends PlaceCardGeo {
  id?: number;
  featured?: boolean;
  slug: string;
  name_en: string;
  name_te: string | null;
  category: CategoryRef;
  landmark: string | null;
  locality: string | null;
  summary: string | null;
  summary_te?: string | null;
  cover: Photo | null;
  is_fictional: boolean;
  verified: boolean;
  open_status?: OpenStatus | null;
  area?: AreaRef | null; // the village or city area it is in
  delivers_to?: AreaRef[]; // other villages or areas it delivers to
}
export interface AreaRef { slug: string; name_en: string; name_te: string | null }
export interface Screening {
  id: number;
  film_title: string;
  language: string;
  starts_at: string;
  theatre_slug: string;
  theatre_name_en: string;
  theatre_name_te: string | null;
}
export interface PlaceDetail extends PlaceCard {
  /** The sample shop only: its text in Telugu. A real listing has one text, as its owner typed it. */
  in_telugu?: { summary: string; description: string; landmark: string; address: string; offerings: Offering[] } | null;
  field_checks?: { field: string; state: string; source: string | null; date: string | null }[];
  alt_names: string[];
  description: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  directions_url: string | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  hours: HoursRow[];
  opening_hours_spec?: string | null;
  travel?: TravelInfo | null;
  offerings: Offering[];
  photos: Photo[];
  source: string | null;
  last_checked: string | null;
  upi_id?: string | null;
  stock_pilot?: boolean;
  takes_enquiries?: boolean;
  upi_link?: string | null;
  confirmed_by_residents?: boolean;
  residents_fix_phone?: boolean;
  phone_checked_on?: string | null;
  other_stations?: { slug: string; name_en: string; name_te: string | null }[];
  amenities?: string[];
  upcoming_screenings: Screening[];
}
export interface Slide {
  id: number;
  title_en: string;
  title_te: string | null;
  locality: string | null;
  caption: string | null;
  action_label: string;
  place_slug: string;
  place_path: string;
  photo: Photo;
}
export interface BusRoute {
  slug: string;
  origin: string;
  origin_te?: string | null;
  destination: string;
  destination_te: string | null;
  boarding_point: string;
  boarding_notes: string | null;
  operator: string;
  booking_url: string | null;
  confirmed_departures: string[];
  last_checked: string | null;
  travel_minutes?: number | null;
  confirmed_by_residents?: boolean;
  ask_confirm?: boolean;
  departures?: { id: number; time: string; type: string; type_en: string; type_te: string; women_free: boolean | null; via: string | null; service_no: string | null; days: number[]; note: string | null }[];
}
export interface MerchantDraft {
  preview_token: string;
  status: string;
  owner_approved: boolean;
  contact_verified: boolean;
  images_verified: boolean;
  price_paise: number;
  currency: string;
  term_months: number;
  place: PlaceDetail;
}

export type Confidence = "recorded" | "reported" | "tradition";
export interface HistorySource { title: string; url: string | null; note: string | null }
export interface HistoryEntry {
  id: number;
  section: "name" | "timeline";
  period_label: string | null;
  title_en: string;
  title_te: string | null;
  body_en: string;
  body_te: string | null;
  confidence: Confidence;
  sources: HistorySource[];
  photo: Photo | null;
}
export interface History { name: HistoryEntry[]; timeline: HistoryEntry[]; archive_photos: Photo[]; stories: HistoryEntry[]; then_now: { then: Photo; now: Photo }[] }

export interface MarketPrice {
  price_date: string;
  min_rupees: number;
  max_rupees: number;
  modal_rupees: number | null;
  note: string | null;
  source: string | null;
}
export interface Commodity { slug: string; name_en: string; name_te: string; unit: "kg" | "quintal"; latest: string; opens?: boolean }
export interface MarketPrices { market: string; commodity: string; unit: "kg" | "quintal"; latest: MarketPrice | null; previous: MarketPrice | null; history: MarketPrice[] }

export type NewsSection = "cricket" | "cinema" | "trending" | "tirumala" | "tech" | "jobs" | "agri" | "health";
export interface NewsItem { id: number; title: string; summary: string | null; url: string; source_name: string | null; language: string; published_at: string }
export interface BigStory { label: string; sources: number; items: NewsItem[] }
export interface News { section: NewsSection; items: NewsItem[]; updated_at: string | null; big_story?: BigStory | null; town_items?: NewsItem[] }
export interface ArticleCard {
  slug: string; topic: string | null; title_en: string; title_te: string | null; summary_en: string; summary_te: string | null;
  reading_minutes: number; published_at: string | null;
}
export interface Article extends ArticleCard { body_en: string; body_te: string | null; sources: HistorySource[] }

export interface EssentialNumber { id: number; label_en: string; label_te: string | null; number: string; note_en: string | null; note_te: string | null; scope: string; is_emergency: boolean; checked_on?: string | null; confirmed_by_residents?: boolean; ask_confirm?: boolean }
export type NoticeKind = "power" | "water" | "road" | "health" | "general" | "exam";
export interface AirStation { station: string; city: string; aqi: number; main: string; km: number; updated: string | null;
  band: { level: number; en: string; te: string; kn: string } }
export type Air = { available: false } | { available: true; stations: AirStation[]; fetched_at: string; stale: boolean; attribution: string };

export interface Notice {
  town?: { slug: string; name_en: string; name_te: string | null } | null; id: number; kind: NoticeKind; title_en: string; title_te: string | null; body_en: string | null; body_te: string | null; area: string | null; starts_at: string; ends_at: string | null; source: string | null;
  /** Posted by this residents' association (approved by editors). */
  society?: string | null }
export type EventKind = "festival" | "school" | "market" | "sports" | "community" | "other";
export interface EventOccurrence {
  id: number; kind: EventKind; title_en: string; title_te: string | null; description_en: string | null; description_te: string | null;
  venue: string | null; place_slug: string | null; place_path: string | null; starts_at: string; ends_at: string | null; all_day: boolean; weekly: boolean;
  area?: AreaRef | null; source_url?: string | null;
}
export interface Job { author?: string | null; id: number; title: string; employer: string; description: string; location: string | null; pay: string | null; job_type: string | null; contact_phone: string; expires_on: string; published_at: string | null; boosted_until?: string | null }

export type AdPlacement = "home" | "news" | "shops" | "learn" | "listing" | "visit" | "property";
export interface SponsoredAd { id: number; advertiser: string; title: string; alt_text: string; click_url: string; image: { src: string; srcset: string; width: number; height: number } }
export interface AdSenseConfig { enabled: boolean; client: string | null; slots: Partial<Record<AdPlacement, string>> }

export interface WeatherDay { date: string; min_c: number; max_c: number; rain_mm: number; rain_prob: number | null; symbol: string | null;
  /** Late in the day: only the hours that are left, so not the day's high. */ rest?: boolean }
export interface Weather {
  current: { temp_c: number | null; humidity: number | null; wind_kmh: number; symbol: string | null };
  days: WeatherDay[]; rain_alert: string | null; fetched_at: string; attribution: string; stale: boolean;
  warnings?: WeatherWarning[];
  /** The days ahead in one sentence, missing when the forecast is too short or was saved before this existed. */
  line?: L3 | null;
}
type L3 = { en: string; te: string; kn: string };
/** Heat or heavy rain, worked out by the server from the forecast. */
export interface WeatherWarning { date: string; kind: "heat" | "severe_heat" | "heavy_rain"; value: number; title: L3; tips: L3 }
export interface Doctor {
  id: number; name: string; name_te: string | null; qualification: string | null; specialty: string;
  clinic: { slug: string; name_en: string; name_te: string | null; path: string } | null; clinic_text: string | null;
  opd_rows: HoursRow[]; opd_hours_spec: string | null; open_status: OpenStatus | null; phone: string | null;
  languages: string | null; notes_en: string | null; notes_te: string | null; verified_at: string | null; is_fictional: boolean;
  token?: ClinicTokenNow | null;
}

/** Today's clinic token, updated by the clinic itself. */
export interface ClinicTokenNow { now: number | null; state: "running" | "paused" | "closed"; at: string | null }

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const TOKEN_KEY = "ptk-editor-token";
export const editorToken = {
  get(): string | null {
    try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set(t: string | null) {
    try { t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ }
  },
};

type Params = Record<string, string | number | string[] | undefined | null>;

function qs(params?: Params): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) v.forEach((x) => sp.append(k, x));
    else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export interface Market { name: string; name_en: string; name_te: string; latest: string }
export interface PriceAlert {
  id: number; commodity: string; crop_en: string; crop_te: string | null; unit: "kg" | "quintal";
  market: string; market_te: string; once_available?: boolean; direction: "above" | "below"; threshold_en: string; threshold_te: string;
}

export interface PushConfig {
  public_key: string;
  topics: { slug: string; name_en: string; name_te: string }[];
}

export async function request<T>(
  path: string,
  opts: { method?: string; body?: unknown; params?: Params; auth?: boolean; form?: FormData; headers?: Record<string, string> } = {},
): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined || opts.form ? "POST" : "GET");
  if (method === "POST" && !opts.auth && seenByOthers(path)) await agreeFirst();
  const headers: Record<string, string> = { "X-Location": ooruSlug(), ...opts.headers };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.auth) {
    const t = editorToken.get();
    if (t) headers.Authorization = `Bearer ${t}`;
  }
  const res = await fetch(`/api${path}${qs(opts.params)}`, {
    method,
    headers,
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
  noteAnswer(path, res);
  if (!res.ok) {
    let msg = res.statusText || "Request failed";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") msg = data.detail;
      else if (Array.isArray(data.detail)) msg = data.detail.map((d: { msg: string }) => d.msg).join(" ");
    } catch { /* not JSON */ }
    if (res.status === 401 && opts.auth) editorToken.set(null);
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return undefined as T;
  const answer = await res.json() as T;
  if (opts.auth || (method !== "GET" && path !== "/city-search")) return answer;
  const shown = withoutHealth(answer); // in the Android app only
  if (shown === undefined) throw new ApiError(404, NOT_IN_APP);
  return method === "GET" ? withoutHidden(shown) : shown;
}

export const api = {
  slides: () => request<Slide[]>("/slides"),
  history: () => request<History>("/history"),
  weather: () => request<Weather>("/weather"),
  air: () => request<Air>("/air"),
  doctors: (specialty?: string, openNow?: boolean, area?: string) =>
    request<Doctor[]>("/doctors", { params: { specialty, open_now: openNow ? "true" : undefined, area: area || undefined } }),
  submitEvent: (body: unknown) => request<{ reference: string }>("/events/submit", { body }),
  trips: () => request<Trip[]>("/trips"),
  trip: (slug: string) => request<Trip>(`/trips/${encodeURIComponent(slug)}`),
  tripWeather: (slug: string) => request<TripWeather>(`/trips/${encodeURIComponent(slug)}/weather`),
  ads: (placement: AdPlacement) => request<SponsoredAd[]>("/ads", { params: { placement } }),
  siteConfig: () => request<{ adsense: AdSenseConfig }>("/site-config"),
  numbers: () => request<EssentialNumber[]>("/essential-numbers"),
  notices: () => request<{ current: Notice[]; upcoming: Notice[] }>("/notices"),
  events: (days = 60, area?: string) => request<EventOccurrence[]>("/events", { params: { days, area: area || undefined } }),
  jobs: () => request<Job[]>("/jobs"),
  postJob: (body: unknown) => request<{ reference: string }>("/jobs", { body }),
  news: (section: NewsSection, lang?: string, limit = 30) => request<News>("/news", { params: { section, lang, limit } }),
  articles: () => request<ArticleCard[]>("/articles"),
  article: (slug: string) => request<Article>(`/articles/${encodeURIComponent(slug)}`),
  pushConfig: () => request<PushConfig>("/push/config"),
  pushStatus: (endpoint: string) => request<{ subscribed: boolean; topics: string[]; lang: string | null; area: string | null }>("/push/status", { body: { endpoint } }),
  /** `area`: in a city, the area this phone chose; notices for other areas are not sent to it. */
  pushSubscribe: (sub: PushSubscriptionJSON, topics: string[], lang: string, area?: string) =>
    request<void>("/push/subscribe", { body: { endpoint: sub.endpoint, keys: sub.keys, topics, lang, area: area || null } }),
  pushUnsubscribe: (endpoint: string) => request<void>("/push/unsubscribe", { body: { endpoint } }),
  pushRenew: (old_endpoint: string, sub: PushSubscriptionJSON) => request<void>("/push/renew", { body: { old_endpoint, ...sub } }),
  /** Without a market: the town's own market. */
  marketPrices: (days = 30, commodity = "tomato", market?: string) => request<MarketPrices>("/market-prices", { params: { days, commodity, market } }),
  commodities: (market?: string) => request<Commodity[]>("/commodities", { params: { market } }),
  markets: () => request<Market[]>("/markets"),
  priceAlerts: (endpoint: string) => request<PriceAlert[]>("/push/price-alerts/list", { body: { endpoint } }),
  addPriceAlert: (body: { endpoint: string; commodity: string; market: string; direction: "above" | "below"; amount?: number; once_available?: boolean }) =>
    request<PriceAlert>("/push/price-alerts", { body }),
  deletePriceAlert: (id: number, endpoint: string) => request<void>(`/push/price-alerts/${id}/delete`, { body: { endpoint } }),
  contributePhoto: (form: FormData) => request<{ reference: string }>("/photo-contributions", { form }),
  categories: (group?: Group) => request<Category[]>("/categories", { params: { group } }),
  places: (params: { q?: string; category?: string[]; group?: Group; limit?: number; offset?: number; verified?: string; open_now?: string; near_lat?: number; near_lng?: number; radius_km?: number; mapped?: string; sort?: string; area?: string }) =>
    request<{ items: PlaceCard[]; total: number }>("/places", { params }),
  place: (slug: string) => request<PlaceDetail>(`/places/${encodeURIComponent(slug)}`),
  screenings: (theatre?: string) => request<Screening[]>("/screenings", { params: { theatre } }),
  busRoutes: (q?: string) => request<BusRoute[]>("/bus-routes", { params: { q } }),
  busRoute: (slug: string) => request<BusRoute>(`/bus-routes/${encodeURIComponent(slug)}`),
  submit: (body: { kind: string; place_slug?: string; message: string; reply_contact?: string; website?: string }) =>
    request<{ reference: string }>("/submissions", { body }),
  apply: (body: unknown) => request<MerchantDraft>("/merchant/applications", { body }),
  draft: (token: string) => request<MerchantDraft>(`/merchant/drafts/${encodeURIComponent(token)}`),
  approveDraft: (token: string) =>
    request<MerchantDraft>(`/merchant/drafts/${encodeURIComponent(token)}/approve`, { method: "POST" }),
};
