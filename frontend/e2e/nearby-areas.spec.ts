import { expect, test, type Page } from "@playwright/test";

const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const scrollTo = async (page: Page, id: string) => {
  const box = page.getByTestId(id);
  await expect(async () => { await page.mouse.wheel(0, 1500); await expect(box).toBeVisible({ timeout: 500 }); }).toPass({ timeout: 30_000 });
  return box;
};
const near = (slug: string, name: string, lat: number, lon: number, dist: number) =>
  ({ slug, name, name_local: null, lat, lon, dist, kinds: ["pharmacies"] });
const AREA = {
  slug: "kallur", name: "Kallur", name_local: "కల్లూరు", lat: 15.8, lon: 78.02, total: 90, counts: { pharmacies: 9, schools: 8 }, radius: 3000, travel: [],
  answers: [{ category: "hospitals", name: "Sample Hospital", area: "", dist: 120 }, { category: "pharmacies", name: "Sample Medicals", area: "", dist: 210 }],
  neighbours: [near("a", "First Long Area Name", 15.8001, 78.0201, 50), near("b", "Second Long Area Name", 15.8002, 78.0202, 60),
    near("c", "Third Area", 15.8003, 78.0199, 70), near("d", "Fourth Area", 15.812, 78.03, 1700), near("e", "Fifth Area", 15.79, 78.01, 1600)],
};

test("hospitals by area: rows and chips open each area's own list", async ({ page }) => {
  const areas = Array.from({ length: 8 }, (_, i) => ({ slug: `area-${i}`, name: `Area ${i}`, name_local: null, ...(i < 6 && { count: 20 + i }) }));
  await page.route("**/api/near-kinds/hospitals", (r) => r.fulfill({ json: { areas, radius: 3000 } }));
  await page.goto("/kurnool/doctors?lang=en");
  const box = await scrollTo(page, "by-area");
  await expect(box.getByRole("heading")).toHaveText("Hospitals by area");
  await expect(box.getByRole("link", { name: /Area 0/ })).toContainText("20 hospitals and clinics within 3 km");
  await expect(box.getByRole("link", { name: /Area 7/ })).toHaveAttribute("href", "/kurnool/near/area-7/hospitals");
  await expect(box.getByRole("link", { name: /All areas/ })).toHaveAttribute("href", "/kurnool/near");
  expect(await wide(page)).toBeLessThanOrEqual(0);
});

test("a temple in Bengaluru opens straight from its address and leads to the areas around it", async ({ page }) => {
  await page.route("**/api/near-place/*", (r) => r.fulfill({ json: { temple: true, areas: [near("hoodi", "Hoodi", 13, 77.7, 480)] } }));
  await page.goto("/bengaluru/visit/dodda-basavana-gudi?lang=kn");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ದೊಡ್ಡ ಬಸವನ ಗುಡಿ");
  const box = await scrollTo(page, "around-place");
  await expect(box.getByRole("heading")).toHaveText("ಈ ದೇವಸ್ಥಾನದ ಸುತ್ತಮುತ್ತ");
  await expect(box.getByRole("link", { name: /Hoodi/ })).toHaveAttribute("href", /\/bengaluru\/near\/hoodi/);
});

test("the map of areas: no name covers another, a tap shows what is there, the plain links stay", async ({ page }) => {
  await page.route(/\/api\/near\/[a-z]+$/, (r) => r.fulfill({ json: AREA }));
  await page.route("**/kurnool/near/kallur?lang=en", async (r) => { // without the real answers that come with the page
    const response = await r.fetch();
    await r.fulfill({ response, body: (await response.text()).replace('id="page-data"', 'id="unused"') });
  });
  await page.goto("/kurnool/near/kallur?lang=en");
  const map = await scrollTo(page, "area-map");
  const names = map.locator(".area-pin");
  await expect(names).toHaveCount(6);
  const boxes = await names.evaluateAll((all) => all.map((x) => x.getBoundingClientRect().toJSON() as DOMRect));
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) =>
    expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${JSON.stringify(a)} ${JSON.stringify(b)}`).toBe(true)));
  await map.getByRole("button", { name: "Fourth Area" }).click();
  await expect(map.getByTestId("area-card")).toContainText("Sample Hospital");
  await expect(map.getByRole("link", { name: /Open Fourth Area/ })).toHaveAttribute("href", "/kurnool/near/d");
  for (const n of AREA.neighbours) await expect(page.locator(`.near-areas > div:last-child a[href="/kurnool/near/${n.slug}"]`)).toBeVisible();
  expect(await wide(page)).toBeLessThanOrEqual(0);
});
