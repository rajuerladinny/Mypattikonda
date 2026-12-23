import { expect, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* A town's Doctors, Education and Services pages list the places on its open map (town-shops.spec.ts: Shops). */
test.beforeEach(async ({ page }) => { await freshStart(page); });

test("Doctors: hospitals and clinics by type, then pharmacies, with no claim about doctors", async ({ page }) => {
  const w = watchErrors(page);
  await page.route("**/api/doctors*", (r) => r.fulfill({ json: [] }));
  await page.goto("/kurnool/doctors?lang=en");
  await expect(page.locator("h1")).toHaveText("Hospitals, clinics and pharmacies");
  await expect(page.locator("main")).toContainText("OPD timings are not added yet");
  await expect(page.locator("main")).toContainText("call 108");
  const lists = page.getByTestId("town-places").locator(".near-retail");
  await expect(lists).toHaveCount(2);
  await expect(lists.first().locator("[data-place]")).toHaveCount(12);
  await expect(lists.last().locator(".shop-info > small").first()).toHaveText(/pharmacy/i);
  // One note at the top, one credit at the end.
  await expect(page.getByTestId("city-note")).toHaveCount(1);
  await expect(page.getByTestId("near-credits")).toHaveCount(1);
  await lists.first().getByRole("button", { name: "Dentist", exact: true }).click();
  await expect(lists.first().locator(".shop-info > small").first()).toHaveText(/dentist/i);
  w.check();
});

test("Education: schools, colleges and tuition, each in its own list", async ({ page }) => {
  // A slow line: until it is known what the map has, no heading shows that would then disappear.
  await page.route("**/api/nearby/summary*", async (r) => { await new Promise((done) => setTimeout(done, 1500)); await r.continue(); });
  await page.goto("/gooty/education?lang=en");
  const section = page.getByTestId("town-places");
  await expect(section.getByRole("heading", { name: "Schools", exact: true })).toBeVisible();
  expect(await section.locator("#c-tuition-preschools").count()).toBe(0);
  await expect(section.locator("section:has(#c-schools) [data-place]")).toHaveCount(6);
  await expect(section.locator("section:has(#c-colleges) [data-place]").first()).toBeVisible();
  await expect(section.locator("#c-tuition-preschools")).toHaveCount(0); // none on Gooty's map: no empty list
  await expect(page.getByTestId("near-credits")).toHaveCount(1);
  await section.getByTestId("city-change").click();
  await expect(section.getByTestId("city-pick")).toBeVisible();
});

test("Services: one list with a button for each kind, and what is missing on one line", async ({ page }) => {
  await page.goto("/kurnool/services?lang=te");
  const section = page.getByTestId("town-places");
  await expect(section.locator("[data-place]")).toHaveCount(12);
  await section.getByRole("button", { name: "సెలూన్లు" }).click();
  await expect(page).toHaveURL(/kind=salons/);
  await expect(section.locator(".shop-info > small").first()).toHaveText("సెలూన్");
  await expect(page.getByTestId("services-missing")).toHaveCount(1);
  await page.goto("/kurnool/services?lang=en&open=1"); // the map has no hours
  await expect(page.locator("h1")).toBeVisible();
  await expect(section).toHaveCount(0);
});

test("Bengaluru keeps its own pages", async ({ page }) => {
  for (const p of ["doctors", "education", "services"]) {
    await page.goto(`/bengaluru/${p}?lang=en`);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByTestId("town-places")).toHaveCount(0);
  }
});
