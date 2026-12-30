import { expect, test, type Page } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* The Sankranti page before, during and after the festival. */
const on = async (page: Page, day: string) => { await freshStart(page); await page.clock.setFixedTime(new Date(`${day}T10:00:00+05:30`)); };
const pixel = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4'/%3E";
const photo = (id: number, name: string, votes: number) => ({ id, name, votes, caption: null, src: pixel, width: 4, height: 4, variants: [] });
const contest = (page: Page, c: object) => page.route(/\/api\/sankranti(\?|$)/, (r) => r.fulfill({ json: { contest: { open: false, count: 0, photos: [], winner: null, ...c } } }));

test("the home page leads to the days, the greeting picture and the trips", async ({ page }) => {
  await on(page, "2027-01-05");
  await contest(page, {});
  const w = watchErrors(page);
  const sent: string[] = [];
  page.on("request", (r) => sent.push(decodeURIComponent(r.url()) + (r.postData() ?? "")));
  await page.goto("/?lang=en");
  // The festival is on the first screen, before any scrolling; the trips are with the places to go.
  const box = (await page.locator(".sankranti-strip").boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await expect(page.locator(".trip-strip")).toBeVisible();
  await page.locator(".sankranti-strip").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sankranti 2027");
  await expect(page.locator(".sk-count")).toHaveText("10 days to go");
  await expect(page.locator(".sk-days time")).toHaveText([/Thursday.*14 January/, /Friday.*15 January/, /Saturday.*16 January/]);
  await expect(page.locator(".sk-contest")).toContainText("Opens on Monday, 11 January");
  await page.getByLabel("Your name or family").fill("Ravi and family");
  await expect(page.getByAltText("Happy Sankranti! From Ravi and family")).toBeVisible();
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Share the picture" }).click();
  expect((await saved).suggestedFilename()).toBe("sankranti.png");
  await expect(page.getByRole("status").filter({ hasText: "Picture saved" })).toBeVisible();
  expect(sent.filter((s) => s.includes("Ravi"))).toEqual([]); // the name never leaves the phone
  await expect(page.locator(".sk-trips a")).toHaveCount(2);
  w.check();
});

test("during the week photos can be sent, and events near the festival are listed", async ({ page }) => {
  await on(page, "2027-01-15");
  await contest(page, { open: true, count: 1, photos: [photo(1, "Sita", 3)] });
  const event = { kind: "festival", title_te: null, description_en: null, description_te: null, venue: "Test ground", place_slug: null, place_path: null, ends_at: null, all_day: false, weekly: false };
  await page.route(/\/api\/events\?/, (r) => r.fulfill({ json: [
    { ...event, id: 1, title_en: "Muggulu morning", starts_at: "2027-01-15T07:00:00+05:30" }, { ...event, id: 2, title_en: "Later event", starts_at: "2027-01-28T07:00:00+05:30" }] }));
  await page.goto("/sankranti?lang=en");
  await expect(page.locator(".sk-count")).toHaveText("Happy festival!");
  await expect(page.locator(".sk-days .today")).toContainText("Sankranti");
  await expect(page.locator(".sk-photos li")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Send a photo or vote" })).toHaveAttribute("href", /\/photo-contest$/);
  await expect(page.locator(".sk-events li")).toHaveText([/Muggulu morning.*Test ground/]);
});

test("afterwards only the photos stay and the home page link goes away", async ({ page }) => {
  await on(page, "2027-01-18");
  await contest(page, { count: 2, photos: [photo(1, "Sita", 3), photo(2, "Ravi", 1)], winner: photo(1, "Sita", 3) });
  await page.goto("/sankranti?lang=en");
  await expect(page.locator(".sk-photos li").first()).toContainText("🏆 Sita");
  await expect(page.locator(".sk-greet, .sk-events, .sk-trips, .sk-count")).toHaveCount(0);
  // The winner's picture is drawn from the site's own copy of the photo, and can be saved or sent.
  const asked: string[] = [];
  await page.route("**/api/contest/winners/1/photo*", (r) => { asked.push(r.request().url()); return process.env.SHOT_PHOTO ? r.fulfill({ path: process.env.SHOT_PHOTO }) : r.fulfill({ contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg' width='40' height='30'/>" }); });
  await expect(page.locator(".sk-winner")).toContainText("Muggulu contest winner: Sita");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Share the winner's picture" }).click();
  expect((await saved).suggestedFilename()).toBe("sankranti-winner.png");
  expect(asked).toHaveLength(1);
  await page.goto("/?lang=en");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.locator(".trip-strip")).toBeVisible();
  await expect(page.locator(".sankranti-strip")).toHaveCount(0);
});

test("fits small phones in Telugu and Kannada, with each state's own customs", async ({ page }) => {
  await on(page, "2027-01-14");
  await contest(page, {});
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, word] of [["/sankranti?lang=te", "గొబ్బెమ్మలు"], ["/bengaluru/sankranti?lang=kn", "ಎಳ್ಳು ಬೆಲ್ಲ"], ["/bengaluru/sankranti?lang=en", "ellu-bella"]]) {
    await page.goto(path);
    await expect(page.locator(".sk-days")).toContainText(word);
    await expect(page.locator("img.sk-card")).toBeVisible();
    await expect(page.locator(".sk-contest")).toHaveCount(0); // switched off by an admin, no photos
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test("the greeting picture waits for the Telugu letters on a slow connection", async ({ page }) => {
  await on(page, "2027-01-05");
  await contest(page, {});
  await page.route(/telugu.*\.css/, async (r) => { await new Promise((done) => setTimeout(done, 1500)); await r.continue(); });
  await page.goto("/sankranti?lang=te");
  await expect(page.locator("img.sk-card")).toBeVisible();
  expect(await page.evaluate(() => [...document.fonts].filter((f) => f.family.includes("Telugu")).map((f) => f.status))).toEqual(["loaded"]);
});
