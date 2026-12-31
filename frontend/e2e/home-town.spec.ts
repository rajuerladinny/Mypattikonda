import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { askForEverything, watchErrors } from "./helpers";
import { nearestTown, townToOpen } from "../src/townOpening";
import type { Ooru } from "../src/ooru";

/* Which town the plain address opens: the one its reader chose, or the one near the phone, or the default. Never one that was only read. */
type Live = Ooru & { latitude: number; longitude: number };
const near = async (context: BrowserContext, t: { latitude: number; longitude: number }, off = 0.03) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: t.latitude + off, longitude: t.longitude });
};
const chose = (page: Page, slug: string) => page.addInitScript((s) => { if (!localStorage.getItem("mana-town-chosen")) localStorage.setItem("mana-town-chosen", s); }, slug);
const DELHI = { latitude: 28.61, longitude: 77.21 };

test("every published town opens on a phone near it, with a way back", async ({ page, context, request }) => {
  const towns = await (await request.get("/api/locations")).json() as Live[];
  expect(towns.length).toBeGreaterThan(5);
  for (const t of towns) {
    await near(context, t);
    const p = await context.newPage(); // each a new visit
    await p.goto("/?lang=en");
    await expect(p.locator('meta[name="ooru"]')).toHaveAttribute("content", t.slug);
    await expect(p).toHaveURL(t.slug === "pattikonda" ? /:\d+\/\?/ : new RegExp(`/${t.slug}/\\?`));
    await expect(p.getByRole("banner")).toBeVisible();
    await expect(p.getByTestId("town-opened")).toHaveCount(t.slug === "pattikonda" ? 0 : 1);
    await p.close();
  }
  await page.close();
});

test("a shared town link does not choose a town and a saved town survives travel", async ({ page, context, request }) => {
  const log = watchErrors(page);
  const towns = await (await request.get("/api/locations")).json() as Live[];
  await page.goto("/hyderabad?lang=en"); // read, not chosen
  await expect(page.getByRole("banner")).toBeVisible();
  await page.goto("/?lang=en"); // no location: the default town
  await expect(page).toHaveURL(/:\d+\/\?lang=en/);
  await expect(page.locator('meta[name="ooru"]')).toHaveAttribute("content", "pattikonda");

  await near(context, towns.find((t) => t.slug === "gooty")!);
  await page.goto("/?lang=en");
  const line = page.getByTestId("town-opened");
  await expect(line).toContainText("Opened Gooty, the town nearest to you.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await line.getByRole("button", { name: "OK" }).click();
  await expect(line).toHaveCount(0);

  await page.goto("/?lang=en");
  await expect(line).toContainText("Opened Gooty");
  await page.evaluate(() => localStorage.setItem("mana-town-chosen", "adoni"));
  await page.goto("/?lang=en"); // still near Gooty, but the reader said which town they want
  await expect(page).toHaveURL(/\/adoni\/\?/);
  await expect(page.getByRole("button", { name: "Switch to Gooty" })).toBeVisible();
  await page.goto("/gooty?lang=en"); // an address that names a town always opens it
  await expect(page).toHaveURL(/\/gooty\/?\?/);
  await expect(line).toHaveCount(0);
  log.check();
});

test("without a location the chosen town opens, never a draft, and the phone is not asked", async ({ page }) => {
  await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = () => { (window as unknown as { asked: boolean }).asked = true; }; });
  await chose(page, "adoni");
  await page.goto("/?lang=en");
  await expect(page).toHaveURL(/\/adoni\/\?/);
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByTestId("town-opened")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { asked?: boolean }).asked)).toBeUndefined();
  await page.evaluate(() => localStorage.setItem("mana-town-chosen", "hyderabad")); // a draft
  await page.goto("/?lang=en");
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/\?lang=en/);
  // What phones have from before: "1", with the town kept beside it.
  await page.evaluate(() => { localStorage.setItem("mana-town-chosen", "1"); localStorage.setItem("mana-ooru", "kurnool"); });
  await page.goto("/?lang=en");
  await expect(page).toHaveURL(/\/kurnool\/\?/);
});

test("choosing the default town near another one stays there, and a forgotten location is not used", async ({ page, context, request }) => {
  const towns = await (await request.get("/api/locations")).json() as Live[];
  await near(context, towns.find((t) => t.slug === "gooty")!);
  await page.goto("/?lang=en");
  await page.getByRole("button", { name: "Go back to Pattikonda" }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.locator('meta[name="ooru"]')).toHaveAttribute("content", "pattikonda");
  await expect(page.getByRole("banner")).toBeVisible();
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("mana-ooru-here-ask:all", "1"); }); // "Forget my location"
  await page.goto("/?lang=en");
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/\?lang=en/);
});

test("Change town: find my town, switch, and keeping the town on screen all count as choosing", async ({ page, context, request }) => {
  const towns = await (await request.get("/api/locations")).json() as Live[];
  await page.goto("/kurnool?lang=en");
  const panel = page.getByTestId("town-panel");
  const open = async () => {
    const button = page.getByRole("button", { name: /Change town/ });
    if (!await button.isVisible()) await page.getByRole("button", { name: /menu/i }).first().click();
    await button.click();
  };
  const chosen = () => page.evaluate(() => localStorage.getItem("mana-town-chosen"));
  await open();
  expect(await chosen()).toBeNull();
  await panel.getByRole("button", { name: /^Kurnool/ }).click(); // the town on screen
  expect(await chosen()).toBe("kurnool");
  await near(context, towns.find((t) => t.slug === "gooty")!);
  await open();
  await panel.getByRole("button", { name: /Find my town/ }).click();
  await panel.getByRole("button", { name: "Switch to Gooty" }).click();
  await expect(page).toHaveURL(/\/gooty\/$/);
  expect(await chosen()).toBe("gooty");
});

test("a phone slow to find itself shows the page without waiting for it", async ({ page, context }) => {
  await near(context, DELHI);
  await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = () => undefined; });
  await page.goto("/?lang=en");
  await expect(page.getByRole("banner")).toBeVisible({ timeout: 6000 });
  await expect(page).toHaveURL(/:\d+\/\?lang=en/);
});

test("a phone that finds itself a little late still opens its town, unless the page is in use", async ({ page, context, request }) => {
  const towns = await (await request.get("/api/locations")).json() as Live[];
  await near(context, towns.find((t) => t.slug === "gooty")!);
  await page.addInitScript(() => {
    const now = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (ok, no, how) => { setTimeout(() => now(ok, no, how), 3500); };
  });
  await page.goto("/?lang=en");
  await expect(page).toHaveURL(/\/gooty\/\?lang=en/, { timeout: 12_000 });
  await expect(page.getByTestId("town-opened")).toContainText("Opened Gooty");
  await page.goto("/?lang=en");
  await expect(page.getByRole("banner")).toBeVisible();
  await page.keyboard.press("Tab"); // in use: it says so instead of leaving
  await expect(page.getByText("You seem to be near Gooty")).toBeVisible({ timeout: 12_000 });
  await expect(page).toHaveURL(/:\d+\/\?lang=en/);
});

test("staying with a town near Gooty says nothing about Kurnool", async ({ page, context, request }) => {
  const towns = await (await request.get("/api/locations")).json() as Live[];
  await near(context, towns.find((t) => t.slug === "gooty")!);
  await page.goto("/?lang=en");
  await page.getByRole("button", { name: "Go back to Pattikonda" }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.goto("/?lang=en");
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/\?lang=en/);
  await near(context, towns.find((t) => t.slug === "kurnool")!);
  await page.goto("/?lang=en");
  await page.getByRole("button", { name: "Switch to Kurnool" }).click();
  await expect(page).toHaveURL(/\/kurnool\/$/);
  // What phones saved before: no town beside the date. It no longer holds them in one town everywhere.
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("mana-town-suggest:pattikonda", String(Date.now() + 1e9)); });
  await page.goto("/?lang=en");
  await expect(page).toHaveURL(/\/kurnool\/\?/);
});

test("a returning visitor can choose a city from the homepage without allowing location", async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    localStorage.setItem("mana-town-hint", "a previous visit");
    const browser = window as Window & { locationRequests: number };
    browser.locationRequests = 0;
    navigator.geolocation.getCurrentPosition = (_position, failed) => {
      browser.locationRequests += 1;
      failed?.({ code: 1, message: "Permission denied", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
    };
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/?lang=en");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toContainText("Pattikonda");
  const change = main.getByRole("button", { name: "Change town", exact: true });
  await expect(change).toBeVisible();
  await testInfo.attach("homepage-change-city", { body: await page.screenshot({ animations: "disabled" }), contentType: "image/png" });

  await change.click();
  const panel = main.getByTestId("town-panel");
  await expect(panel).toBeVisible();
  expect(await page.evaluate(() => (window as Window & { locationRequests: number }).locationRequests)).toBe(0);
  const bounds = await panel.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
  const looks = await panel.getByRole("button").evaluateAll((all) => all.map((x) => { const c = getComputedStyle(x); return [c.borderTopWidth, c.fontFamily === getComputedStyle(document.body).fontFamily]; }));
  for (const look of looks) expect(look).toEqual(["0px", true]); // rows of the page's own design, not the browser's grey buttons

  await change.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(change).toBeFocused();
  await change.click();
  await panel.getByRole("button", { name: "Find my town", exact: true }).click();
  await expect(panel).toContainText("Choose your town below.");
  expect(await page.evaluate(() => (window as Window & { locationRequests: number }).locationRequests)).toBe(1);
  await panel.getByRole("button", { name: /^Kurnool/ }).click();
  await expect(page).toHaveURL(/\/kurnool\/$/);
  await page.goto("/?lang=en");
  await expect(page).toHaveURL(/\/kurnool\/\?lang=en$/);
});

test("a town published later needs no code: the server's list decides", async ({ page, context }) => {
  const later = { slug: "newtown", name_en: "New Town", name_te: "New Town", district: "X", district_te: null, state: "X", latitude: 28.6, longitude: 77.2, kind: "town", second_lang: "hi" };
  await askForEverything(page);
  await page.route(/\/api\/locations(\?|$)/, (r) => r.fulfill({ json: [{ ...later, slug: "pattikonda", latitude: 15.39, longitude: 77.5 }, later] }));
  await page.route("**/newtown/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>New Town</title>" }));
  await near(context, DELHI, 0);
  await page.goto("/");
  await expect(page).toHaveURL(/\/newtown\/$/);
});

test("the rule: prefer the saved town, auto-open nearby only without a choice", () => {
  const town = (slug: string, latitude: number) => ({ slug, latitude, longitude: 77 }) as Ooru;
  const towns = [town("pattikonda", 15), town("a", 15.3), town("b", 17)]; // a is 33 km from the first
  const at = (latitude: number) => ({ latitude, longitude: 77 });
  expect(nearestTown(at(15.28), towns)?.town.slug).toBe("a");
  expect(nearestTown(at(16), towns)).toBeNull();
  expect(nearestTown({ ...at(15.16), accuracy: 2000 }, towns)).toBeNull();
  expect(townToOpen(towns, null, at(15.16)).slug).toBe("a");
  expect(townToOpen(towns, "pattikonda", at(15.16)).slug).toBe("pattikonda"); // half way: the choice stands
  expect(townToOpen(towns, "pattikonda", at(15.28))).toEqual({ slug: "pattikonda", own: "pattikonda", located: false });
  expect(townToOpen(towns, "b", at(16)).slug).toBe("b");
  expect(townToOpen(towns, "draft", null).slug).toBe("pattikonda");
  expect(townToOpen(null, "b", null).slug).toBe("b"); // offline
});

test("coarse GPS and unpublished towns cannot redirect a visit", () => {
  const towns = [
    { slug: "pattikonda", latitude: 15, longitude: 77 },
    { slug: "bengaluru", latitude: 13, longitude: 77 },
    { slug: "draft", latitude: 12, longitude: 77, status: "draft" },
  ] as Ooru[];
  const here = { latitude: 13, longitude: 77 };
  expect(townToOpen(towns, null, { ...here, accuracy: 50000 }).slug).toBe("pattikonda");
  expect(townToOpen(towns, "draft", null).slug).toBe("pattikonda");
  expect(nearestTown({ ...here, latitude: 12 }, towns)).toBeNull();
  expect(townToOpen(towns, null, { ...here, accuracy: 100 }).slug).toBe("bengaluru");
});

test("a delayed location never redirects a saved Pattikonda or Android shortcut", async ({ page, context, request }) => {
  const towns = await (await request.get("/api/locations")).json() as Live[];
  await near(context, towns.find((t) => t.slug === "bengaluru")!);
  await chose(page, "pattikonda");
  await page.addInitScript(() => {
    const read = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (...args) => { setTimeout(() => read(...args), 1800); };
  });
  await page.goto("/?lang=en");
  await expect(page.getByRole("button", { name: "Switch to Bengaluru" })).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/\?lang=en/);
  await page.goto("/shops?source=android-shortcut&lang=en");
  await page.getByRole("button", { name: "Stay on Pattikonda" }).click();
  await expect(page).toHaveURL(/:\d+\/shops/);
  expect(await page.evaluate(() => localStorage.getItem("mana-town-chosen"))).toBe("pattikonda");
});
