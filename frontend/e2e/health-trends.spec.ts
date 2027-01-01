import { expect, test, type Page } from "@playwright/test";
import { freshStart, signIn } from "./helpers";

const MB = 1024 * 1024;
const back = (n: number) => new Date(Date.parse("2026-12-22") - n * 86400000).toISOString().slice(0, 10);

/** Made-up readings for the test only: 20 days, with nothing recorded five days ago. */
function sample(days: number) {
  const rows = Array.from({ length: 20 }, (_, i) => 19 - i).filter((n) => n !== 5 && n < days).map((n) => ({
    day: back(n), requests: 12000 + ((n * 7919) % 9000), errors: n === 3 ? 14 : n % 4 === 0 ? 1 : 0, p95_ms: n === 3 ? 1500 : 300, job_failures: n === 3 ? 2 : 0,
    connections_peak: 9, db_bytes: (141 - n * 0.6) * MB, backup_bytes: 31.4 * MB,
  }));
  return { from: back(days - 1), to: back(0), db_limit_bytes: 5120 * MB, slowest_ms: 10000, days: rows,
    db_bytes_per_day: 0.6 * MB, db_days_left: null, bills: [{ month: "2026-11", rupees: 1450 }, { month: "2026-12", rupees: 1310 }] };
}
const TRENDS = "**/api/admin/runtime-health/trends?*";
const serve = (page: Page) => page.route(TRENDS, (r) => r.fulfill({ json: sample(Number(new URL(r.request().url()).searchParams.get("days"))) }));
const panel = (page: Page) => page.locator('section[aria-labelledby="trends-title"]');

test("an administrator sees each day, a gap where nothing was recorded, and the same numbers as a table", async ({ page }) => {
  await freshStart(page);
  await serve(page);
  await signIn(page);
  await page.goto("/admin?tab=Stats&lang=en");
  const charts = panel(page).getByTestId("health-chart");
  await expect(charts).toHaveCount(4);
  await expect(charts.first().locator("path")).toHaveCount(19);
  const plot = charts.first().getByRole("img");
  await plot.focus();
  await expect(charts.first().getByRole("status")).toContainText("12,000");
  for (let i = 0; i < 5; i++) await plot.press("ArrowLeft");
  await expect(charts.first().getByRole("status")).toContainText("Nothing recorded");
  await expect(panel(page)).toContainText("18 MB a month");
  await panel(page).getByText("Show as a table").click();
  await expect(panel(page).locator("details tbody tr")).toHaveCount(19);
  await panel(page).getByRole("button", { name: "7 days" }).click();
  await expect(charts.first().locator("path")).toHaveCount(6);
  await expect(panel(page).getByTestId("health-bills")).toContainText("−₹140");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("in an outage the last readings stay with their date, even after a reload", async ({ page }) => {
  await freshStart(page);
  await serve(page);
  await signIn(page);
  await page.goto("/admin?tab=Stats&lang=en");
  await expect(panel(page).getByTestId("health-chart")).toHaveCount(4);
  await expect(page.locator('section[aria-labelledby="runtime-title"]')).toContainText("Database connections");
  await page.route("**/api/admin/**", (r) => r.fulfill({ status: 503, body: "{}" }));
  await page.reload();
  await expect(panel(page).getByRole("alert")).toContainText(/These are the readings from .*\d/, { timeout: 20000 });
  await expect(panel(page).getByTestId("health-chart")).toHaveCount(4);
  await expect(page.locator('section[aria-labelledby="runtime-title"]')).toContainText("Database connections");
});

test("with nothing kept, a failed history says it is unavailable and can be tried again", async ({ page }) => {
  await freshStart(page);
  await page.route(TRENDS, (r) => r.fulfill({ status: 503, body: "{}" }));
  await signIn(page);
  await page.goto("/admin?tab=Stats&lang=en");
  await expect(panel(page).getByRole("alert")).toContainText("unavailable right now");
  await expect(panel(page).getByTestId("health-chart")).toHaveCount(0);
  await page.unroute(TRENDS);
  await serve(page);
  await panel(page).getByRole("button", { name: "Try again" }).click();
  await expect(panel(page).getByTestId("health-chart")).toHaveCount(4);
  await page.getByRole("button", { name: "Sign out" }).click();
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith("ooru-health")))).toEqual([]);
});

test("a hosting bill is saved and can be removed", async ({ page }) => {
  await freshStart(page);
  await signIn(page);
  await page.goto("/admin?tab=Stats&lang=en");
  await panel(page).getByLabel("Month", { exact: true }).fill("2026-02");
  await panel(page).getByLabel("Total (₹)").fill("1234");
  await panel(page).getByRole("button", { name: "Save bill" }).click();
  const row = panel(page).getByRole("row", { name: /February 2026/ });
  await expect(row).toContainText("₹1,234");
  await row.getByRole("button", { name: /Remove/ }).click();
  await expect(row).toHaveCount(0);
});

test("traffic projection ignores today and missing days and warns at the budget", async ({ page }) => {
  await freshStart(page);
  const d = sample(30);
  await page.route(TRENDS, r => r.fulfill({ json: { ...d, days: d.days.map((row, i) => ({
    ...row, traffic: i === 0 ? null : { images: { count: 1200, bytes: row.day === d.to ? 0 : 2_000_000_000 } },
  })) } }));
  await signIn(page);
  await page.goto("/admin?tab=Stats&lang=en");
  const box = panel(page).getByTestId("traffic-budget");
  await expect(box).toContainText("17 measured days");
  await expect(box).toContainText("62.00 GB");
  await expect(box.getByRole("alert")).toContainText("Budget reached");
  await box.getByLabel("Monthly budget ₹").fill("2500");
  await expect(box.getByRole("alert")).toContainText("Near budget");
  await box.getByLabel("Included GB").fill("62");
  await expect(box.getByRole("alert")).toHaveCount(0);
  await expect(box).toContainText("₹1,500");
});
