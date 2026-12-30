import { expect, test } from "@playwright/test";
import { askForEverything, freshStart, watchErrors } from "./helpers";
import { NEED } from "../src/components/home/sections";

/* One home page for every town that isn't a big city, filled from the town's own data. */
test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(({ page }) => freshStart(page));

const TOWNS = [["", "Pattikonda"], ["adoni", "Adoni"], ["guntakal", "Guntakal"], ["gooty", "Gooty"], ["kurnool", "Kurnool"], ["anantapur", "Anantapur"]] as const;

for (const [slug, name] of TOWNS) {
  test(`${name}: the same page with its own name, buttons, places and facts`, async ({ page }) => {
    const errors = watchErrors(page);
    for (const lang of ["en", "te"]) {
      await page.goto(`/${slug}?lang=${lang}`);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
      await expect(page.locator(".need-grid a")).toHaveCount(8);
      await expect(page.getByTestId("town-glance").or(page.locator(".glance-box"))).not.toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
    if (slug) await expect(page.locator("main")).not.toContainText("టమాటా మార్కెట్ పట్టణం"); // never another town's words
    errors.check();
  });
}

test("every town opens with its own photo, also while the place in it is a draft", async ({ page }) => {
  for (const [slug, name] of TOWNS) {
    await page.goto(`/${slug}?lang=en`);
    const hero = page.locator(".town-hero.has-photo");
    await expect(hero.locator(".town-hero-photo img"), name).toBeVisible();
    await expect.poll(() => hero.locator(".town-hero-photo img").evaluate((i: HTMLImageElement) => i.naturalWidth), name).toBeGreaterThan(0);
    await expect(hero.locator(".town-hero-credit"), name).toContainText("Photo:");
  }
  for (const city of ["bengaluru", "hyderabad", "vijayawada", "visakhapatnam"]) {
    await page.goto(`/${city}?lang=en`);
    const img = page.locator(".hero-side .hero-photo.active img:not([aria-hidden])").first();
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth), city).toBeGreaterThan(0);
  }
});

test("the big cities keep their own home page", async ({ page }) => {
  for (const city of ["bengaluru", "hyderabad", "vijayawada", "visakhapatnam", "gurugram"]) {
    await page.goto(`/${city}?lang=en`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".need-grid")).toHaveCount(0);
  }
});

test("a button for an empty section gives its place to the next one", async ({ page, request }) => {
  const real = await (await request.get("/api/sections", { headers: { "X-Location": "pattikonda" } })).json();
  await askForEverything(page);
  await page.route("**/api/sections*", (r) => r.fulfill({ json: { ...real, banks: 0, temples: 0, prices: 3 } }));
  await page.goto("/?lang=en");
  const buttons = page.locator(".need-grid a");
  await expect(buttons).toHaveCount(8);
  await expect(buttons.filter({ hasText: "Banks" })).toHaveCount(0);
  await expect(buttons.filter({ hasText: "Prices" })).toHaveAttribute("href", "/market-prices");
  expect(NEED.length).toBeGreaterThanOrEqual(12); // enough to fill in for the empty ones
});

test("every section is a link on the page, and one tap shows them all", async ({ page }) => {
  await page.goto("/?lang=en");
  const list = page.locator(".all-sections a");
  await expect(list.first()).toBeAttached();
  const to = await list.evaluateAll((a) => a.map((x) => x.getAttribute("href")));
  expect(new Set(to).size).toBe(to.length);
  // What had a card of its own on the old page is still reached from here.
  for (const path of ["/news/trending", "/weather", "/temples", "/stories", "/tirumala", "/schemes", "/timings", "/today", "/pilgrimage", "/mantralayam-route", "/about", "/contact", "/report"])
    expect(to, path).toContain(path);
  await page.getByRole("link", { name: new RegExp(`^All sections \\(${to.length}\\)`) }).click();
  await expect(page.locator(".all-sections a:visible")).toHaveCount(to.length);
  await expect(page.getByRole("heading", { name: "All sections" })).toBeInViewport();
});

test("the festival card follows the calendar by itself", async ({ page }) => {
  await askForEverything(page);
  await page.route("**/api/countdown*", (r) => r.fulfill({ json: [{ kind: "holiday", id: 1, title_en: "Sample Festival", title_te: "నమూనా పండుగ", day: "2027-01-28", ends: "2027-01-28", days_left: 3, live: false, venue: null, time: null }] }));
  const row = page.locator(".today-row");
  await page.clock.setFixedTime(new Date("2027-01-12T10:00:00+05:30"));
  await page.goto("/?lang=en");
  await expect(row.locator(".sankranti-strip")).toContainText("In 2 days");
  await expect(row).not.toContainText("Sample Festival");
  await page.clock.setFixedTime(new Date("2027-01-15T10:00:00+05:30"));
  await page.reload();
  await expect(row.locator(".sankranti-strip")).toContainText("Today");
  await page.clock.setFixedTime(new Date("2027-01-25T10:00:00+05:30")); // over: the next one takes its place
  await page.reload();
  await expect(row).toContainText("Sample Festival");
  await expect(row.locator(".sankranti-strip")).toHaveCount(0);
  await expect(row).toContainText("In 3 days");
});

test("today's cards stay low on a phone, and one long card doesn't stretch the row", async ({ page }) => {
  await askForEverything(page);
  await page.route("**/api/timings*", (r) => r.fulfill({ json: { days: [{ rahu: { start: "12:21", end: "13:46" }, sunrise: "06:43", sunset: "17:59" }] } }));
  await page.route("**/api/deadlines/soon*", (r) => r.fulfill({ json: [1, 2].map((id) => ({ id, kind: "scheme", title_en: "Sample scholarship with a very long name for many kinds of students in every district", title_te: "ప్రతి జిల్లాలోని అనేక రకాల విద్యార్థుల కోసం చాలా పొడవైన పేరున్న నమూనా స్కాలర్‌షిప్", body_en: null, body_te: null, opens_on: null, last_day: "2027-01-13", days_left: 1, source_url: "https://example.org", checked_on: null, everywhere: true })) }));
  for (const [lang, time, last] of [["en", "12:21 – 1:46 pm", "Last day tomorrow"], ["te", "మధ్యాహ్నం 12:21 – 1:46", "రేపే చివరి రోజు"]]) {
    await page.goto(`/anantapur?lang=${lang}`);
    const row = page.locator(".today-row");
    await expect(row).toContainText(last);
    expect((await row.innerText()).replace(/\u2060/g, "").replace(/\u00a0/g, " ")).toContain(time);
    const heights = await row.locator(".today-card").evaluateAll((a) => a.map((x) => x.getBoundingClientRect().height));
    expect(Math.max(...heights), lang).toBeLessThanOrEqual(116);
  }
});

test("market prices move in a strip under the cards, and only there", async ({ page }) => {
  await askForEverything(page);
  const price = (i: number) => ({ id: `p${i}`, icon: "🌾", kind: "price", text_en: `Sample crop ${i} ₹${i},000/quintal`, text_te: `నమూనా పంట ${i} క్వింటాలుకు ₹${i},000`, url: "/market-prices" });
  let count = 4;
  await page.route("**/api/ticker*", (r) => r.fulfill({ json: { items: [{ id: "h", icon: "🩺", kind: "alert", text_en: "Sample alert", text_te: "నమూనా", url: "/nipah" }, ...Array.from({ length: count }, (_, i) => price(i + 1))] } }));
  await page.goto("/adoni?lang=en");
  const strip = page.getByRole("region", { name: "Prices", exact: true });
  await expect(strip.getByRole("link")).toHaveCount(4); // the copy that fills the strip is not read out
  await expect(strip.getByRole("link").first()).toHaveAttribute("href", "/adoni/market-prices");
  await expect(strip).not.toContainText("Sample alert");
  await expect(page.locator(".today-row")).toContainText("Sample alert");
  await expect(page.locator(".today-row")).not.toContainText("Sample crop");
  count = 2; // too few to move: both in view, inside the strip
  await page.goto("/adoni?lang=te");
  const box = (await page.locator(".price-ticker").boundingBox())!;
  for (const link of await page.locator(".price-ticker a").all()) {
    const b = (await link.boundingBox())!;
    expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);
    expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height);
  }
  await expect(page.locator(".price-ticker a")).toHaveCount(2);
  count = 0;
  await page.goto("/adoni?lang=en");
  await expect(page.locator(".today-row")).toContainText("Sample alert");
  await expect(page.locator(".price-ticker")).toHaveCount(0);
});

test("a town notice comes first, and the town's own news before the world's", async ({ page }) => {
  await askForEverything(page);
  const story = (id: number, title: string) => ({ id, title, summary: null, url: `https://example.org/${id}`, source_name: "Example", language: "en", published_at: new Date().toISOString() });
  await page.route("**/api/ticker*", (r) => r.fulfill({ json: { items: [{ id: "w", icon: "☀️", kind: "weather", text_en: "Today", text_te: "ఈరోజు", url: "/weather" },
    { id: "n1", icon: "⚡", kind: "notice", text_en: "Sample power cut, 10 to 12", text_te: "నమూనా", url: "/notices" }] } }));
  await page.route("**/api/news?*", (r) => r.fulfill({ json: { section: "trending", updated_at: null, big_story: null,
    items: [1, 2, 3, 4].map((i) => story(i, `World story ${i}`)), town_items: [story(9, "Pattikonda story")] } }));
  await page.goto("/?lang=en");
  await expect(page.locator(".today-row li").first()).toContainText("Sample power cut");
  await expect(page.locator(".top-news-list li")).toHaveText([/Pattikonda story/, /World story 1/, /World story 2/]);
});

test("the country's big story comes under the town's own headlines, and first where there are none", async ({ page }) => {
  await askForEverything(page);
  const story = (id: number, title: string) => ({ id, title, summary: null, url: `https://example.org/${id}`, source_name: "Example", language: "en", published_at: new Date().toISOString() });
  let own = [story(9, "Pattikonda story")];
  await page.route("**/api/news?*", (r) => r.fulfill({ json: { section: "trending", updated_at: null, big_story: { label: "Sample Leader", sources: 11, items: [] },
    items: [1, 2, 3].map((i) => story(i, `World story ${i}`)), town_items: own } }));
  const top = async () => {
    const [big, list] = [await page.locator(".top-news-big").boundingBox(), await page.locator(".top-news-list").boundingBox()];
    return big!.y < list!.y;
  };
  await page.goto("/?lang=en");
  await expect(page.locator(".top-news-big")).toContainText("Sample Leader");
  expect(await top()).toBe(false);
  own = [];
  await page.reload();
  await expect(page.locator(".top-news-big")).toContainText("Sample Leader");
  expect(await top()).toBe(true);
});

test("someone with their own shortcuts finds them at the top", async ({ page }) => {
  await page.goto("/?lang=en");
  const above = () => page.evaluate(() => document.querySelector("#my-ooru")!.getBoundingClientRect().top < document.querySelector("#need-h")!.getBoundingClientRect().top);
  await expect(page.getByTestId("my-ooru")).toBeVisible();
  expect(await above()).toBe(false);
  await page.getByTestId("my-ooru").getByRole("button", { name: "Customise" }).click();
  await page.getByRole("button", { name: "Save shortcuts" }).click();
  await page.reload();
  await expect(page.getByTestId("my-ooru")).toBeVisible();
  expect(await above()).toBe(true);
});
