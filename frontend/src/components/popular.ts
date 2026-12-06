import { useQuery } from "@tanstack/react-query";
import { request } from "../api";

export interface Popular { pages: { path: string; views: number }[]; total: number; quiet: string[] }

/** This town's sections by visits (30 days) and its quiet sections (60 days), from /api/site/popular-pages. */
export function usePopular() {
  return useQuery({ queryKey: ["popular-pages"], staleTime: 3600_000, retry: false, queryFn: () => request<Popular>("/site/popular-pages") });
}

/** Most-visited first (once a town has `enough` visits), quiet sections last; otherwise the order given. */
export function byUse<T extends { to: string }>(items: T[], p: Popular | undefined, enough = 100): T[] {
  if (!p) return items;
  const views = new Map(p.total >= enough ? p.pages.map((x) => [x.path, x.views]) : []);
  const quiet = new Set(p.quiet);
  const rank = (t: T) => (quiet.has(t.to) ? 1 : 0);
  return items.map((t, i) => ({ t, i })).sort((a, b) => rank(a.t) - rank(b.t) || (views.get(b.t.to) ?? 0) - (views.get(a.t.to) ?? 0) || a.i - b.i).map((x) => x.t);
}
