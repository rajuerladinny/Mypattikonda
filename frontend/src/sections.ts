import { useQuery } from "@tanstack/react-query";
import { request } from "./api";
import { useOoru } from "./ooru";

/** Which sections have published content. Menus, shortcuts and Home hide a section while it is
 *  still empty, so visitors never land on a blank page. The footer always lists every page. */
export type Sections = Record<string, number>;

const KEY_FOR: Record<string, string> = {
  "/shops": "shops", "/temples": "temples", "/visit": "visit", "/education": "education", "/cinemas": "cinemas",
  "/services": "services", "/doctors": "doctors", "/events": "events", "/jobs": "jobs", "/learn": "learn",
  "/stories": "stories", "/towns": "towns", "/exams": "exams", "/market-prices": "prices", "/news": "news",
  "/news/cricket": "cricket", "/news/cinema": "cinema", "/news/tech": "tech_news", "/news/jobs": "job_news", "/news/agri": "agri_news", "/news/health": "health_news", "/buses": "bus_times", "/sports": "sports", "/offers": "offers", "/weddings": "weddings", "/banks": "banks", "/guides": "guides", "/metro": "metro", "/play": "play", "/get-a-website": "studio", "/photo-contest": "contest", "/quiz": "quiz", "/gold": "gold", "/instagram": "instagram", "/mantralayam-route": "mantralayam_route",
};

/** Pages that exist only in some towns (the metro, in Bengaluru), or once an admin switches them on (Padham). */
const ONLY_SOME_TOWNS = new Set(["metro", "play", "studio", "contest", "quiz", "gold", "instagram", "mantralayam_route"]); // gold: once a jeweller gives a rate

/** Farm pages don't fit a city (Bengaluru); they stay out of its menus and Home. */
export const FARM_PAGES = new Set(["/farmers", "/agri", "/farm-hire"]);

export function useSections() {
  const city = useOoru().town.kind === "city";
  const q = useQuery({ queryKey: ["sections"], queryFn: () => request<Sections>("/sections"), staleTime: 5 * 60_000 });
  const data = q.data;
  /** True unless we know the section is empty (while loading, everything shows). */
  const has = (path: string) => {
    if (city && FARM_PAGES.has(path.split("?")[0])) return false;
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
