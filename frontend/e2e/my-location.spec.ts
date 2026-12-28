import { expect, test } from "@playwright/test";

/* The lists follow the phone in every town, and looking at an area page doesn't change where they start. */

const KUKATPALLY = { latitude: 17.4948, longitude: 78.3996 }, MADHAPUR = { latitude: 17.4483, longitude: 78.3915 };

test("Hyderabad: my location is one tap away, and is looked up again on the next visit", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(KUKATPALLY);
  await page.addInitScript(() => localStorage.setItem("mana-ooru-apartment:hyderabad", localStorage.getItem("mana-ooru-apartment:hyderabad") ?? "area:ameerpet"));
  await page.addInitScript(() => localStorage.setItem("mana-ooru-area:hyderabad", JSON.stringify({ name: "Ameerpet", lat: 17.4375, lon: 78.4483 })));
  await page.goto("/hyderabad?lang=en");
  const where = page.getByTestId("city-home").getByTestId("city-where");
  await expect(where).toContainText("Distances from Ameerpet");
  await where.getByTestId("city-locate").click();
  await expect(where).toContainText("your location (");
  const first = await where.locator("b").textContent();
  await context.setGeolocation(MADHAPUR);
  await page.reload();
  await expect(where).toContainText("your location (");
  await expect(where.locator("b")).not.toHaveText(first!);
});

test("a phone that doesn't give its location says so and keeps the area", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition: (_: unknown, no: (e: object) => void) => no({ code: 1 }) } }));
  await page.goto("/adoni?lang=en");
  await expect(async () => { // it loads as the reader comes near
    await page.mouse.wheel(0, 500);
    await expect(page.getByTestId("city-home")).toBeVisible({ timeout: 500 });
  }).toPass();
  const where = page.getByTestId("city-home").getByTestId("city-where");
  await where.getByTestId("city-locate").click();
  await expect(where.getByRole("status")).toContainText("Couldn't get your location");
  await expect(where).toContainText("Distances from Adoni");
});

test("opening an area page leaves the saved starting point alone", async ({ page }) => {
  await page.goto("/hyderabad/near/kukatpally?lang=en");
  await expect(page.getByTestId("near-title")).toHaveText("Near Kukatpally");
  expect(await page.evaluate(() => localStorage.getItem("mana-ooru-apartment:hyderabad"))).toBeNull();
  await page.goto("/hyderabad?lang=en");
  await expect(page.getByTestId("city-home").getByTestId("city-pick")).toBeVisible();
});
