import { expect, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* Moving around the site the way people do: tapping links, going back, searching. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

test("links, back and forward", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/");
  for (const href of ["/market-prices", "/stories", "/local-news"]) {
    // Click through the page's own link handling (some home links sit under a fold-out group).
    await page.locator(`a[href="${href}"]`).first().evaluate((a: HTMLElement) => a.click());
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator("h1").first()).toBeVisible();
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/stories$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/local-news$/);
  w.check();
});

test("search box", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/");
  const box = page.locator("input[type=search]").first();
  await box.fill("tomato");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=tomato/);
  await expect(page.locator("h1")).toContainText("tomato");
  w.check();
});

test("another town has its own pages", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/towns");
  await expect(page.locator("h1")).toBeVisible();
  w.check();
});
