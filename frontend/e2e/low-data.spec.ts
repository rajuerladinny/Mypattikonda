import { expect, test, type Page } from "@playwright/test";
import { watchErrors } from "./helpers";

const heavy = (page: Page) => {
  const got: string[] = [];
  page.on("request", (r) => { const u = new URL(r.url()); if (/\.(webp|jpe?g|png|woff2)$/.test(u.pathname) && !u.pathname.startsWith("/api/")) got.push(u.host + u.pathname); });
  return got;
};
const bar = (page: Page) => page.getByTestId("low-data-bar");
const toggle = (page: Page) => page.locator("footer").getByRole("switch", { name: /Low data mode/ });

test.use({ serviceWorkers: "block" }); // count what the page asks for, not what is saved for later

test("low data mode: no photo or font until asked, and the choice is kept", async ({ page: first, context }) => {
  await first.goto("/?lang=en");
  await toggle(first).click();
  await expect(toggle(first)).toBeChecked();
  // A new tab: a reload would hand back this tab's fonts from memory, without downloading them.
  const page = await context.newPage();
  const errors = watchErrors(page);
  const got = heavy(page);
  await page.goto("/?lang=en");
  await expect(bar(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(got).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // On this page only: photos come, the fonts stay out.
  await bar(page).getByRole("button", { name: "Show on this page" }).click();
  await expect(bar(page)).toHaveCount(0);
  await expect.poll(() => got.some((f) => f.endsWith("pattikonda-market.webp"))).toBe(true);
  expect(got.filter((f) => f.endsWith(".woff2"))).toEqual([]);
  // Turning it off from the footer brings back photos and fonts at once, and next time too.
  await toggle(page).click();
  await expect.poll(() => got.some((f) => f.endsWith(".woff2"))).toBe(true);
  await page.reload();
  await expect(page.locator(".hero-photos img").first()).toBeVisible();
  await expect(toggle(page)).not.toBeChecked();
  errors.check();
});

test("the map keeps its pins and asks before loading map pictures", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mana-low-data", "on"));
  const tiles: string[] = [];
  await page.route("https://tile.openstreetmap.org/**", (r) => { tiles.push(r.request().url()); return r.abort(); });
  await page.goto("/map?lang=en");
  await expect(page.locator(".leaflet-container path").first()).toBeAttached();
  await expect(bar(page)).toBeVisible();
  expect(tiles).toEqual([]);
  await bar(page).getByRole("button", { name: "Show on this page" }).click();
  await expect.poll(() => tiles.length).toBeGreaterThan(0);
});

test.describe("a phone that asks to save data", () => {
  test.use({ extraHTTPHeaders: { "Save-Data": "on" } });
  test("gets low data mode by itself, and can say no", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true }));
    const got = heavy(page);
    await page.goto("/?lang=en");
    await expect(bar(page)).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(got).toEqual([]);
    await bar(page).getByRole("button", { name: "Turn off" }).click();
    await page.reload();
    await expect(page.locator(".hero-photos img").first()).toBeVisible();
    await expect(bar(page)).toHaveCount(0);
  });
});
