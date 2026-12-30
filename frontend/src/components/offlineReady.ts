import { IN_APP, forApp } from "../inApp";
import { releaseId } from "./release";
import { lowData } from "./lowData";
import { api, request } from "../api";
import { ooruSlug, townPath } from "../ooru";
import { prefetchPath } from "../routes";

/* "Works without signal": a little while after the site opens, fetch the things people need most when
   the signal drops (emergency numbers, hospitals and police, bus times, doctors, prices, weather) and
   the code for those pages. The fetches go through the service worker, which keeps the last good copy
   for this town, so these pages open later with no signal even if they were never visited.
   Skipped in low data mode, when offline, without a service worker, and if it ran in the last 6 hours for
   the same release of the site. */

const EVERY = 6 * 3600_000;
const key = (slug: string) => `mana-offline:${slug}`;
export const OFFLINE_PAGES = forApp(["/emergency", "/buses", "/doctors", "/market-prices", "/weather"]);

export function savedAt(slug = ooruSlug()): number | null {
  try { const v = Number(localStorage.getItem(key(slug))); return v > 0 ? v : null; } catch { return null; }
}

export async function saveForOffline(): Promise<boolean> {
  const slug = ooruSlug();
  // The same requests the pages make (same address and query), so the saved copy is the one they ask for.
  const results = await Promise.allSettled([
    api.numbers(),
    api.places({ category: forApp(["hospitals", "police"]), limit: 30 }),
    request("/buses/board"),
    ...(IN_APP ? [] : [api.doctors(undefined, false, undefined)]),
    api.marketPrices(7),
    api.weather(),
  ]);
  const pages = slug === "bengaluru" ? [...OFFLINE_PAGES, "/neighbourhood"] : OFFLINE_PAGES;
  pages.forEach(prefetchPath);
  void import("./TownPanel").catch(() => { /* next time */ }); // "Change town" works with no signal too
  // The pages themselves (and this town's home), so they open from the saved copy with no signal.
  navigator.serviceWorker?.controller?.postMessage({ type: "save-pages", urls: [townPath("/"), ...pages.map(townPath)] });
  const ok = results[0].status === "fulfilled"; // emergency numbers are the one that matters most
  if (ok) { try { localStorage.setItem(key(slug), String(Date.now())); localStorage.setItem(`${key(slug)}:release`, releaseId()); } catch { /* private mode */ } }
  return ok;
}

export function scheduleOfflineSave() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (lowData() || !navigator.onLine) return;
  const last = savedAt();
  let release: string | null = null;
  try { release = localStorage.getItem(`${key(ooruSlug())}:release`); } catch { /* private mode */ }
  if (last && Date.now() - last < EVERY && release === releaseId()) return; // a new release needs its own copy
  navigator.serviceWorker.ready.then(() => {
    const run = () => { if (navigator.onLine) void saveForOffline(); };
    // After the page has settled, so it never competes with what the visitor opened.
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
    setTimeout(() => (idle ? idle(run, { timeout: 5000 }) : run()), 4000);
  }).catch(() => { /* no service worker: nothing to save into */ });
}
