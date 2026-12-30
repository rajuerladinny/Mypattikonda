import { IN_APP } from "../inApp";

/* What the maps of lights share (CityLights.tsx, MetroMap.tsx): the kinds of places, the glow, and the server's packed list. */

export const KINDS = ([
  ["food", "Food and cafés", "restaurants,bakeries,cafes-juice"], ["groceries", "Groceries", "kirana,supermarkets"],
  ["pharmacies", "Pharmacies", "pharmacies"], ["hospitals", "Hospitals, clinics", "hospitals,clinics"], ["banks", "Banks, ATMs", "banks-atms"],
  ["schools", "Schools", "schools,tuition-preschools,colleges"], ["worship", "Temples, mosques", "places-of-worship"], ["other", "Other places", ""],
] as const).filter(([k]) => !IN_APP || (k !== "pharmacies" && k !== "hospitals"));
export const km = (m: number) => (m < 1000 ? `${m} m` : `${m / 1000} km`);
export const about = (m: number) => (m < 100 ? "under 100 m" : m < 1000 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1)} km`);

export type CityLightsData = { south: number; west: number; step: number; total: number; lights: Record<string, number[]>; edge: [number, number][] | null };

/** The packed list (routers/positions.py city_lights) as points: x, y, x, y… and the kind of each. */
export function spots(d: CityLightsData, at: (lat: number, lon: number) => readonly [number, number]) {
  const xy: number[] = [], of: number[] = [];
  KINDS.forEach(([k], n) => {
    let row = 0;
    const flat = d.lights[k] ?? [];
    for (let i = 0; i < flat.length; i += 2) { row += flat[i]; xy.push(...at(d.south + row / d.step, d.west + flat[i + 1] / d.step)); of.push(n); }
  });
  return { xy: Float32Array.from(xy), of: Uint8Array.from(of) };
}

/** A round glow, drawn once and stamped for every light: far cheaper than a shadow for each. */
export function lamp(rgb: string): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = c.height = 48;
  const g = c.getContext("2d")!, f = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  for (const [at, a] of [[0, 1], [0.2, 0.88], [0.3, 0.25], [1, 0]]) f.addColorStop(at, `rgba(${rgb},${a})`);
  g.fillStyle = f; g.fillRect(0, 0, 48, 48);
  return c;
}
