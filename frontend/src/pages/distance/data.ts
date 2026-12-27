import file from "../../../../data/distances.json";
import type { Lang } from "../../i18n";

/* Road distances measured by scripts/road_distances.py. The wording is the same as in backend/app/distances.py. */
interface Spot { name: string[]; from: string[]; point: number[]; visit?: string; town?: string }
export interface Pair { town: string; a: string; b: string; km: number; other_km?: number; through?: string[] }

const PLACES = file.places as Record<string, Spot>;
export const PAIRS = file.pairs as Pair[];
export const MEASURED = file.measured;
const SPEED = 40;

const word = (id: string, lang: Lang, key: "name" | "from" = "name") => {
  const w = PLACES[id][key];
  return (lang === "te" ? w[1] : lang === "kn" ? w[2] : w[0]) ?? w[0];
};
export const slug = (p: Pair) => `${p.a}-to-${p.b}`;
export const byName = (name: string) => PAIRS.find((p) => slug(p) === name) ?? PAIRS.find((p) => `${p.b}-to-${p.a}` === name);
export const ends = (p: Pair, lang: Lang) => [word(p.a, lang), word(p.b, lang)] as const;
export const points = (p: Pair, lang: Lang) => [word(p.a, lang, "from"), word(p.b, lang, "from")] as const;
export const visits = (p: Pair) => [p.a, p.b].flatMap((id) => (PLACES[id].visit ? [{ id, slug: PLACES[id].visit! }] : []));
export const nameOf = word;

/** A town's own distances first, then the others kept there. */
export function ofTown(town: string): Pair[] {
  const mine = PAIRS.filter((p) => p.a === town || p.b === town);
  return [...mine, ...PAIRS.filter((p) => p.town === town && !mine.includes(p))];
}
export function touching(places: string[], town: string): Pair[] {
  const own = (p: Pair) => (p.a === town || p.b === town ? 0 : 1);
  return PAIRS.filter((p) => visits(p).some((v) => places.includes(v.slug))).sort((x, y) => own(x) - own(y));
}
export const sharing = (p: Pair) => PAIRS.filter((x) => x !== p && [x.a, x.b].some((id) => id === p.a || id === p.b));

export const route = (p: Pair) => "https://www.google.com/maps/dir/?" + new URLSearchParams({
  api: "1", origin: PLACES[p.a].point.join(","), destination: PLACES[p.b].point.join(","), travelmode: "driving" });

export function drive(p: Pair, lang: Lang): string {
  const all = Math.round((p.km / SPEED) * 12) * 5, h = Math.floor(all / 60), m = all % 60;
  const hour = lang === "te" ? (h === 1 ? "గంట" : m ? "గంటల" : "గంటలు") : lang === "kn" ? "ಗಂಟೆ" : h > 1 ? "hours" : "hour";
  const minute = lang === "te" ? "నిమిషాలు" : lang === "kn" ? "ನಿಮಿಷ" : "minutes";
  return [h && `${h} ${hour}`, m && `${m} ${minute}`].filter(Boolean).join(" ");
}
