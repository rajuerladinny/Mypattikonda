import { expect, test } from "@playwright/test";
import { freshStart } from "./helpers";

test("a small town shows the places around its centre at once", async ({ page }) => {
  await freshStart(page);
  await page.goto("/?lang=en");
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(async () => { // it loads as the reader comes near
    await page.mouse.wheel(0, 500);
    await expect(page.getByTestId("near-card")).toBeVisible({ timeout: 500 });
  }).toPass();
  // First what people look for most, each by a name that says what it is; then every list.
  const card = page.getByTestId("near-card");
  await expect(card).toContainText("Close to the town centre");
  await expect(card.getByRole("link", { name: /^Hospital\s*Vinayaka Hospital/ })).toHaveAttribute("href", "/doctors");
  await expect(card.getByRole("link", { name: /Bus station/ })).toHaveAttribute("href", "/buses");
  await expect(card).not.toContainText("Eye Hospital");
  expect((await card.locator("li svg").first().boundingBox())!.width).toBeGreaterThan(20); // the icon brings its own size
  await card.getByRole("button", { name: /^See all kinds/ }).click();
  const home = page.getByTestId("city-home");
  await expect(home.getByTestId("city-where")).toContainText("Pattikonda");
  await expect(home).toContainText("Apollo Pharmacy");
  await home.getByRole("button", { name: "Hospitals" }).click();
  await home.getByRole("button", { name: /^See all/ }).click();
  await expect(home).toContainText("Vinayaka Hospital");
  // No grocery shop is on the map yet: it says so and asks for one, instead of showing nothing.
  await home.getByRole("button", { name: "Groceries" }).click();
  await expect(home.getByTestId("city-empty")).toContainText("Nothing of this kind on the map");
  await expect(home.getByRole("link", { name: "Know one? Add it" })).toHaveAttribute("href", /\/add-place$/);
});

test("search in a small town covers its whole list", async ({ page }) => {
  await freshStart(page);
  await page.goto("/search?q=" + encodeURIComponent("అపోలో") + "&lang=en");
  await expect(page.getByTestId("city-search")).toContainText("Across the town");
  await expect(page.getByTestId("city-search")).toContainText("Apollo Pharmacy");
});

test("a big city asks for the area first", async ({ page }) => {
  await freshStart(page);
  await page.goto("/hyderabad?lang=en");
  const home = page.getByTestId("city-home");
  await home.getByRole("button", { name: "Ameerpet" }).click();
  await expect(home.getByRole("button", { name: "2 km", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(home.locator("[data-place]").first()).toBeVisible();
});
