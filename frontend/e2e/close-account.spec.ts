import { expect, test } from "@playwright/test";
import { freshStart, signIn } from "./helpers";

test("an admin closes an editor's account for good", async ({ page }) => {
  await freshStart(page);
  await signIn(page);
  await page.goto("/admin?tab=Users&lang=en");
  const name = `Leaving ${Date.now()}`;
  await page.locator("#u-name").fill(name);
  await page.locator("#u-email").fill(`leaving-${Date.now()}@example.com`);
  await page.locator("#u-pw").fill("a long test password 2026");
  await page.getByRole("button", { name: "Add person" }).click();
  const row = page.locator("tr", { hasText: name });
  await expect(row).toBeVisible();
  let asked = "";
  page.once("dialog", (d) => { asked = d.message(); void d.dismiss(); });
  await row.getByRole("button", { name: "Close account" }).click();
  expect(asked).toContain(name);
  await expect(row).toBeVisible(); // said no: nothing happens
  page.once("dialog", (d) => void d.accept());
  await row.getByRole("button", { name: "Close account" }).click();
  await expect(row).toHaveCount(0);
});

test("the privacy page lists what is deleted and when", async ({ page }) => {
  await freshStart(page);
  await page.goto("/privacy?lang=en");
  const kept = page.getByTestId("privacy-retention");
  await expect(kept).toContainText("Messages, corrections, problem reports and feedback");
  await expect(kept).toContainText("Deleted after 180 days");
  await expect(kept).toContainText("a copy of the item before and after");
});
