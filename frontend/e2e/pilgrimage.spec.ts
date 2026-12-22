import { expect, test } from "@playwright/test";

test("pilgrimage deep links and nearby temple maps", async ({ page }) => {
  const response = await page.goto("/pilgrimage");
  expect(response?.status()).toBe(200);
  await expect(page.locator('main article a[href^="https://www.google.com/maps/search/"]')).toHaveCount(10);
  await page.locator('main a[href$="/tirumala#nearby"]').first().click();
  const nearby = page.locator("#nearby");
  await expect(nearby).toBeInViewport();
  await expect(nearby.locator("li")).toHaveCount(5);
  await expect(nearby.locator('a[href^="https://www.google.com/maps/search/"]')).toHaveCount(5);
  await page.reload();
  await expect(nearby).toBeInViewport();
});
