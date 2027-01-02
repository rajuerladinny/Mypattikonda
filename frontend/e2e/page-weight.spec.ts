import { expect, test } from "@playwright/test";

/* Budgets for a first visit on a phone, counted as sent (compressed). A page over its budget fails here before it
   reaches people on slow or paid data. If a page really needs more, raise its number in the same change and say why.
   Shop and event photos added by editors are not counted: only what this repository ships. */
const KB = 1024;
const PAGES: { name: string; path: string; js: number; total: number }[] = [
  { name: "town home", path: "/?lang=en", js: 200, total: 430 },
  { name: "Bengaluru home", path: "/bengaluru/?lang=en", js: 300, total: 540 },
  { name: "Hyderabad home", path: "/hyderabad/?lang=en", js: 255, total: 430 },
  { name: "Gurugram home", path: "/gurugram/", js: 240, total: 430 },
  { name: "Kodigehalli page", path: "/bengaluru/neighbourhood?lang=en", js: 450, total: 760 },
  { name: "map", path: "/bengaluru/map?lang=en", js: 390, total: 580 },
  { name: "search", path: "/search?lang=en", js: 205, total: 340 },
  // 205.4 KB before the village pages and 205.5 with them: every new page adds its file names to the main code.
  { name: "market prices", path: "/market-prices?lang=en", js: 206, total: 360 },
];

test.use({ serviceWorkers: "block" }); // the first visit only, not what is saved for later

for (const { name, path, js, total } of PAGES) {
  test(`first visit stays light: ${name}`, async ({ page, baseURL }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    const kinds = new Map<string, string>(), sizes: { path: string; kind: string; bytes: number }[] = [];
    cdp.on("Network.responseReceived", (e) => { if (e.response.url.startsWith(baseURL!)) kinds.set(e.requestId, new URL(e.response.url).pathname); });
    cdp.on("Network.loadingFinished", (e) => {
      const file = kinds.get(e.requestId);
      if (file && !file.startsWith("/media/")) sizes.push({ path: file, kind: file.endsWith(".js") || file.endsWith(".wasm") ? "js" : "other", bytes: e.encodedDataLength });
    });
    await page.goto(path);
    await expect(page.locator("main h1, main input").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    const sum = (kind?: string) => Math.round(sizes.filter((s) => !kind || s.kind === kind).reduce((n, s) => n + s.bytes, 0) / KB);
    const largest = [...sizes].sort((a, b) => b.bytes - a.bytes).slice(0, 8).map((s) => `${Math.round(s.bytes / KB)} KB ${s.path}`).join("\n");
    test.info().annotations.push({ type: "weight", description: `${name}: ${sum("js")} KB code, ${sum()} KB in all` });
    expect(sizes.length, "nothing was measured").toBeGreaterThan(5);
    expect(sum("js"), `code on the ${name}, KB. Largest:\n${largest}`).toBeLessThanOrEqual(js);
    expect(sum(), `everything on the ${name}, KB. Largest:\n${largest}`).toBeLessThanOrEqual(total);
  });
}

test("other cities load no Kodigehalli list, and English pages no Telugu or Kannada font", async ({ page }) => {
  const got: string[] = [];
  page.on("request", (r) => got.push(new URL(r.url()).pathname));
  for (const path of ["/hyderabad/?lang=en", "/shops?lang=en"]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
  }
  expect(got.filter((p) => /\/assets\/(area-near|area-far|kodigehalli-(?!shops))|noto-sans/.test(p))).toEqual([]);
  // Reading in Telugu brings the font, so the letters look the same on every phone.
  await page.goto("/shops?lang=te");
  await expect.poll(() => got.some((p) => /noto-sans-telugu/.test(p))).toBe(true);
});

test("the busiest answers come back quickly", async ({ request }) => {
  for (const [path, town] of [["/api/ticker", "pattikonda"], ["/api/slides", "bengaluru"], ["/api/places?limit=20", "pattikonda"], ["/api/market-prices?days=7", "pattikonda"],
    ["/api/localities", "hyderabad"], ["/api/search-index", "pattikonda"]]) {
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const start = Date.now();
      const r = await request.get(path, { headers: { "X-Location": town } });
      times.push(Date.now() - start);
      expect(r.status(), path).toBe(200);
    }
    // The middle one of five, so one busy moment on the test machine doesn't decide it.
    expect(times.sort((a, b) => a - b)[2], `${path} took ${times.join(", ")} ms`).toBeLessThan(400);
  }
});
