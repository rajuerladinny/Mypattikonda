/* Pattikonda service worker: keeps the site usable on a weak or missing signal.
 * - Pages: network first, falling back to the cached app shell.
 * - Public API (GET /api/..., not /api/admin): network first, falling back to the last response.
 * - Built assets and photos: cache first.
 * Bump VERSION when this file changes. */
const VERSION = "v7";
const SHELL = `ptk-shell-${VERSION}`;
const DATA = `ptk-data-${VERSION}`;
const MEDIA = `ptk-media-${VERSION}`;
const MAX_MEDIA = 150;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/", "/manifest.webmanifest", "/favicon.svg"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, DATA, MEDIA].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(fallbackUrl ?? request, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(fallbackUrl ?? request);
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(request, cacheName, limit) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    if (limit) {
      const keys = await cache.keys();
      if (keys.length > limit) await cache.delete(keys[0]);
    }
  }
  return response;
}

/* With no signal and no saved copy of this exact page: this town's home page (its HTML names the town,
   so the app opens the right town and routes to the page), else the default town's. */
async function offlinePage(url) {
  const cache = await caches.open(SHELL);
  const seg = url.pathname.split("/")[1];
  const home = seg ? await cache.match(`/${seg}/`) : null;
  return home || (await cache.match("/")) || Response.error();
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
    event.respondWith(networkFirst(request, SHELL).catch(() => offlinePage(url)));
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirst(request, DATA));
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
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin && "focus" in c) {
        await c.focus();
        if ("navigate" in c) return c.navigate(url);
        return;
      }
    }
    return self.clients.openWindow(url);
  })());
});
