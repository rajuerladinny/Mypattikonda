/* The Android app shows this same site, without its health parts: doctors, clinics, pharmacies, clinic tokens, blood
   donors, health alerts and news. Google lets only organisation accounts offer those, and ours is a personal one.
   The website itself shows everything, also in Chrome on the same phone. That is why the answer is kept for this one tab
   (sessionStorage): the app and Chrome share localStorage.
   The app is known by where the first page was opened from, or by the mark its launcher puts in the address (Links.java).
   In an emergency people still need the numbers, so /emergency stays, with 108 and 112. */

const KEY = "mana-in-app";
/** The separate demo site for Google's app reviewers shows what the app shows. */
const REVIEW_HOST = "mana-ooru-play-review.onrender.com";
const SOURCE = /^android-(app|shortcut|link)$/;

function detect(): boolean {
  if (typeof document === "undefined") return false; // the browser tests also read the lists outside a browser
  let known = false;
  try { known = sessionStorage.getItem(KEY) === "1"; } catch { /* private mode: the mark or the referrer decides */ }
  const opened = document.referrer.startsWith("android-app://com.mana_ooru.app")
    || SOURCE.test(new URLSearchParams(location.search).get("source") ?? "");
  if (opened && !known) { try { sessionStorage.setItem(KEY, "1"); } catch { /* as above */ } }
  return known || opened || location.hostname === REVIEW_HOST;
}
export const IN_APP = detect();
if (IN_APP) document.documentElement.classList.add("in-app"); // index.css hides any link to a health page that is left

/** Opened from the app's own icon: the plain address, which says nothing about the town. */
export const FROM_APP_ICON = typeof document !== "undefined" && new URLSearchParams(location.search).get("source") === "android-app";

/** Takes the launcher's mark out of the address, so a link shared from the app opens the whole website for others. */
export function dropAppMark() {
  const url = new URL(location.href);
  if (!SOURCE.test(url.searchParams.get("source") ?? "")) return;
  url.searchParams.delete("source");
  history.replaceState(history.state, "", url.pathname + url.search + url.hash);
}

/** What request() (api.ts) says instead of a health entry opened by its own address. */
export const NOT_IN_APP = "This isn't part of the app";

const CATEGORIES = new Set(["hospitals", "pharmacies", "diagnostic-labs"]);
const NAMES = new Set([...CATEGORIES, "health", "healthcare", "clinic", "clinics", "doctor", "doctors", "hospital", "pharmacy", "blood"]);
// The editors' screens have lists of doctors, donors and hospitals throughout: editors use the website.
const PAGES = /^(?:\/[a-z0-9-]+)?\/(?:admin|doctors|blood|nipah|clinic-token|news\/health|near\/[^/]+\/(?:hospitals|pharmacies|diagnostic-labs))\/?$/;

/** Is this address a health page of ours, or a list opened at a health category ("/shops?category=pharmacies")? */
export function isHealthPath(address: string): boolean {
  if (!address.startsWith("/")) return false;
  const [path, query = ""] = address.split("#")[0].split("?");
  if (PAGES.test(path)) return true;
  const asked = new URLSearchParams(query);
  return ["category", "kind", "cat", "c", "topic", "group"].some((k) => {
    const values = asked.get(k)?.split(",").filter(Boolean) ?? [];
    return values.length > 0 && values.every((v) => NAMES.has(v));
  });
}

const FIELDS = ["slug", "category", "kind", "group", "section", "topic", "source_kind", "key", "k", "id", "cat"];
const LINKS = ["url", "path", "to", "link"];

function isHealth(x: unknown): boolean {
  if (typeof x === "string") return NAMES.has(x) || isHealthPath(x);
  if (Array.isArray(x)) return typeof x[0] === "string" && isHealth(x[0]);
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  const category = o.category as { slug?: unknown } | null | undefined;
  return FIELDS.some((f) => typeof o[f] === "string" && (NAMES.has(o[f]) || o[f].startsWith("blood-")))
    || LINKS.some((f) => typeof o[f] === "string" && isHealthPath(o[f]))
    || (typeof category === "object" && category !== null && CATEGORIES.has(String(category.slug)));
}

/** A menu or list written in the code, without its health entries in the app. An entry is an address, a category or a
 *  topic, or a row or object that starts with one or names one. */
export function forApp<T>(list: readonly T[]): T[] {
  return IN_APP ? list.filter((x) => !isHealth(x)) : [...list];
}

/** The words for the website, or the ones for the app. */
export const appWords = <T,>(website: T, app: T): T => (IN_APP ? app : website);

/** A server answer without its health entries, however deep the lists are. Undefined when the answer itself is one. */
export function withoutHealth<T>(answer: T): T | undefined {
  if (!IN_APP) return answer;
  const clean = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.filter((i) => typeof i === "string" ? !CATEGORIES.has(i) : !isHealth(i)).map(clean);
    if (x && typeof x === "object") {
      const rest = Object.fromEntries(Object.entries(x).filter(([k]) => !CATEGORIES.has(k))
        .map(([k, v]) => [k, v && typeof v === "object" && !Array.isArray(v) && isHealth(v) ? null : clean(v)]));
      const { items, total } = x as { items?: unknown; total?: unknown };
      if (Array.isArray(items) && typeof total === "number") rest.total = total - (items.length - (rest.items as unknown[]).length);
      return rest;
    }
    return x;
  };
  return isHealth(answer) ? undefined : clean(answer) as T;
}

/** A sentence of the website without these pieces, in the app. */
export const appCut = (sentence: string, ...pieces: string[]): string =>
  IN_APP ? pieces.reduce((s, piece) => s.replace(piece, ""), sentence) : sentence;
