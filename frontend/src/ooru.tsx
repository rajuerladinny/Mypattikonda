import { FROM_APP_ICON } from "./inApp";
import { useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import { request } from "./api";

/* Mana Ooru ("our town"): one app serving several towns. Every API call says which town it is for
   (the X-Location header, added by api.request); this context gives components the town's name and
   details. Phase 1 keeps the chosen town on the phone; phase 2 moves it into the address (/adoni/...). */

export const DEFAULT_OORU = "pattikonda";
const STORE = "mana-ooru";

export interface Ooru {
  slug: string;
  name_en: string;
  name_te: string;
  district: string;
  district_te: string | null;
  state: string;
  kind?: "town" | "city";
  city_list?: boolean; // it has a list of all its places (data/places/city)
  centre?: { lat: number; lon: number } | null; // the centre of that list
  metro?: boolean; // it has a metro
  second_lang?: "te" | "kn" | "hi"; // hi: Hindi names only, the pages are in English
  status?: "draft" | "published";
  is_default?: boolean;
  latitude?: number;
  longitude?: number;
  mandi_market?: string;
  /** Changes when the town's emblem changes (see components/Logo). */
  logo_v?: string;
}

/** Shown until /api/location answers, so the default town never flashes a blank name. */
const KNOWN: Record<string, Ooru> = {
  pattikonda: { slug: "pattikonda", name_en: "Pattikonda", name_te: "పత్తికొండ", district: "Kurnool", district_te: "కర్నూలు",
    state: "Andhra Pradesh", latitude: 15.39542, longitude: 77.5014, mandi_market: "Pattikonda", kind: "town", city_list: true, second_lang: "te" },
};

const SLUG = /^[a-z][a-z0-9-]{1,39}$/;
/** First parts of addresses that are pages, never towns (a town can't be named after one). */
export const RESERVED = new Set(["about", "stories", "contact", "report", "instagram", "search", "shops", "places", "education", "cinemas",
  "buses", "news", "learn", "market-prices", "temples", "visit", "emergency", "weather", "doctors", "privacy",
  "services", "notices", "updates", "alerts", "events", "jobs", "map", "share-photos", "list-your-shop", "your-shop", "send-timings", "terms", "posters",
  "today", "wishes", "board", "rentals", "property", "plots", "links", "blood", "schemes", "exams", "towns", "owner", "ad-report", "clinic-token", "this-week", "trains", "pilgrimage", "temple-trip", "trips", "sankranti", "shivaratri", "ugadi", "distance", "issues", "tirumala", "mantralayam-route", "tech", "agri", "nipah", "90s", "neighbourhood", "home-services", "feedback", "deadlines", "metro", "play", "quiz", "me", "invite", "photo-contest", "get-a-website", "society", "timings", "holidays", "local-news", "sports", "offers", "shopping-list",
  "advertise", "weddings", "farmers", "farm-hire", "banks", "directory", "guides", "ask", "missing", "polls", "admin",
  "api", "media", "assets", "icons"]);

const CHOSEN = "mana-town-chosen";
/** The Android app opened for the first time: nobody has said which town they want, and the plain address is only the
 *  default one. A website visitor came to a town's page, so they aren't asked. */
export function askForTown(): boolean {
  try {
    return FROM_APP_ICON && !stored() && !localStorage.getItem(CHOSEN);
  } catch { return false; }
}

function stored(): string | null {
  try { return localStorage.getItem(STORE); } catch { return null; }
}

function remember(slug: string) {
  try {
    if (slug === DEFAULT_OORU) localStorage.removeItem(STORE); else localStorage.setItem(STORE, slug);
  } catch { /* private mode: the choice lasts for this visit */ }
}

/** Which town this page is for. Other towns live under their own address (/adoni/buses); the default
 *  town keeps the plain addresses (/buses), so existing links and search rankings stay as they are.
 *  The server also writes the town into the page (<meta name="ooru">), which settles any doubt. */
function detect(): string {
  try {
    const meta = document.querySelector('meta[name="ooru"]')?.getAttribute("content");
    if (meta && SLUG.test(meta)) return meta;
    const first = window.location.pathname.split("/")[1]?.toLowerCase() ?? "";
    if (first && SLUG.test(first) && !RESERVED.has(first)) return first;
    const old = new URLSearchParams(window.location.search).get("ooru")?.toLowerCase(); // phase 1 links
    if (old && SLUG.test(old)) return old;
  } catch { /* fall through */ }
  return DEFAULT_OORU;
}

let current = detect();

/** The town's details as the server wrote them into this page, if they are for this town (a saved offline page may not be). */
const inPage: Ooru | undefined = (() => {
  try {
    const t = JSON.parse(document.getElementById("ooru-town")?.textContent ?? "null") as Ooru | null;
    return t?.slug === current ? t : undefined;
  } catch { return undefined; }
})();

let known: Ooru | undefined = inPage ?? KNOWN[current];
/** The centre of this town, from the server's details (so a new town needs nothing here); null until they are known. */
export function townCentre(): { lat: number; lon: number } | null {
  if (known?.centre) return known.centre;
  return known?.latitude && known.longitude ? { lat: known.latitude, lon: known.longitude } : null;
}

/** When the server made this page (see pageData.ts); 0 when it doesn't say, so its answers count as old. */
const pageMadeAt: number = (() => {
  try {
    const at = (JSON.parse(document.getElementById("page-data")?.textContent ?? "null") as { at?: number } | null)?.at;
    return typeof at === "number" ? Math.min(at, Date.now()) : 0;
  } catch { return 0; }
})();
if (current !== DEFAULT_OORU) remember(current);

/** Opening the plain home page on a phone that chose another town goes to that town's home, like
 *  delivery apps remember your area. Deep links (/buses) are left alone: they are the default town's. */
export function redirectToRememberedTown(): boolean {
  const s = stored();
  const url = new URL(window.location.href);
  // Only Android launch shortcuts follow the saved city. Shared web links keep their own town.
  const shortcut = url.searchParams.get("source") === "android-shortcut"
    && ["/shops", "/doctors", "/buses", "/this-week"].includes(url.pathname);
  if (current === DEFAULT_OORU && (url.pathname === "/" || shortcut) && s && s !== DEFAULT_OORU
      && SLUG.test(s) && !RESERVED.has(s) && !url.searchParams.has("ooru")) {
    window.location.replace(`/${s}${url.pathname}${url.search}${url.hash}`);
    return true;
  }
  return false;
}

/** The town slug every API call is made for. */
export function ooruSlug(): string {
  return current;
}

/** "" for the default town, "/adoni" for others: the router's basename. */
export function ooruBase(slug = current): string {
  return slug === DEFAULT_OORU ? "" : `/${slug}`;
}

/** A page address in this town, for plain <a> links and anything outside the router. */
export function townPath(path: string): string {
  return `${ooruBase()}${path === "/" && ooruBase() ? "/" : path}`;
}

/** Full address of a page in this town, for sharing. */
export function siteUrl(path: string): string {
  return `${window.location.origin}${townPath(path)}`;
}

/** For URLs the browser fetches by itself (images, beacons) where no header can be added. */
export function withOoru(url: string): string {
  if (current === DEFAULT_OORU) return url;
  return `${url}${url.includes("?") ? "&" : "?"}ooru=${encodeURIComponent(current)}`;
}

/** Switch town: remembered on this phone, then that town's home page, fresh, so no other town's data
 *  stays on screen. */
export function chooseOoru(slug: string) {
  remember(slug);
  try { localStorage.setItem(CHOSEN, "1"); } catch { /* private mode */ }
  window.location.assign(slug === DEFAULT_OORU ? "/" : `/${slug}/`);
}

interface Ctx { town: Ooru; ready: boolean; towns: Ooru[]; choose: (slug: string) => void }
const OoruContext = createContext<Ctx | null>(null);

export function OoruProvider({ children }: { children: ReactNode }) {
  const slug = current;
  const here = useQuery({
    queryKey: ["ooru", slug],
    staleTime: 30 * 60_000,
    retry: (n, err) => (err as { status?: number }).status !== 404 && n < 2,
    queryFn: () => request<Ooru>("/location"),
    initialData: inPage,
    initialDataUpdatedAt: pageMadeAt, // shown at once; checked in the background when the page is a saved copy
  });
  if (here.data) known = here.data; // before the pages below are drawn
  const list = useQuery({
    queryKey: ["ooru-list"],
    staleTime: 30 * 60_000,
    queryFn: () => request<Ooru[]>("/locations"),
  });
  // A remembered town that no longer exists: go back to the default rather than show errors everywhere.
  useEffect(() => {
    if ((here.error as { status?: number } | null)?.status === 404 && slug !== DEFAULT_OORU) chooseOoru(DEFAULT_OORU);
  }, [here.error, slug]);
  const choose = useCallback((s: string) => { if (s !== slug) chooseOoru(s); }, [slug]);
  const value = useMemo<Ctx>(() => ({
    town: here.data ?? KNOWN[slug] ?? { slug, name_en: "", name_te: "", district: "", district_te: null, state: "" },
    ready: here.isSuccess,
    towns: list.data ?? [],
    choose,
  }), [here.data, here.isSuccess, list.data, slug, choose]);
  return <OoruContext.Provider value={value}>{children}</OoruContext.Provider>;
}

export function useOoru(): Ctx {
  const ctx = useContext(OoruContext);
  if (!ctx) throw new Error("useOoru outside OoruProvider");
  return ctx;
}

const STATES: Record<string, Partial<Record<"te" | "kn", string>>> = {
  "Andhra Pradesh": { te: "ఆంధ్రప్రదేశ్", kn: "ಆಂಧ್ರ ಪ್ರದೇಶ" }, Karnataka: { te: "కర్ణాటక", kn: "ಕರ್ನಾಟಕ" },
};

/** "Kurnool district · Andhra Pradesh", "కర్నూలు జిల్లా · ఆంధ్రప్రదేశ్", "ಬೆಂಗಳೂರು ನಗರ ಜಿಲ್ಲೆ · ಕರ್ನಾಟಕ". */
export function districtLine(town: Ooru, lang: "en" | "te" | "kn"): string {
  if (!town.district) return ""; // not known yet: never another town's
  if (lang === "en") return `${town.district} district · ${town.state}`;
  const word = lang === "kn" ? "ಜಿಲ್ಲೆ" : "జిల్లా";
  return `${town.district_te ?? town.district} ${word} · ${STATES[town.state]?.[lang] ?? town.state}`;
}


/** Straight-line distance in km between two points (for "nearest town"). */
export function kmBetween(a: { latitude?: number; longitude?: number }, b: { latitude: number; longitude: number }): number {
  const rad = Math.PI / 180, lat1 = (a.latitude ?? 0) * rad, lat2 = b.latitude * rad;
  const h = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(((b.longitude - (a.longitude ?? 0)) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
