import { test, expect } from "@playwright/test";
import { freshStart } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark", reducedMotion: "reduce" });

test("dark search keeps the active keyboard choice readable", async ({ page }) => {
  await freshStart(page);
  await page.goto("/?lang=en");
  const input = page.locator(".search-hero input").first();
  await input.fill("tirumala");
  const list = page.locator(".search-hero .search-suggest").first();
  await expect(list).toHaveCSS("background-color", "rgb(20, 39, 31)");
  await expect(list).toHaveCSS("color", "rgb(241, 250, 245)");
  await input.press("ArrowDown");
  await expect(list.getByRole("option").first()).toHaveCSS("background-color", "rgb(40, 75, 58)");
  await input.press("Escape");
  await expect(list).toHaveCount(0);
});

test("temple guides switch colours without losing the nearby deep link", async ({ page }) => {
  await page.goto("/pilgrimage?lang=en");
  const card = page.locator(".temple-guide").first();
  const title = card.locator("h2");
  await expect(title).toHaveCSS("color", "rgb(255, 218, 151)");
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  await card.screenshot({path:"search-previews/Temple-dark.png", animations:"disabled", scale:"css"});
  await page.emulateMedia({colorScheme:"light"});
  await expect(title).not.toHaveCSS("color", "rgb(255, 218, 151)");
  await card.screenshot({path:"search-previews/Temple-light.png", animations:"disabled", scale:"css"});
  await page.emulateMedia({colorScheme:"dark"});
  await card.locator('a[href$="#nearby"]').click();
  const nearby = page.locator("#nearby");
  await expect(nearby).toBeInViewport();
  await expect(nearby.locator("li")).toHaveCount(5);
  await expect(nearby.locator("a").first()).toHaveCSS("color","rgb(164, 237, 200)");
  expect(await nearby.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
});

test("Bengaluru saved places remain readable on a narrow phone", async ({ page }) => {
  await page.setViewportSize({width: 360, height: 800});
  await page.goto("/bengaluru/neighbourhood?tab=saved&lang=en");
  const nav = page.locator(".resident-nav");
  await expect(nav.locator('[aria-pressed=true]')).toHaveCSS("background-color","rgb(183, 239, 209)");
  const saved = page.locator(".resident > section").filter({hasText:"Saved places"}).last();
  await expect(saved).toHaveCSS("background-color","rgb(20, 39, 31)");
  await expect(nav.locator('[aria-pressed=false]').first()).toHaveCSS("background-color","rgb(20, 39, 31)");
  await nav.screenshot({path:"search-previews/Neighbourhood-tabs.png", animations:"disabled", scale:"css"});
  expect(await saved.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
});
