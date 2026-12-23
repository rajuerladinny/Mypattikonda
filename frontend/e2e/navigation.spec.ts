import { expect, test } from "@playwright/test";
import { askForEverything, freshStart, watchErrors } from "./helpers";

/* Moving around the site the way people do: tapping links, going back, searching. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

test("links, back and forward", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/");
  for (const href of ["/weather", "/stories", "/guides"]) {
    // Click through the page's own link handling (some home links sit under a fold-out group).
    await page.locator(`a[href="${href}"]`).first().evaluate((a: HTMLElement) => a.click());
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator("h1").first()).toBeVisible();
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/stories$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/guides$/);
  w.check();
});

test("search box", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/");
  const box = page.locator("input[type=search]").first();
  await box.fill("tomato");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=tomato/);
  await expect(page.locator("h1")).toContainText("tomato");
  w.check();
});

test("another town has its own pages", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/towns");
  await expect(page.locator("h1")).toBeVisible();
  w.check();
});

for (const [town, lang] of [["bengaluru", "kn"], ["visakhapatnam", "te"], ["visakhapatnam", "en"], ["", "te"], ["adoni", "te"]] as const) {
  test(`the menu fits a laptop with every section filled: ${town || "pattikonda"} ${lang}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    const page = await context.newPage();
    await askForEverything(page);
    await page.route("**/api/sections*", async (r) => {
      const real = await (await r.fetch()).json();
      await r.fulfill({ json: { ...Object.fromEntries(Object.keys(real).map((k) => [k, 5])), play: 1 } });
    });
    await page.route("**/api/weather*", (r) => r.fulfill({ json: { current: { temp_c: 31, symbol: "clearsky_day" }, rain_alert: null, days: [], hours: [] } }));
    const sections = page.waitForResponse("**/api/sections*");
    await page.goto(`/${town}?lang=${lang}`);
    await sections;
    await expect(page.locator(".site-header a[data-tour=games]")).toBeVisible();
    await expect(page.locator(".site-header .wx-chip")).toBeVisible();
    const nav = page.locator(".site-header nav");
    await expect(nav).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.body.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect((await nav.boundingBox())!.height).toBeLessThan(60); // nothing breaks onto more lines
    await context.close();
  });
}
