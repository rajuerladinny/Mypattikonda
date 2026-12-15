import kodigehalli from "../../../data/places/kodigehalli.json" with { type: "json" };

/* The Kodigehalli local reference list lives in data/places/kodigehalli.json, the single source shared with the
   server (which loads it into the area_places table and serves live positions at /api/area-places). The site
   bundles the same file so lists show instantly and offline. See data/places/README.md. */

export type PositionSource = "editor" | "residents" | "pilot" | "osm" | "overture" | "estimate";
export type LocalRow = {
  id: string; name: string; category: string; type: string; area: string; band: number; list: string;
  lat?: number; lon?: number; pos?: PositionSource; acc?: number; batch?: number; note?: string;
  /** Found only by its name in the map data: shown once residents (or an editor) confirm it. */
  check?: boolean;
};

export const AREA = kodigehalli as unknown as {
  area: string; town: string; anchor: { name: string; lat: number; lon: number }; notes: string[]; places: LocalRow[];
};

export const rowsOf = (list: string): readonly LocalRow[] => AREA.places.filter((p) => p.list === list && !p.check);

/** Apartments waiting for residents to confirm them (see ApartmentChecks); the server says which are confirmed. */
export const CHECK_ROWS: readonly LocalRow[] = AREA.places.filter((p) => p.check);
