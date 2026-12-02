import { useQuery } from "@tanstack/react-query";
import { request } from "./api";

/** Which sections have published content. Menus, shortcuts and Home hide a section while it is
 *  still empty, so visitors never land on a blank page. The footer always lists every page. */
export type Sections = Record<string, number>;

const KEY_FOR: Record<string, string> = {
  "/shops": "shops", "/temples": "temples", "/visit": "visit", "/education": "education", "/cinemas": "cinemas",
  "/services": "services", "/doctors": "doctors", "/events": "events", "/jobs": "jobs", "/learn": "learn",
  "/stories": "stories", "/towns": "towns", "/exams": "exams", "/market-prices": "prices", "/news": "news",
  "/news/cricket": "cricket", "/news/cinema": "cinema", "/buses": "bus_times", "/sports": "sports", "/offers": "offers", "/weddings": "weddings", "/banks": "banks", "/guides": "guides",
};

export function useSections() {
  const q = useQuery({ queryKey: ["sections"], queryFn: () => request<Sections>("/sections"), staleTime: 5 * 60_000 });
  const data = q.data;
  /** True unless we know the section is empty (while loading, everything shows). */
  const has = (path: string) => {
    const key = KEY_FOR[path.split("?")[0]];
    return !data || !key || (data[key] ?? 1) > 0;
  };
  return { data, has };
}
