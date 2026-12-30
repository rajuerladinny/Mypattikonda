import { expect, test } from "@playwright/test";
import { askForEverything } from "./helpers";

// A market without a tomato price must not open on "No prices" when it has another crop.
const row = { price_date: "2026-12-30", min_rupees: 24.61, max_rupees: 24.61, modal_rupees: 24.61, note: null, source: "Agmarknet via data.gov.in" };

test("the price page opens on a crop that has a price, and says where it came from", async ({ page }) => {
  await askForEverything(page);
  await page.route("**/api/commodities*", (r) => r.fulfill({ json: [
    { slug: "tomato", name_en: "Tomato", name_te: "టమాటా", unit: "kg", latest: "2026-08-01", opens: false },
    { slug: "paddy", name_en: "Paddy", name_te: "వరి", unit: "quintal", latest: "2026-12-30", opens: true }] }));
  await page.route(/\/api\/market-prices\?/, (r) => {
    const crop = new URL(r.request().url()).searchParams.get("commodity");
    const has = crop === "paddy" ? row : null;
    return r.fulfill({ json: { market: "Pattikonda", commodity: crop, unit: crop === "paddy" ? "quintal" : "kg", latest: has, previous: null, history: has ? [has] : [] } });
  });
  await page.goto("/market-prices");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Paddy price");
  await expect(page.locator(".price-hero")).toContainText("2,461");
  await expect(page.getByText("government's Agmarknet price reports").first()).toBeVisible();
  await expect(page.getByText("entered by our editors")).toHaveCount(0);
  // tomato keeps an address of its own here, so its tab still opens tomato
  await page.getByRole("link", { name: "Tomato", exact: true }).click();
  await expect(page).toHaveURL(/\/market-prices\/tomato$/);
  await expect(page.getByText("No prices have been entered yet.")).toBeVisible();
});
