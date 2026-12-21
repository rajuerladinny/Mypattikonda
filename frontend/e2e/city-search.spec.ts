import { placeMatcher } from "../src/components/placeMatch";
import { expect, test } from "@playwright/test";

test("submitted city search uses the saved point only for radius filters", async ({ page }) => {
  await page.route("**/api/location", async route => {
    const original = await route.fetch();
    await route.fulfill({ json: { ...await original.json(), status: "published" } });
  });
  const requests: Record<string, unknown>[] = [];
  await page.route("**/api/city-search", async route => {
    const body = route.request().postDataJSON();
    requests.push(body);
    const hit = { id: "fixture", name: "Fixture Pharmacy", category: "Pharmacies", area: "Example",
      lat: 13.02, lon: 77.73, metres: body.km ? 1700 : null };
    await route.fulfill({ json: { items: body.km === 1 ? [] : [hit] } });
  });
  await page.goto("/bengaluru/search?q=Fixture&lang=en");
  const city = page.getByTestId("city-search");
  await expect(city.getByText("Fixture Pharmacy")).toBeVisible();
  expect(requests[0]).not.toHaveProperty("lat");
  expect(requests[0]).not.toHaveProperty("lon");
  await expect(city.getByRole("link")).toHaveAttribute("href", /query=13.02,77.73/);
  await city.getByRole("button", { name: "1 km", exact: true }).click();
  await expect(city).toContainText("Try a wider radius");
  await city.getByRole("button", { name: "3 km", exact: true }).click();
  await expect(city).toContainText("1.7 km");
  expect(requests.at(-1)).toMatchObject({ km: 3, lat: expect.any(Number), lon: expect.any(Number) });
  await page.goto("/search?q=Fixture&lang=en");
  await expect(page.locator('form[role="search"]').first()).toBeVisible();
  await expect(city).toHaveCount(0);
});

test("neighbourhood keywords preserve area and category constraints", () => {
  const row = { name: "Blue", area: "Hoodi", category: "pharmacies" };
  for (const query of ["medical shop near Hoodi", "pharamcy Hoodi", "chemist near me",
    "మందుల షాపు Hoodi", "ಮೆಡಿಕಲ್ ಸ್ಟೋರ್ Hoodi", "PHARMACYY", "pharmcy"]) {
    expect(placeMatcher(query)(row), query).toBe(true);
    expect(placeMatcher(query)({ ...row, category: "schools" }), query).toBe(false);
  }
  for (const query of ["near me", "chemist Whitefield", "pharmacy 87", "scools"]) {
    expect(placeMatcher(query)(row), query).toBe(false);
  }
  expect(placeMatcher("scools nearby")({ ...row, category: "schools" })).toBe(true);
});

test("distinguish the name of a bakery from an address fragment", () => {
  const row = { name: "Blue", area: "Kaveri Layout", category: "bakeries" };
  expect(placeMatcher("Kaveri Bakery")(row)).toBe(false);
  expect(placeMatcher("bakery near Kaveri")(row)).toBe(true);
  expect(placeMatcher("Kaveri Layout bakery")(row)).toBe(true);
  expect(placeMatcher("Kaveri Bakery")({ ...row, name: "Kavery Bakery" }, ["Kaveri Bakery"])).toBe(true);
});
