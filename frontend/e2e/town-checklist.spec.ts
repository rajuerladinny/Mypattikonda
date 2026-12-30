import { expect, test } from "@playwright/test";
import { freshStart, signIn, watchErrors } from "./helpers";

/* Admin → Mana Ooru towns: every town's must-haves at a glance, and the grouped list on each town's card. */
test("an admin sees what each town still needs", async ({ page }) => {
  const log = watchErrors(page);
  await freshStart(page);
  await signIn(page);
  await page.goto("/admin?tab=" + encodeURIComponent("Mana Ooru towns"));
  const glance = page.getByTestId("towns-glance");
  await expect(glance.getByRole("listitem")).toHaveCount(11, { timeout: 20_000 });
  await expect(glance.getByRole("link", { name: /Hyderabad/ })).toContainText("Checked local phone numbers");
  await glance.getByRole("link", { name: /Hyderabad/ }).click();
  const card = page.locator("#town-hyderabad");
  await expect(card).toBeInViewport();
  // Names of areas come from the map data; numbers are filled in on their own screen.
  await expect(card.getByRole("region", { name: "Language" })).toContainText("Needs a code change");
  await expect(card.getByRole("region", { name: "Local details" }).locator('a[href$="hyderabad/admin?tab=Numbers"]')).toHaveText(/Fill in/);
  await expect(page.locator("#town-guntakal").getByTestId("town-checklist")).not.toContainText("Trip planner");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  log.check();
});
