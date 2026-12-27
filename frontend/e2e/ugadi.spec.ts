import { expect, type Page, test } from "@playwright/test";

/* The Ugadi page, and its links from mid-March. */
const on = (page: Page, day: string) => page.clock.setFixedTime(new Date(`${day}T10:00:00+05:30`));
const place = (slug: string, name: string, latitude: number, kind = "temples") => ({ slug, name, te: null, kn: null, kind, locality: null, state: "Andhra Pradesh", latitude, longitude: 77.5, hours: [], page: `/visit/${slug}` });

test("the home page leads there from mid-March, with a greeting to send and temples nearby", async ({ page }) => {
  await on(page, "2027-03-28");
  await page.route("**/api/trip-places*", (r) => r.fulfill({ json: [place("yaganti", "Yaganti", 15.6), place("near", "Near", 15.41), place("far", "Far", 18.9), place("fort", "Fort", 15.4, "forts-heritage")] }));
  await page.goto("/?lang=en");
  await expect(page.locator(".sankranti-strip, .shivaratri-strip")).toHaveCount(0);
  await page.locator(".ugadi-strip").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ugadi 2027");
  await expect(page.locator(".sk-hero")).toContainText("Wednesday, 7 April");
  await expect(page.locator(".sk-hero")).toContainText("10 days to go");
  await expect(page.locator(".ug-tastes li")).toHaveCount(6);
  await expect(page.locator(".sh-temples strong")).toHaveText(["Near", "Yaganti"]);
  await page.getByLabel("Your name or family").fill("Ravi and family");
  await expect(page.getByAltText("Happy Ugadi! From Ravi and family")).toBeVisible();
  await page.evaluate(() => Object.defineProperty(navigator, "canShare", { value: undefined }));
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Share the picture" }).click();
  expect((await saved).suggestedFilename()).toBe("ugadi.png");
});

test("the links go away after the festival, and the page stays", async ({ page }) => {
  await on(page, "2027-04-08");
  await page.goto("/?lang=en");
  await expect(page.locator(".trip-strip")).toBeVisible();
  await expect(page.locator(".ugadi-strip")).toHaveCount(0);
  await page.goto("/ugadi?lang=en");
  await expect(page.locator("h1")).toHaveText("Ugadi 2027");
  await expect(page.locator(".sk-count, .sk-greet")).toHaveCount(0);
});

test("fits small phones in Telugu and Kannada; events and the event form offer the day", async ({ page }) => {
  await on(page, "2027-03-28");
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, word] of [["/ugadi?lang=te", "ఉగాది పచ్చడి"], ["/bengaluru/ugadi?lang=kn", "ಬೇವು-ಬೆಲ್ಲ"]]) {
    await page.goto(path);
    await expect(page.locator(".sk-days")).toContainText(word);
    await expect(page.locator("img.sk-card")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  await page.goto("/events?lang=te");
  await expect(page.locator('.season-link[href="/ugadi"]')).toContainText("ఏప్రిల్ 7");
  await page.goto("/events/submit?lang=te");
  await expect(page.getByText("ఉగాది", { exact: true })).toBeVisible();
});
