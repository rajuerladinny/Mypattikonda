import { useCallback, useEffect, useMemo, useState } from "react";
import { localRetail } from "./localRetail";
import { CHECK_ROWS, useFarPlaces, type LocalRow } from "./areaData";
import { request } from "../api";
import { ooruSlug, townCentre } from "../ooru";
import { HERE_ID, WAIT_FOR_TAP } from "./savedLocation";

/* "My apartment" for the Kodigehalli lists. Distances were measured from one point, Sowmya Sankalp. When a resident
   picks another apartment that has an OpenStreetMap position, places that also have one are re-measured from it
   (straight line, rounded to the same 100 m / 250 m steps). Places without a position keep their Sowmya Sankalp
   distance and are marked as such. No positions come from Google Maps. */

export type Origin = { id: string; name: string; band: number; lat?: number; lon?: number; name_kn?: string; name_local?: string };
export type Placed = Origin & { lat: number; lon: number };
export const hasPosition = (o: Origin): o is Placed => typeof o.lat === "number" && typeof o.lon === "number";
export const ANCHOR: Placed = { id: "sowmya-sankalp", name: "Sowmya Sankalp", band: 0, lat: 13.004874, lon: 77.730565 };

type Row = { id: string; name: string; category: string; band: number };
type Located = Row & { lat: number; lon: number };
export const isLocated = (s: object): s is Located => typeof (s as { lat?: unknown }).lat === "number";

/* Best known positions from the server's area list (/api/area-places), by list id: [lat, lon, source, metres].
   A position saved on the site by people standing at a place ("I'm here") wins over the bundled file's.
   Loaded once per page and refreshed after a save. */
export type Positions = Record<string, [number, number, string?, number?]>;
let saved: Positions = {};
let confirmedIds: string[] = [];
let addedRows: LocalRow[] = []; // apartments residents added on the site and confirmed (not in the bundled file)
let goneIds = new Set<string>(); // places residents (three phones) or an editor reported closed / not there: left out everywhere
let loading: Promise<void> | null = null;
const POS_EVENT = "mana-ooru-positions";

export function refreshPositions(): Promise<void> {
  loading = request<{ positions: Positions; confirmed?: string[]; added?: LocalRow[]; gone?: string[] }>("/area-places?area=kodigehalli")
    .then((p) => { saved = p?.positions ?? {}; confirmedIds = p?.confirmed ?? []; addedRows = p?.added ?? []; goneIds = new Set(p?.gone ?? []); })
    .catch(() => { /* offline: keep what we have */ })
    .finally(() => window.dispatchEvent(new Event(POS_EVENT)));
  return loading;
}

/** Saved positions, re-rendering when they arrive or change. */
export function usePositions(): Positions {
  const [pos, setPos] = useState<Positions>(saved);
  useEffect(() => {
    const sync = () => setPos(saved);
    window.addEventListener(POS_EVENT, sync);
    sync(); // they may have arrived after this was drawn and before it listened
    if (!loading) void refreshPositions();
    return () => window.removeEventListener(POS_EVENT, sync);
  }, []);
  return pos;
}

/** Apartments found only by name that residents (or an editor) have confirmed: they join the lists like any other. */
export function useConfirmedRows(): LocalRow[] {
  const [got, setGot] = useState({ ids: confirmedIds, added: addedRows });
  useEffect(() => {
    const sync = () => setGot((now) => (now.ids === confirmedIds && now.added === addedRows ? now : { ids: confirmedIds, added: addedRows }));
    window.addEventListener(POS_EVENT, sync);
    sync(); // as above: otherwise a confirmed apartment is unknown here, and its list measures from Sowmya Sankalp
    if (!loading) void refreshPositions();
    return () => window.removeEventListener(POS_EVENT, sync);
  }, []);
  // A new array when the far places arrive, so every list built from it is measured again.
  const far = useFarPlaces();
  // Bundled "check" rows residents confirmed, then apartments residents added on the site.
  return useMemo(() => [...CHECK_ROWS.filter((r) => got.ids.includes(r.id)), ...got.added], [got, far]);
}

/** Rows with the saved positions applied, leaving out places reported closed or not there. */
export function withPositions<T extends { id: string }>(rows: readonly T[], pos: Positions): T[] {
  return rows.filter((s) => !goneIds.has(s.id)).map((s) => {
    const p = pos[s.id];
    return p ? { ...s, lat: p[0], lon: p[1], ...(p[2] ? { pos: p[2] } : {}) } : s;
  });
}

/** Apartments a resident can pick: Sowmya Sankalp first, then every listed apartment, nearest to Sowmya Sankalp
    first (then by name). Those without a position yet can still be picked; the list then asks someone at the gate
    to save it ("I'm here"). */
export function originsWith(pos: Positions, confirmed: readonly LocalRow[] = []): Origin[] {
  const seen = new Set([ANCHOR.name.toLowerCase(), "sowmya sankalp apartment"]);
  return [
    ANCHOR,
    ...withPositions([...localRetail, ...confirmed] as unknown as readonly (Row & { lat?: number; lon?: number })[], pos)
      .filter((s) => s.category === "apartments" && !seen.has(s.name.toLowerCase()) && (seen.add(s.name.toLowerCase()), true))
      .map((s): Origin => (typeof s.lat === "number" && typeof s.lon === "number"
        ? { id: s.id, name: s.name, band: s.band, lat: s.lat, lon: s.lon } : { id: s.id, name: s.name, band: s.band }))
      .sort((a, b) => a.band - b.band || a.name.localeCompare(b.name)),
  ];
}
export const apartmentOrigins: Origin[] = originsWith({});

export function metresBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180, p1 = a.lat * r, p2 = b.lat * r;
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** The same steps the lists already use: within 100 m, then every 250 m. */
export const bandFor = (m: number) => (m <= 100 ? 100 : Math.ceil(m / 250) * 250);

/** What the server is asked about: the phone's own position rounded to about 100 m, any other starting point as it is.
    The exact position stays on the phone, which works out the distances it shows itself. */
export const forServer = (o: Placed): { lat: number; lon: number } => (o.id === HERE_ID ? roughly(o) : { lat: +o.lat.toFixed(5), lon: +o.lon.toFixed(5) });
export const roughly = (o: { lat: number; lon: number }) => ({ lat: +o.lat.toFixed(3), lon: +o.lon.toFixed(3) });

/** Rows re-measured from the chosen apartment. `fromAnchor` marks rows that keep their Sowmya Sankalp distance. */
export function fromOrigin<T extends Row>(rows: readonly T[], origin: Origin): (T & { fromAnchor?: boolean })[] {
  if (origin.id === ANCHOR.id || !hasPosition(origin)) return [...rows];
  return rows.map((s) => (isLocated(s) ? { ...s, band: s.id === origin.id ? 100 : bandFor(metresBetween(origin, s)) } : { ...s, fromAnchor: true }));
}

// Each city keeps its own starting point on the phone ("…:bengaluru", "…:hyderabad"), read at the moment of use.
const KEY_ = () => "mana-ooru-apartment:" + ooruSlug();
const EVENT = "mana-ooru-apartment";

/* "Use my location": the phone's own position as the starting point. It is kept only on this phone. */
export { HERE_ID };
const HERE_KEY_ = () => "mana-ooru-here:" + ooruSlug();
/* Set when someone goes back to the town's usual starting point: their location is then not used until they ask again. */
const ASK_KEY_ = () => WAIT_FOR_TAP + ooruSlug();
export const HERE_MAX_KM = 6; // the Kodigehalli lists reach about 5 km from Sowmya Sankalp

function readHere(): Origin | null {
  try {
    const v = JSON.parse(localStorage.getItem(HERE_KEY_()) ?? "null") as { lat: number; lon: number } | null;
    return v && typeof v.lat === "number" ? { id: HERE_ID, name: "My location", band: 0, lat: v.lat, lon: v.lon } : null;
  } catch { return null; }
}

/* Anywhere else in Bengaluru: a neighbourhood picked by name ("Choose your area") or the phone's position away from
   Kodigehalli. Lists then come from the whole-city list on the server (/api/nearby), not the bundled Kodigehalli one. */
export const CITY_CENTRE = { lat: 12.9716, lon: 77.5946 };
/** The centre of the town being looked at (from the server, like everything else about a town). */
export const cityCentre = () => townCentre() ?? CITY_CENTRE;
export const CITY_REACH_KM = 30; // the server's whole-city list answers this far from the centre
const CITY_MODE_M = 2000; // the phone this close to Sowmya Sankalp keeps the hand-checked Kodigehalli list
export const AREA_PREFIX = "area:";
const AREA_KEY_ = () => "mana-ooru-area:" + ooruSlug();
export type Locality = { name: string; name_kn?: string | null; name_local?: string | null; lat: number; lon: number };

export const inCity = (p: { lat: number; lon: number }) => metresBetween(cityCentre(), p) <= CITY_REACH_KM * 1000;
/** A starting point away from Kodigehalli: its lists come from the whole-city list. */
/** A starting point whose lists come from the whole-city list: any area chosen by name (the city list has the
    Kodigehalli places in it too), or the phone's position away from Kodigehalli. */
export const isAway = (o: Origin): boolean =>
  hasPosition(o) && (o.id.startsWith(AREA_PREFIX) || (o.id === HERE_ID && metresBetween(ANCHOR, o) > CITY_MODE_M));

function readArea(): Origin | null {
  try {
    const v = JSON.parse(localStorage.getItem(AREA_KEY_()) ?? "null") as Locality | null;
    return v && typeof v.lat === "number"
      ? { id: AREA_PREFIX + v.name.toLowerCase(), name: v.name, name_kn: v.name_kn ?? undefined, name_local: v.name_local ?? v.name_kn ?? undefined,
          band: 0, lat: v.lat, lon: v.lon } : null;
  } catch { return null; }
}

/* An area page ("Pharmacies near Hoodi") measures from its area while it is open. That is not a choice: someone who came
   from a search engine keeps the starting point they had, or none. Choosing anything on the page ends it. */
let viewing: Origin | null = null;
const changed = () => { viewing = null; window.dispatchEvent(new Event(EVENT)); };

/** Measure from this area until the returned function is called. */
export function viewArea(l: Locality): () => void {
  const mine: Origin = { id: AREA_PREFIX + l.name.toLowerCase(), name: l.name, name_kn: l.name_kn ?? undefined, name_local: l.name_local ?? l.name_kn ?? undefined, band: 0, lat: l.lat, lon: l.lon };
  viewing = mine;
  window.dispatchEvent(new Event(EVENT));
  return () => { if (viewing === mine) changed(); };
}

/** Saves a neighbourhood (from /api/localities) as the starting point. */
export function saveArea(l: Locality) {
  try {
    localStorage.setItem(AREA_KEY_(), JSON.stringify({ name: l.name, name_kn: l.name_kn ?? null, name_local: l.name_local ?? null, lat: l.lat, lon: l.lon }));
    localStorage.setItem(KEY_(), AREA_PREFIX + l.name.toLowerCase());
  } catch { /* private mode */ }
  changed();
}

/** Saves the phone's position as the starting point. Returns false when it is outside the town being looked at. */
export function saveHere(lat: number, lon: number): boolean {
  if (!inCity({ lat, lon })) return false;
  try { localStorage.removeItem(ASK_KEY_()); localStorage.removeItem(WAIT_FOR_TAP + "all"); localStorage.setItem(HERE_KEY_(), JSON.stringify({ lat, lon })); localStorage.setItem(KEY_(), HERE_ID); } catch { /* private mode */ }
  changed();
  return true;
}

/** Whether this phone has already chosen where distances start (an apartment or its location). */
export function hasChosenStart(): boolean {
  try { return localStorage.getItem(KEY_()) !== null; } catch { return false; }
}

/* A phone that already lets this site see its location is not asked to tap again: its position is the starting point in
   every town it is in, and is looked up again on each visit. Never where the phone would show its question, never in
   place of an area or apartment someone chose, and not on an area page, which measures from its own area. */
const looked = new Map<string, number>(); // when, by town
const mayLook = () => {
  if (viewing) return false;
  try { const id = localStorage.getItem(KEY_()); return id === HERE_ID || (id === null && localStorage.getItem(ASK_KEY_()) === null && localStorage.getItem(WAIT_FOR_TAP + "all") === null); } catch { return false; }
};
export function useFreshHere(home: Origin, on = true) {
  const town = ooruSlug(), known = !!townCentre();
  useEffect(() => {
    if (!on || !known || !mayLook() || Date.now() - (looked.get(town) ?? 0) < 60_000 || !navigator.geolocation || !navigator.permissions?.query) return;
    let gone = false;
    const still = () => !gone && ooruSlug() === town && mayLook();
    navigator.permissions.query({ name: "geolocation" as PermissionName }).then((s) => {
      if (!still() || s.state !== "granted") return;
      looked.set(town, Date.now());
      navigator.geolocation.getCurrentPosition((p) => { if (still()) saveHere(p.coords.latitude, p.coords.longitude); }, () => { /* keep the last one */ },
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 });
    }).catch(() => { /* older browser */ });
    return () => { gone = true; };
  }, [home.id, town, known, on]);
}

function read(origins: Origin[]): Origin {
  if (viewing) return viewing;
  try {
    const id = localStorage.getItem(KEY_());
    if (id === HERE_ID) return readHere() ?? ANCHOR;
    if (id?.startsWith(AREA_PREFIX)) return readArea() ?? ANCHOR;
    return origins.find((o) => o.id === id) ?? ANCHOR;
  } catch { return ANCHOR; }
}

/** The chosen apartment, remembered on this phone and shared by every list on the page. */
export function useMyApartment(origins: Origin[] = apartmentOrigins): [Origin, (id: string) => void] {
  const [origin, setOrigin] = useState<Origin>(() => read(origins));
  useEffect(() => {
    const sync = () => setOrigin(read(origins));
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, [origins]);
  const choose = useCallback((id: string) => {
    try { if (id === ANCHOR.id) { localStorage.removeItem(KEY_()); localStorage.setItem(ASK_KEY_(), "1"); } else localStorage.setItem(KEY_(), id); } catch { /* private mode */ }
    changed();
  }, []);
  return [origin, choose];
}

/** Distance groups for the "My apartment" picker, by distance from Sowmya Sankalp. */
export const APARTMENT_GROUPS: { upTo: number; en: string; kn: string }[] = [
  { upTo: 500, en: "Within 500 m", kn: "500 ಮೀ ಒಳಗೆ" },
  { upTo: 1000, en: "500 m – 1 km", kn: "500 ಮೀ – 1 ಕಿಮೀ" },
  { upTo: 2000, en: "1 – 2 km", kn: "1 – 2 ಕಿಮೀ" },
  { upTo: 3000, en: "2 – 3 km", kn: "2 – 3 ಕಿಮೀ" },
  { upTo: Infinity, en: "3 – 5 km", kn: "3 – 5 ಕಿಮೀ" },
];

export function groupOrigins(origins: Origin[]) {
  const rest = origins.filter((o) => o.id !== ANCHOR.id);
  return APARTMENT_GROUPS.map((g, i) => ({ ...g, items: rest.filter((o) => o.band <= g.upTo && (i === 0 || o.band > APARTMENT_GROUPS[i - 1].upTo)) }))
    .filter((g) => g.items.length);
}
