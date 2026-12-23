import { test, expect } from "@playwright/test";
import { askForEverything } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

test("Mana AI opens from Home and compares dated reports, never invents a missing price", async ({page}) => {
  await page.goto("/?lang=en");
  await page.getByTestId("my-ooru").getByRole("link",{name:/Mana AI/}).click();
  const panel = page.locator(".mana");
  await expect(panel).toBeVisible();
  const row = { price_date:"2026-01-19", min_rupees:16, max_rupees:22, source:"Sample market" };
  await page.route("**/api/market-prices?*", route => {
    const params = new URL(route.request().url()).searchParams;
    const crop = params.get("commodity");
    return route.fulfill({json:{ market:params.get("market"), commodity:crop,
      unit:crop === "groundnut" ? "quintal" : "kg", latest:row,
      previous:crop === "groundnut" ? null : {...row, price_date:"2026-01-15", min_rupees:14} }});
  });
  await panel.getByRole("button",{name:"Tomato price"}).click();
  await expect(panel.locator(".mana-price")).toContainText("₹16 – ₹22 / kg");
  await panel.getByRole("button",{name:"Compare"}).click();
  await expect(panel.locator(".mana-price")).toHaveCount(2);
  await expect(panel.locator(".mana-price").last()).toContainText("₹14");
  const input = panel.locator("input[type=search]");
  await input.fill("Compare groundnut prices");
  await input.press("Enter");
  await expect(panel.locator(".mana-price")).toContainText("₹1,600 – ₹2,200 / quintal");
  await expect(panel.getByText("No earlier report available.")).toBeVisible();
  await panel.getByRole("button",{name:"Clear"}).click();
  await expect(input).toHaveValue("");
  await expect(panel.locator(".mana-answer")).toHaveCount(0);
  await input.fill("Tell me a joke");
  await input.press("Enter");
  await expect(panel.locator(".mana-answer")).toContainText("Try one topic");
});

test("Telugu query sends a category only and filters sample listings and unknown hours", async ({page}) => {
  const item = { slug:"test-shop", category:{slug:"pharmacies",group:"shops"}, name_en:"Sample Pharmacy",
    name_te:"నమూనా ఫార్మసీ", verified:true, is_fictional:false, open_status:null };
  let sent = "";
  await page.route("**/api/places?*",route => {
    sent = new URL(route.request().url()).searchParams.get("q") ?? "";
    return route.fulfill({json:{items:[item,{...item,slug:"other",verified:false},{...item,slug:"fake",is_fictional:true}]}});
  });
  await page.goto("/search?mode=mana&lang=te");
  const panel = page.locator(".mana");
  const input = panel.locator("input[type=search]");
  await input.fill("మందుల దుకాణాలు దగ్గరలో");
  await input.press("Enter");
  await expect(panel.locator('a[href="/shops/test-shop"]')).toContainText("వేళలు తెలియవు");
  expect(sent).toBe("pharmacy");
  await expect(panel.locator('a[href^="/shops/"]')).toHaveCount(1);
  await panel.getByRole("button",{name:"ఇప్పుడు తెరిచి ఉన్నవి"}).click();
  await expect(panel.locator(".mana-answer")).toContainText("సరిపోలే సమాచారం");
  await expect(panel.locator('a[href="/shops/test-shop"]')).toHaveCount(0);
});

test("Kannada city pilot clarifies area, discards expired TTD records and handles outages", async ({page}) => {
  await page.route("**/api/tirumala",route => route.fulfill({json:{releases:[
    {title_en:"Expired notice",opens_at:"2020-01-01T00:00:00Z",source:"Sample"}
  ]}}));
  await askForEverything(page);
  await page.route("**/api/location",async route => {
    const response = await route.fetch();
    await route.fulfill({json:{...await response.json(),status:"published"}});
  });
  await page.goto("/bengaluru/search?mode=mana&lang=kn");
  const panel = page.locator(".mana");
  await panel.getByRole("button",{name:"ಔಷಧ ಅಂಗಡಿಗಳು"}).click();
  await expect(panel.locator(".mana-answer")).toContainText("ಪ್ರದೇಶ ಆಯ್ಕೆಮಾಡಿ");
  await panel.getByRole("button",{name:"ತಿರುಮಲ ಬುಕಿಂಗ್"}).click();
  await expect(panel.locator(".mana-answer")).toContainText("ಹೊಂದುವ ದಾಖಲೆ");
  await expect(panel.getByText("Expired notice")).toHaveCount(0);
  await expect(panel.locator('a[href^="https://ttdevasthanams.ap.gov.in/"]')).toHaveCount(1);
  await page.route("**/api/market-prices?*",route => route.fulfill({status:503,body:"Unavailable"}));
  await panel.getByRole("button",{name:"ಟೊಮೇಟೊ ಬೆಲೆ"}).click();
  await expect(panel.locator(".mana-answer")).toContainText("ಮಾಹಿತಿ ಸಿಗಲಿಲ್ಲ");
});

test("Mana AI phone previews use a synthetic record and the official guidance fallback", async ({page}) => {
  await page.route("**/api/market-prices?*",route => route.fulfill({json:{
    market:new URL(route.request().url()).searchParams.get("market"), commodity:"tomato", unit:"kg",
    latest:{ price_date:"2026-01-19", min_rupees:16,max_rupees:22,source:"Sample market" }
  }}));
  await page.route("**/api/tirumala",route => route.fulfill({json:{releases:[]}}));
  await page.goto("/search?mode=mana&lang=en");
  const panel = page.locator(".mana");
  await panel.getByRole("button",{name:"Tomato price"}).click();
  await expect(panel.locator(".mana-price")).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  await panel.screenshot({path:"search-previews/Mana-market.png",scale:"css",animations:"disabled"});
  await page.emulateMedia({colorScheme:"dark"});
  await page.goto("/search?mode=mana&lang=te");
  await panel.getByRole("button",{name:"తిరుమల బుకింగ్"}).click();
  await expect(panel.locator(".mana-answer")).toContainText("సరిపోలే సమాచారం");
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  await panel.screenshot({path:"search-previews/Mana-Telugu.png",scale:"css",animations:"disabled"});
});

test("draft towns do not request answer records", async ({page}) => {
  await askForEverything(page);
  await page.route("**/api/location",async route => {
    const response = await route.fetch();
    await route.fulfill({json:{...await response.json(),status:"draft"}});
  });
  let requests = 0;
  await page.route("**/api/tirumala",route => { requests++; return route.fulfill({json:{releases:[]}}); });
  await page.goto("/search?mode=mana&lang=en");
  await page.locator(".mana").getByRole("button",{name:"TTD bookings"}).click();
  await expect(page.locator(".mana-answer")).toContainText("unavailable for this town");
  expect(requests).toBe(0);
});
