/* Cities with a day plan: data/city-days/<town>.json, shared with the server (app/city_days.py). The places, times and words are
   written by hand; scripts/city_days.py measures the roads. A new city needs its file and a trip with the same stops. */
export type LatLon = [number, number];
export type CityDays = {
  trip: string; start: { name: string; point: LatLon }; points: Record<string, LatLon>;
  days: { name: string; avoid: string; stops: { place: string; at: string; say: string }[] }[];
  road: { legs: number[][]; line: LatLon[] }[]; // a leg: kilometres, minutes
  from: Record<string, number[]>; // the same, from the start to each place
};

const FILES = import.meta.glob<{ default: unknown }>("../../../data/city-days/*.json");
const file = (town: string) => FILES[`../../../data/city-days/${town}.json`];
export const loadCityDays = (town: string): Promise<CityDays | null> => file(town)?.().then((m) => m.default as CityDays) ?? Promise.resolve(null);
