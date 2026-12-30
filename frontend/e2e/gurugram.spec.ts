import { expect, test, type Page } from "@playwright/test";

/* Gurugram: a Hindi-named city whose pages are in English, and whose home page opens with the city of lights. */
test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem("mana-tour-seen", "1"); localStorage.setItem("mana-posting-rules", "1"); });
});
const total = async (page: Page) => Number((await page.locator("#lights-count").innerText()).replace(/,/g, "").match(/^\d+/)![0]);

test("a sector number moves the map, names the place and starts the lists there", async ({ page }) => {
  await page.goto("/gurugram");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Gurugram");
  await expect(page.getByTestId("lights-where")).toContainText("Near Sadar Bazar");
  await page.getByLabel("Type a number").fill("56");
  await expect(page.getByTestId("lights-where")).toContainText("Near Sector 56");
  await expect(page.getByTestId("near-you")).toContainText("Near Sector 56");
  await expect(page.getByRole("button", { name: "Sector 56", exact: true })).toHaveAttribute("aria-pressed", "true");
  // The ring counts at once, and wider means more.
  await expect.poll(() => total(page)).toBeGreaterThan(20);
  const near = await total(page);
  await page.getByRole("button", { name: "2 km", exact: true }).first().click();
  await expect.poll(() => total(page)).toBeGreaterThan(near);
  // One kind of place: its light, its nearest places.
  await page.getByRole("button", { name: /^Schools \d/ }).click();
  await expect(page.getByRole("heading", { name: "Nearest: schools" })).toBeVisible();
  await expect(page.locator("#lights-near + ol a").first()).toBeVisible();
  await page.getByTestId("lights-where").click();
  await expect(page.getByTestId("city-home")).toContainText("Distances from Sector 56");
  await page.getByLabel("Type a number").fill("999");
  await expect(page.getByText("Sector 999 is not in our list yet.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("the map answers to taps and arrow keys, and up and down still scroll the page until it is tapped", async ({ page }) => {
  await page.goto("/gurugram");
  const stage = page.getByRole("application"), where = page.getByTestId("lights-where");
  await expect(where).toContainText("Near Sadar Bazar");
  await expect(stage).toHaveCSS("touch-action", "pan-y");
  await stage.focus();
  for (let i = 0; i < 3; i++) { await stage.press("ArrowRight"); await page.waitForTimeout(150); }
  await expect(where).not.toContainText("Sadar Bazar");
  const before = await where.innerText();
  const box = (await stage.boundingBox())!;
  await stage.click({ position: { x: box.width * 0.25, y: box.height * 0.6 } });
  await expect(where).not.toContainText(before);
  await expect(stage).toHaveCSS("touch-action", "none");
  await page.getByRole("heading", { name: "Which sector?" }).click();
  await expect(stage).toHaveCSS("touch-action", "pan-y");
});

test("no Telugu or Kannada, even for a phone set to it, and no language button", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ptk-lang", "local"));
  for (const path of ["/gurugram", "/gurugram/near", "/gurugram/near/sector-14", "/gurugram/shops", "/gurugram/emergency", "/gurugram/about", "/gurugram/weather", "/gurugram/visit", "/gurugram/visit/sheetla-mata-temple-gurugram", "/gurugram/visit/trips/two-days-in-gurugram"]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    // Other towns keep their own names in the town picker; everything shown on the page itself is English or Hindi.
    const shown = await page.evaluate(() => (document.querySelector("header")!.innerText + document.querySelector("main")!.innerText + document.querySelector("footer")!.innerText));
    expect(shown.match(/[\u0C00-\u0CFF].*/g) ?? [], path).toEqual([]);
    expect(shown, path).not.toMatch(/Telugu|Tirumala|Andhra/);
    await expect(page.locator("[data-tour=lang]")).toHaveCount(0);
  }
});

test("places to visit: a tapped number shows that place, and the list does the same", async ({ page }) => {
  await page.goto("/gurugram/visit");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Places to visit in Gurugram");
  const map = page.getByTestId("places-map"), one = page.getByTestId("chosen-place");
  await expect(map.getByRole("button")).toHaveCount(9);
  const boxes = await map.getByRole("button").evaluateAll((all) => all.map((b) => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(0, i)) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(40); // a finger each
  await map.getByRole("button", { name: /Museo Camera/ }).click();
  await expect(one.getByRole("heading", { level: 2 })).toHaveText("Museo Camera");
  await expect(one.locator(".open-badge")).toBeVisible();
  await expect(one).toContainText("Tickets were ₹200");
  await page.getByRole("button", { name: /Sultanpur bird sanctuary.*15 km/ }).click();
  await expect(one).toContainText("Check the opening hours before you go");
  await expect(one).toBeFocused();
  await expect(one.getByRole("link", { name: "Show the way" })).toHaveAttribute("href", /destination=28\.468/);
  await expect(map.getByRole("button", { name: /Sultanpur/ })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: /Two days in Gurugram/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Two days in Gurugram");
});

test("two days: each day has its own stops, road and address", async ({ page }) => {
  await page.goto("/gurugram/visit/trips/two-days-in-gurugram");
  const day = page.getByTestId("day");
  await expect(day).toContainText("31 km of driving");
  await expect(day.getByRole("heading", { level: 2 }).first()).toHaveText("Sheetla Mata temple");
  await page.getByRole("button", { name: "Day 2: outside" }).click();
  await expect(page).toHaveURL(/day=2/);
  await expect(day).toContainText("89 km of driving in all, about 1 hour 40 minutes");
  await expect(day.getByRole("heading", { level: 2 })).toHaveText(["Sultanpur bird sanctuary", "Stepwell of Ghaus Ali Shah", "Sheesh Mahal", "Heritage Transport Museum", "Back in the city"]);
  await expect(day.getByRole("link", { name: "Open the day's route" })).toHaveAttribute("href", /waypoints=28\.468/);
  await page.reload();
  await expect(page.getByRole("button", { name: "Day 2: outside" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("numbers and About are dark here and as before in other towns; office numbers wait", async ({ page }) => {
  await page.goto("/gurugram/emergency");
  await expect(page.locator('.night a[href="tel:112"]')).toBeVisible();
  for (const n of ["1098", "1091", "1090", "1070"]) await expect(page.locator(`a[href="tel:${n}"]`)).toBeVisible();
  await expect(page.locator('main a[href^="tel:0124"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "All office numbers on the district website" })).toBeVisible();
  await page.goto("/gurugram/about");
  await expect(page.locator(".night")).toContainText("Guru Dronacharya");
  await page.goto("/adoni/about?lang=en");
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.locator(".night")).toHaveCount(0);
});

test("nothing sends people to another state's offices, festivals or temples", async ({ page }) => {
  for (const path of ["/gurugram/directory", "/gurugram/services", "/gurugram/guides", "/gurugram/events", "/gurugram/buses", "/gurugram/trips", "/gurugram/trips/my", "/gurugram/volunteer", "/gurugram/news/cinema"]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await page.locator("main").innerText() + await page.title(), path).not.toMatch(/MeeSeva|Sachivalayam|Sankranti|Tirumala|Telugu|temple trip|[\u0C00-\u0CFF]/);
    await expect(page.locator('main a[href*="/sankranti"], main a[href*="/temple-trip"], main a[href*="/tirumala"]'), path).toHaveCount(0);
  }
  await page.goto("/gurugram/trips");
  await page.getByRole("link", { name: /Two days in Gurugram/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Two days in Gurugram");
  await page.goto("/gurugram/trips/my");
  await expect(page.getByLabel("Starting from").locator("option")).toHaveText(["Gurugram"]);
});

test("the property filters scroll inside their row, in every town", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/property", "/gurugram/property"]) {
    await page.goto(path);
    await expect(page.locator(".prop-sort")).toBeAttached();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});
