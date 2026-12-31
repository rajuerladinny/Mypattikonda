import { expect, test } from "@playwright/test";

/* What a first visit asks for. The server writes the small answers into the page (backend page_data.py), so the first
   screen is right from its first moment. */
test.use({ serviceWorkers: "block" });

const IN_PAGE = ["/api/sections", "/api/locations", "/api/location", "/api/weather", "/api/whatsapp/links", "/api/site-config", "/api/site/popular-pages",
  "/api/timings", "/api/slides", "/api/ticker", "/api/market-prices/summary", "/api/market-prices/week", "/api/holidays", "/api/panchang",
  "/api/panchang/special", "/api/deadlines/soon", "/api/studio", "/api/countdown", "/api/scam-alert", "/api/towns"];

for (const town of ["/", "/hyderabad/"]) {
  test(`home at ${town} asks only for what the page doesn't carry`, async ({ page, request }) => {
    const html = await (await request.get(town)).text();
    const carried = JSON.parse(/id="page-data">(.*?)<\/script>/.exec(html)![1]) as { data: [unknown, unknown][] };
    expect(carried.data.length).toBeGreaterThan(12);
    const asked: string[] = [];
    page.on("request", (r) => { const u = new URL(r.url()); if (u.pathname.startsWith("/api/") && r.method() === "GET") asked.push(u.pathname); });
    await page.goto(`${town}?lang=en`);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    // An answer too long for the page is asked for as before, so a few may be left.
    expect(asked.filter((a) => IN_PAGE.includes(a)).length, asked.join("\n")).toBeLessThanOrEqual(2);
    expect(asked.length, asked.join("\n")).toBeLessThanOrEqual(16);
  });
}

test("a button for an empty page never shows, not even while the page loads", async ({ page, request }) => {
  const counts = await (await request.get("/api/sections", { headers: { "X-Location": "hyderabad" } })).json() as Record<string, number>;
  const empty = ([["cinemas", "/cinemas"], ["offers", "/offers"], ["weddings", "/weddings"], ["exams", "/exams"], ["sports", "/sports"]] as const).filter(([k]) => counts[k] === 0).map(([, to]) => `/hyderabad${to}`);
  expect(empty.length, "every page has something: choose other pages for this test").toBeGreaterThan(0);
  await page.route("**/api/**", async (r) => { await new Promise((ok) => setTimeout(ok, 1200)); await r.continue(); }); // a slow line
  await page.addInitScript(() => {
    const seen = ((window as unknown as { seen: Set<string> }).seen = new Set<string>());
    const look = () => { document.querySelectorAll("header a[href], main a[href]").forEach((a) => { if (a.closest("#root")?.querySelector("footer")) seen.add(a.getAttribute("href")!); }); requestAnimationFrame(look); };
    requestAnimationFrame(look);
  });
  await page.goto("/hyderabad/?lang=en");
  await expect(page.locator("main h1").first()).toBeVisible();
  await page.waitForTimeout(2500);
  const seen = await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen]);
  expect(seen.length).toBeGreaterThan(10);
  expect(seen.filter((to) => empty.includes(to))).toEqual([]);
});

test("the list of a town's places waits for a scroll, however slow the line", async ({ page }) => {
  const code: string[] = [];
  page.on("request", (r) => { if (/\/assets\/(NearCard|CityHome|leaflet)/.test(r.url())) code.push(r.url()); });
  await page.route("**/api/ticker*", async (r) => { await new Promise((ok) => setTimeout(ok, 3000)); await r.continue(); });
  await page.goto("/?lang=en");
  await expect(page.getByTestId("town-list-soon")).toBeAttached();
  await page.waitForTimeout(2200); // longer than the one second it used to wait
  expect(code).toEqual([]);
  await page.getByTestId("town-list-soon").scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 200);
  await expect.poll(() => code.some((c) => /NearCard/.test(c))).toBe(true);
  await page.getByRole("button", { name: /^See all kinds/ }).click(); // the full lists only for someone who asks
  await expect(page.getByTestId("city-home")).toBeVisible();
  expect(code.filter((c) => /leaflet/.test(c))).toEqual([]); // the map's code only comes with a map
});

test("the footer waits for a late city lookup and skips the unused town price", async ({ page }) => {
  // Simulate a saved shell with no embedded town or query results.
  await page.route("**/bengaluru/about?lang=en", async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('id="ooru-town"', 'id="old-town"').replace('id="page-data"', 'id="old-data"');
    await route.fulfill({ response, body });
  });
  const prices: string[] = [];
  page.on("request", r => {
    if (new URL(r.url()).pathname === "/api/market-prices") prices.push(r.url());
  });
  const lookup = page.waitForResponse(r => new URL(r.url()).pathname === "/api/location");
  await page.route("**/api/location", async route => {
    await page.locator(".mana-footer").waitFor({ state: "attached" });
    await route.continue();
  });
  await page.goto("/bengaluru/about?lang=en");
  expect((await lookup).ok()).toBeTruthy();
  await expect(page.locator(".mana-footer-brand")).toContainText("Bengaluru");
  await page.waitForLoadState("networkidle");
  expect(prices).toEqual([]);
});
