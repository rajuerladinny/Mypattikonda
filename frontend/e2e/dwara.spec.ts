import { expect, test } from "@playwright/test";

test("Tirumala festival guidance follows India dates and replaces regular entry advice", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-19T18:29:00Z") });
  await page.goto("/tirumala?lang=en");
  const festival = page.locator('[aria-labelledby="dwara-title"]');
  await expect(page.locator("#ways-h")).toBeVisible();
  await expect(festival).toHaveCount(0);
  await page.clock.fastForward(60000);
  await expect(festival).toContainText("Token required");
  await expect(festival).toContainText("22–29 Dec");
  await expect(festival.getByTestId("dwara-wishes")).toContainText("Vaikunta Ekadasi wishes to everyone");
  await expect(page.locator("#ways-h")).toHaveCount(0);
  await expect(festival.locator("a")).toHaveCount(3);
  for (const link of await festival.locator("a").all()) {
    await expect(link).toHaveAttribute("href", /^https:\/\/(news|www)\.tirumala\.org\//);
  }
  await page.clock.fastForward(10 * 86400000);
  await expect(festival).toHaveCount(0);
  await expect(page.locator("#ways-h")).toBeVisible();
});

test("Home wishes Vaikunta Ekadasi in Kannada during the festival", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-21T06:00:00Z") });
  await page.goto("/bengaluru?lang=kn");
  await expect(page.getByTestId("dwara-wish")).toContainText("ವೈಕುಂಠ ಏಕಾದಶಿಯ ಶುಭಾಶಯಗಳು");
});
