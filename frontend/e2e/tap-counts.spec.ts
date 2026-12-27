import { expect, test } from "@playwright/test";
import { freshStart, signIn, watchErrors } from "./helpers";

/* Taps on our links to the trips and the festival page: counted by the link's name only, and shown to editors. */

test("a tap sends the link's name and nothing else, and the page still opens", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-01-05T10:00:00+05:30"));
  // Beacons don't show their contents to the test, so the page's other way of sending is used here.
  await page.addInitScript(() => { Object.defineProperty(navigator, "sendBeacon", { value: () => false }); });
  const sent: string[] = [];
  await page.route("**/api/stats/tap*", async r => { sent.push(r.request().postData()!); await r.fulfill({ status: 204 }); });
  for (const [path, look, to] of [["/", ".sankranti-strip", /\/sankranti/], ["/", ".trip-strip", /\/trips/], ["/holidays", '.season-link[href="/trips"]', /\/trips/], ["/events", ".season-link", /\/sankranti/],
    ["/trains", ".season-link", /\/trips/], ["/visit/yaganti", ".add-trip", /\/trips\/my/]] as const) {
    await page.goto(path);
    await page.locator(look).first().click();
    await expect(page).toHaveURL(to);
  }
  await expect.poll(() => sent).toEqual(["home-sankranti", "home-trips", "holidays-trips", "events-sankranti", "trains-trips", "place-add-trip"].map(link => JSON.stringify({ link })));
});

test("an editor sees the taps beside the page openings", async ({ page }) => {
  const log = watchErrors(page);
  await freshStart(page);
  await signIn(page);
  const real = page.waitForResponse(r => r.url().includes("/api/admin/taps"));
  await page.goto("/admin?tab=Stats&lang=en");
  expect((await real).status()).toBe(200);
  const links = [["home-sankranti", 42, 610], ["home-trips", 31, 610], ["place-add-trip", 12, 95], ["holidays-trips", 0, 40]].map(([link, taps, views]) => ({ link, taps, views }));
  await page.route("**/api/admin/taps*", r => r.fulfill({ json: { days: 30, since: "2026-12-28", links } }));
  await page.reload();
  const box = page.getByTestId("taps");
  await expect(box.getByRole("row", { name: /Home page: Sankranti/ })).toContainText("42");
  await expect(box.getByRole("row", { name: /Add to my trip/ })).toContainText("95");
  await expect(box).toContainText("Taps, not people");
  // The numbers are on the phone's screen, not off to the right of a table that must be moved.
  expect(await box.locator(".table-scroll").evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.SHOT) await box.screenshot({ path: process.env.SHOT });
  log.check();
});
