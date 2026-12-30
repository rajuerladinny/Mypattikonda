import { expect, test } from "@playwright/test";

/* Hyderabad, the second city: choose your area (English or Telugu), then what is nearby, from the whole-city list the
   server loads from data/places/city/hyderabad.json.gz. Uses the real list (no mocks). */

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mana-ooru-tour-done", "1"));
});

test("hyderabad home: choose an area in Telugu, then pharmacies and other places nearby", async ({ page }) => {
  await page.goto("/hyderabad/?lang=te");
  const home = page.getByTestId("city-home");
  await expect(home.getByRole("heading")).toHaveText("మన హైదరాబాద్: మీ దగ్గర");
  await page.getByTestId("city-area-search").fill("మాదా");
  await page.getByTestId("city-area-hits").getByRole("button", { name: /మాదాపూర్/ }).click();
  await expect(page.getByTestId("city-where")).toContainText("మాదాపూర్");
  await expect(page.getByTestId("city-count")).not.toHaveText("0");
  await expect(home.locator(".near-retail article").first()).toBeVisible();
  await page.getByTestId("city-cats").getByRole("button", { name: "ఆసుపత్రులు" }).click();
  await expect(home.locator(".near-retail article").first()).toBeVisible();
  // the choice is kept per city: Bengaluru's lists still start from their own default
  await page.goto("/hyderabad/?lang=en");
  await expect(page.getByTestId("city-where")).toContainText("Madhapur");
  await page.getByTestId("city-change").click();
  await page.getByTestId("city-area-search").fill("kukat");
  await expect(page.getByTestId("city-area-hits").getByRole("button").first()).toContainText("Kukatpally");
});

test("on a phone the home page's categories are one row to swipe, in the big cities", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [town, area] of [["hyderabad", "kukat"], ["vijayawada", "benz"]]) {
    await page.goto(`/${town}/?lang=en`);
    await page.getByTestId("city-area-search").fill(area);
    await page.getByTestId("city-area-hits").getByRole("button").first().click();
    const cats = page.getByTestId("city-cats");
    await expect(cats).toBeVisible();
    const tops = await cats.getByRole("button").evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    await cats.getByRole("button").last().click(); // the last one can be reached
    await expect(cats.getByRole("button").last()).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390); // the page itself doesn't slide
  }
});

test("hyderabad area pages and All areas, in English and Telugu", async ({ page }) => {
  await page.goto("/hyderabad/near/madhapur/pharmacies?lang=en");
  await expect(page.getByTestId("near-title")).toHaveText("Pharmacies near Madhapur");
  await expect(page.getByTestId("near-first").getByRole("link", { name: "Open the route" })).toBeVisible();
  await expect(page.locator(".area-group li").first()).toBeVisible();
  await page.goto("/hyderabad/near/madhapur?lang=te");
  await expect(page.getByTestId("near-title")).toHaveText("మాదాపూర్ దగ్గర");
  await page.goto("/hyderabad/near?lang=te");
  await expect(page.getByTestId("near-all-title")).toHaveText("హైదరాబాద్\u200cలోని అన్ని ప్రాంతాలు");
  await page.getByTestId("near-all-search").fill("గచ్చి");
  await expect(page.getByTestId("near-all-list").getByRole("link").first()).toContainText("గచ్చిబౌలి");
});
