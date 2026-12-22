import { test, expect, type Page } from "@playwright/test";

/* The results map and the list must agree under the same filters, and distances on the map must say they are straight lines. */
const url = "/bengaluru/map?pilot=kodigehalli&lang=en";
test.use({ reducedMotion: "reduce" });
test.beforeEach(async ({ page }) => { await page.route("https://tile.openstreetmap.org/**", r => r.abort()); });

/** Places drawn on the map: single pins count one, groups their number. */
const drawn = (page: Page) => page.evaluate(() =>
  document.querySelectorAll(".map-box .map-pin").length
  + [...document.querySelectorAll(".map-box .map-group")].reduce((n, g) => n + Number(g.textContent), 0));

/** What the line under the map says: places on the map, and in the list. */
async function said(page: Page) {
  const text = await page.getByTestId("map-agree").innerText();
  const all = /^All (\d+)/.exec(text), some = /^(\d+) of (\d+)/.exec(text);
  return all ? { on: +all[1], listed: +all[1] } : { on: +some![1], listed: +some![2] };
}

test("map pins match the list for the same category, distance and place type", async ({ page }) => {
  for (const [category, radius] of [["pharmacies", 3], ["schools", 5], ["hospitals", 3]] as const) {
    await page.goto(`${url}&category=${category}&radius=${radius}`);
    const { on, listed } = await said(page);
    expect(on).toBeGreaterThan(0);
    expect(Number(await page.locator(".near-retail > header > span").innerText())).toBe(listed);
    await expect.poll(() => drawn(page)).toBe(on);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); // fits the phone
  }
  // A place-type filter inside the list changes the map too.
  const before = await said(page);
  const type = page.getByRole("group", { name: "Place type" }).getByRole("button").nth(1);
  await type.click();
  await expect.poll(async () => (await said(page)).listed).toBeLessThan(before.listed);
  expect(Number(await page.locator(".near-retail > header > span").innerText())).toBe((await said(page)).listed);
  await expect.poll(async () => await drawn(page) === (await said(page)).on).toBe(true);
});

test("no count under the map until the farther places have arrived", async ({ page }) => {
  let send = () => {};
  const held = new Promise<void>(done => { send = done; });
  await page.route("**/assets/area-far*", async r => { await held; await r.continue(); });
  await page.goto(url + "&category=schools&radius=5");
  await expect(page.getByTestId("map-loading")).toHaveText("Loading places farther away…");
  await expect(page.getByTestId("map-agree")).toHaveCount(0);
  await page.evaluate(() => { // every count shown from here on, however briefly
    const seen: string[] = (window as unknown as { seen: string[] }).seen = [];
    new MutationObserver(() => {
      const text = document.querySelector("[data-testid=map-agree]")?.textContent;
      if (text && seen.at(-1) !== text) seen.push(text);
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  });
  send();
  const { on } = await said(page);
  await expect.poll(() => drawn(page)).toBe(on);
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toHaveLength(1); // the first one was right
});

test("a group opens into pins, and a pin leads to its card and a road route", async ({ page }) => {
  await page.goto(url + "&category=pharmacies&radius=3");
  await expect(page.locator(".map-pin, .map-group").first()).toBeVisible();
  for (let i = 0; i < 6 && await page.locator(".map-group").count(); i++) {
    const zoomed = await page.locator(".map-group").first().getAttribute("aria-label");
    expect(zoomed).toMatch(/\d+ places, zoom in/);
    await page.locator(".map-group").first().evaluate((g: HTMLElement) => g.click()); // it may sit just outside the view
    await page.waitForTimeout(500);
    if (await page.locator(".map-pin:not(.is-rough)").count()) break;
  }
  const pin = page.locator(".map-pin:not(.is-rough)").first();
  const name = (await pin.getAttribute("title"))!;
  await pin.focus();
  await page.keyboard.press("Enter");
  const pop = page.locator(".map-pop");
  await expect(pop).toContainText(name);
  await expect(pop).toContainText("in a straight line from Sowmya Sankalp Apartment");
  await expect(pop.getByRole("link", { name: /Road route/ })).toHaveAttribute("href", /google\.com\/maps\/dir\/.*destination=1[23]\.\d+/);
  await pop.getByRole("button", { name: "Show in list" }).click();
  await expect(page.locator(".near-retail article.is-flash")).toContainText(name);
});

test("the circle, the lists and the verified search follow the chosen area", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mana-ooru-apartment:bengaluru", "area:sample gardens");
    localStorage.setItem("mana-ooru-area:bengaluru", JSON.stringify({ name: "Sample Gardens", lat: 12.97, lon: 77.6 }));
  });
  const place = (id: string, lat: number) => ({ id, name: "Sample " + id, category: "pharmacies", type: "pharmacy", list: "retail", area: null,
    lat, lon: 77.6, pos: "osm", acc: null, dist: 200, band: 250, curated: false });
  const places = [place("one", 12.971), place("two", 12.975)];
  await page.route("**/api/nearby/summary?*", r => r.fulfill({ json: { counts: { pharmacies: 2 }, nearest: { pharmacies: places[0] }, total: 2, covered: true } }));
  await page.route(/\/api\/nearby\?/, r => r.fulfill({ json: { places } }));
  const asked = page.waitForRequest(r => r.url().includes("/api/places?") && r.url().includes("near_lat"));
  await page.goto(url + "&category=pharmacies&radius=1");
  expect(new URL((await asked).url()).searchParams.get("near_lat")).toBe("12.97");
  await expect(page.locator(".leaflet-tooltip")).toHaveText("Sample Gardens");
  await expect(page.getByTestId("map-agree")).toHaveText("All 2 listed places are on the map.");
  await expect.poll(() => drawn(page)).toBe(2);
});

test("the phone's own position is only sent rounded", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("mana-ooru-apartment:bengaluru", "my-location");
    localStorage.setItem("mana-ooru-here:bengaluru", JSON.stringify({ lat: 13.0061234, lon: 77.7311234 }));
  });
  const asked = page.waitForRequest(r => r.url().includes("/api/places?") && r.url().includes("near_lat"));
  await page.goto(url + "&category=pharmacies&radius=1");
  const sent = new URL((await asked).url()).searchParams;
  expect([sent.get("near_lat"), sent.get("near_lng")]).toEqual(["13.006", "77.731"]);
  await expect(page.locator(".leaflet-tooltip")).toHaveText("Your location");
});

test("a shop in both the area list and the OpenStreetMap list is one pin", async ({ page }) => {
  await page.goto(url + "&category=bakeries&radius=3");
  await expect(page.locator(".map-shops .ms-head")).toBeVisible();
  const { on, listed } = await said(page);
  const main = Number(await page.locator(".near-retail > header > span").innerText());
  const osm = parseInt(await page.locator(".map-shops .ms-head span").innerText());
  expect(listed).toBeGreaterThanOrEqual(main);
  expect(listed).toBeLessThanOrEqual(main + osm);
  await expect.poll(() => drawn(page)).toBe(on);
});

test("when no listed place has a position the map says so", async ({ page }) => {
  await page.route("**/api/area-places?*", r => r.fulfill({ json: { positions: {}, confirmed: [], added: [], gone: [] } }));
  await page.goto(url + "&radius=1&q=Life%20Plus%20Pharma");
  await expect(page.locator(".near-retail article").first()).toContainText("Life Plus Pharma");
  await expect(page.getByTestId("map-agree")).toContainText("None of these places is on the map yet");
  await expect(page.locator(".map-pin, .map-group")).toHaveCount(0);
});
