import { test, expect, type Page } from "@playwright/test";

/* Trip with several stops, comparison, saved starting points and "Search this area" on the Kodigehalli map. */
const url = "/bengaluru/map?pilot=kodigehalli&lang=en&radius=1&category=pharmacies";
test.use({ reducedMotion: "reduce" });

// Sample places around a sample area, in the shape of the whole-city list.
const place = (id: string, lat: number, lon = 77.6, pos = "osm") => ({ id, name: "Sample " + id, category: "pharmacies", type: "pharmacy", list: "retail",
  area: "Sample Road", lat, lon, pos, acc: null, dist: Math.round(Math.abs(lat - 12.97) * 111195), band: 250, curated: false });
const places = [place("far", 12.978), place("near", 12.972), place("middle", 12.975), place("rough", 12.971, 77.6, "estimate"), place("fifth", 12.9705)];

test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", r => r.abort());
  await page.route("**/api/nearby/summary?*", r => r.fulfill({ json: { counts: { pharmacies: 5 }, nearest: { pharmacies: places[1] }, total: 5, covered: true } }));
  await page.route(/\/api\/nearby\?/, r => r.fulfill({ json: { places } }));
  await page.addInitScript(() => {
    if (sessionStorage.getItem("ready")) return;
    sessionStorage.setItem("ready", "1");
    localStorage.setItem("mana-ooru-apartment:bengaluru", "area:sample gardens");
    localStorage.setItem("mana-ooru-area:bengaluru", JSON.stringify({ name: "Sample Gardens", lat: 12.97, lon: 77.6 }));
  });
});
const add = (page: Page, id: string) => page.locator(`[data-place="${id}"]`).getByTestId("trip-add").click();
const order = (page: Page) => page.locator("[data-stop]").evaluateAll(els => els.map(e => e.getAttribute("data-stop")));

test("plan a trip: order, straight-line total, road route and reload", async ({ page }) => {
  await page.goto(url);
  await page.getByRole("button", { name: "See all 5" }).click();
  for (const id of ["far", "near", "middle"]) await add(page, id);
  const panel = page.getByTestId("trip-panel");
  const metres = async () => { const m = /≈ ([\d.]+) (k?m)/.exec(await page.getByTestId("trip-total").innerText())!; return +m[1] * (m[2] === "km" ? 1000 : 1); };
  await expect(page.getByTestId("trip-total")).toContainText("in straight lines, there and back. The road is longer.");
  await expect(page.locator(".map-stop")).toHaveCount(3);
  await panel.getByLabel("Come back to the start").uncheck(); // one way, so the order matters
  const before = await metres();
  await panel.getByRole("button", { name: "Use the shortest order" }).click();
  expect(await order(page)).toEqual(["near", "middle", "far"]);
  expect(await metres()).toBeLessThan(before);
  expect(await metres()).toBeCloseTo(900, -2); // 0.008 degrees north
  await expect(panel.getByRole("button", { name: "Use the shortest order" })).toHaveCount(0);

  const route = async () => new URL((await panel.getByRole("link", { name: /Road route in Google Maps/ }).getAttribute("href"))!).searchParams;
  expect((await route()).get("origin")).toBe("12.970000,77.600000");
  expect((await route()).get("destination")).toBe("12.978000,77.600000");
  expect((await route()).get("waypoints")).toBe("12.972000,77.600000|12.975000,77.600000");

  // An approximate place goes by its name; a fifth stop doesn't fit.
  await add(page, "rough");
  expect((await route()).get("destination")).toBe("Sample rough, Sample Road, Bengaluru");
  await expect(page.locator('[data-place="fifth"]').getByTestId("trip-add")).toBeDisabled();

  await panel.getByRole("button", { name: "Move earlier: Sample rough" }).click();
  await panel.getByRole("button", { name: "Remove from trip: Sample middle" }).click();
  expect(await order(page)).toEqual(["near", "rough", "far"]);
  await page.reload();
  await expect.poll(() => order(page)).toEqual(["near", "rough", "far"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await panel.getByRole("button", { name: "Clear" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator(".map-stop")).toHaveCount(0);
});

test("save starting points, switch between them and compare places from each", async ({ page }) => {
  await page.goto(url);
  const starts = page.getByTestId("saved-starts");
  await starts.getByRole("button", { name: /Save this starting point/ }).click();
  await starts.getByLabel("Name for this starting point").fill("Office");
  await starts.getByRole("button", { name: "Save", exact: true }).click();
  await expect(starts.getByRole("button", { name: "Office", exact: true })).toHaveAttribute("aria-pressed", "true");

  // The phone's own position is saved under the name given, rounded.
  await page.evaluate(() => { localStorage.setItem("mana-ooru-here:bengaluru", JSON.stringify({ lat: 12.9781234, lon: 77.6 })); localStorage.setItem("mana-ooru-apartment:bengaluru", "my-location"); });
  await page.reload();
  await starts.getByRole("button", { name: /Save this starting point/ }).click();
  await starts.getByLabel("Name for this starting point").fill("Home");
  await starts.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("map-heading").locator("h1")).toHaveText("Home");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("mana-ooru-starts:bengaluru")!).map((s: { lat: number }) => s.lat))).toEqual([12.97, 12.978]);

  await page.getByRole("button", { name: "See all 5" }).click();
  await add(page, "near");
  await add(page, "far");
  await page.getByTestId("trip-compare").locator("summary").click();
  const row = (name: string) => page.getByTestId("trip-compare").getByRole("row").filter({ hasText: name }).locator("td");
  await expect(row("From Home").nth(1)).toContainText("nearest");
  await expect(row("From Office").nth(0)).toContainText("nearest");

  await starts.getByRole("button", { name: "Office", exact: true }).click();
  await expect(page.getByTestId("map-heading").locator("h1")).toHaveText("Sample Gardens");
  await starts.getByRole("button", { name: /Remove saved starting point: Office/ }).click();
  await expect(starts.getByRole("button", { name: "Office", exact: true })).toHaveCount(0);
});

test("search this area moves the start, the circle and the list to the middle of the map", async ({ page }) => {
  await page.goto(url);
  const box = page.locator(".map-box");
  await expect(page.locator(".map-pin, .map-group").first()).toBeVisible();
  const here = page.getByRole("button", { name: "Search this area" });
  await expect(here).toHaveCount(0);
  await box.scrollIntoViewIfNeeded();
  await expect(page.locator(".leaflet-zoom-anim")).toHaveCount(0);  // the map ignores a drag during its opening zoom
  const b = (await box.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2 + 90, b.y + b.height - 60);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 60, b.y + b.height - 60, { steps: 6 });
  await page.waitForTimeout(150); // no fling
  await page.mouse.up();
  const asked = page.waitForRequest(r => /\/api\/nearby\?/.test(r.url()));
  await here.click();
  const sent = new URL((await asked).url()).searchParams;
  expect(Number(sent.get("lon"))).toBeGreaterThan(77.603); // dragged left, so the middle moved east
  expect(Number(sent.get("lat"))).toBeCloseTo(12.97, 2);
  await expect(page.getByTestId("map-heading").locator("h1")).toHaveText("Area on the map");
  await expect(here).toHaveCount(0);
});

test("a pin and a Kodigehalli card can join the trip", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("mana-ooru-apartment:bengaluru"));
  await page.goto("/bengaluru/map?pilot=kodigehalli&lang=kn&radius=3&category=pharmacies&view=list");
  const all = page.locator(".near-retail footer button");
  await all.click();
  const card = page.locator(".near-retail article:not(:has([data-testid=unplaced]))").first();
  await card.locator(".shop-more-btn").click();
  await card.getByTestId("trip-add").click();
  await expect(page.getByTestId("trip-panel")).toContainText("ನನ್ನ ಪ್ರಯಾಣ");
  await page.goto("/bengaluru/map?pilot=kodigehalli&lang=en&radius=3&category=pharmacies");
  for (let i = 0; i < 6 && !await page.locator(".map-pin").count(); i++) {
    await page.locator(".map-group").first().evaluate((g: HTMLElement) => g.click());
    await page.waitForTimeout(500);
  }
  await expect(page.getByTestId("trip-panel")).toBeVisible();
  const inTrip = await order(page);
  await page.locator(".map-pin").first().focus();
  await page.keyboard.press("Enter");
  await page.locator(".map-pop").getByRole("button", { name: /Trip|In trip/ }).click();
  await expect.poll(async () => (await order(page)).join()).not.toBe(inTrip.join());
});

test("a pin's popup stays open when the list arrives late, and stays closed once closed", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("mana-ooru-apartment:bengaluru")); // Kodigehalli, not the sample area
  let answer = () => {};
  const late = new Promise<void>(done => { answer = done; });
  await page.route("**/api/area-places**", async r => { // the real answer, held back, with every place about 100 m further north
    const got = await (await r.fetch()).json();
    for (const at of Object.values<[number, number]>(got.positions)) at[0] += 0.0009;
    await late;
    await r.fulfill({ json: got });
  });
  await page.goto("/bengaluru/map?pilot=kodigehalli&lang=en&radius=3&category=pharmacies");
  await page.locator(".map-group, .map-pin").first().waitFor();
  for (let i = 0; i < 6 && !await page.locator(".map-pin").count(); i++) {
    await page.locator(".map-group").first().evaluate((g: HTMLElement) => g.click());
    await page.waitForTimeout(500);
  }
  await page.locator(".map-pin").first().focus();
  await page.keyboard.press("Enter");
  const popup = page.locator(".map-pop");
  await expect(popup).toBeVisible();
  const name = await popup.locator("strong").textContent();
  await page.locator(".map-pin").first().evaluate(p => { (p as HTMLElement).dataset.old = "1"; });
  answer();
  await expect(page.locator(".map-pin[data-old]")).toHaveCount(0); // the pins were drawn again
  await expect(popup.locator("strong")).toHaveText(name!);
  await page.locator(".leaflet-popup-close-button").click();
  await expect(popup).toHaveCount(0);
  await page.locator(".leaflet-control-zoom-in").click();
  await page.waitForTimeout(600);
  await expect(popup).toHaveCount(0);
});
