import { expect, test } from "@playwright/test";
import { freshStart, signIn, watchErrors } from "./helpers";

/* The town report in Stats, with sample numbers: what is wanted and missing, and a tested guess for next week. */
const weeks = [300, 340, 390, 430, 470, 520, 560].map((visitors, i) => ({ start: `2026-11-${String(1 + i * 4).padStart(2, "0")}`, visitors, views: visitors * 3, searches: 40 }));
const report = { days: 28, small: 5, searches: 142, missed_searches: 64, hidden_searches: 3, city: false, areas: [], weeks,
  missed: [{ query: "sample zumba", searches: 15, change_pct: 150, found_now: false }, { query: "sample hall", searches: 6, change_pct: null, found_now: true }],
  top: [{ query: "sample hospital", searches: 28, change_pct: -20 }],
  kinds: [{ category: "hospitals", label: "Hospitals and clinics", label_local: "ఆసుపత్రులు", searches: 28, missed: 2, change_pct: null }],
  change_pct: { visitors: 8, views: null, searches: 0 },
  next_week: { value: 600, low: 590, high: 610, method: "trend", miss: 10, baseline_miss: 45, tested: 5 }, needs: { weeks: 6, visitors: 30 } };

test("an editor sees how the town is doing", async ({ page }) => {
  const log = watchErrors(page);
  await freshStart(page);
  await signIn(page);
  const real = page.waitForResponse(r => r.url().includes("/api/admin/demand"));
  await page.goto("/admin?tab=Stats");
  expect((await real).status()).toBe(200);
  const box = page.getByTestId("demand");
  await expect(box.getByRole("heading", { name: "Looked for, not found" })).toBeVisible();

  await page.route("**/api/admin/demand", r => r.fulfill({ json: report }));
  await page.reload();
  await expect(box).toContainText("560 visitors in the last 7 days ▲ 8%");
  await expect(box.getByTestId("guess")).toContainText("Next week, our guess: 590–610");
  await expect(box.getByRole("row", { name: /sample zumba/ })).toContainText("15× ▲ 150%");
  await expect(box.getByRole("row", { name: /sample hall/ }).getByRole("link", { name: "found now" })).toHaveAttribute("href", /search\?q=sample%20hall/);
  await expect(box).toContainText("Not shown: 3.");
  await box.getByText("Show as a table").click();
  await expect(box.getByRole("columnheader", { name: "Week from" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.unroute("**/api/admin/demand");
  await page.route("**/api/admin/demand", r => r.fulfill({ json: { ...report, next_week: null } }));
  await page.reload();
  await expect(box.getByTestId("guess")).toContainText("No guess for next week yet");
  log.check();
});
