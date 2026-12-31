import { WAIT_FOR_TAP } from "./components/savedLocation";
import { DEFAULT_OORU, askForTown, chosenTown, kmBetween, ooruSlug, type Ooru } from "./ooru";

/* Which town opens at an address that names none: the plain home page and the Android app's shortcuts. One rule for every
   town, from the server's list of published towns, so a new town needs nothing here:
     1. the town its reader chose, if still published;
     2. or a nearby town when the phone already allows location and the reading is reliable;
     3. or the default town.
   Reading a town's page is not choosing it. Addresses that name a town always open that town. The location is compared
   on the phone, never sent or stored, and never asked for here. */

export type Point = { latitude: number; longitude: number; accuracy?: number };
const NEAR_KM = 40; // Bengaluru's limits reach about 25 km from its centre
const IN_TOWN_KM = 12; // inside or just outside a town
const CLOSER_KM = 10; // towns can be 30 km apart, so another town has to be clearly closer
const WAIT_MS = 1500; // the page is held up no longer than this; TownSuggest still speaks up if the answer comes later
const QUIET_DAYS = 30;

/** The published town nearest to a point, if one is near. With `stay`, only when it is clearly closer than that town. */
export function nearestTown(me: Point, towns: Ooru[], stay?: Ooru): { town: Ooru; km: number } | null {
  const km = (t: Ooru) => (t.latitude != null && t.longitude != null ? kmBetween(me, { latitude: t.latitude, longitude: t.longitude }) : Infinity);
  // The phone gives a radius in metres. Don't guess between towns when the fix could favour either.
  const radius = (me.accuracy ?? 0) / 1000;
  if (!Number.isFinite(radius) || radius < 0) return null;
  const [best, next] = towns.filter((t) => t.status !== "draft").map((town) => ({ town, km: km(town) }))
    .filter((t) => Number.isFinite(t.km)).sort((a, b) => a.km - b.km);
  if (!best || best.km + radius > NEAR_KM || (next && next.km - best.km <= 2 * radius)) return null;
  if (stay && (best.town.slug === stay.slug || km(stay) <= IN_TOWN_KM || best.km >= km(stay) - CLOSER_KM)) return null;
  return best;
}

const quietKey = (slug: string) => `mana-town-suggest:${slug}`;
/** The reader asked, near `near`, to stay with this town in the last 30 days. Near a third town the phone may speak up again. */
export function staysWith(slug: string, near: string): boolean {
  try {
    const [until, where] = (localStorage.getItem(quietKey(slug)) ?? "").split("|"); // before 29 December 2026 it didn't say near where
    return Number(until) > Date.now() && where === near;
  } catch { return false; }
}
export function stayWith(slug: string, near: string) {
  try { localStorage.setItem(quietKey(slug), `${Date.now() + QUIET_DAYS * 86_400_000}|${near}`); } catch { /* private mode: for this visit */ }
}

/** Where the phone is, only if it already lets this site know and its reader hasn't asked us to forget it. Never shows the phone's question. */
export async function knownPosition(timeout = 10_000): Promise<Point | null> {
  try {
    if (localStorage.getItem(WAIT_FOR_TAP + "all") !== null) return null;
  } catch { /* private mode: nothing was asked */ }
  try {
    if (!navigator.geolocation || (await navigator.permissions.query({ name: "geolocation" as PermissionName })).state !== "granted") return null;
  } catch { return null; } // older browser
  return new Promise((done) => navigator.geolocation.getCurrentPosition(
    ({ coords }) => done({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }), () => done(null),
    { enableHighAccuracy: false, timeout, maximumAge: 600_000 }));
}

/** The rule itself. `towns` is null when the list can't be read (offline): the chosen town is then trusted. */
export function townToOpen(towns: Ooru[] | null, chosen: string | null, me: Point | null): { slug: string; own: string; located: boolean } {
  if (chosen && (!towns || towns.some((t) => t.slug === chosen && t.status !== "draft"))) {
    return { slug: chosen, own: chosen, located: false };
  }
  const own = DEFAULT_OORU;
  const near = me && towns ? nearestTown(me, towns) : null;
  return near && !staysWith(own, near.town.slug) ? { slug: near.town.slug, own, located: near.town.slug !== own } : { slug: own, own, located: false };
}

async function publishedTowns(): Promise<Ooru[] | null> {
  try {
    const page = JSON.parse(document.getElementById("page-data")?.textContent ?? "null") as { data: [unknown[], unknown][] } | null;
    const list = page?.data.find(([name]) => name[0] === "ooru-list")?.[1] ?? await (await fetch("/api/locations")).json();
    return Array.isArray(list) && list.length ? list as Ooru[] : null;
  } catch { return null; }
}

const SHORTCUTS = ["/shops", "/doctors", "/buses", "/this-week"];
/** Whether this address, freshly opened, leaves the town open. Links inside the site say which town they mean. */
function townIsOpen(url: URL): boolean {
  const shortcut = url.searchParams.get("source") === "android-shortcut" && SHORTCUTS.includes(url.pathname);
  return ooruSlug() === DEFAULT_OORU && (url.pathname === "/" || shortcut) && !url.searchParams.has("ooru")
    && !document.referrer.startsWith(`${url.origin}/`);
}

const OPENED = "mana-town-opened";
/** Goes to the right town before anything is drawn. True when the page is being left; false at once for every other address. */
export function openRightTown(): false | Promise<boolean> {
  const url = new URL(window.location.href);
  if (!townIsOpen(url) || askForTown()) return false; // the app's first opening asks instead
  return (async () => {
    const chosen = chosenTown();
    const late = new Promise<null>((done) => setTimeout(done, WAIT_MS, null));
    // A saved home needs no GPS wait. TownSuggest can still offer a switch after the page opens.
    if (chosen === DEFAULT_OORU) return false;
    const me = !chosen && navigator.onLine ? await Promise.race([knownPosition(WAIT_MS), late]) : null;
    if (!me && !chosen) { stillLooking(); return false; }
    const { slug, own, located } = townToOpen(await Promise.race([publishedTowns(), late]), chosen, me);
    if (slug === DEFAULT_OORU) return false;
    leaveFor(slug, located ? own : null);
    return true;
  })().catch(() => false);
}

function leaveFor(slug: string, own: string | null) {
  const { pathname, search, hash } = window.location;
  if (own) { try { sessionStorage.setItem(OPENED, own); } catch { /* private mode: no way back is offered, "Change town" is there */ } }
  window.location.replace(`/${slug}${pathname}${search}${hash}`);
}

let untouched = false;
/** The default town was drawn before the phone knew where it is. Until its reader does something, it may still be changed. */
function stillLooking() {
  untouched = true;
  const stop = () => { untouched = false; };
  for (const does of ["pointerdown", "keydown", "wheel", "scroll"]) window.addEventListener(does, stop, { once: true, passive: true });
  setTimeout(stop, 10_000);
}
/** The phone's answer came late: goes to the town it is near, if nothing on this page has been touched. */
export function openLate(slug: string): boolean {
  if (!untouched || chosenTown() || ooruSlug() !== DEFAULT_OORU) return false;
  untouched = false;
  leaveFor(slug, DEFAULT_OORU);
  return true;
}

/** The town the reader would have had, when this page was opened by the phone's location instead. Told once. */
export const OPENED_INSTEAD_OF: string | null = (() => {
  try {
    const own = sessionStorage.getItem(OPENED);
    if (own && ooruSlug() !== DEFAULT_OORU) sessionStorage.removeItem(OPENED);
    return ooruSlug() !== DEFAULT_OORU ? own : null;
  } catch { return null; }
})();
