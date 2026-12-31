import { expect, test, type Page } from "@playwright/test";
import { freshStart, signIn } from "./helpers";

/** Made-up numbers for the test only. */
const town = (slug: string, name_en: string, name_te: string, pages: number, google: number, people = {}) =>
  ({ slug, name_en, name_te, second_lang: slug === "bengaluru" ? "kn" : "te", pages, google, google_recent: Math.round(google / 2), bing: Math.round(google / 5), people });
const REPORT = {
  days: 30, counting_since: "2026-12-10T04:00:00Z",
  bots: { google: { last_visit: "2026-12-22T09:10:00Z", sitemap: "2026-12-21T02:00:00Z" }, bing: { last_visit: null, sitemap: null } },
  towns: [town("pattikonda", "Pattikonda", "పత్తికొండ", 412, 300, { google: 42, facebook: 3 }), town("bengaluru", "Bengaluru", "ಬೆಂಗಳೂರು", 9800, 1240, { google: 18, ai: 2 }),
    town("adoni", "Adoni", "ఆదోని", 380, 0)],
  landing: [{ path: "/", people: 21 }, { path: "/bengaluru/near/hoodi", people: 9 }],
  refused: [{ page: "/adoni/shops", status: 503, at: "2026-12-20T09:10:00Z" }],
};
const panel = (page: Page) => page.locator('section[aria-labelledby="found-title"]');

test("an administrator sees which pages Google has read, town by town", async ({ page }) => {
  await freshStart(page);
  await page.route("**/api/admin/found?*", (r) => r.fulfill({ json: REPORT }));
  await signIn(page);
  await page.goto("/admin?tab=Stats&lang=en");
  await expect(panel(page).getByTestId("found-since")).toContainText(/Counted since .*10.* 2026/);
  await expect(panel(page).getByTestId("found-towns").getByRole("listitem")).toHaveCount(3);
  await expect(panel(page)).toContainText("Google has read 1,240 of 9,800 pages");
  await expect(panel(page)).toContainText("Not seen yet"); // Bing
  await expect(panel(page).getByRole("row", { name: "Google 60" })).toBeVisible();
  await expect(panel(page).getByTestId("found-refused")).toContainText("/adoni/shops · 503");
  await expect(panel(page).getByRole("link", { name: "Try the search Adoni" })).toHaveAttribute("href", /google\.com\/search\?q=mana%20ooru%20Adoni/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("before Google has come by, the panel says so with the real server's answer", async ({ page }) => {
  await freshStart(page);
  await signIn(page);
  await page.goto("/admin?tab=Stats&lang=en");
  await expect(panel(page).getByTestId("found-towns").getByRole("listitem").first()).toContainText(/Google has read [\d,]+ of [\d,]+ pages/);
});

test("the first page says which search engine the visitor came from, by name only, and once", async ({ page }) => {
  const sent: string[] = [];
  // This test already gets a fresh browser context. A setup navigation can queue its own view.
  await page.route("**/api/stats/view*", async (r) => { sent.push(r.request().postData() ?? ""); await r.fulfill({ status: 204 }); });
  await page.goto("/shops?lang=en", { referer: "https://www.google.co.in/search?q=my+private+words" });
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  expect(JSON.parse(sent[0])).toMatchObject({ path: "/shops", source: "google" });
  expect(sent.join()).not.toContain("private");
  const before = sent.length;
  await page.reload();
  await expect.poll(() => sent.length).toBeGreaterThan(before);
  expect(sent.slice(before).join()).not.toContain("source");
  const again = sent.length;
  await page.goto("/temples?lang=en", { referer: "https://example.com/some/page" });
  await expect.poll(() => sent.length).toBeGreaterThan(again);
  expect(sent.slice(again).join()).not.toContain("source");
});

for (const accepted of [true, false]) {
  test(`the report says how much Bing was told by the site itself${accepted ? "" : ", and when Bing refused"}`, async ({ page }) => {
    await freshStart(page);
    await page.route("**/api/admin/found?*", async (r) => {
      expect((await (await r.fetch()).json()).told_bing).toMatchObject({ on: false, told: 0 }); // a copy of the site tells nobody
      await r.fulfill({ json: { ...REPORT, told_bing: { on: true, pages: 28730, told: 1200, at: "2027-01-01T04:30:00Z", accepted } } });
    });
    await signIn(page);
    await page.goto("/admin?tab=Stats&lang=en");
    const note = panel(page).getByTestId("told-bing");
    await expect(note).toContainText("Told so far: 1,200 of 28,730.");
    await expect(note.getByText(/did not accept/)).toHaveCount(accepted ? 0 : 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}
