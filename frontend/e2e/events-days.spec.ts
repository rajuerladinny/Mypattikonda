import { expect, test } from "@playwright/test";
import { askForEverything } from "./helpers";

/* An event of several days says when it ends, and while it is on it belongs to today. */

const at = (days: number, hour: string) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10) + `T${hour}+05:30`;
const event = (id: number, title: string, from: string, to: string | null, source: string | null) => ({ id, kind: "festival", title_en: title, title_te: null,
  description_en: null, description_te: null, venue: "Town hall", place_slug: null, place_path: null, starts_at: from, ends_at: to, all_day: true, weekly: false, area: null, source_url: source });

test("events of several days show their dates and the organiser's page", async ({ page }) => {
  await askForEverything(page);
  await page.route("**/api/events*", (r) => r.fulfill({ json: [
    event(1, "Sample fair that has begun", at(-3, "00:00:00"), at(3, "23:59:00"), "https://example.org/fair"),
    event(2, "Sample one-day event", at(5, "00:00:00"), at(5, "23:59:00"), null)] }));
  await page.goto("/events?lang=en");
  const today = page.locator(".event-day").first();
  await expect(today.locator("h2")).toHaveText("Today");
  await expect(today).toContainText("Sample fair that has begun");
  await expect(today).toContainText(/🗓️ .+ – .+/);
  await expect(today.getByRole("link", { name: /Organiser’s page/ })).toHaveAttribute("href", "https://example.org/fair");
  const later = page.locator(".event-day").nth(1);
  await expect(later).toContainText("Sample one-day event");
  await expect(later).not.toContainText("🗓️");
  await expect(later.getByRole("link", { name: /Organiser’s page/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
