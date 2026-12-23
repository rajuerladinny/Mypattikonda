/* Mana Ooru service worker: keeps the site usable on a weak or missing signal.
 * - Pages: network first, falling back to the saved copy, also when the network takes too long.
 * - Public API (GET /api/..., not /api/admin): the same, and a saved answer says when it was saved.
 * - Built assets and photos: cache first.
 * The site build fills in BUILD and ENTRY (vite.config.ts), so every release is a new version of this file: it
 * keeps its own files apart from the release before, and tells open pages that a newer site is there. Saved
 * answers and photos are shared by all releases and stay. */
const BUILD = "dev";
const ENTRY = "";
const SHELL = `ptk-shell-${BUILD}`;
const DATA = "ptk-data-v7";
const MEDIA = "ptk-media-v7";
const MAX_MEDIA = 150, MAX_DATA = 400;
const PATIENCE = { page: 6000, data: 8000 }; // how long to wait for the network when a saved copy exists

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/", "/manifest.webmanifest", "/favicon.svg"])).then(() => self.skipWaiting()));
});

const shells = async () => (await caches.keys()).filter((k) => k.startsWith("ptk-shell-") && k !== SHELL).reverse(); // newest first

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // The release before stays until the next one, for pages still open from it and until this one is saved.
    const [previous] = await shells();
    const keep = [SHELL, DATA, MEDIA, previous];
    await Promise.all((await caches.keys()).filter((k) => !keep.includes(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
    for (const page of await self.clients.matchAll({ type: "window" })) page.postMessage({ type: "release", entry: ENTRY });
  })());
});

/** A file or page saved by this release, else by the one before. */
async function saved(request, options) {
  for (const name of [SHELL, ...(await shells())]) {
    const hit = await (await caches.open(name)).match(request, options);
    if (hit) return hit;
  }
}

async function trim(cache, limit) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((k) => cache.delete(k)));
}

/** The saved answer, marked with the time the server gave it, so the page can say how old it is. */
function marked(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Saved-Copy", headers.get("date") || "unknown");
  headers.delete("content-encoding"); // the saved body is already unpacked
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function networkFirst(event, cacheName, patience, savedCopy) {
  const { request } = event;
  const network = (async () => {
    const response = await fetch(request);
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(cacheName).then(async (c) => { await c.put(request, copy); if (cacheName === DATA) await trim(c, MAX_DATA); }).catch(() => {}));
    }
    return response;
  })();
  event.waitUntil(network.catch(() => {})); // a late answer still gets saved for next time
  return new Promise((resolve, reject) => {
    const slow = setTimeout(async () => { const copy = await savedCopy().catch(() => null); if (copy) resolve(copy); }, patience);
    network.then((r) => { clearTimeout(slow); resolve(r); }, async (err) => {
      clearTimeout(slow);
      const copy = await savedCopy().catch(() => null);
      if (copy) resolve(copy); else reject(err);
    });
  });
}

async function cacheFirst(request, cacheName, limit) {
  const cache = await caches.open(cacheName);
  // Built files have their content in the name, so any saved copy is the right one.
  const cached = await (limit ? cache.match(request) : saved(request, { ignoreVary: true }));
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    if (limit) await trim(cache, limit);
  }
  return response;
}

/* With no signal and no saved copy of this exact page: this town's home page (its HTML names the town,
   so the app opens the right town and routes to the page), else the default town's. */
async function offlinePage(url) {
  const seg = url.pathname.split("/")[1];
  const home = seg ? await saved(`/${seg}/`) : null;
  return home || (await saved("/")) || Response.error();
}

/* The site asks (see offlineReady.ts) to save the pages people need with no signal. */
self.addEventListener("message", (event) => {
  const d = event.data;
  if (!d || d.type !== "save-pages" || !Array.isArray(d.urls)) return;
  const urls = d.urls.filter((u) => typeof u === "string" && u.startsWith("/") && !u.startsWith("//") && !u.startsWith("/api/") && !u.startsWith("/admin")).slice(0, 12);
  event.waitUntil(caches.open(SHELL).then((cache) => Promise.all(urls.map((u) =>
    fetch(u, { credentials: "same-origin" }).then((r) => (r.ok && (r.headers.get("content-type") || "").includes("text/html") ? cache.put(u, r) : null)).catch(() => null)))));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if ([...request.headers.keys()].some(k => k === "authorization" || (k.startsWith("x-") && k.endsWith("-key")))) return;
  if (["/api/neighbour-needs", "/api/society/space", "/api/offers", "/api/home-services", "/api/notices", "/api/area-updates"].some(prefix => url.pathname.startsWith(prefix))) return;
  if (url.pathname.startsWith("/api/admin") || url.pathname.startsWith("/admin")) return;

  if (url.pathname === "/ads.txt" || (request.mode === "navigate" && url.pathname.startsWith("/api/"))) return;
  if (url.pathname.startsWith("/api/city-transit/")) return; // Never replay expired arrivals offline.
  if (url.pathname.startsWith("/api/ads")) return; // ads and click links always come fresh from the network
  if (request.mode === "navigate") {
    // Each page's HTML carries its own share-preview tags; cache per URL, fall back to the home shell.
    event.respondWith(networkFirst(event, SHELL, PATIENCE.page, () => saved(request)).catch(() => offlinePage(url)));
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirst(event, DATA, PATIENCE.data, async () => {
      const copy = await (await caches.open(DATA)).match(request);
      return copy && marked(copy);
    }));
    return;
  }
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(request, SHELL));
    return;
  }
  if (url.pathname.startsWith("/media/")) {
    event.respondWith(cacheFirst(request, MEDIA, MAX_MEDIA));
  }
});

// ---------- push notifications (see /alerts) ----------
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/";
  // The alert's own town's icon (sent with it); the built-in icon for older messages.
  const icon = typeof data.icon === "string" && data.icon.startsWith("/api/brand/") ? data.icon : "/icons/icon-192.png";
  event.waitUntil(self.registration.showNotification(data.title || "Mana Ooru", {
    body: data.body || "",
    icon,
    badge: icon,
    tag: data.tag || undefined,
    data: { url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  // One more tap on an alert for that page; nothing about the phone is sent (Admin -> Stats).
  event.waitUntil(fetch("/api/stats/alert", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }), keepalive: true }).catch(() => {}));
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin && "focus" in c) {
        try {
          await c.focus();
          if ("navigate" in c) { await c.navigate(url); return; }
        } catch { /* a page this file doesn't look after yet can't be moved: open a new one */ }
      }
    }
    return self.clients.openWindow(url);
  })());
});

/* The browser sometimes gives a phone a new alert address. Every alert asked for on the old one moves over. */
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    const old = event.oldSubscription;
    if (!old) return; // the site puts it right on the next visit (push.ts)
    const now = event.newSubscription || (await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: old.options.applicationServerKey }));
    await fetch("/api/push/renew", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ old_endpoint: old.endpoint, ...now.toJSON() }) });
  })());
});
