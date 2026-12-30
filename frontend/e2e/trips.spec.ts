import { expect, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

test.beforeEach(async ({ page }) => { await freshStart(page); });
const TOWNS = ["hyderabad", "visakhapatnam", "bengaluru", "vijayawada"];

test("lists every trip with its photo, credit, days and WhatsApp link, and opens one", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/trips?lang=en");
  const cards = page.locator(".trips-card");
  await expect(cards).toHaveCount(4);
  for (const [i, town] of TOWNS.entries()) {
    const c = cards.nth(i);
    await expect(c.locator(".trips-main")).toHaveAttribute("href", `/journey/${town}`);
    await expect(c.locator(".trips-photo b")).toHaveText(town === "vijayawada" ? "3 days" : "4 days");
    await expect(c.locator("small a")).toHaveCount(2);
    expect(decodeURIComponent((await c.locator(".btn-whatsapp").getAttribute("href"))!)).toContain(`/journey/${town}`);
    await c.scrollIntoViewIfNeeded();
    await expect.poll(() => c.locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  }
  await page.locator(".trips-main").nth(3).click();
  await expect(page.locator(".hyd h1")).toHaveText("Vijayawada");
  await page.locator(".hyd-back").click();
  await expect(page).toHaveURL(/\/trips/);
  w.check();
});

test("a town with a trip shows it first; the home page, places to visit and the journey planner link here", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/?lang=te");
  await expect(page.locator(".trip-strip")).toHaveAttribute("href", "/trips");
  for (const from of ["/visit?lang=en", "/journey?lang=en"]) {
    await page.goto(from);
    await expect(page.locator('main a[href="/trips"]').first()).toBeVisible();
  }
  await page.goto("/bengaluru/trips?lang=kn");
  await expect(page.locator("h1")).toHaveText("ಕುಟುಂಬ ಪ್ರವಾಸಗಳು");
  await expect(page.locator(".trips-main").first()).toHaveAttribute("href", "/bengaluru/journey/bengaluru");
  await page.goto("/bengaluru?lang=en");
  await expect(page.locator(".trip-strip")).toHaveAttribute("href", "/bengaluru/journey/bengaluru");
  w.check();
});

test("fits a narrow phone, and low data mode leaves the photos out", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const lang of ["en", "te"]) {
    await page.goto(`/trips?lang=${lang}`);
    await expect(page.locator(".trips-card")).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  }
  await page.evaluate(() => localStorage.setItem("mana-low-data", "on"));
  await page.reload();
  await expect(page.locator(".trips-card")).toHaveCount(4);
  await expect(page.locator(".trips-card img")).toHaveCount(0);
});
