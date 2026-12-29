import { WAIT_FOR_TAP } from "./components/savedLocation";
import { DEFAULT_OORU, askForTown, chosenTown, kmBetween, ooruSlug, type Ooru } from "./ooru";

/* Which town opens at an address that names none: the plain home page and the Android app's shortcuts. One rule for every
   town, from the server's list of published towns, so a new town needs nothing here:
     1. the published town nearest to the phone, on phones that already let this site see their location;
     2. or the town its reader chose;
     3. or the default town.
   Reading a town's page is not choosing it. Addresses that name a town always open that town. The location is compared
   on the phone, never sent or stored, and never asked for here. */

export type Point = { latitude: number; longitude: number };
const NEAR_KM = 40; // Bengaluru's limits reach about 25 km from its centre
const IN_TOWN_KM = 12; // inside or just outside a town
const CLOSER_KM = 10; // towns can be 30 km apart, so another town has to be clearly closer
const WAIT_MS = 1500; // the page is held up no longer than this; TownSuggest still speaks up if the answer comes later
const QUIET_DAYS = 30;

/** The published town nearest to a point, if one is near. With `stay`, only when it is clearly closer than that town. */
export function nearestTown(me: Point, towns: Ooru[], stay?: Ooru): { town: Ooru; km: number } | null {
  const km = (t: Ooru) => (t.latitude != null && t.longitude != null ? kmBetween(me, { latitude: t.latitude, longitude: t.longitude }) : Infinity);
  const best = towns.map((town) => ({ town, km: km(town) })).sort((a, b) => a.km - b.km)[0];
  if (!best || best.km > NEAR_KM) return null;
  if (stay && (best.town.slug === stay.slug || km(stay) <= IN_TOWN_KM || best.km >= km(stay) - CLOSER_KM)) return null;
  return best;
}

const quietKey = (slug: string) => `mana-town-suggest:${slug}`;
/** The reader asked to stay with this town in the last 30 days, wherever the phone is. */
export function staysWith(slug: string): boolean {
  try { return Number(localStorage.getItem(quietKey(slug))) > Date.now(); } catch { return false; }
}
export function stayWith(slug: string) {
  try { localStorage.setItem(quietKey(slug), String(Date.now() + QUIET_DAYS * 86_400_000)); } catch { /* private mode: for this visit */ }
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
    ({ coords }) => done({ latitude: coords.latitude, longitude: coords.longitude }), () => done(null),
    { enableHighAccuracy: false, timeout, maximumAge: 600_000 }));
}

/** The rule itself. `towns` is null when the list can't be read (offline): the chosen town is then trusted. */
export function townToOpen(towns: Ooru[] | null, chosen: string | null, me: Point | null): { slug: string; own: string; located: boolean } {
  const own = chosen && (!towns || towns.some((t) => t.slug === chosen)) ? chosen : DEFAULT_OORU; // never a draft
  const near = me && towns ? nearestTown(me, towns, own === chosen ? towns.find((t) => t.slug === own) : undefined) : null;
  return near ? { slug: near.town.slug, own, located: near.town.slug !== own } : { slug: own, own, located: false };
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
    const look = navigator.onLine && !staysWith(chosen ?? DEFAULT_OORU);
    const me = look ? await Promise.race([knownPosition(WAIT_MS), late]) : null;
    if (!me && (!chosen || chosen === DEFAULT_OORU)) return false;
    const { slug, own, located } = townToOpen(await Promise.race([publishedTowns(), late]), chosen, me);
    if (slug === DEFAULT_OORU) return false;
    if (located) { try { sessionStorage.setItem(OPENED, own); } catch { /* private mode: no way back is offered, "Change town" is there */ } }
    window.location.replace(`/${slug}${url.pathname}${url.search}${url.hash}`);
    return true;
  })().catch(() => false);
}

/** The town the reader would have had, when this page was opened by the phone's location instead. Told once. */
export const OPENED_INSTEAD_OF: string | null = (() => {
  try {
    const own = sessionStorage.getItem(OPENED);
    if (own && ooruSlug() !== DEFAULT_OORU) sessionStorage.removeItem(OPENED);
    return ooruSlug() !== DEFAULT_OORU ? own : null;
  } catch { return null; }
})();
