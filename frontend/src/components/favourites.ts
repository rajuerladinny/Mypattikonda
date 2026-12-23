import { useSyncExternalStore } from "react";

/* ★ My places: the places a resident starred on a list card. Kept only on this phone (no login, nothing sent). */

const KEY = "mana-ooru-favourites";
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const got: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(got) ? got.filter((x): x is string => typeof x === "string") : [];
  } catch { cache = []; }
  return cache;
}

export function toggleFavourite(id: string) {
  const now = read();
  cache = now.includes(id) ? now.filter(x => x !== id) : [...now, id];
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* private mode: kept for this visit only */ }
  listeners.forEach(fn => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const other = (e: StorageEvent) => { if (e.key === KEY) { cache = null; fn(); } };
  window.addEventListener("storage", other);
  return () => { listeners.delete(fn); window.removeEventListener("storage", other); };
}

export function useFavourites(): string[] {
  return useSyncExternalStore(subscribe, read, () => []);
}

/* Rough travel time from the list's distance band (an upper bound): walking at about 80 m a minute, and an auto at
   about 18 km/h for places beyond 1.5 km. Always shown as approximate. */
export function travelTime(band: number, kn: boolean, te = false): string {
  if (band <= 1500) {
    const min = Math.max(1, Math.ceil(band / 80));
    return kn ? `${min} ನಿಮಿಷ ನಡಿಗೆ` : te ? `${min} నిమిషాల నడక` : `${min} min walk`;
  }
  const min = Math.ceil(band / 300);
  return kn ? `ಆಟೋದಲ್ಲಿ ${min} ನಿಮಿಷ` : te ? `ఆటోలో ${min} నిమిషాలు` : `${min} min by auto`;
}

/* A place that isn't on the map yet has only a rough distance from the list (someone's estimate, often off by
   500 m or more), so its card shows that distance with "≈" and no travel time. */
export function roughDistance(band: number, kn: boolean): string {
  return "≈ " + (band < 1000 ? band + (kn ? " ಮೀ" : " m") : band / 1000 + (kn ? " ಕಿಮೀ" : " km"));
}

export type Section = "door" | "walk" | "auto";
export const sectionOf = (band: number): Section => band <= 500 ? "door" : band <= 1500 ? "walk" : "auto";
export const SECTION_TEXT: Record<Section, [string, string, string, string, string, string]> = { // English, Kannada, Telugu: name, distance
  door: ["Next door", "under 500 m", "ಪಕ್ಕದಲ್ಲೇ", "500 ಮೀ ಒಳಗೆ", "పక్కనే", "500 మీ. లోపు"],
  walk: ["Short walk", "up to 1.5 km", "ಸ್ವಲ್ಪ ನಡಿಗೆ", "1.5 ಕಿಮೀ ವರೆಗೆ", "కొద్ది నడక", "1.5 కి.మీ. వరకు"],
  auto: ["Auto ride", "beyond 1.5 km", "ಆಟೋ ಪ್ರಯಾಣ", "1.5 ಕಿಮೀ ಮೇಲೆ", "ఆటోలో", "1.5 కి.మీ. పైన"],
};
