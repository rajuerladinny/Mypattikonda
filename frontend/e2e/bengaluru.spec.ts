import { expect, test } from "@playwright/test";
import { watchErrors } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mana-ooru-tour-done", "1"));
});

test("Bengaluru area, local guide and official sources", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/bengaluru/?lang=en");
  const guide = page.locator('section[aria-labelledby="blr-guide"]');
  await expect(guide).toBeVisible();
  await guide.locator("select").selectOption("sarjapur-road");
  for (const [q, href] of [["airport bus", "/buses"], ["ನೀರು", "/notices?kind=water"],
    ["ఉద్యోగం", "/jobs"], ["बिजली", "/notices?kind=power"], ["PG", "/rentals?kind=pg"]]) {
    await guide.locator("input").fill(q);
    await expect(guide.locator(`a[href="/bengaluru${href}"]`).first()).toBeVisible();
  }
  await guide.locator("input").fill("water");
  await guide.getByRole("link", { name: /Water supply/ }).click();
  await expect(page.locator("#area-pick")).toHaveValue("sarjapur-road");
  await expect(page.getByRole("link", { name: /BWSSB/ }).first()).toBeVisible();
  await expect(page.locator('a[href*="bescom.karnataka"]')).toHaveCount(0);
  errors.check();
});

test("Android shortcuts use the selected city without rewriting ordinary shared links", async ({page}) => {
  await page.goto("/bengaluru/");
  await expect(page.locator("#blr-question")).toBeVisible();
  await page.goto("/buses?source=android-shortcut");
  await expect(page).toHaveURL(/\/bengaluru\/buses\?source=android-shortcut/);
  await expect(page.getByRole("link", {name: /Namma BMTC/})).toBeVisible();
  await expect(page.locator("main")).not.toContainText("APSRTC");
  await page.goto("/buses");
  await expect(page).toHaveURL(/\/buses$/);
  await expect(page.locator("main")).toContainText("APSRTC");
});

test("trip directions swap without changing the saved area", async ({page}) => {
  await page.goto("/bengaluru/?lang=en");
  await page.locator("#area-pick").first().selectOption("whitefield");
  await page.goto("/bengaluru/buses");
  const route = page.locator('a[href*="google.com/maps/dir/"]');
  await expect(route).toHaveAttribute("href", /origin=Whitefield.*destination=Kempegowda.*travelmode=transit/);
  await page.getByRole("button", {name: /Swap/}).click();
  await expect(route).toHaveAttribute("href", /origin=Kempegowda.*destination=Whitefield/);
  await page.locator("#trip-end").selectOption("airport");
  await expect(route).toHaveCount(0);
  await page.goto("/bengaluru/");
  await expect(page.locator("#area-pick").first()).toHaveValue("whitefield");
});

test("notice answers respect area, day, source and expiry", async ({page}) => {
  const now = Date.now();
  const iso = (days: number) => new Date(now + days * 86400000).toISOString();
  const row = { id: 11, title_en: "Test maintenance", source: "Test editor", kind: "water",
    town: {slug:"whitefield", name_en:"Whitefield"}, starts_at: iso(1), ends_at: iso(2) };
  await page.route("**/api/notices*", r => r.fulfill({json:{
    current:[{...row, id:12, title_en:"Expired", starts_at:iso(-2), ends_at:iso(-1)}], upcoming:[row],
  }}));
  await page.goto("/bengaluru/?lang=en");
  await page.locator("#area-pick").first().selectOption("bellandur");
  const input = page.locator("#blr-question");
  const answer = page.getByTestId("notice-answer");
  await input.fill("water tomorrow");
  await expect(answer).toContainText("No matching");
  await input.fill("water Whitefield tomorrow");
  await expect(answer).toContainText("Test maintenance");
  await expect(answer).toContainText("Test editor");
  await input.fill("water Whitefield today");
  await expect(answer).toContainText("No matching");
  await input.fill("water Whitefield");
  await expect(answer).not.toContainText("Expired");
  await expect(page.locator("#area-pick").first()).toHaveValue("bellandur");
});

test("shop quotes are editable and invalid URL inputs stay blank", async ({page}) => {
  await page.goto("/bengaluru/advertise?lang=en");
  await page.locator("main select").first().selectOption({index: 2});
  await page.getByRole("link", {name:/Request a quote.*Plus/}).click();
  await expect(page.locator("#msg")).toHaveValue(/Plus plan for 3 months/);
  await page.locator("#msg").fill("My shop in Whitefield");
  await expect(page.locator("#msg")).toHaveValue("My shop in Whitefield");
  await page.goto("/bengaluru/contact?plan=premium&months=99");
  await expect(page.locator("#msg")).toHaveValue("");
});

test("Bengaluru feeds are opt-in and distinguish schedules from predictions", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/city-transit/**", route => {
    calls++;
    const now = Math.floor(Date.now() / 1000);
    return route.fulfill({json: {available: true, checked: now, updated: now, stop: "Test origin",
      predictions: [{route:"KIA-9", at:"08:00", wait:5, towards:"Test destination"}],
      scheduled: [{route:"KIA-8", at:"08:10", wait:15, towards:"Test airport"}],
      alerts:[{type:"works",place:"Test junction",end:now+90,url:"https://x.com/blrcitytraffic/status/123"}]}});
  });
  await page.goto("/bengaluru/buses?lang=en");
  await page.locator("#trip-start").selectOption("majestic-station");
  expect(calls).toBe(0);
  await page.getByRole("button", {name:/Bus arrivals at origin/}).click();
  await expect(page.getByText("Test destination", {exact:true})).toBeVisible();
  await expect(page.getByText("Test airport", {exact:true})).toBeHidden();
  await page.getByText("See weekday schedule").click();
  await expect(page.getByText("Test airport", {exact:true})).toBeVisible();
  await page.goto("/bengaluru/notices?kind=road");
  await page.getByRole("button", {name:/Bengaluru traffic alerts/}).click();
  await expect(page.getByText("Test junction")).toBeVisible();
  await expect(page.getByText("Road works")).toBeVisible();
  await page.goto("/bengaluru/notices?kind=water");
  await expect(page.getByRole("heading",{name:"Area notices"})).toBeVisible();
  await expect(page.getByRole("button",{name:/Bengaluru traffic alerts/})).toHaveCount(0);
});

test("Metro fares for one-way, group, return, reverse and invalid trips", async ({page}) => {
  await page.route("**/api/city-transit/metro", r => r.fulfill({json:{available:false}}));
  await page.goto("/bengaluru/?lang=en");
  await page.locator("#blr-question").fill("metro fare");
  await page.getByRole("link", {name:/Metro fares/}).first().click();
  const result = page.getByTestId("metro-result");
  await expect(result).toContainText("₹80");
  await expect(page.locator("#metro-from option")).toHaveCount(89);
  await page.locator("#metro-riders").selectOption("3");
  await expect(result).toContainText("₹240");
  await page.locator("#metro-return").check();
  await expect(page.locator("#metro-return")).toBeChecked();
  await expect(page).toHaveURL(/riders=3&return=1/);
  await expect(result).toContainText("₹480");
  await page.getByRole("button", {name:/Swap/}).click();
  await expect(page.locator("#metro-from")).toHaveValue("whitefield");
  await page.reload();
  await expect(result).toContainText("₹480");
  await expect(page.getByText(/Updates unavailable/)).toBeVisible();
  await page.locator("#metro-to").selectOption("whitefield");
  await expect(result).toContainText("different stations");
  await page.goto("/bengaluru/buses?mode=metro&origin=bad&riders=8");
  await expect(result).not.toContainText("₹");
  await expect(page.locator("#metro-riders")).toHaveValue("1");
  await page.goto("/buses?mode=metro");
  await expect(page.locator("main")).toContainText("APSRTC");
  await expect(result).toHaveCount(0);
});

test("Kannada metro alerts and nearby pair", async ({page}) => {
  const now = Math.floor(Date.now()/1000);
  await page.route("**/api/city-transit/metro", r => r.fulfill({json:{available:true,updated:now,alerts:[
    {kn:"ವಿಶೇಷ ಸೇವೆ",en:"Test notice",end:now+600,url:"https://x.com/OfficialBMRCL/status/123"},
    {kn:"ಹಳೆಯ ಸುದ್ದಿ",end:now-5,url:"https://x.com/OfficialBMRCL/status/456"}]}}));
  await page.goto("/bengaluru/buses?mode=metro&lang=kn&origin=whitefield&destination=hopefarm_channasandra");
  await expect(page.getByTestId("metro-result")).toContainText("₹10");
  await expect(page.getByText("ವಿಶೇಷ ಸೇವೆ", {exact:false})).toBeVisible();
  await expect(page.getByText("ಹಳೆಯ ಸುದ್ದಿ", {exact:false})).toHaveCount(0);
});

test("Metro directions, intermediate stops and transfers in both directions", async ({page}) => {
  await page.route("**/api/city-transit/metro", r => r.fulfill({json:{available:false}}));
  await page.goto("/bengaluru/buses?mode=metro&lang=en&origin=whitefield&destination=kalena_agrahara");
  const guide = page.locator("#metro-directions");
  const legs = guide.getByTestId("metro-leg");
  await expect(guide).toContainText("35 stops · 3 changes");
  await expect(legs).toContainText(["Towards Challaghatta","Change at Majestic","Change at Rashtreeya Vidyalaya Road","Change at Jayadeva Hospital"]);
  await legs.first().locator("summary").click();
  await expect(legs.first().locator("li")).toHaveCount(22);
  await page.getByRole("button", {name:/Swap/}).click();
  await expect(legs).toContainText(["Towards SG Palya","Change at Jayadeva Hospital","Change at Rashtreeya Vidyalaya Road","Towards Whitefield"]);
  await expect(guide.locator("details[open]")).toHaveCount(0);
  await page.locator("#metro-from").selectOption("majestic");
  await expect(guide).toContainText("22 stops · Direct");
  await expect(legs).toHaveCount(1);
  await page.locator("#metro-to").selectOption("majestic");
  await expect(guide).toHaveCount(0);
});

test("Kannada journey from an interchange", async ({page}) => {
  await page.goto("/bengaluru/buses?mode=metro&lang=kn&origin=majestic&destination=electronic_city");
  const guide = page.locator("#metro-directions");
  await expect(guide).toContainText("18 ನಿಲ್ದಾಣಗಳು · 1 ಬದಲಾವಣೆ");
  await expect(guide.getByTestId("metro-leg")).toContainText(["ಹಸಿರು ಮಾರ್ಗ","ಹಳದಿ ಮಾರ್ಗ"]);
});
