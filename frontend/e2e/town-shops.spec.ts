import { expect, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* Each town's Shops page lists the shops on its open map, under the ones owners and editors added. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

test("a town's shops from the map, by kind, with distance and a map link", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/kurnool/shops?list=all&lang=en");
  const list = page.getByTestId("town-places");
  await expect(list.locator("[data-place]")).toHaveCount(12);
  await expect(list.getByTestId("city-where")).toContainText("Kurnool");
  await expect(list.getByTestId("city-note")).toContainText("OpenStreetMap");
  await expect(page.getByText("No shops match yet")).toHaveCount(0);
  // Schools, clinics and banks are not shops.
  await list.getByRole("button", { name: /^See/ }).click();
  await expect.poll(() => list.locator("[data-place]").count()).toBeGreaterThan(100);
  const kinds = new Set(await list.locator("[data-place] .shop-info > small").allInnerTexts());
  expect([...kinds].filter((k) => /school|education|hospital|clinic|pharmacy|bank|temple/i.test(k))).toEqual([]);

  await page.getByTestId("town-kinds").getByRole("button", { name: "Groceries" }).click();
  await expect(page).toHaveURL(/category=kirana/);
  await expect(list.locator("[data-place]").first()).toBeVisible();
  await expect(list.locator("[data-place]").first().getByRole("link", { name: /^Map for/ })).toHaveAttribute("href", /google\.com\/maps\/search\/\?api=1&query=15\.\d+%2C78\.\d+/);
  await expect(list.getByRole("link", { name: "Shop missing? Add it" })).toHaveAttribute("href", /\/add-place$/);
  // The menu links to it again.
  await expect(page.locator("header nav a[href$='/shops']").first()).toBeAttached();
  w.check();
});

test("the area can be changed, a search looks through the map, and checked-only leaves it out", async ({ page }) => {
  await page.goto("/kurnool/shops?lang=en&q=oyo");
  const list = page.getByTestId("town-places");
  await expect(list.locator("[data-place]").first()).toContainText(/oyo/i);
  await list.getByTestId("city-change").click();
  await list.getByRole("button", { name: "Kallur" }).click();
  await expect(list.getByTestId("city-where")).toContainText("Kallur");
  await page.goto("/kurnool/shops?lang=en&verified=1");
  await expect(page.locator("h1")).toBeVisible();
  await expect(list).toHaveCount(0);
});

test("shops added here come first, and Bengaluru keeps its own lists", async ({ page }) => {
  await page.goto("/shops?list=all&lang=en");
  await expect(page.getByTestId("town-places").locator("[data-place]")).toHaveCount(2);
  const own = page.locator("main .cards-grid li").first();
  if (await own.count()) {
    expect((await own.boundingBox())!.y).toBeLessThan((await page.getByTestId("town-places").boundingBox())!.y);
  }
  await page.goto("/bengaluru/shops?list=all&area=kodigehalli-kr-puram&lang=en");
  await expect(page.locator(".near-retail:not([data-source=city])")).toBeVisible();
  await expect(page.getByTestId("town-places")).toHaveCount(0);
});
