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

test("sources that went quiet are told apart from jobs that ran, and the alarm email can be confirmed", async ({ page }) => {
  await freshStart(page);
  await signIn(page);
  const hoursAgo = (n: number) => new Date(Date.now() - n * 3600000).toISOString();
  let confirmed = false;
  await page.route("**/api/admin/runtime-health", async (route) => {
    const real = await (await route.fetch()).json();
    await route.fulfill({ json: { ...real, jobs: { news: { last_success: hoursAgo(0), last_failure: null, failures: 0 } },
      alarm: confirmed ? { received_at: hoursAgo(0), due: false } : { received_at: null, due: true },
      sources: [
        { name: "news", state: "late", newest: hoursAgo(50), asked: hoursAgo(0), of: 4, failing: 4, limit_hours: 36 },
        { name: "prices", state: "off", newest: null, asked: null, of: 0, failing: 0, limit_hours: 120 },
        { name: "weather", state: "fresh", newest: hoursAgo(1), asked: null, of: 0, failing: 0, limit_hours: 6 }] } });
  });
  await page.route("**/api/admin/runtime-health/alarm-received", (route) => { confirmed = true; return route.fulfill({ json: {} }); });
  await page.goto("/admin?tab=Stats&lang=en");
  const sources = page.getByTestId("health-sources").getByRole("listitem");
  await expect(sources.nth(0)).toContainText("Nothing new for over 36 hours");
  await expect(sources.nth(1)).toContainText("Not switched on");
  await expect(sources.nth(2)).toContainText("Up to date");
  const alarm = page.getByTestId("health-alarm");
  await expect(alarm).toContainText("Nobody has confirmed yet");
  await alarm.getByText("How to test it").click();
  await alarm.getByRole("button", { name: "The email reached me" }).click();
  await expect(alarm).toContainText("Last confirmed to arrive");
});
