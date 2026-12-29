import { expect, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* A town's Temples and Buses pages list the places on its open map (town-sections.spec.ts: the other pages). */
test.beforeEach(async ({ page }) => { await freshStart(page); });

test("Temples: every place of worship by kind, with no claim about timings", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/kurnool/temples?lang=en");
  await expect(page.locator("h1")).toHaveText("Temples, churches and mosques in Kurnool");
  const list = page.getByTestId("town-places");
  await expect(list.locator("[data-place]")).toHaveCount(12);
  await list.getByRole("button", { name: "Dargah", exact: true }).click();
  await expect(list.locator(".shop-info > small").first()).toHaveText(/dargah/i);
  await expect(list.locator(".shop-mine")).toHaveCount(0); // nobody claims a temple
  await expect(page.locator("main")).not.toContainText("We're checking the temple list");
  w.check();
});

test("Buses: stands and stations where there are no times yet, and the menu leads there", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/adoni/buses?lang=te");
  await expect(page.locator("h1")).toHaveText("ఆదోని నుండి బస్సులు");
  await expect(page).toHaveTitle(/ఆదోని బస్టాండ్, రైల్వే స్టేషన్/);
  const list = page.getByTestId("town-places");
  await expect(list.locator(".shop-info > small", { hasText: "రైల్వే స్టేషన్" })).toHaveCount(2);
  await expect(list.locator(".shop-info > small", { hasText: "బస్టాండ్" })).toHaveCount(2);
  await expect(page.locator(".bus-board")).toHaveCount(0); // no empty "Next buses" box
  await expect(page.locator(".site-footer a[href$='/buses']").first()).toBeAttached();
  await expect(page.locator("#footer-first a[href$='/buses']")).toHaveCount(0);
  w.check();
});

test("with bus times, the timetable comes first and the stands stay under it", async ({ page }) => {
  await page.route("**/api/sections*", async (r) => { const res = await r.fetch(); await r.fulfill({ json: { ...(await res.json()), bus_times: 4 } }); });
  await page.route("**/*", async (r) => { // the page's own copy of the counts
    if (r.request().resourceType() !== "document") return r.fallback();
    const res = await r.fetch();
    await r.fulfill({ response: res, body: (await res.text()).replace('"bus_times":0', '"bus_times":4') });
  });
  await page.goto("/gooty/buses?lang=en");
  await expect(page.locator("h1")).toContainText("Buses from Gooty");
  await expect(page.locator(".bus-board")).toBeVisible();
  await expect(page.getByTestId("town-places").locator("[data-place]")).toHaveCount(4);
});

test("Bengaluru keeps its own Temples and Buses pages", async ({ page }) => {
  for (const p of ["temples", "buses"]) {
    await page.goto(`/bengaluru/${p}?lang=en`);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByTestId("town-places")).toHaveCount(0);
  }
});
