import { expect, test, type Page } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* What the Shops page opens with, in every town: search, the kinds of shops, the nearest ones, and where the map knows
   only a few, the towns nearby. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("a small town: every shop it knows, what is missing, and the towns nearby", async ({ page }) => {
  const w = watchErrors(page);
  const asked: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/nearby")) asked.push(r.url()); });
  await page.goto("/shops?lang=en");
  await expect(page).toHaveTitle(/^Shops in Pattikonda/);
  await expect(page.locator("h1")).toHaveText("Shops in Pattikonda");
  await expect(page.getByRole("heading", { name: "Shops we know in Pattikonda" })).toBeVisible();
  const near = page.getByTestId("shops-near");
  await expect(near).toContainText("Lalitha Dhaba");
  await expect(near.locator("[data-place]").first()).toHaveAttribute("href", /google\.com\/maps\/search\/\?api=1&query=15\.\d+%2C77\.\d+/);
  await expect(page.getByTestId("shop-missing")).toHaveAttribute("href", "/add-place");
  const towns = page.getByTestId("shops-towns").getByRole("link");
  await expect(towns.first()).toContainText(/Guntakal\s*33 km\s*\d+ shops/);
  await expect(towns.first()).toHaveAttribute("href", "/guntakal/shops");
  // The made-up example shops are only behind their own link.
  await expect(page.locator("main")).not.toContainText(/Demo |Malli Sarees/);
  await expect(page.getByRole("link", { name: /See how a shop page looks/ })).toHaveAttribute("href", "/shops/demo/?lang=en");
  expect(asked).toEqual([]); // the page carries this answer itself
  w.check();
});

test("a city: kinds with their number, the nearest by name, and one tap to a whole list", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/kurnool/shops?lang=en");
  const near = page.getByTestId("shops-near");
  await expect(near.locator(".shop-box")).toHaveCount(3);
  await expect(near.locator("[data-place]")).toHaveCount(9);
  const names = await near.locator("[data-place] b").allInnerTexts();
  expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
  await page.getByTestId("shop-kinds").getByRole("link", { name: /Bakeries/ }).click();
  await expect(page).toHaveURL(/category=bakeries/);
  await expect(page.locator("h1")).toHaveText("Bakeries in Kurnool");
  await expect(page.getByTestId("town-places").locator("[data-place]").first()).toBeVisible();
  await page.goBack();
  await expect(near).toBeVisible();
  await page.locator("#shop-q").fill("oyo");
  await page.locator("main").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByTestId("town-places").locator("[data-place]").first()).toContainText(/oyo/i);
  await page.goto("/kurnool/shops?lang=en");
  await page.getByRole("button", { name: /Filters/ }).click();
  await page.getByLabel("Open now").click();
  await expect(page).toHaveURL(/open=1/);
  w.check();
});

test("Near me measures from where the reader is, and a chosen area from there", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 15.8105, longitude: 78.0405 });
  await page.goto("/kurnool/shops?lang=en");
  const near = page.getByTestId("shops-near");
  await expect(near.getByRole("heading", { level: 2 })).toHaveText(/Closest to/);
  await page.getByTestId("near-me").click();
  await expect(near.getByRole("heading", { level: 2 })).toHaveText("Closest to you");
  await expect(page.getByTestId("near-me")).toHaveAttribute("aria-pressed", "true");
  await near.getByTestId("city-change").click();
  await page.getByTestId("city-area-search").fill("Kallur");
  await page.getByTestId("city-area-hits").getByRole("button").first().click();
  await expect(near.getByRole("heading", { level: 2 })).toHaveText("Closest to Kallur");
});

test("Bengaluru: the reader's area, in Kannada, and Kodigehalli keeps its own list", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/bengaluru/shops?area=whitefield&lang=en");
  await expect(page.getByRole("heading", { name: "Closest to Whitefield" })).toBeVisible();
  await page.goto("/bengaluru/shops?lang=kn");
  await expect(page.locator("h1")).toHaveText("ಬೆಂಗಳೂರು: ಅಂಗಡಿಗಳು");
  await expect(page.getByTestId("shop-kinds").getByRole("link").first()).toContainText("ದಿನಸಿ");
  await page.goto("/bengaluru/shops?category=bakeries&lang=kn");
  await expect(page.getByTestId("town-places").getByTestId("city-where")).toContainText("ದೂರ ಇಲ್ಲಿಂದ:");
  await page.goto("/bengaluru/shops?area=kodigehalli-kr-puram&lang=en");
  await expect(page.getByTestId("resident-shops")).toBeVisible();
  await expect(page.getByTestId("shops-near")).toHaveCount(0);
  w.check();
});

test("every town fits a small phone, in Telugu too, and the app leaves out medical shops", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const town of ["", "/adoni", "/guntakal", "/gooty", "/anantapur"]) {
    await page.goto(`${town}/shops?lang=te`);
    await expect(page.getByTestId("shop-kinds").getByRole("link").first(), town).toBeVisible();
    await expect(page.locator("h1"), town).toContainText("షాపులు");
    await fits(page);
  }
  await page.goto("/kurnool/shops?lang=en");
  await expect(page.locator("main")).toContainText("Medical shops");
  await page.evaluate(() => sessionStorage.setItem("mana-in-app", "1"));
  await page.reload();
  await expect(page.getByTestId("shops-near").locator(".shop-box")).toHaveCount(3);
  await expect(page.locator("main")).not.toContainText(/medical|pharmacy|medplus/i);
});

test("the sample shop opens from every kind of town, in a language it has", async ({ page }) => {
  const w = watchErrors(page);
  for (const [from, title] of [
    ["/adoni/shops?lang=te", "మల్లి చీరలు"], ["/guntakal/list-your-shop?lang=en", "Malli Sarees"], ["/bengaluru/list-your-shop?lang=kn", "Malli Sarees"],
  ] as const) {
    await page.goto(from);
    await page.locator('main a[href*="/shops/demo/"]').click();
    await expect(page).toHaveURL(/^https?:\/\/[^/]+\/shops\/demo\/\?lang=(te|en)$/);
    await expect(page.locator("h1")).toContainText(title);
  }
  w.check();
});

test("the sample shop page is all in Telugu for a Telugu reader, and in English for others", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/shops/demo/?lang=te");
  const main = page.locator("main");
  for (const text of ["షాపు యజమానికి ఎలాంటి పేజీ వస్తుందో", "రోజూ కట్టుకునే చేనేత", "పెళ్లికూతురి చీరలు", "నమూనా గుర్తు: మెయిన్ బస్టాండ్ దగ్గర", "నమూనా చిరునామా, పత్తికొండ"]) await expect(main).toContainText(text);
  await expect(main).not.toContainText(/fictional|sample|cotton|sarees for/i);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto("/shops/demo/?lang=en");
  await expect(main).toContainText("This demo shows what a shop owner receives");
  await expect(main).not.toContainText("కాటన్");
  w.check();
});
