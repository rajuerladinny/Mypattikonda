import { popularOf } from "./cityText";
import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import { matchesLocalCategory } from "./localRetail";
import { HERE_ID, bandFor, forServer, metresBetween, type Locality, type Placed } from "./myApartment";
import type { PositionSource } from "./areaData";

/* Lists for a starting point anywhere in the city (Bengaluru, Hyderabad), from the server's whole-city list (/api/nearby): OpenStreetMap and
   Overture positions plus the hand-checked area lists. Distances are straight-line from the starting point. */

export type CityRow = {
  id: string; name: string; category: string; type: string; list: string; area: string | null; area_local?: string;
  lat: number; lon: number; pos: PositionSource; acc: number | null; dist: number; band: number; curated: boolean;
  kind?: string; // hospitals: which group (backend area_answers.CARE)
};
/** The area a place is in, in the town's own language on its Kannada or Telugu pages (English where we have no such name). */
export const areaOf = (r: Pick<CityRow, "area" | "area_local">, local: boolean) => (local && r.area_local) || r.area;

type Summary = { counts: Record<string, number>; nearest: Record<string, CityRow>; total: number; covered: boolean };

/** The server measures from the phone's rounded position (forServer); the phone measures again from the exact one. */
const measured = (origin: Placed, r: CityRow): CityRow => {
  if (origin.id !== HERE_ID) return r;
  const dist = Math.round(metresBetween(origin, r));
  return { ...r, dist, band: bandFor(dist) };
};

/** Per category: how many places are within the radius (km) of the starting point, and the nearest one. */
export function useCitySummary(origin: Placed | null, radius: number) {
  return useQuery({
    queryKey: ["nearby-summary", origin && forServer(origin), radius],
    enabled: !!origin,
    staleTime: 10 * 60_000,
    queryFn: () => request<Summary>("/nearby/summary", { params: { ...forServer(origin!), radius: radius * 1000 } }),
    select: useCallback((s: Summary) => ({ ...s, nearest: Object.fromEntries(Object.entries(s.nearest).map(([c, r]) => [c, measured(origin!, r)])) }), [origin]),
  });
}

/** The categories a list filter ("shops", "education", "pharmacies"…) covers, of those found around the point. */
export const cityCategories = (filter: string, counts: Record<string, number>) =>
  Object.keys(counts).filter((c) => matchesLocalCategory(filter, c)).sort();

/** Places of a list filter within the radius (km), nearest first. */
export function useCityPlaces(origin: Placed | null, filter: string, radius: number) {
  const summary = useCitySummary(origin, radius);
  const cats = cityCategories(filter, summary.data?.counts ?? {});
  const places = useQuery({
    queryKey: ["nearby", origin && forServer(origin), radius, cats.join(",")],
    enabled: !!origin && cats.length > 0,
    staleTime: 10 * 60_000,
    queryFn: () => request<{ places: CityRow[] }>("/nearby", {
      params: { ...forServer(origin!), radius: radius * 1000, category: cats.join(","), limit: 1000 },
    }).then((r) => r.places),
    select: useCallback((rows: CityRow[]) => origin?.id === HERE_ID ? rows.map((r) => measured(origin, r)).sort((a, b) => a.dist - b.dist) : rows, [origin]),
  });
  const loading = summary.isLoading || (cats.length > 0 && places.isLoading);
  return { rows: cats.length ? places.data ?? [] : [], loading, failed: summary.isError || places.isError };
}

/** A hospital, medical shop, bank and the bus station near the starting point, by name (the server chooses: area_answers.py). */
export function useCloseBy(origin: Placed | null) {
  return useQuery({
    queryKey: ["nearby-close", origin && forServer(origin)],
    enabled: !!origin,
    staleTime: 10 * 60_000,
    queryFn: () => request<{ places: CityRow[] }>("/nearby/close", { params: forServer(origin!) }).then((r) => r.places),
    select: useCallback((rows: CityRow[]) => rows.map((r) => measured(origin!, r)), [origin]),
  });
}

/** The city's neighbourhoods for "Choose your area", loaded the first time the picker opens. */
type CityAreas = { localities: Locality[]; popular?: string[] };
const useAreas = <T,>(enabled: boolean, select: (r: CityAreas) => T) =>
  useQuery({ queryKey: ["localities"], enabled, staleTime: Infinity, queryFn: () => request<CityAreas>("/localities"), select });
const areasOf = (r: CityAreas) => r.localities;
const popularIn = (r: CityAreas) => popularOf(r.localities, r.popular);

export function useLocalities(enabled: boolean) {
  return useAreas(enabled, areasOf);
}

/** The well-known areas of this town, chosen by the server. */
export function usePopularAreas(enabled: boolean): Locality[] {
  return useAreas(enabled, popularIn).data ?? [];
}

/** Names that mean the same area ("K R Puram", "Krishnarajapuram") compare equal. */
const fold = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[\s.\-'’]+/g, "");

/** Neighbourhoods matching what was typed (English or the city's language), names starting with it first. */
export function findAreas(all: readonly Locality[], term: string, max = 8): Locality[] {
  const q = fold(term);
  if (q.length < 2) return [];
  const local = (l: Locality) => l.name_local ?? l.name_kn;
  const hits = all.filter((l) => fold(l.name).includes(q) || (local(l) && fold(local(l)!).includes(q)));
  const starts = (l: Locality) => (fold(l.name).startsWith(q) || (!!local(l) && fold(local(l)!).startsWith(q)) ? 0 : 1);
  return hits.sort((a, b) => starts(a) - starts(b) || a.name.length - b.name.length || a.name.localeCompare(b.name)).slice(0, max);
}

/** Well-known areas offered before anything is typed (only those in the city's list are shown). */
export const POPULAR_AREAS = ["Whitefield", "KR Puram", "Hoodi", "Marathahalli", "Indiranagar", "Koramangala",
  "HSR Layout", "Electronic City", "Hebbal", "Yelahanka", "Jayanagar", "Malleshwaram"];
