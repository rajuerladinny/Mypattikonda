import { IN_APP, isHealthPath } from "./inApp";
import { useQuery } from "@tanstack/react-query";
import { request } from "./api";
import { useOoru } from "./ooru";

/** Which sections have published content. Menus, shortcuts and Home hide a section while it is
 *  still empty, so visitors never land on a blank page. The page itself still opens, and its link comes
 *  back by itself with the first entry. Empty pages people can post on are listed apart in the footer
 *  ("Be the first"), or nobody could ever make the first post. "Missing" and "Blood donors" always
 *  stay: they are for asking for help, and "nobody is missing" is an answer. */
export type Sections = Record<string, number>;

const KEY_FOR: Record<string, string> = {
  "/shops": "shops", "/temples": "temples", "/visit": "visit", "/education": "education", "/cinemas": "cinemas",
  "/services": "services", "/doctors": "doctors", "/events": "events", "/jobs": "jobs", "/learn": "learn",
  "/stories": "stories", "/towns": "towns", "/exams": "exams", "/market-prices": "prices", "/news": "news",
  "/news/cricket": "cricket", "/news/cinema": "cinema", "/news/tech": "tech_news", "/news/jobs": "job_news", "/news/agri": "agri_news", "/news/health": "health_news", "/buses": "bus_times", "/trains": "trains", "/holidays": "holidays", "/deadlines": "deadlines", "/polls": "polls",
  "/issues": "issues", "/notices": "notices", "/updates": "updates", "/this-week": "this_week", "/board": "board", "/ask": "questions",
  "/property": "property", "/rentals": "rentals", "/home-services": "home_services", "/local-news": "local_news", "/wishes": "wishes",
  "/sports": "sports", "/offers": "offers", "/weddings": "weddings", "/banks": "banks", "/guides": "guides", "/metro": "metro", "/play": "play", "/get-a-website": "studio", "/photo-contest": "contest", "/quiz": "quiz", "/gold": "gold", "/instagram": "instagram", "/mantralayam-route": "mantralayam_route",
};

/** Pages that exist only in some towns (the metro, in Bengaluru), or once an admin switches them on (Padham). */
const ONLY_SOME_TOWNS = new Set(["metro", "play", "studio", "contest", "quiz", "gold", "instagram", "mantralayam_route"]); // gold: once a jeweller gives a rate

/** Farm pages don't fit a city (Bengaluru); they stay out of its menus and Home. */
export const FARM_PAGES = new Set(["/farmers", "/agri", "/farm-hire"]);

/** Pages anyone can add to. While empty they are in the footer's "Be the first" list only. */
export const CAN_POST = ["/ask", "/board", "/property", "/jobs", "/events", "/buses", "/issues", "/wishes"];

/** Temples, pilgrim routes and festivals of Andhra Pradesh and its neighbours, not offered far from them (Gurugram).
 *  The server keeps the same list for search engines: SOUTH in backend/app/seo.py. */
const SOUTH = new Set(["/tirumala", "/pilgrimage", "/mantralayam-route", "/temple-trip", "/sankranti", "/shivaratri", "/ugadi"]);

export function useSections() {
  const { town } = useOoru();
  const city = town.kind === "city", far = town.second_lang === "hi";
  const q = useQuery({ queryKey: ["sections"], queryFn: () => request<Sections>("/sections"), staleTime: 5 * 60_000 });
  const data = q.data;
  /** True unless we know the section is empty (while loading, everything shows). */
  const has = (path: string) => {
    if (IN_APP && isHealthPath(path)) return false;
    if (city && FARM_PAGES.has(path.split("?")[0])) return false;
    if (far && SOUTH.has(path)) return false;
    if (path === "/near") return !!town.city_list; // the list of all its places, by area
    if (path === "/buses" && town.slug === "bengaluru") return true; // a trip planner and the BMTC and metro links, with no timetable of ours
    if (path === "/buses" && data?.bus_stops) return true; // no times yet, but the stands and stations on the town's map
    const key = KEY_FOR[path.split("?")[0]];
    if (key && ONLY_SOME_TOWNS.has(key)) return (data?.[key] ?? 0) > 0; // never shown while loading
    return !data || !key || (data[key] ?? 1) > 0;
  };
  return { data, has };
}

/** Where the 🎮 Games button goes: the first game an admin has switched on, or null while none is. */
export function gamesPath(has: (path: string) => boolean): string | null {
  return ["/play", "/quiz", "/photo-contest"].find((g) => has(g)) ?? null;
}
