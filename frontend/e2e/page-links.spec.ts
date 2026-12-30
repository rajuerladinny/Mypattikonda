import { expect, test, type Page } from "@playwright/test";
import { watchErrors } from "./helpers";

/* The links to the family trips and the Sankranti page on pages where people are already planning something. */

const on = (page: Page, day: string) => page.clock.setFixedTime(new Date(day + "T10:00:00+05:30"));
const link = (page: Page, to: string) => page.locator(`.season-link[href="${to}"]`);

test("holidays, buses, trains, temples and events lead to the trips and the festival", async ({ page }) => {
  await on(page, "2027-01-05");
  const w = watchErrors(page);
  for (const [path, to, count] of [["/holidays", "/trips", 2], ["/buses", "/trips", 1], ["/trains", "/trips", 1], ["/temples", "/trips/my", 1], ["/events", "/sankranti", 1]] as const) {
    await page.goto(path + "?lang=en");
    await expect(link(page, to), path).toBeVisible();
    await expect(page.locator(".season-link"), path).toHaveCount(count); // never a crowd of them
  }
  await page.goto("/holidays?lang=te");
  await expect(link(page, "/sankranti")).toContainText("సంక్రాంతి, జనవరి 14–16");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await on(page, "2027-01-18");
  await page.goto("/holidays?lang=en");
  await expect(link(page, "/trips")).toBeVisible();
  await expect(link(page, "/sankranti")).toHaveCount(0);
  w.check();
});

test("a place's page adds it to my trip once, and keeps what was there", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/visit/yaganti?lang=en");
  await page.getByRole("link", { name: "Add to my trip" }).click();
  await expect(page.getByText("Yaganti is added to your trip.")).toBeVisible();
  await expect(page).toHaveURL(/\/trips\/my$/);
  await expect(page.locator(".hyd-list .hyd-card")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".hyd-list .hyd-card")).toHaveCount(1);
  await page.goto("/visit/gooty-fort?lang=en");
  await page.getByRole("link", { name: "Add to my trip" }).click();
  await expect(page.locator(".hyd-list .hyd-card")).toHaveCount(2);
  await page.goto("/trips/my?add=yaganti&lang=en");
  await expect(page.getByText("Yaganti is already in this trip.")).toBeVisible();
  await expect(page.locator(".hyd-list .hyd-card")).toHaveCount(2);
  await page.goto("/trips/my?add=no-such-place&lang=en");
  await expect(page.getByText("We couldn't add that place")).toBeVisible();
  await expect(page.locator(".hyd-list .hyd-card")).toHaveCount(2);
  w.check();
});
