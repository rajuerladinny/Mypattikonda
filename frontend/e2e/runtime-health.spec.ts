import { expect, test } from "@playwright/test";
import { freshStart, signIn } from "./helpers";

test("an administrator can see the health panel and retry a failed update", async ({ page }) => {
  await freshStart(page);
  await signIn(page);
  await page.goto("/admin?tab=Stats&lang=en");
  const panel = page.locator('section[aria-labelledby="runtime-title"]');
  await expect(panel).toContainText("Database connections");
  const refresh = panel.getByRole("button", { name: "Refresh" });
  await page.route("**/api/admin/runtime-health", route => route.fulfill({ status: 503, body: "{}" }), { times: 1 });
  await refresh.click();
  await expect(panel.getByRole("alert")).toContainText("Refresh failed");
  await expect(panel).toContainText("Database connections");
  await refresh.click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await expect(panel).toContainText("API requests");
});
