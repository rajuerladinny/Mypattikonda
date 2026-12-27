import { expect, type Page, test } from "@playwright/test";

/* The Maha Shivaratri page, and its links that take Sankranti's place in February. */
const on = (page: Page, day: string) => page.clock.setFixedTime(new Date(`${day}T10:00:00+05:30`));
const temple = (slug: string, name: string, latitude: number) => ({ slug, name, te: null, kn: null, kind: "temples", locality: null, state: "Andhra Pradesh", latitude, longitude: 78, hours: [], page: `/visit/${slug}` });

test("the home page leads there in February, with a greeting to send and the nearest Shiva temples", async ({ page }) => {
  await on(page, "2027-02-20");
  await page.route("**/api/trip-places*", (r) => r.fulfill({ json: [temple("srisailam", "Srisailam", 16.07), temple("yaganti", "Yaganti", 15.4), temple("ahobilam", "Ahobilam", 15.41)] }));
  await page.goto("/?lang=en");
  await expect(page.locator(".sankranti-strip")).toHaveCount(0);
  await page.locator(".shivaratri-strip").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Maha Shivaratri 2027");
  await expect(page.locator(".sk-hero")).toContainText("14 days to go");
  await expect(page.locator(".sh-temples strong")).toHaveText(["Yaganti", "Srisailam"]);
  await expect(page.locator(".sh-temples li").first().getByRole("link", { name: /Add to my trip/ })).toHaveAttribute("href", "/trips/my?add=yaganti");
  await page.getByLabel("Your name or family").fill("Ravi and family");
  await expect(page.getByAltText("Happy Maha Shivaratri! From Ravi and family")).toBeVisible();
  await page.evaluate(() => Object.defineProperty(navigator, "canShare", { value: undefined }));
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Share the picture" }).click();
  expect((await saved).suggestedFilename()).toBe("shivaratri.png");
});

test("the greeting is still made when the painting can't load", async ({ page }) => {
  await on(page, "2027-02-20");
  await page.route(/shiva-[^/]*\.webp/, (r) => r.abort());
  await page.goto("/shivaratri?lang=en");
  await expect(page.locator("img.sk-card")).toBeVisible();
});

test("the links go away after the festival, and the page stays", async ({ page }) => {
  await on(page, "2027-03-08");
  await page.goto("/?lang=en");
  await expect(page.locator(".trip-strip")).toBeVisible();
  await expect(page.locator(".shivaratri-strip")).toHaveCount(0);
  await page.goto("/shivaratri?lang=en");
  await expect(page.locator("h1")).toHaveText("Maha Shivaratri 2027");
  await expect(page.locator(".sk-count, .sk-greet")).toHaveCount(0);
});

test("fits small phones in Telugu and Kannada; events and the event form offer the day", async ({ page }) => {
  await on(page, "2027-02-20");
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, word] of [["/shivaratri?lang=te", "మారేడు దళాలు"], ["/bengaluru/shivaratri?lang=kn", "ಬಿಲ್ವಪತ್ರೆ"]]) {
    await page.goto(path);
    await expect(page.locator(".sk-days")).toContainText(word);
    await expect(page.locator("img.sk-card")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  await page.goto("/events?lang=te");
  await expect(page.locator('.season-link[href="/shivaratri"]')).toContainText("మార్చి 6");
  await page.goto("/events/submit?lang=te");
  await expect(page.getByText("శివరాత్రి", { exact: true })).toBeVisible();
});
