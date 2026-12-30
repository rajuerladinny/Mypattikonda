import file from "../../../../data/distances.json";
import type { Lang } from "../../i18n";

/* Road distances measured by scripts/road_distances.py. The wording is the same as in backend/app/distances.py. */
interface Spot { name: string[]; from: string[]; point: number[]; visit?: string; town?: string }
export interface Pair { town: string; a: string; b: string; km: number; other_km?: number; through?: string[]; slug?: undefined; also?: undefined }
/** A railway station and its town's bus stand: also on foot, and only a range by road where the planners don't agree. */
export interface Station { town: string; a: string; b: string; slug: string; also: string[]; km?: number; walk_km?: number; road?: number[] }
export type Any = Pair | Station;

const PLACES = file.places as Record<string, Spot>;
export const PAIRS = file.pairs as Any[];
export const MEASURED = file.measured;
const SPEED = 40;

export const isStation = (p: Any): p is Station => !!p.slug;
export const stationsOf = (town: string) => PAIRS.filter(isStation).filter((p) => p.town === town);

const word = (id: string, lang: Lang, key: "name" | "from" = "name") => {
  const w = PLACES[id][key];
  return (lang === "te" ? w[1] : lang === "kn" ? w[2] : w[0]) ?? w[0];
};
export const slug = (p: Any) => p.slug ?? `${p.a}-to-${p.b}`;
export const byName = (name: string) => PAIRS.find((p) => slug(p) === name) ?? PAIRS.find((p) => `${p.b}-to-${p.a}` === name || p.also?.includes(name));
export const ends = (p: Any, lang: Lang) => [word(p.a, lang), word(p.b, lang)] as const;
export const points = (p: Any, lang: Lang) => [word(p.a, lang, "from"), word(p.b, lang, "from")] as const;
export const visits = (p: Any) => [p.a, p.b].flatMap((id) => (PLACES[id].visit ? [{ id, slug: PLACES[id].visit! }] : []));
export const nameOf = word;

const has = (p: Any, id: string) => p.a === id || p.b === id;
/** Railway stations last, those from or to `id` first, nearest first. */
const nearestFrom = (id: string) => (x: Any, y: Any) =>
  Number(isStation(x)) - Number(isStation(y)) || Number(has(y, id)) - Number(has(x, id)) || (x.km ?? 0) - (y.km ?? 0);

/** A town's own distances, then the others kept there, its railway stations last. */
export const ofTown = (town: string) => PAIRS.filter((p) => has(p, town) || p.town === town).sort(nearestFrom(town));
/** Where a road from (or to) this town leads; undefined for a pair of other places. */
export const far = (p: Any, town: string) => (isStation(p) ? undefined : p.a === town ? p.b : p.b === town ? p.a : undefined);
export const startOf = (town: string, lang: Lang) => (PLACES[town] ? word(town, lang, "from") : undefined);

const plain = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
/** Pairs with every typed word in the names of their two places, in any of our languages ("kurnool to anantapur distance"). */
export function find(q: string, town: string): Any[] {
  const words = plain(q).split(" ").filter((w) => w && !["to", "from", "distance", "km", "road", "దూరం", "నుండి", "నుంచి", "ದೂರ"].includes(w));
  if (!words.length) return [];
  return PAIRS.filter((p) => {
    const names = plain([p.a, p.b].flatMap((id) => [...PLACES[id].name, id]).join(" ")).split(" ");
    return words.every((w) => names.some((n) => n.startsWith(w)));
  }).sort(nearestFrom(town));
}
export function touching(places: string[], town: string): Any[] {
  const own = (p: Any) => (p.a === town || p.b === town ? 0 : 1);
  return PAIRS.filter((p) => visits(p).some((v) => places.includes(v.slug))).sort((x, y) => own(x) - own(y));
}
export const sharing = (p: Any) => PAIRS.filter((x) => x !== p && (has(x, p.a) || has(x, p.b))).sort(nearestFrom(p.a));

export const route = (p: Any, how: "driving" | "walking" = "driving") => "https://www.google.com/maps/dir/?" + new URLSearchParams({
  api: "1", origin: PLACES[p.a].point.join(","), destination: PLACES[p.b].point.join(","), travelmode: how });

export function drive(p: Pair, lang: Lang): string {
  const all = Math.round((p.km / SPEED) * 12) * 5, h = Math.floor(all / 60), m = all % 60;
  const hour = lang === "te" ? (h === 1 ? "గంట" : m ? "గంటల" : "గంటలు") : lang === "kn" ? "ಗಂಟೆ" : h > 1 ? "hours" : "hour";
  const minute = lang === "te" ? "నిమిషాలు" : lang === "kn" ? "ನಿಮಿಷ" : "minutes";
  return [h && `${h} ${hour}`, m && `${m} ${minute}`].filter(Boolean).join(" ");
}

/** At an ordinary walk of 5 km an hour, rounded up to 5 minutes. */
export const walkMinutes = (km: number) => Math.ceil((km / 5) * 12) * 5;
