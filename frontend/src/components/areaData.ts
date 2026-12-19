import { useEffect, useSyncExternalStore } from "react";
// The site build turns this into the near half (slimAreaLists in vite.config.ts); Node (tests) reads the whole file.
import kodigehalli from "../../../data/places/kodigehalli.json" with { type: "json" };

/* The Kodigehalli local reference list lives in data/places/kodigehalli.json, the single source shared with the
   server (which loads it into the area_places table and serves live positions at /api/area-places). The site
   bundles the same file so lists show instantly and offline. See data/places/README.md.

   The bundle is split in two (see slimAreaLists in vite.config.ts): places within 3 km of Sowmya Sankalp, plus every
   apartment, come with the page; the rest (about 60%) load only when a page asks for them with useFarPlaces(true):
   the 5 km view, a starting point away from Sowmya Sankalp, search, coverage and the offline copy. The lists below
   are filled in place when they arrive, and every list hook re-renders. */

export type PositionSource = "owner" | "photo" | "editor" | "residents" | "pilot" | "osm" | "overture" | "estimate";
export type LocalRow = {
  id: string; name: string; category: string; type: string; area: string; band: number; list: string;
  lat?: number; lon?: number; pos?: PositionSource; acc?: number; batch?: number; note?: string;
  /** Found only by its name in the map data: shown once residents (or an editor) confirm it. */
  check?: boolean;
};

export const AREA = kodigehalli as unknown as {
  area: string; town: string; anchor: { name: string; lat: number; lon: number }; notes: string[]; places: LocalRow[];
};

const lists: Record<string, LocalRow[]> = {};
/** The shown rows of one list. The same array is extended when the far places arrive. */
export const rowsOf = (list: string): readonly LocalRow[] =>
  (lists[list] ??= AREA.places.filter((p) => p.list === list && !p.check));

/** Apartments waiting for residents to confirm them (see ApartmentChecks); the server says which are confirmed. */
export const CHECK_ROWS: LocalRow[] = AREA.places.filter((p) => p.check);

let version = 0;
let far: Promise<void> | undefined;
const subscribers = new Set<() => void>();
const afterFar: ((rows: readonly LocalRow[]) => void)[] = [];

/** For lists built from these rows elsewhere (localRetail, the search index): called once with the far rows. */
export const onFarPlaces = (f: (rows: readonly LocalRow[]) => void) => { afterFar.push(f); };
export const farPlacesLoaded = () => version > 0;

export function loadFarPlaces(): Promise<void> {
  return far ??= import("../../../data/places/kodigehalli.json?far").then((m) => {
    const rows = (m.default as unknown as { places: LocalRow[] }).places;
    AREA.places.push(...rows);
    for (const p of rows) if (p.check) CHECK_ROWS.push(p); else lists[p.list]?.push(p);
    for (const f of afterFar) f(rows);
    version++;
    subscribers.forEach((f) => f());
  }, (e) => { far = undefined; throw e; });
}

const subscribe = (f: () => void) => { subscribers.add(f); return () => { subscribers.delete(f); }; };
/** Re-renders when the far places arrive; with need, asks for them. Returns a number to put in memo deps. */
export function useFarPlaces(need = false): number {
  const v = useSyncExternalStore(subscribe, () => version, () => version);
  useEffect(() => { if (need) loadFarPlaces().catch(() => { /* offline: the near list still shows */ }); }, [need]);
  return v;
}
