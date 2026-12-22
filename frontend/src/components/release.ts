/* A new release of the site while someone has it open (an app can stay open for days). The service worker says which
   release it now serves; if this page is older, the next move to another page loads the new one. Nobody is
   interrupted in the middle of reading or typing. */

const EVERY = 3600_000;
const entry = () => new URL(document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.src ?? "/", location.href).pathname;
let newer = false;

/** This page's release, for things saved per release (offlineReady.ts). */
export const releaseId = entry;

export function watchReleases(reg: ServiceWorkerRegistration) {
  let checked = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || Date.now() - checked < EVERY || !navigator.onLine) return;
    checked = Date.now();
    void reg.update().catch(() => undefined);
  });
}

export function listenForRelease() {
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type === "release" && typeof e.data.entry === "string" && e.data.entry) newer = e.data.entry !== entry();
  });
}

/** Called when the visitor has moved to another page. Editors keep their screen: they may have several drafts open. */
export function loadNewRelease(pathname: string): boolean {
  if (!newer || !navigator.onLine || pathname.startsWith("/admin")) return false;
  newer = false;
  location.reload();
  return true;
}
