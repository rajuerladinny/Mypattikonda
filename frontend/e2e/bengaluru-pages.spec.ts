import { expect, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* Bengaluru's pages opened straight from a link (Google, WhatsApp), not from its home page: a page that uses the area
   lists must load them itself (withArea in routes.tsx), or it fails for exactly these visitors. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

for (const path of ["/services", "/services?kind=police", "/cinemas", "/shops", "/temples", "/buses", "/education", "/doctors", "/emergency",
  "/directory", "/places", "/visit", "/events", "/notices", "/jobs", "/banks", "/news", "/home-services", "/list-your-shop"])
  test(`Bengaluru: ${path} opens from a link`, async ({ page }) => {
    const w = watchErrors(page);
    await page.goto("/bengaluru" + path + (path.includes("?") ? "&" : "?") + "lang=en");
    await expect(page.locator("h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.locator("h1").first()).not.toHaveText(/something went wrong/i);
    w.check();
  });
