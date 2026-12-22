import { useSyncExternalStore } from "react";
import { ooruSlug } from "../ooru";
import { AREA_PREFIX, ANCHOR, HERE_ID, hasPosition, metresBetween, saveArea, type Origin } from "./myApartment";

/* The trip a resident is putting together and the starting points they saved. Both are kept only on this phone,
   one set per city. Distances here are straight lines; road routes open in Google Maps. */

type Point = { lat: number; lon: number };
export type Stop = Point & { id: string; name: string; kind: string; area?: string | null; rough: boolean };
/** A mobile browser's Google Maps link carries three stops on the way plus the last one. */
export const MAX_STOPS = 4;
export type SavedStart = { label: string; id: string; lat?: number; lon?: number; name?: string; name_kn?: string; name_local?: string };
export const MAX_STARTS = 5;

function stored<T>(key: string, ok: (x: T) => boolean) {
  const listeners = new Set<() => void>();
  const cache = new Map<string, T[]>();
  const full = () => key + ooruSlug();
  const read = (): T[] => {
    const k = full();
    let got = cache.get(k);
    if (!got) {
      try { const v: unknown = JSON.parse(localStorage.getItem(k) ?? "[]"); got = Array.isArray(v) ? (v as T[]).filter((x) => x && ok(x)) : []; }
      catch { got = []; }
      cache.set(k, got);
    }
    return got;
  };
  const write = (next: T[]) => {
    cache.set(full(), next);
    try { localStorage.setItem(full(), JSON.stringify(next)); } catch { /* private mode: kept for this visit only */ }
    listeners.forEach((fn) => fn());
  };
  const subscribe = (fn: () => void) => {
    const other = (e: StorageEvent) => { if (e.key === full()) { cache.delete(full()); fn(); } };
    listeners.add(fn);
    window.addEventListener("storage", other);
    return () => { listeners.delete(fn); window.removeEventListener("storage", other); };
  };
  return { read, write, use: () => useSyncExternalStore(subscribe, read, read) };
}

const trip = stored<Stop>("mana-ooru-trip:", (s) => typeof s.id === "string" && typeof s.name === "string" && typeof s.lat === "number" && typeof s.lon === "number");
export const useTrip = trip.use;
export const setTrip = trip.write;
/** Adds or removes a stop. False when the trip is already full. */
export function toggleStop(stop: Stop): boolean {
  const now = trip.read();
  if (now.some((s) => s.id === stop.id)) { trip.write(now.filter((s) => s.id !== stop.id)); return true; }
  if (now.length >= MAX_STOPS) return false;
  trip.write([...now, stop]);
  return true;
}

/** Straight-line metres of each leg: start to the first stop, stop to stop, and back when returning. */
export function legs(start: Point, stops: readonly Point[], back: boolean): number[] {
  const path = [start, ...stops, ...(back && stops.length ? [start] : [])];
  return path.slice(1).map((p, i) => metresBetween(path[i], p));
}
const total = (start: Point, stops: readonly Point[], back: boolean) => legs(start, stops, back).reduce((a, b) => a + b, 0);

/** The order with the shortest straight-line total. At most 24 orders for four stops, so every one is tried. */
export function shortestOrder<T extends Point>(start: Point, stops: readonly T[], back: boolean): T[] {
  let best = [...stops], least = total(start, best, back);
  const walk = (done: T[], left: T[]) => {
    if (!left.length) {
      const sum = total(start, done, back);
      if (sum < least - 1) { best = done; least = sum; }
      return;
    }
    left.forEach((s, i) => walk([...done, s], [...left.slice(0, i), ...left.slice(i + 1)]));
  };
  walk([], [...stops]);
  return best;
}

const spot = (p: Point) => p.lat.toFixed(6) + "," + p.lon.toFixed(6);
/** An approximate position would send people to the wrong door, so those stops go by name. */
const target = (s: Stop) => (s.rough ? [s.name, s.area, "Bengaluru"].filter(Boolean).join(", ") : spot(s));
const directions = (params: Record<string, string>) => "https://www.google.com/maps/dir/?" + new URLSearchParams({ api: "1", ...params });
/** The road route from the start through every stop. From "my location" Google Maps uses the phone's own position. */
export function routeThere(start: Origin & Point, stops: readonly Stop[]): string {
  const way = stops.slice(0, -1).map(target).join("|");
  return directions({ ...(start.id === HERE_ID ? {} : { origin: spot(start) }), destination: target(stops[stops.length - 1]), ...(way ? { waypoints: way } : {}) });
}
export const routeBack = (start: Point, last: Stop) => directions({ origin: target(last), destination: spot(start) });

/* Saved starting points. */
const starts = stored<SavedStart>("mana-ooru-starts:", (s) => typeof s.id === "string" && typeof s.label === "string");
export const useSavedStarts = starts.use;
/** "Search this area" on the map: the middle of the view becomes the starting point under this name. */
export const MAP_AREA = "Area on the map";
export const isMapArea = (o: Origin) => o.id === AREA_PREFIX + MAP_AREA.toLowerCase();

/** Saves the current start under a short name. The phone's own position is kept rounded to about 100 m. */
export function saveStart(home: Origin, label: string) {
  const own = home.id === HERE_ID || isMapArea(home); // no name of its own yet: the label becomes it
  const round = (n?: number) => (n != null && home.id === HERE_ID ? +n.toFixed(3) : n);
  const row: SavedStart = own ? { label, id: AREA_PREFIX + label.toLowerCase(), name: label, lat: round(home.lat), lon: round(home.lon) }
    : { label, id: home.id, name: home.name, lat: home.lat, lon: home.lon, name_kn: home.name_kn, name_local: home.name_local };
  starts.write([...starts.read().filter((s) => s.id !== row.id && s.label.toLowerCase() !== label.toLowerCase()), row].slice(-MAX_STARTS));
  if (own) saveArea({ name: label, lat: row.lat!, lon: row.lon! });
}
export const removeStart = (id: string) => starts.write(starts.read().filter((s) => s.id !== id));

export function applyStart(s: SavedStart, choose: (id: string) => void) {
  if (s.id.startsWith(AREA_PREFIX) && typeof s.lat === "number" && typeof s.lon === "number")
    saveArea({ name: s.name ?? s.label, name_kn: s.name_kn, name_local: s.name_local, lat: s.lat, lon: s.lon });
  else choose(s.id);
}

/** The points a comparison measures from: the current start, then the other saved ones that are on the map. */
export function comparePoints(home: Origin, homeName: string, saved: readonly SavedStart[], known: readonly Origin[]): (Point & { name: string })[] {
  const here = hasPosition(home) ? home : ANCHOR;
  const rest = saved.filter((s) => s.id !== home.id).map((s) => {
    const at = s.id.startsWith(AREA_PREFIX) ? s : known.find((o) => o.id === s.id) ?? s;
    return { name: s.label, lat: at.lat, lon: at.lon };
  }).filter((p): p is Point & { name: string } => typeof p.lat === "number" && typeof p.lon === "number");
  return [{ name: saved.find((s) => s.id === home.id)?.label ?? homeName, lat: here.lat, lon: here.lon }, ...rest].slice(0, 3);
}
