import { expect, test, type Page } from "@playwright/test";
import { askForEverything } from "./helpers";

const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const place = (id: string, name: string, kind: string, dist: number) =>
  ({ id, name, category: "hospitals", type: "hospital", list: "places", area: "Sample Street", lat: 15.8 + dist / 110574, lon: 78.02, pos: "overture", acc: 50, dist, band: 250, curated: false, kind });
const rows = [place("s1", "Sample Hospital", "hospital", 180), place("s2", "Sample Dental Clinic", "dental", 40)];
const LIST = {
  total: 2, close: 2, grouped: true, nearest: true, reach: 1000, dots_total: 3, radius: 3000, kinds: [{ kind: "hospital", count: 1 }, { kind: "dental", count: 1 }],
  first: rows[0], rows, dots: [["Sample Dental Clinic", 15.8004, 78.02, "dental", 40], ["Sample Hospital", 15.8016, 78.02, "hospital", 180], ["Far Sample", 15.8, 78.028, "clinic", 860]],
};
const AREA = { slug: "kallur", name: "Kallur", name_local: "కల్లూరు", lat: 15.8, lon: 78.02, total: 9, counts: { hospitals: 2, schools: 7 }, radius: 3000, travel: [],
  answers: [{ category: "schools", name: "Sample School", area: "", dist: 300 }], neighbours: [{ slug: "b-camp", name: "B Camp", name_local: "బి క్యాంప్", dist: 900, kinds: ["hospitals"] }] };
const mock = async (page: Page, list: object = LIST) => {
  await askForEverything(page);
  await page.route("**/api/near/kallur", (r) => r.fulfill({ json: AREA }));
  await page.route("**/api/near/kallur/hospitals", (r) => r.fulfill({ json: list }));
};

test("the closest hospital comes first, not the dental clinic next door", async ({ page }) => {
  await mock(page);
  await page.goto("/kurnool/near/kallur/hospitals?lang=en");
  await expect(page.getByTestId("near-title")).toHaveText("Hospitals and clinics near Kallur");
  await expect(page.getByTestId("near-count")).toHaveText("2 within 3 km, 2 of them within 1 km");
  const first = page.getByTestId("near-first");
  await expect(first).toContainText("Nearest hospital on our list");
  await expect(first.getByRole("heading")).toHaveText("Sample Hospital");
  await expect(first).toContainText("≈ 150 m · 3 min walk");
  await expect(first.getByRole("link", { name: "Open the route" })).toHaveAttribute("href", /google\.com\/maps/);
  expect(decodeURIComponent((await first.getByRole("link", { name: "Share" }).getAttribute("href"))!)).toContain("/kurnool/near/kallur/hospitals");
  await expect(page.locator(".area-108")).toHaveAttribute("href", "tel:108");
  await expect(page.locator(".area-group h2")).toHaveText(["Hospitals", "Dentists"]);
  await expect(page.getByTestId("near-also").getByRole("link")).toHaveAttribute("href", "/kurnool/near/kallur/schools");
  await expect(page.getByTestId("near-areas").getByRole("link", { name: /B Camp/ })).toHaveAttribute("href", "/kurnool/near/b-camp/hospitals");
  expect(await wide(page)).toBeLessThanOrEqual(0);
});

test("a tap on the small map names the dot; a group opens its whole list", async ({ page }) => {
  await mock(page);
  await page.route(/\/api\/nearby\/summary/, (r) => r.fulfill({ json: { counts: { hospitals: 2 }, nearest: {}, total: 2, covered: true } }));
  await page.route(/\/api\/nearby\?/, (r) => r.fulfill({ json: { places: rows, covered: true } }));
  await page.goto("/kurnool/near/kallur/hospitals?lang=en");
  const map = page.getByTestId("dot-map").locator("svg");
  await map.scrollIntoViewIfNeeded();
  const box = (await map.boundingBox())!;
  await map.click({ position: { x: box.width / 2 + 860 * .092 * box.width / 350, y: box.height / 2 } });
  await expect(page.getByTestId("dot-pick")).toContainText("Far Sample");
  await page.getByRole("button", { name: "All 1: Dentists" }).click();
  await expect(page.locator(".near-retail article")).toHaveCount(1);
  await expect(page.locator(".near-retail article")).toContainText(/Dentist.*Sample Dental Clinic/i);
  await expect(page.locator(".area-kinds [aria-pressed=true]")).toContainText("Dentists");
  await page.getByRole("button", { name: /^All 2/ }).click();
  await expect(page.locator(".area-group")).toHaveCount(2);
});

test("the real pages open with their list inside, in each city's language", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => { if (/\/api\/near(by)?\//.test(r.url())) asked.push(r.url()); });
  for (const [path, title] of [["/bengaluru/near/indiranagar/hospitals?lang=kn", "ಇಂದಿರಾನಗರ ಬಳಿಯ ಆಸ್ಪತ್ರೆ ಮತ್ತು ಕ್ಲಿನಿಕ್‌ಗಳು"], ["/kurnool/near/kallur/schools?lang=te", "కల్లూరు దగ్గరి బడులు"]]) {
    await page.goto(path);
    await expect(page.getByTestId("near-title")).toHaveText(title);
    await expect(page.getByTestId("near-first")).toBeVisible();
    await expect(page.locator(".area-group li").first()).toBeVisible();
    expect(await wide(page)).toBeLessThanOrEqual(0);
  }
  expect(asked).toEqual([]);
});

test("an empty list says so", async ({ page }) => {
  await mock(page, { ...LIST, total: 0, close: 0, kinds: [], first: null, rows: [], dots: [] });
  await page.route(/\/api\/nearby\/summary/, (r) => r.fulfill({ json: { counts: {}, nearest: {}, total: 0, covered: true } }));
  await page.goto("/kurnool/near/kallur/hospitals?lang=en");
  await expect(page.getByTestId("city-empty")).toContainText("Nothing of this kind");
  await expect(page.getByTestId("near-first")).toHaveCount(0);
});

test("areas beside the places are in the town's own language, or in English where we have no such name", async ({ page }) => {
  const own = [{ ...rows[0], area_local: "నమూనా వీధి" }, rows[1]];
  await mock(page, { ...LIST, first: own[0], rows: own });
  await page.route(/\/api\/nearby\/summary/, (r) => r.fulfill({ json: { counts: { hospitals: 2 }, nearest: {}, total: 2, covered: true } }));
  await page.route(/\/api\/nearby\?/, (r) => r.fulfill({ json: { places: own, covered: true } }));
  await page.goto("/kurnool/near/kallur/hospitals?lang=te");
  await expect(page.getByTestId("near-first")).toContainText("నమూనా వీధి");
  await expect(page.locator(".area-group li").first()).toContainText("నమూనా వీధి");
  await expect(page.locator(".area-group li").nth(1)).toContainText("Sample Street");
  await page.getByRole("button", { name: /^మొత్తం 1/ }).first().click();
  await expect(page.locator(".near-retail article").first()).toContainText("నమూనా వీధి");
  await page.goto("/kurnool/near/kallur/hospitals?lang=en");
  await expect(page.getByTestId("near-first")).toContainText("Sample Street");
  await expect(page.locator(".area-list-body")).not.toContainText("నమూనా వీధి");
});
