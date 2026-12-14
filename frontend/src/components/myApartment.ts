import { useCallback, useEffect, useState } from "react";
import { localRetail } from "./localRetail";

/* "My apartment" for the Kodigehalli lists. Distances were measured from one point, Sowmya Sankalp. When a resident
   picks another apartment that has an OpenStreetMap position, places that also have one are re-measured from it
   (straight line, rounded to the same 100 m / 250 m steps). Places without a position keep their Sowmya Sankalp
   distance and are marked as such. No positions come from Google Maps. */

export type Origin = { id: string; name: string; lat: number; lon: number };
export const ANCHOR: Origin = { id: "sowmya-sankalp", name: "Sowmya Sankalp", lat: 13.004874, lon: 77.730565 };

type Row = { id: string; name: string; category: string; band: number };
type Located = Row & { lat: number; lon: number };
export const isLocated = (s: object): s is Located => typeof (s as { lat?: unknown }).lat === "number";

/** Apartments a resident can pick: Sowmya Sankalp first, then every listed apartment with a position, by name. */
export const apartmentOrigins: Origin[] = [
  ANCHOR,
  ...(localRetail as unknown as readonly (Row & { lat?: number; lon?: number })[])
    .flatMap((s) => (s.category === "apartments" && typeof s.lat === "number" && typeof s.lon === "number" ? [{ id: s.id, name: s.name, lat: s.lat, lon: s.lon }] : []))
    .sort((a, b) => a.name.localeCompare(b.name)),
];

export function metresBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180, p1 = a.lat * r, p2 = b.lat * r;
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** The same steps the lists already use: within 100 m, then every 250 m. */
export const bandFor = (m: number) => (m <= 100 ? 100 : Math.ceil(m / 250) * 250);

/** Rows re-measured from the chosen apartment. `fromAnchor` marks rows that keep their Sowmya Sankalp distance. */
export function fromOrigin<T extends Row>(rows: readonly T[], origin: Origin): (T & { fromAnchor?: boolean })[] {
  if (origin.id === ANCHOR.id) return [...rows];
  return rows.map((s) => (isLocated(s) ? { ...s, band: s.id === origin.id ? 100 : bandFor(metresBetween(origin, s)) } : { ...s, fromAnchor: true }));
}

const KEY = "mana-ooru-apartment:bengaluru";
const EVENT = "mana-ooru-apartment";

function read(): Origin {
  try {
    const id = localStorage.getItem(KEY);
    return apartmentOrigins.find((o) => o.id === id) ?? ANCHOR;
  } catch { return ANCHOR; }
}

/** The chosen apartment, remembered on this phone and shared by every list on the page. */
export function useMyApartment(): [Origin, (id: string) => void] {
  const [origin, setOrigin] = useState<Origin>(read);
  useEffect(() => {
    const sync = () => setOrigin(read());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  const choose = useCallback((id: string) => {
    try { if (id === ANCHOR.id) localStorage.removeItem(KEY); else localStorage.setItem(KEY, id); } catch { /* private mode */ }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [origin, choose];
}
