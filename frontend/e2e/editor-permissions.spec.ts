import { expect, test } from "@playwright/test";
import { freshStart, signIn } from "./helpers";

test("an editor is told what only an admin can publish, and sees their own market", async ({ page }) => {
  await freshStart(page);
  await signIn(page);
  const note = page.getByTestId("shared-note");
  await page.goto("/admin?tab=Categories&lang=en");
  await expect(page.locator(".admin-table")).toBeVisible();
  await expect(note).toHaveCount(0); // an admin
  await page.route("**/api/admin/me", (route) => route.fulfill({ json: { name: "Editor", role: "editor", town: null } }));
  await page.goto("/admin?tab=Categories&lang=en");
  await expect(note).toContainText("an admin publishes them");
  await page.goto("/adoni/admin?tab=Prices&lang=en");
  await expect(note).toHaveCount(0);
  await expect(page.locator("#pr-market option")).toHaveText(["Adoni"]);
});
