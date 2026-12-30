import { expect, test, type Page } from "@playwright/test";
import { askForEverything } from "./helpers";

/* The market price page: opens on a crop that has a price, compares markets, adds up a load, and never fills a gap. */
const now = new Date(), day = (ago: number) => new Date(+now - ago * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const tomato = { slug: "tomato", name: ["Tomato", "టమాటా", "ಟೊಮೆಟೊ"], icon: "🍅", unit: "kg" };
const paddy = { slug: "paddy", name: ["Paddy", "వరి", "ಭತ್ತ"], icon: "🌾", unit: "quintal" };
const price = (p: number, ago = 0) => ({ price: p, low: p - 2, high: p + 3, date: day(ago), before: { price: 10, date: day(ago + 1), pct: Math.round((p - 10) * 10) } });
const market = (name: string, km: number | null, own = false) => ({ market: name, name: [name, name, name], km, own, rythu: false });
const own = market("Pattikonda", null, true), alur = market("Alur", 34);
const base = {
  market: own, town_market: own, city: false, opens: "tomato", days: 30, crop: { ...tomato, ...price(14) },
  line: [{ date: day(2), price: 9 }, { date: day(1), price: 10 }, { date: day(0), price: 14 }], highest: { date: day(0), price: 14 }, lowest: { date: day(2), price: 9 },
  crops: [{ ...tomato, ...price(14), change: null, last_week: null }, { ...paddy, ...price(2461), change: -5, last_week: 2590 }],
  side: [{ ...alur, ...price(17) }, { ...own, ...price(14) }],
  markets: [{ ...own, now: price(14), sells: [tomato.name] }, { ...alur, now: price(17), sells: [tomato.name] },
    { ...market("Kodumur", 48), now: null, sells: [paddy.name] }],
  basket: null, updated: now.toISOString(), from_government: true,
};

async function open(page: Page, answer: (q: URLSearchParams) => object, path = "/market-prices") {
  await askForEverything(page);
  await page.route(/\/api\/market-prices\/page/, (r) => r.fulfill({ json: answer(new URL(r.request().url()).searchParams) }));
  await page.goto(path);
}

test("one crop's price, the markets around and what a load fetches", async ({ page }) => {
  await open(page, (q) => q.get("market") === "Alur" ? { ...base, market: alur, crop: { ...tomato, ...price(17) } } : base);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Today's market prices");
  await expect(page.getByTestId("price-big")).toContainText("₹14");
  await expect(page.getByTestId("price-big")).toContainText("up 40%");
  await expect(page.getByTestId("side").locator("li").first()).toContainText("Alur");
  await expect(page.getByTestId("side").locator("li").first()).toContainText("34 km by road");
  const load = page.getByTestId("load");
  await expect(load.getByRole("status")).toContainText("₹14,000"); // 40 crates of 25 kg
  await load.getByRole("button", { name: "More: Crates" }).click();
  await expect(load.getByRole("status")).toContainText("₹15,750");
  await load.getByRole("spinbutton", { name: "Kg in each" }).fill("20");
  await expect(load.getByRole("status")).toContainText("₹12,600");
  // a market without this crop says what it does sell
  const picker = page.getByTestId("market-picker");
  await expect(picker.getByRole("link", { name: /Kodumur/ })).toContainText("48 km · Paddy only");
  await picker.getByRole("link", { name: /Alur/ }).click();
  await expect(page).toHaveURL(/market=Alur/);
  await expect(page.getByTestId("price-big")).toContainText("₹17");
  await expect(page.getByTestId("price-source")).toContainText("Agmarknet");
});

test("a market without tomato opens on a crop it has, and tomato says there is no price", async ({ page }) => {
  const grain = { ...base, opens: "paddy", crop: { ...paddy, ...price(2461), low: 2461, high: 2461, before: null }, line: [{ date: day(0), price: 2461 }], highest: null, lowest: null, side: [] };
  await open(page, (q) => q.get("crop") === "tomato" ? { ...grain, crop: { ...tomato, price: null }, line: [] } : grain);
  const big = page.getByTestId("price-big");
  await expect(big).toContainText("₹2,461 per quintal");
  await expect(big).toContainText("The chart begins with the next market day's price");
  await expect(big).not.toContainText("Lots sold from"); // lowest and highest are the same
  await expect(page.getByTestId("load").getByRole("status")).toContainText("₹24,610"); // 20 bags of 50 kg
  await page.getByRole("navigation", { name: "Crops" }).getByRole("link", { name: "Tomato" }).click();
  await expect(page).toHaveURL(/\/market-prices\/tomato$/);
  await expect(page.getByTestId("price-none")).toContainText("Tomato: no price in the last 30 days");
});

test("a town without prices says whose they are, and a city adds up a basket", async ({ page }) => {
  await open(page, () => ({ ...base, market: alur, town_market: own, city: true, basket: { crops: ["tomato", "paddy"], total: 142, last_week: 149 } }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vegetable prices today");
  await expect(page.getByTestId("basket")).toContainText("₹142");
  await expect(page.getByTestId("basket")).toContainText("down 5%");
  await expect(page.getByRole("note").filter({ hasText: "not sending prices" })).toContainText("from Alur, 34 km by road");
  await expect(page.getByRole("heading", { name: "Cheaper than last week" })).toBeVisible();
  await expect(page.getByTestId("load")).toHaveCount(0);
});
