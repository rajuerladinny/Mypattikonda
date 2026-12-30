import { expect, test } from "@playwright/test";
import { askForEverything } from "./helpers";

/* A page whose answer doesn't come is not a page that doesn't exist: search engines drop pages that say so. */
const busy = { status: 503, contentType: "application/json", body: '{"detail":"busy"}' };

test("an area page opens without asking the server again", async ({ page }) => {
  await page.route(/\/api\/near\/kamalanagar$/, (r) => r.fulfill(busy));
  await page.goto("/anantapur/near/kamalanagar");
  await expect(page.getByTestId("near-title")).toHaveText("Near Kamalanagar");
  await expect(page.getByTestId("near-cats")).toBeVisible();
});

test("a place's page opens without asking the server again", async ({ page }) => {
  await page.route(/\/api\/(visit\/)?places\/yaganti$/, (r) => r.fulfill(busy));
  await page.goto("/visit/yaganti?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Yaganti");
  await expect(page.locator(".visit-far")).toBeVisible();
});

test("a page that can't load says so, offers another try, and never says it is missing", async ({ page }) => {
  await askForEverything(page); // a place's page brings its answer along
  let up = false;
  await page.route(/\/api\/(near|places\/yaganti)$/, (r) => (up ? r.continue() : r.fulfill(busy)));
  for (const [path, heading] of [["/anantapur/near", "All areas of Anantapur"], ["/visit/yaganti", "Yaganti"]]) {
    up = false;
    await page.goto(path);
    await expect(page.getByTestId("load-failed")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("We couldn't find that page")).toHaveCount(0);
    up = true;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
  }
});

test("a page that doesn't exist still says so", async ({ page }) => {
  const r = await page.goto("/anantapur/near/no-such-area");
  expect(r?.status()).toBe(404);
  await expect(page.getByText("We couldn't find that page")).toBeVisible();
});
