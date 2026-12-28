import { expect, test, type Page } from "@playwright/test";

/* Gurugram: a Hindi-named city whose pages are in English, and whose home page opens with the city of lights. */
test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem("mana-tour-seen", "1"); localStorage.setItem("mana-posting-rules", "1"); });
});
const total = async (page: Page) => Number((await page.locator("#lights-count").innerText()).replace(/,/g, "").match(/^\d+/)![0]);

test("a sector number moves the map, names the place and starts the lists there", async ({ page }) => {
  await page.goto("/gurugram");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Gurugram");
  await expect(page.getByTestId("lights-where")).toContainText("Near Sadar Bazar");
  await page.getByLabel("Type a number").fill("56");
  await expect(page.getByTestId("lights-where")).toContainText("Near Sector 56");
  await expect(page.getByTestId("near-you")).toContainText("Near Sector 56");
  await expect(page.getByRole("button", { name: "Sector 56", exact: true })).toHaveAttribute("aria-pressed", "true");
  // The ring counts at once, and wider means more.
  await expect.poll(() => total(page)).toBeGreaterThan(20);
  const near = await total(page);
  await page.getByRole("button", { name: "2 km", exact: true }).first().click();
  await expect.poll(() => total(page)).toBeGreaterThan(near);
  // One kind of place: its light, its nearest places.
  await page.getByRole("button", { name: /^Schools \d/ }).click();
  await expect(page.getByRole("heading", { name: "Nearest: schools" })).toBeVisible();
  await expect(page.locator("#lights-near + ol a").first()).toBeVisible();
  await page.getByTestId("lights-where").click();
  await expect(page.getByTestId("city-home")).toContainText("Distances from Sector 56");
  await page.getByLabel("Type a number").fill("999");
  await expect(page.getByText("Sector 999 is not in our list yet.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("the map answers to taps and arrow keys, and up and down still scroll the page until it is tapped", async ({ page }) => {
  await page.goto("/gurugram");
  const stage = page.getByRole("application"), where = page.getByTestId("lights-where");
  await expect(where).toContainText("Near Sadar Bazar");
  await expect(stage).toHaveCSS("touch-action", "pan-y");
  await stage.focus();
  for (let i = 0; i < 3; i++) { await stage.press("ArrowRight"); await page.waitForTimeout(150); }
  await expect(where).not.toContainText("Sadar Bazar");
  const before = await where.innerText();
  const box = (await stage.boundingBox())!;
  await stage.click({ position: { x: box.width * 0.25, y: box.height * 0.6 } });
  await expect(where).not.toContainText(before);
  await expect(stage).toHaveCSS("touch-action", "none");
  await page.getByRole("heading", { name: "Which sector?" }).click();
  await expect(stage).toHaveCSS("touch-action", "pan-y");
});

test("no Telugu or Kannada, even for a phone set to it, and no language button", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ptk-lang", "local"));
  for (const path of ["/gurugram", "/gurugram/near", "/gurugram/near/sector-14", "/gurugram/shops", "/gurugram/emergency", "/gurugram/about", "/gurugram/weather"]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    // Other towns keep their own names in the town picker; everything shown on the page itself is English or Hindi.
    const shown = await page.evaluate(() => (document.querySelector("header")!.innerText + document.querySelector("main")!.innerText + document.querySelector("footer")!.innerText));
    expect(shown.match(/[\u0C00-\u0CFF].*/g) ?? [], path).toEqual([]);
    expect(shown, path).not.toMatch(/Telugu|Tirumala|Andhra/);
    await expect(page.locator("[data-tour=lang]")).toHaveCount(0);
  }
});
