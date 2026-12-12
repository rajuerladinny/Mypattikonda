import { expect, test } from "@playwright/test";
import { watchErrors } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mana-ooru-tour-done", "1"));
});

test("Bengaluru area, local guide and official sources", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/bengaluru/?lang=en");
  const guide = page.locator('section[aria-labelledby="blr-guide"]');
  await expect(guide).toBeVisible();
  await guide.locator("select").selectOption("sarjapur-road");
  for (const [q, href] of [["airport bus", "/buses"], ["ನೀರು", "/notices?kind=water"],
    ["ఉద్యోగం", "/jobs"], ["बिजली", "/notices?kind=power"], ["PG", "/rentals?kind=pg"]]) {
    await guide.locator("input").fill(q);
    await expect(guide.locator(`a[href="/bengaluru${href}"]`).first()).toBeVisible();
  }
  await guide.locator("input").fill("water");
  await guide.getByRole("link", { name: /Water supply/ }).click();
  await expect(page.locator("#area-pick")).toHaveValue("sarjapur-road");
  await expect(page.getByRole("link", { name: /BWSSB/ }).first()).toBeVisible();
  await expect(page.locator('a[href*="bescom.karnataka"]')).toHaveCount(0);
  errors.check();
});

test("Android shortcuts use the selected city without rewriting ordinary shared links", async ({page}) => {
  await page.goto("/bengaluru/");
  await expect(page.locator("#blr-question")).toBeVisible();
  await page.goto("/buses?source=android-shortcut");
  await expect(page).toHaveURL(/\/bengaluru\/buses\?source=android-shortcut/);
  await expect(page.getByRole("link", {name: /Namma BMTC/})).toBeVisible();
  await expect(page.locator("main")).not.toContainText("APSRTC");
  await page.goto("/buses");
  await expect(page).toHaveURL(/\/buses$/);
  await expect(page.locator("main")).toContainText("APSRTC");
});
