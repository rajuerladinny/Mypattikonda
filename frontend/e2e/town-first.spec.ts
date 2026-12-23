import { expect, test } from "@playwright/test";
import { askForEverything, freshStart } from "./helpers";

test("a town's page names that town from the start, even while the town service is slow", async ({ page }) => {
  await freshStart(page);
  await askForEverything(page);
  await page.route("**/api/location", () => new Promise(() => {})); // never answers
  await page.goto("/bengaluru/?lang=en");
  const hero = page.locator("main");
  await expect(hero.getByRole("heading", { level: 1 })).toContainText("Bengaluru");
  await expect(hero).toContainText("Bengaluru Urban district · Karnataka");
  await expect(page.getByRole("banner").first()).toContainText("Bengaluru");
  await expect(page.locator("body")).not.toContainText("Kurnool district");
});

/** The fullest top bar the live site can show: every section, the games button and the weather. */
test("the fullest top menu fits beside the town's name on a computer, in every language", async ({ page }) => {
  await freshStart(page);
  await askForEverything(page);
  await page.route("**/api/sections", async (route) => {
    const real = await (await route.fetch()).json();
    await route.fulfill({ json: Object.fromEntries(Object.keys(real).map((k) => [k, Math.max(1, Number(real[k]) || 0)])) });
  });
  await page.route("**/api/weather*", (route) => route.fulfill({ json: { days: [], current: { temp_c: 25, symbol: "fair_day" }, rain_alert: null } }));
  for (const [path, langs] of [["/", ["en", "te"]], ["/bengaluru/", ["en", "kn"]], ["/anantapur/", ["en", "te"]]] as const) {
    for (const lang of langs) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`${path}?lang=${lang}`);
      const bar = page.locator(".site-header");
      await expect(bar.locator(".wx-chip")).toBeVisible();
      await expect(bar.getByRole("link", { name: /Games|ఆటలు|ಆಟ/ })).toBeVisible();
      await expect(bar.locator('nav a[href$="/news"]')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // Room between the name and the menu. Windows scroll bars take about 15 px of the 1280, and the gap itself is 12.
      const room = await bar.evaluate((el) => {
        const [name, menu] = [...el.querySelector(".wrap")!.children].map((c) => c.getBoundingClientRect());
        return Math.round(menu.left - name.right);
      });
      expect(room, `${path} ${lang}`).toBeGreaterThanOrEqual(27);
    }
  }
});
