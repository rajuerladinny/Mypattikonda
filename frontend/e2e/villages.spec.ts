import { expect, test } from "@playwright/test";

/* The villages around a town: each one's page, the home page's row and the editors' table. Only Jonnagiri and Adoni are
   published in a fresh database, so the row's other villages are given here. */
const village = (slug: string, name_en: string, name_te: string, road_km: number, near = true) => ({ slug, name_en, name_te, kind: "mandal",
  mandal: name_en, mandal_te: name_te, summary_en: `A village in ${name_en} mandal.`, summary_te: null, road_km, latitude: 15.3, longitude: 77.5,
  kinds: ["hospital", "temple"], site: null, stories: false, near, source: null });
const ROWS = [village("maddikera", "Maddikera", "మద్దికెర", 21), village("tuggali", "Tuggali", "తుగ్గలి", 11), village("krishnagiri", "Krishnagiri", "కృష్ణగిరి", 59, false)];

test("a village's page opens by its own address with what is there", async ({ page }) => {
  await page.goto("/towns/jonnagiri?lang=en");
  await expect(page.getByRole("heading", { level: 1, name: "Jonnagiri" })).toBeVisible();
  await expect(page.getByText("21 km").first()).toBeVisible();
  const edict = page.getByRole("link", { name: /Yerragudi Ashoka Rock Edict/ });
  await expect(edict).toHaveAttribute("href", /google\.com\/maps\/search\/.*query=15\./);
  await expect(page.getByRole("link", { name: /Directions/ })).toHaveAttribute("href", /destination=15\.23/);
  await expect(page.getByText(/No notices or news|No listings here yet/)).toHaveCount(0); // nothing empty is shown
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: /Do you live in Jonnagiri/ }).click();
  await expect(page.getByText(/tent house in Jonnagiri that isn't on the site/)).toBeVisible();
});

test("a village with its own site leads there", async ({ page }) => {
  await page.route("**/api/towns/adoni*", async (route) => {
    const r = await route.fetch(), d = await r.json();
    await route.fulfill({ response: r, json: { ...d, town: { ...d.town, site: "/adoni/" } } });
  });
  await page.goto("/towns/adoni?lang=te");
  await expect(page.getByRole("link", { name: /సైట్ తెరవండి/ })).toHaveAttribute("href", "/adoni/");
});

test("the home page lists the near villages, closest first", async ({ page }) => {
  await page.route((url) => url.pathname === "/", async (route) => { // the page carries the answer: let the app ask for it
    const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()).replace(/<script[^>]*id="page-data"[^>]*>[\s\S]*?<\/script>/, "") });
  });
  await page.route(/\/api\/towns(\?|$)/, (route) => route.fulfill({ json: ROWS }));
  await page.goto("/?lang=en");
  const row = page.getByTestId("village-row");
  for (let i = 0; i < 20 && !(await row.count()); i++) { await page.evaluate(() => scrollBy(0, 700)); await page.waitForTimeout(150); }
  await expect(row.locator("b")).toHaveText(["Tuggali", "Maddikera"]); // Krishnagiri is 59 km away
  await expect(row.getByRole("link", { name: /Tuggali/ })).toHaveAttribute("href", "/towns/tuggali");
});
