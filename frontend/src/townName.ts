import type { Ooru } from "./ooru";

/** Telugu names of towns whose own second language is another one (the same as on their cards, backend/app/logos.py). */
const TELUGU: Record<string, string> = { bengaluru: "బెంగళూరు" };
const TELUGU_DISTRICT: Record<string, string> = { bengaluru: "బెంగళూరు నగర" };

/** A town's name in the page's language. `name_te` holds the town's own second language (Bengaluru's is Kannada), so it
 *  fits only pages in that language; other pages get the Telugu name above, or the English one. */
export const townName = (t: Ooru, lang: string) =>
  lang === "en" ? t.name_en : (t.second_lang ?? "te") === lang ? t.name_te : (lang === "te" && TELUGU[t.slug]) || t.name_en;

/** The same for its district (`district_te` is in the town's own second language too). */
export const townDistrict = (t: Ooru, lang: string) =>
  lang === "en" ? t.district : (t.second_lang ?? "te") === lang ? t.district_te ?? t.district : (lang === "te" && TELUGU_DISTRICT[t.slug]) || t.district;
