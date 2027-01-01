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
  await expect(page.getByTestId("price-source").getByRole("link")).toHaveAttribute("href",
    "https://www.data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi");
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

test("dated PDF, saved crop, net proceeds and a nearby alert keep the selected market", async ({ page }) => {
  const report = { ...base, market: alur, opens: "paddy", crop: { ...paddy, ...price(2461), basis: "average" },
    titles: ["Paddy price at Alur market · 29 Dec 2026", "వరి ధర", "ಭತ್ತ ಬೆಲೆ"],
    earlier: [{ date: day(40), price: 2245 }], side: [],
    crops: [{ ...paddy, ...price(2461), source: "Agmarknet", basis: "average" }, { ...tomato, ...price(18, 1), source: "Agmarknet" }] };
  await open(page, () => report);
  await expect(page).toHaveTitle(/Paddy.*Alur/);
  await expect(page.getByTestId("price-big")).toContainText("Average of the most common prices");
  await page.getByRole("button", { name: "90 days" }).click();
  await expect(page.locator(".market-facts")).toContainText("4 of 90");
  await page.getByRole("button", { name: /Save · Paddy/ }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: /Saved · Paddy/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByText("Estimate net proceeds").click();
  await page.getByLabel("Transport (₹)").fill("500");
  await page.getByLabel("Loading (₹)").fill("100");
  await page.getByLabel("Commission (%)").fill("10");
  await expect(page.locator(".load-costs output")).toContainText("₹21,549");
  await expect(page.locator(".tell-card")).toHaveAttribute("href", /alerts\?market=Alur&crop=paddy#price-alerts/);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download PDF/ }).click();
  expect((await download).suggestedFilename()).toBe(`mana-ooru-alur-${day(0)}.pdf`);
  expect(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth)).toBeTruthy();
});

test("missing reports keep first-price opt-in and hide export", async ({ page }) => {
  await open(page, () => ({ ...base, crop: { ...tomato, price: null }, crops: [], line: [], updated: null }));
  await expect(page.getByTestId("price-none")).toBeVisible();
  await expect(page.getByTestId("sheet")).toHaveCount(0);
  await expect(page.locator(".tell-card")).toHaveAttribute("href", /market=Pattikonda&crop=tomato&first=1/);
});

const onion = { ...tomato, slug: "onion", name: ["Onion", "ఉల్లిపాయ", "ಈರುಳ್ಳಿ"] };
const potato = { ...tomato, slug: "potato", name: ["Potato", "బంగాళాదుంప", "ಆಲೂಗಡ್ಡೆ"] };
const cityBasket = {
  ...base, city: true, basket: { crops: ["tomato", "onion", "potato"], total: 60, last_week: null },
  crops: [{ ...tomato, ...price(14) }, { ...onion, ...price(20) }, { ...potato, ...price(26) }],
  markets: [...base.markets, { ...market("Retail", 4), rythu: true, now: price(9), sells: [tomato.name] }],
};
const nearbyBasket = { ...base, market: alur, crops: [{ ...tomato, ...price(16) }, { ...onion, ...price(16) }, { ...potato, ...price(26) }] };

test("basket quantities use only crops from the report date", async ({ page }) => {
  await open(page, () => cityBasket);
  await page.getByText(/Build my basket/).click();
  await page.getByLabel(/Onion/).fill("0");
  await page.getByLabel(/Potato/).fill("0.5");
  await expect(page.locator(".basket-edit strong")).toContainText("₹27");
  await expect(page.locator(".basket-edit")).not.toContainText("last week");
});

test("alert form keeps the chosen crop and market and waits for confirmation", async ({ page }) => {
  await page.addInitScript(() => {
    const reg = { pushManager: { getSubscription: async () => ({ endpoint: "https://example.org/sample" }) } };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
      getRegistration: async () => reg, register: async () => reg, ready: Promise.resolve(reg), addEventListener() {}, controller: null,
    } });
    Object.defineProperty(window, "PushManager", { value: class {} });
    Object.defineProperty(window, "Notification", { value: { permission: "granted" } });
  });
  await page.route("**/api/push/status", (r) => r.fulfill({ json: { subscribed: true, topics: ["notices"] } }));
  await page.route("**/api/push/price-alerts/list", (r) => r.fulfill({ json: [] }));
  const created: object[] = [];
  await page.route("**/api/push/price-alerts", (r) => {
    created.push(r.request().postDataJSON());
    return r.fulfill({ json: { id: 1 } });
  });
  await page.goto("/alerts?market=Alur&crop=paddy#price-alerts");
  await expect(page.locator("#pa-market")).toHaveValue("Alur");
  await expect(page.locator("#pa-crop")).toHaveValue("paddy");
  await page.locator("#pa-amt").fill("2500");
  expect(created).toHaveLength(0);
  await page.locator(".palert-form button").click();
  await expect.poll(() => created.length).toBe(1);
  expect(created[0]).toMatchObject({ market: "Alur", commodity: "paddy", amount: 2500, once_available: false });
});

test("a slow market change cannot show or share the previous quote under the next address", async ({ page }) => {
  await open(page, () => base);
  const picker = page.getByTestId("market-picker");
  await expect(page.getByTestId("price-big")).toContainText("₹14");
  let release!: () => void;
  const hold = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\/api\/market-prices\/page/, async (route) => {
    await hold;
    await route.fulfill({ json: { ...base, market: alur, crop: { ...tomato, ...price(17, 2) }, side: [] } });
  });
  try {
    await picker.getByRole("link", { name: /Alur/ }).click();
    await expect(page).toHaveURL(/market=Alur/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Market prices");
    await expect(page.getByTestId("price-big")).toHaveCount(0);
    await expect(page.getByTestId("load")).toHaveCount(0);
    await expect(page.locator(".price-share-row, .tell-card, .send-prices")).toHaveCount(0);
  } finally { release(); }
  await expect(page.getByTestId("price-big")).toContainText("₹17");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Market prices");
  await expect(page.locator(".quote-detail")).not.toContainText("today");
  await expect(page.locator(".tell-card")).toHaveAttribute("href", /market=Alur/);
});

test("a higher market rate can leave less after transport for the same load", async ({ page }) => {
  await open(page, () => ({ ...base, side: [...base.side, { ...market("Old", 20), ...price(23, 1) },
    { ...market("Retail", 2), ...price(28), rythu: true }] }));
  await page.getByText("Estimate net proceeds").click();
  await page.getByLabel("Transport (₹)").fill("500");
  const box = page.getByTestId("load-compare");
  await expect(box.locator("option")).toHaveCount(2);
  await box.getByRole("combobox").selectOption("Alur");
  const costs = box.getByLabel("Total costs there (₹)");
  await expect(box.locator(".net-result")).toHaveCount(0);
  await costs.fill("4000");
  await expect(box.locator(".net-result")).toContainText("₹13,000");
  await expect(box.locator(".net-result")).toContainText("₹500 less than Pattikonda");
  await costs.fill("3500");
  await expect(box.locator(".net-result")).toContainText("Same net amount");
  await costs.fill("0");
  await expect(box.locator(".net-result")).toContainText("₹3,500 more");
  await box.getByRole("combobox").selectOption("");
  await expect(box.getByRole("spinbutton")).toHaveValue("");
  await expect(box.locator(".net-result")).toHaveCount(0);
  await expect(box.locator(".match-rate")).toContainText("₹13.50/kg");
});

test("a farm pickup offer uses the crop unit, actual weight and entered costs", async ({ page }) => {
  await open(page, () => ({ ...base, crop: { ...paddy, ...price(2461) }, side: [], opens: "paddy" }));
  await page.getByText("Estimate net proceeds").click();
  await page.getByLabel("Transport (₹)").fill("500");
  await page.getByLabel("Loading (₹)").fill("100");
  await page.getByLabel("Commission (%)").fill("10");
  const box = page.getByTestId("load-compare");
  await expect(box.locator(".match-rate")).toContainText("₹2,154.90/qtl");
  await expect(box).toContainText("No other nearby market");
  const offer = box.getByRole("spinbutton");
  await offer.fill("2200");
  await expect(box.locator(".net-result")).toContainText("₹451 more");
  await offer.fill("-2");
  await expect(box.getByRole("alert")).toBeVisible();
  await expect(box.locator(".net-result")).toHaveCount(0);
  await offer.fill("2200");
  await page.getByRole("spinbutton", { name: "Kg in each" }).fill("25");
  await expect(box.locator(".net-result")).toContainText("₹525.50 more");
  await page.getByRole("spinbutton", { name: "Kg in each" }).fill("");
  await expect(box).toHaveCount(0);
});

test("same basket compares on demand, handles a tie and keeps quantities local", async ({ page }) => {
  const requests: string[] = [];
  await open(page, q => {
    if (!q.has("market")) return cityBasket;
    requests.push(q.toString());
    return nearbyBasket;
  });
  await page.getByText(/Build my basket/).click();
  const box = page.getByTestId("basket-compare"), totals = page.getByTestId("basket-totals");
  await expect(box.locator("option")).toHaveCount(3); // prompt, Alur and Kodumur, excluding self and retail
  expect(requests).toEqual([]);
  await box.getByRole("combobox").selectOption("Alur");
  await expect(totals).toContainText("₹2 less at Alur");
  const qty = page.getByRole("spinbutton", { name: /Tomato/ });
  await qty.fill("2");
  await expect(totals).toContainText("Same total at both markets");
  await qty.fill("2.5");
  await expect(totals).toContainText("₹81");
  await expect(totals).toContainText("₹82");
  await expect(totals).toContainText("₹1 less at Pattikonda");
  expect(requests).toEqual(["market=Alur"]);
  for (const name of [/Tomato/, /Onion/, /Potato/]) await page.getByRole("spinbutton", { name }).fill("0");
  await expect(totals).toHaveCount(0);
  await expect(page.getByText("Add a quantity to compare.")).toBeVisible();
});

test("one missing or older price prevents a basket ranking", async ({ page }) => {
  const incomplete = { ...nearbyBasket, crops: [{ ...tomato, ...price(16) }, { ...onion, ...price(16, 1) }] };
  await open(page, q => q.has("market") ? incomplete : cityBasket);
  await page.getByText(/Build my basket/).click();
  await page.getByTestId("basket-compare").getByRole("combobox").selectOption("Alur");
  const missing = page.locator(".basket-missing"), totals = page.getByTestId("basket-totals");
  await expect(missing).toContainText("Onion, Potato");
  await expect(totals).toHaveCount(0);
  await page.getByRole("spinbutton", { name: /Onion/ }).fill("0");
  await expect(missing).toContainText("Potato");
  await expect(missing).not.toContainText("Onion");
  await expect(totals).toHaveCount(0);
  await page.getByRole("spinbutton", { name: /Potato/ }).fill("0");
  await expect(totals).toContainText("₹2 less at Pattikonda");
  await page.getByRole("spinbutton", { name: /Onion/ }).fill("0.5");
  await expect(totals).toHaveCount(0);
});

test("changing basket markets hides the last result and rejects a fallback report", async ({ page }) => {
  await open(page, q => q.has("market") ? nearbyBasket : cityBasket);
  await page.getByText(/Build my basket/).click();
  const box = page.getByTestId("basket-compare"), totals = page.getByTestId("basket-totals");
  await box.getByRole("combobox").selectOption("Alur");
  await expect(totals).toBeVisible();
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/api\/market-prices\/page\?market=Kodumur/, async route => {
    await hold;
    await route.fulfill({ json: nearbyBasket }); // server fell back to Alur
  });
  try {
    await box.getByRole("combobox").selectOption("Kodumur");
    await expect(box).toContainText("Checking prices");
    await expect(totals).toHaveCount(0);
  } finally { release(); }
  await expect(box).toContainText("Report unavailable");
  await expect(totals).toHaveCount(0);
  await page.route(/\/api\/market-prices\/page\?market=Kodumur/, route => route.fulfill({ json: {
    ...nearbyBasket, market: market("Kodumur", 48), crops: [{ ...tomato, ...price(1000), unit: "quintal" }, ...nearbyBasket.crops.slice(1)],
  } }));
  await box.getByRole("button", { name: "Try again" }).click();
  await expect(box.locator(".basket-missing")).toContainText("Tomato");
  await expect(totals).toHaveCount(0);
});
