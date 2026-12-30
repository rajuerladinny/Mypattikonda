import { expect, test } from "@playwright/test";

/* What a search engine sees after the page has run: the server's title, no tour, and the site's own icon that loads. */
test.use({ userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" });

test("other pages keep the server's title too, until the visitor moves on", async ({ page, request }) => {
  for (const path of ["/buses", "/temples?lang=te", "/kurnool/near", "/schemes"]) {
    const sent = /<title>([^<]*)/.exec(await (await request.get(path)).text())![1].replace(/&amp;/g, "&").replace(/&#x27;/g, "'");
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveTitle(sent);
  }
  await page.getByRole("contentinfo").locator('a[href$="/privacy"]').first().click();
  await expect(page).toHaveTitle(/Privacy/);
});

test("the home page keeps the title the server gave it", async ({ page, request }) => {
  for (const path of ["/", "/bengaluru/"]) {
    const sent = /<title>([^<]*)/.exec(await (await request.get(path)).text())![1].replace(/&amp;/g, "&");
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveTitle(sent);
    await expect(page.locator("[data-nosnippet]").filter({ hasText: "independent site" })).not.toHaveCount(0);
  }
  expect(await (await request.get("/")).text()).toContain('rel="icon" href="/site-icon-192.png"');
  for (const icon of ["/site-icon-192.png", "/favicon.ico", "/favicon.svg"]) expect((await request.get(icon)).status(), icon).toBe(200);
});
