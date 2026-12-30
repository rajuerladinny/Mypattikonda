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
    await expect(page.getByTestId("near-card")).toBeVisible({ timeout: 500 });
  }).toPass();
  const where = page.getByTestId("near-card").getByTestId("city-where");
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

const saved = () => [localStorage.getItem("mana-ooru-apartment:hyderabad"), localStorage.getItem("mana-ooru-here:hyderabad")];

test("a phone that already allows location is not asked to tap in each town", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(KUKATPALLY);
  await page.goto("/hyderabad?lang=en");
  const where = page.getByTestId("city-home").getByTestId("city-where");
  await expect(where).toContainText("your location (");
  // An area someone picks stays, also on the next visit.
  await where.getByTestId("city-change").click();
  await page.getByTestId("city-area-search").fill("Ameerpet");
  await page.getByTestId("city-area-hits").getByRole("button", { name: /^Ameerpet/ }).first().click();
  await expect(where).toContainText("Distances from Ameerpet");
  await page.reload();
  await page.waitForTimeout(800); // time enough for a look-up
  await expect(where).toContainText("Distances from Ameerpet");
});

test("Bengaluru's home page also starts from a phone that already allows it", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.9784, longitude: 77.6408 });
  await page.goto("/bengaluru?lang=en");
  await expect(page.getByTestId("near-you").getByText(/^Near /)).toBeVisible();
});

test("a phone in another town leaves the lists as they were, and hears so after a tap", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 13.0049, longitude: 77.7306 }); // Kodigehalli
  await page.goto("/hyderabad?lang=en");
  const pick = page.getByTestId("city-home").getByTestId("city-pick");
  await expect(pick).toBeVisible();
  await page.waitForTimeout(800);
  expect(await page.evaluate(saved)).toEqual([null, null]);
  await expect(pick.getByRole("status")).toHaveCount(0);
  await pick.getByTestId("city-locate").click();
  await expect(pick.getByRole("status")).toContainText("km from Hyderabad");
});

test("a location the phone was told to forget is not looked up again, and an area page keeps its own area", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(MADHAPUR);
  await page.goto("/hyderabad/near/kukatpally?lang=en");
  await expect(page.getByTestId("near-title")).toHaveText("Near Kukatpally");
  await page.waitForTimeout(500);
  expect(await page.evaluate(saved)).toEqual([null, null]);
  await page.goto("/hyderabad?lang=en");
  await expect(page.getByTestId("city-home").getByTestId("city-where")).toContainText("your location (");
  await page.goto("/hyderabad/delete-my-data?lang=en");
  await page.getByRole("button", { name: "Forget my location" }).click();
  await page.goto("/hyderabad?lang=en");
  await expect(page.getByTestId("city-home").getByTestId("city-pick")).toBeVisible();
  await page.waitForTimeout(800);
  expect(await page.evaluate(saved)).toEqual([null, null]);
});

test("the banner names where the phone is in every town, and a tap goes to the list", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  for (const [town, at, list] of [["hyderabad", KUKATPALLY, "city-home"], ["adoni", { latitude: 15.63, longitude: 77.28 }, "near-card"]] as const) {
    await context.setGeolocation(at);
    await page.goto(`/${town}?lang=en`);
    const near = page.getByTestId("near-you");
    await expect(near).toContainText(/Near \S/);
    await expect(near).toBeInViewport();
    await near.click();
    await expect(page.getByTestId(list).getByTestId("city-where")).toBeInViewport();
    await expect(page.getByTestId(list).getByTestId("city-where")).toContainText("your location");
  }
});

test("a tap before the lower half of the page has come still goes to the list", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 15.63, longitude: 77.28 });
  let send = () => {};
  const held = new Promise<void>((r) => { send = r; });
  await page.route(/assets\/TownMore-.*\.js/, async (r) => { await held; await r.continue(); });
  await page.goto("/adoni?lang=en");
  await page.getByRole("button", { name: /Near \S/ }).click();
  await expect(page.locator("#around-you")).toHaveCount(0);
  send();
  await expect(page.getByTestId("near-card").getByTestId("city-where")).toBeInViewport();
});

test("without a location the banner offers to look, and points to the areas when it can't", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition: (_: unknown, no: (e: object) => void) => no({ code: 1 }) } }));
  await page.goto("/vijayawada?lang=en");
  const near = page.getByTestId("near-you");
  await near.getByRole("button", { name: "Find places near you" }).click();
  await expect(near.getByRole("status")).toContainText("Couldn't get your location");
  await near.getByRole("link", { name: "Choose your area" }).click();
  await expect(page.getByTestId("city-home").getByTestId("city-pick")).toBeInViewport();
});
