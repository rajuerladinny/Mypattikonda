import { expect, test } from "@playwright/test";
import { freshStart } from "./helpers";

const PAGE = "/vijayawada/places/vijayawada-1-town-police-station";

test.beforeEach(async ({ page }) => { await freshStart(page); });

test("a station without a checked number says so, and gives 112, the address and the way there", async ({ page }) => {
  await page.goto(PAGE);
  const main = page.locator(".police");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("I Town Police Station, Vijayawada");
  await expect(main.getByText("We don't have a checked number for this station yet.")).toBeVisible();
  await expect(main.getByRole("link", { name: /Call the station/ })).toHaveCount(0);
  await expect(main.getByRole("link", { name: /In danger\? Call 112 now/ })).toHaveAttribute("href", "tel:112");
  await expect(main.getByText("One Town, Vijayawada 520001")).toBeVisible();
  await expect(main.getByRole("link", { name: /Open the route/ })).toHaveAttribute("href", /destination=I%20Town%20Police%20Station/);
  await expect(main.getByRole("link", { name: "NTR district website" })).toHaveAttribute("href", /^https:\/\/ntr\.ap\.gov\.in\//);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await main.getByRole("link", { name: "Governorpet" }).click(); // the other stations open here too
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Governorpet Police Station, Vijayawada");
  await main.getByRole("link", { name: "Police stations" }).click();
  await expect(page.locator("#d-police")).toBeInViewport();
});

test("a checked number is the first thing on the page, with the day it was checked", async ({ page }) => {
  await page.route("**/api/places/vijayawada-1-town-police-station", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), phone: "0000-000000", phone_checked_on: "2026-12-20" } });
  });
  await page.goto(PAGE);
  const main = page.locator(".police");
  await expect(main.getByRole("link", { name: /Call the station/ })).toHaveAttribute("href", "tel:0000000000");
  await expect(main.getByText(/Checked by phone on 20 December 2026/)).toBeVisible();
  await expect(main.getByText("We don't have a checked number")).toHaveCount(0);
  await expect(main.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute("href", /0000-000000/);
});
