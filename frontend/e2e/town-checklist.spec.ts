import { expect, test } from "@playwright/test";
import { freshStart, signIn, watchErrors } from "./helpers";

/* Admin → Mana Ooru towns: every town's must-haves at a glance, and the grouped list on each town's card. */
test("an admin sees what each town still needs", async ({ page }) => {
  const log = watchErrors(page);
  await freshStart(page);
  await signIn(page);
  await page.goto("/admin?tab=" + encodeURIComponent("Mana Ooru towns"));
  const glance = page.getByTestId("towns-glance");
  await expect(glance.getByRole("listitem")).toHaveCount(10, { timeout: 20_000 });
  await expect(glance.getByRole("link", { name: /Hyderabad/ })).toContainText("Its own introduction for Google");
  await glance.getByRole("link", { name: /Hyderabad/ }).click();
  const card = page.locator("#town-hyderabad");
  await expect(card).toBeInViewport();
  const google = card.getByRole("region", { name: "Pages for Google" });
  await expect(google).toContainText("Needs a code change");
  await expect(google.getByRole("link", { name: /Fill in/ })).toHaveAttribute("href", /hyderabad\/admin\?tab=Photos%20%26%20slides/);
  await expect(page.locator("#town-guntakal").getByTestId("town-checklist")).not.toContainText("Trip planner");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  log.check();
});
