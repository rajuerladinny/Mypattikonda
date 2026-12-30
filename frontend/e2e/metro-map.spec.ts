import { expect, test, type Page } from "@playwright/test";

/* Gurugram's metro page: the stations on the city of lights, and what is near each one. */
test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem("mana-tour-seen", "1"); localStorage.setItem("mana-posting-rules", "1"); });
});
const total = async (page: Page) => Number((await page.locator("#metro-count").innerText()).replace(/,/g, "").match(/^\d+/)?.[0] ?? -1);

test("a tapped station names its lines, counts what is near and lists the nearest", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/gurugram/metro");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What's around each Gurugram metro station");
  await expect(page.getByText("Choose a station on the map or on the line above.")).toBeVisible();
  const stops = page.getByRole("group", { name: "Stations of the Yellow Line" });
  await expect(stops.getByRole("button")).toHaveCount(5);
  await stops.getByRole("button", { name: /^Sikanderpur/ }).click();
  await expect(page).toHaveURL(/station=sikanderpur/);
  await expect(page.getByRole("heading", { name: /^Sikanderpur/ })).toBeVisible();
  await expect(page.getByText("Change here between the Yellow Line and the Rapid Metro.")).toBeVisible();
  await expect.poll(() => total(page)).toBeGreaterThan(50);
  const near = await total(page);
  await page.getByRole("button", { name: "1 km", exact: true }).click();
  await expect.poll(() => total(page)).toBeGreaterThan(near);
  await expect(page.locator("#metro-near + ol a").first()).toBeVisible();
  await page.getByRole("button", { name: /^Banks, ATMs \d/ }).click();
  await expect(page.getByRole("heading", { name: "Nearest: banks, atms" })).toBeVisible();
  // The other line, and back to the whole map.
  await page.getByRole("button", { name: "Rapid Metro", exact: true }).click();
  await expect(page.getByRole("group", { name: "Stations of the Rapid Metro" }).getByRole("button")).toHaveCount(11);
  await page.getByRole("button", { name: "All stations" }).click();
  await expect(page).not.toHaveURL(/station=/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test("a station can be tapped on the map, and its address opens it again", async ({ page }) => {
  await page.goto("/gurugram/metro?station=cyber-city");
  await expect(page.getByRole("heading", { name: "Cyber City" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rapid Metro", exact: true })).toHaveAttribute("aria-pressed", "true");
  // Belvedere Towers is about 710 m south and 110 m west of Cyber City; the map shows 2,600 m across its shorter side.
  const box = (await page.getByTestId("metro-canvas").boundingBox())!, scale = Math.min(box.width, box.height) / 2600;
  await page.waitForTimeout(900);
  await page.getByTestId("metro-canvas").click({ position: { x: box.width / 2 - 110 * scale, y: box.height / 2 + 706 * scale } });
  await expect(page.getByRole("heading", { name: "Belvedere Towers" })).toBeVisible();
});

test("the phone's location picks the nearest station and is not sent anywhere", async ({ page, context }) => {
  const asked: string[] = [];
  page.on("request", (r) => asked.push(r.url() + (r.postData() ?? "")));
  await context.setGeolocation({ latitude: 28.4731234, longitude: 77.0952345 });
  await page.goto("/gurugram/metro");
  await context.grantPermissions(["geolocation"]);
  await page.getByRole("button", { name: "Find my nearest station" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Phase 1 is your nearest station" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Phase 1" })).toBeVisible();
  // A phone that already shares its location needs no tap, but never replaces a station from the address.
  await page.goto("/gurugram/metro");
  await expect(page.getByRole("heading", { name: "Phase 1" })).toBeVisible();
  await page.goto("/gurugram/metro?station=mg-road");
  await page.waitForTimeout(700);
  await expect(page.getByRole("heading", { name: /^MG Road/ })).toBeVisible();
  expect(asked.filter((u) => /28\.473|77\.095/.test(u))).toEqual([]);
  // Someone in another city is told so.
  await context.setGeolocation({ latitude: 15.4, longitude: 77.5 });
  await page.goto("/gurugram/metro");
  await page.getByRole("button", { name: "Find my nearest station" }).click();
  await expect(page.getByText("You seem to be outside Gurugram.")).toBeVisible();
});

test("the home page leads to it, and Bengaluru keeps its own metro page", async ({ page }) => {
  await page.goto("/gurugram");
  await page.getByRole("link", { name: /What's around each metro station/ }).click();
  await expect(page).toHaveURL(/\/gurugram\/metro$/);
  await expect(page.getByTestId("metro-map")).toBeVisible();
  await page.goto("/bengaluru/metro?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Namma Metro");
  await expect(page.getByTestId("metro-map")).toHaveCount(0);
});
