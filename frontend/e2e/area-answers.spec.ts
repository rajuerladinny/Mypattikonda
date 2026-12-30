import { expect, test, type Page } from "@playwright/test";
import { askForEverything } from "./helpers";

const area = { slug: "benz-circle", name: "Benz Circle", name_local: "బెంజ్ సర్కిల్", lat: 16.498, lon: 80.654, radius: 3000, total: 900,
  counts: { hospitals: 20, schools: 12 },
  answers: [{ category: "hospitals", name: "Test Hospital", area: "Patamata", dist: 73 }, { category: "schools", name: "Test Vidya Niketan", area: null, dist: 1240 }],
  travel: [{ kind: "railway", name: "Vijayawada railway station", name_local: "విజయవాడ రైల్వే స్టేషన్", dist: 4300 }],
  neighbours: [{ slug: "patamata", name: "Patamata", name_local: "పటమట", dist: 980 }] };
const mock = async (page: Page, extra = {}) => { await askForEverything(page); await page.route("**/api/near/benz-circle", (r) => r.fulfill({ json: { ...area, ...extra } })); };

test("an area page starts with places close by, and each leads to its list", async ({ page }) => {
  await mock(page);
  await page.goto("/vijayawada/near/benz-circle?lang=en");
  const card = page.getByTestId("area-answers");
  await expect(card.getByRole("heading")).toHaveText("Close to Benz Circle");
  await expect(card.getByRole("link", { name: /Test Hospital/ })).toContainText("≈ 50 m");
  await expect(card).toContainText("≈ 4.3 km");
  await expect(card).toContainText("Straight-line distance");
  await expect(page.getByTestId("near-areas")).toContainText("≈ 950 m");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await card.getByRole("link", { name: /Test Vidya Niketan/ }).click();
  await expect(page).toHaveURL(/\/near\/benz-circle\/schools/);
  await expect(page.getByTestId("area-answers")).toHaveCount(0);
});

test("in Telugu, and without the card when nothing is sure", async ({ page }) => {
  await mock(page);
  await page.goto("/vijayawada/near/benz-circle?lang=te");
  await expect(page.getByTestId("area-answers")).toContainText("≈ 1.2 కి.మీ.");
  await expect(page.getByTestId("area-answers")).toContainText("రైల్వే స్టేషన్");
  await page.unrouteAll();
  await mock(page, { answers: [], travel: [] });
  await page.goto("/vijayawada/near/benz-circle?lang=en");
  await expect(page.getByTestId("near-cats")).toBeVisible();
  await expect(page.getByTestId("area-answers")).toHaveCount(0);
});

test("the app's card has no hospital", async ({ page }) => {
  await mock(page);
  await page.goto("/vijayawada/near/benz-circle?source=android-app&lang=en");
  await expect(page.getByTestId("area-answers")).toContainText("Test Vidya Niketan");
  await expect(page.locator("main")).not.toContainText(/hospital/i);
});
