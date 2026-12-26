import { expect, test, type Page } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

test.beforeEach(async ({ page }) => { await freshStart(page); });

const board = (page: Page) => page.locator(".my-trip");
const add = async (page: Page, name: string) => {
  await page.getByLabel("Search places").fill(name);
  await page.locator(".my-pick li button", { hasText: name }).first().click();
};
const link = async (page: Page) => {
  const text = decodeURIComponent((await board(page).locator(".btn-whatsapp").getAttribute("href"))!.split("text=")[1]);
  return { text, url: text.split("\n").at(-1)! };
};

test("a family makes a two-day trip, orders it, and it is still there after a reload", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/trips?lang=en");
  await page.locator(".trips-own").click();
  await expect(page.locator("h1")).toHaveText("My trip");
  await page.getByLabel("Trip name").fill("Sankranti trip");
  await page.getByLabel("Start date").fill("2027-01-12");
  await page.getByLabel("Days").selectOption("2");
  await page.getByRole("button", { name: "Add a place" }).click();
  await add(page, "Yaganti");
  await add(page, "Mahanandi");
  await page.getByLabel("Name", { exact: true }).fill("Uncle's house");
  await page.locator(".my-pick form button").click();
  await page.locator(".my-pick").getByRole("button", { name: "Done" }).click();
  const cards = page.locator(".hyd-card strong");
  await expect(cards).toHaveText(["1. Yaganti", "2. Mahanandi", "3. Uncle's house"]);
  // We can't know where a typed stop is, so the family sets that drive.
  await page.getByRole("button", { name: "More · Drive to · Uncle's house" }).click();
  await expect(page.getByRole("group", { name: "Drive to · Uncle's house" })).toContainText("35 min");
  await page.getByRole("button", { name: "Move or remove" }).click();
  await page.getByRole("button", { name: "Move up · Mahanandi" }).click();
  await page.getByLabel("Move to another day · Uncle's house").selectOption("1");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(cards).toHaveText(["1. Mahanandi", "2. Yaganti"]);
  // The first night is near the last stop; only the last day ends at home.
  await expect(page.locator(".my-end")).toHaveCount(1);
  await page.locator(".hyd-days button").nth(1).click();
  await expect(page.locator(".my-end").first()).toContainText("Yaganti");
  await expect(page.locator(".my-end").last()).toContainText("Pattikonda");
  await page.getByLabel("Come back to Pattikonda").check();
  await expect(page.locator(".my-end").first()).toContainText("Pattikonda");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Sankranti trip");
  await expect(cards).toHaveText(["1. Mahanandi", "2. Yaganti"]);
  // Fewer days: nothing is lost.
  await page.getByLabel("Days").selectOption("1");
  await expect(cards).toHaveText(["1. Mahanandi", "2. Yaganti", "3. Uncle's house"]);
  expect(new URL(page.url()).hash).toBe("");
  w.check();
});

test("the shared link opens the same plan, never reaches the server, and saves beside the reader's own trip", async ({ page, browser }) => {
  await page.goto("/trips/my?lang=en");
  await page.getByLabel("Trip name").fill("Kurnool side");
  await page.getByRole("button", { name: "Add a place" }).click();
  await add(page, "Yaganti");
  await page.getByLabel("Name", { exact: true }).fill("మామయ్య ఇల్లు & lunch");
  await page.locator(".my-pick form button").click();
  const { text, url } = await link(page);
  expect(text).toContain("*Kurnool side*");
  expect(text).toContain("Yaganti");
  const at = new URL(url);
  expect(at.pathname + at.search).toBe("/trips/my");

  const other = await browser.newContext({ serviceWorkers: "block" });
  const reader = await other.newPage();
  const asked: string[] = [];
  reader.on("request", (r) => asked.push(r.url() + (r.postData() ?? "") + (r.headers().referer ?? "")));
  await freshStart(reader);
  await reader.goto("/trips/my?lang=en");
  await reader.getByRole("button", { name: "Add a place" }).click();
  await add(reader, "Srisailam");
  await reader.goto("/visit?lang=en");
  await reader.goto("/trips/my?lang=en" + at.hash);
  await expect(reader.locator("h1")).toHaveText("Kurnool side");
  await expect(reader.locator(".hyd-card strong")).toHaveText(["1. Yaganti", "2. మామయ్య ఇల్లు & lunch"]);
  await expect(reader.getByRole("button", { name: "Add a place" })).toHaveCount(0);
  await reader.getByRole("button", { name: "Save my copy" }).click();
  await expect(reader.getByLabel("Trip name")).toHaveValue("Kurnool side");
  expect(new URL(reader.url()).hash).toBe("");
  await expect(reader.locator(".my-trips select option")).toHaveCount(2);
  await reader.locator(".my-trips select").selectOption({ index: 1 });
  await expect(reader.locator(".hyd-card strong")).toHaveText(["1. Srisailam"]);
  expect(asked.filter((x) => /lunch|p-yaganti/.test(decodeURIComponent(x)))).toEqual([]);
  await other.close();
});

test("official hours and shut days count, places without hours say so, and a bad link is harmless", async ({ page }) => {
  const w = watchErrors(page);
  // 12 January 2027 is a Tuesday: both zoos are shut.
  await page.goto("/trips/my?lang=en#from=bengaluru&start=2027-01-12&d=&s=blr-bannerghatta-zoo.120&s=p-yaganti.60&s=gone-place.60");
  const cards = page.locator(".hyd-card");
  await expect(cards.nth(0)).toContainText("Closed that day");
  await expect(cards.nth(1)).toContainText("check before you go");
  await expect(cards.nth(2)).toContainText("Place not on our list now");
  await page.goto("/trips/my?lang=en#from=bengaluru&start=2027-01-13&d=&s=blr-bannerghatta-zoo.600");
  await expect(cards.nth(0).locator(".hyd-open")).toHaveAttribute("data-late", "true");
  await expect(cards.nth(0)).toContainText("it opens at 9:30 am");
  for (const bad of ["#%E0%A4%A", "#from=<b>&d=&s=x", "#from=pattikonda&d=&s=own.60&o=%20"]) {
    await page.goto("/visit?lang=en");
    await page.goto("/trips/my?lang=en" + bad);
    await expect(page.locator(".my-sent[role=alert]")).toBeVisible();
    await expect(page.getByLabel("Trip name")).toHaveValue("");
  }
  w.check();
});

test("fits a narrow phone in Telugu and Kannada, and the budget fills official tickets", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const plan = "#from=bengaluru&n=" + encodeURIComponent("Mysuru") + "&nights=home&d=&s=blr-mysore-palace.120&s=own.60&o=Lunch&d=&s=blr-lalbagh.90";
  for (const path of ["/trips/my?lang=te", "/bengaluru/trips/my?lang=kn"]) {
    await page.goto(path + plan);
    await expect(page.locator(".hyd-card")).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.locator(".my-sent button").click();
    await page.locator(".my-add").click();
    await expect(page.locator(".my-pick li").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  }
  await page.goto("/trips/my?lang=en" + plan);
  await page.locator(".hyd-budget summary").click();
  await page.locator(".hyd-fill").click();
  await expect(page.getByLabel("Tickets & extras ₹")).toHaveValue("400");
  await expect(page.getByLabel("Rooms × nights")).toHaveValue("0");
});

test("when the towns' places don't load, the plan is kept and says so", async ({ page }) => {
  await page.route("**/api/trip-places", (r) => r.abort());
  await page.goto("/trips/my?lang=en#from=pattikonda&d=&s=p-yaganti.60&s=hyd-charminar.60");
  await expect(page.locator(".hyd-card").first()).toContainText("This place didn't load", { timeout: 20000 });
  await expect(page.locator(".hyd-card").nth(1)).toContainText("Charminar");
  await page.unroute("**/api/trip-places");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".hyd-card").first()).toContainText("Yaganti");
});
