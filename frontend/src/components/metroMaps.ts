/* Cities whose metro page is a map of what is around each station: data/metro/<town>.json, shared with the server
   (app/metro_map.py). A new city needs only its file. Each is loaded only in its own town. */
export type Station = { id: string; name: string; name_local: string | null; lat: number; lon: number };
export type MetroData = {
  official: string; official_name: string; stations: Station[];
  lines: { key: string; name: string; colour: string; stops: string[]; joins?: string[]; note?: string }[];
};

const FILES = import.meta.glob<{ default: MetroData }>("../../../data/metro/*.json");
const file = (town: string) => FILES[`../../../data/metro/${town}.json`];
export const hasMetroMap = (town: string) => !!file(town);
export const loadMetroMap = (town: string) => file(town)().then((m) => m.default);
