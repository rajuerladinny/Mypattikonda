import { expect, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* Every public page opens, shows content and a main heading, and nothing crashes. */
const PAGES = [
  "/", "/about", "/ad-report", "/add-place", "/advertise", "/alerts", "/ask", "/ask/new", "/banks", "/blood",
  "/board", "/board/post", "/buses", "/cinemas", "/clinic-token", "/contact", "/deadlines", "/directory", "/doctors",
  "/education", "/emergency", "/events", "/events/submit", "/exams", "/farm-hire", "/farmers", "/get-a-website",
  "/gold", "/guides", "/guides/autopay", "/help-check", "/holidays", "/jobs", "/jobs/post", "/journey", "/learn",
  "/links", "/list-your-shop", "/local-news", "/local-news/post", "/local-news/post?c=heritage", "/map",
  "/market-prices", "/me", "/metro", "/missing", "/missing/report", "/news", "/notices", "/updates", "/issues", "/issues/report", "/issues/mine", "/offers",
  "/photo-contest", "/play", "/plots", "/polls", "/posters", "/privacy", "/property", "/property/post", "/quiz",
  "/rentals", "/rentals/post", "/sankranti", "/shivaratri", "/ugadi", "/distance", "/distance/pattikonda-to-srisailam", "/schemes", "/search?q=tomato", "/services", "/share-photos", "/shopping-list", "/shops", "/society",
  "/sports", "/stories", "/temple-trip", "/temples", "/terms", "/this-week", "/timings", "/tirumala", "/today", "/towns",
  "/trains", "/trips", "/trips/my", "/visit", "/volunteer", "/weather", "/weddings", "/wishes", "/wishes/post",
];

test.beforeEach(async ({ page }) => { await freshStart(page); });

for (const path of PAGES) {
  test(`opens ${path}`, async ({ page }) => {
    const w = watchErrors(page);
    const res = await page.goto(path);
    expect(res?.status(), "server answer").toBeLessThan(400);
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.locator("h1").first()).not.toBeEmpty();
    await page.waitForLoadState("networkidle");
    w.check();
  });
}

test("Telugu version of the home page", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/?lang=te");
  await expect(page.locator("main")).toContainText(/[ఀ-౿]/);
  w.check();
});

test("unknown address shows the not-found page", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/no-such-page");
  await expect(page.locator("h1")).toBeVisible();
  w.check();
});
