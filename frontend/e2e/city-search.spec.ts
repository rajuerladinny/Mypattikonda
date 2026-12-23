import { openLabel } from "../src/components/openingHours";
import { alreadyShown } from "../src/components/searchPlaces";
import { placeMatcher } from "../src/components/placeMatch";
import { expect, test } from "@playwright/test";
import { askForEverything } from "./helpers";

test("submitted city search uses the saved point only for radius filters", async ({ page }) => {
  await askForEverything(page);
  await page.route("**/api/location", async route => {
    const original = await route.fetch();
    await route.fulfill({ json: { ...await original.json(), status: "published" } });
  });
  const requests: Record<string, unknown>[] = [];
  await page.route("**/api/city-search", async route => {
    const body = route.request().postDataJSON();
    requests.push(body);
    const hit = { id: "fixture", name: "Fixture Pharmacy", category: "Pharmacies", area: "Example",
      lat: 13.02, lon: 77.73, metres: body.km ? 1700 : null };
    await route.fulfill({ json: { items: body.km === 1 ? [] : [hit] } });
  });
  await page.goto("/bengaluru/search?q=Fixture&lang=en");
  const city = page.getByTestId("city-search");
  await expect(city.getByText("Fixture Pharmacy")).toBeVisible();
  expect(requests[0]).not.toHaveProperty("lat");
  expect(requests[0]).not.toHaveProperty("lon");
  await expect(city.getByRole("link")).toHaveAttribute("href", /query=13.02,77.73/);
  await city.getByRole("button", { name: "1 km", exact: true }).click();
  await expect(city).toContainText("Try a wider radius");
  await city.getByRole("button", { name: "3 km", exact: true }).click();
  await expect(city).toContainText("1.7 km");
  expect(requests.at(-1)).toMatchObject({ km: 3, lat: expect.any(Number), lon: expect.any(Number) });
  await page.goto("/search?q=Fixture&lang=en");
  // A town with its own list has the part too, but never gets the point saved for Bengaluru.
  await expect(city.getByRole("heading", { name: "Across the town" })).toBeVisible();
  await expect(city.getByText("Fixture Pharmacy")).toBeVisible();
  await expect(city.getByRole("button", { name: "3 km", exact: true })).toHaveCount(0);
  expect(requests.at(-1)).not.toHaveProperty("lat");
});

test("neighbourhood keywords preserve area and category constraints", () => {
  const row = { name: "Blue", area: "Hoodi", category: "pharmacies" };
  for (const query of ["medical shop near Hoodi", "pharamcy Hoodi", "chemist near me",
    "మందుల షాపు Hoodi", "ಮೆಡಿಕಲ್ ಸ್ಟೋರ್ Hoodi", "PHARMACYY", "pharmcy"]) {
    expect(placeMatcher(query)(row), query).toBe(true);
    expect(placeMatcher(query)({ ...row, category: "schools" }), query).toBe(false);
  }
  for (const query of ["near me", "chemist Whitefield", "pharmacy 87", "scools"]) {
    expect(placeMatcher(query)(row), query).toBe(false);
  }
  expect(placeMatcher("scools nearby")({ ...row, category: "schools" })).toBe(true);
});

test("distinguish the name of a bakery from an address fragment", () => {
  const row = { name: "Blue", area: "Kaveri Layout", category: "bakeries" };
  expect(placeMatcher("Kaveri Bakery")(row)).toBe(false);
  expect(placeMatcher("bakery near Kaveri")(row)).toBe(true);
  expect(placeMatcher("Kaveri Layout bakery")(row)).toBe(true);
  expect(placeMatcher("Kaveri Bakery")({ ...row, name: "Kavery Bakery" }, ["Kaveri Bakery"])).toBe(true);
});

test("search respects posted hours and restores unknown hours when cleared", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T06:30:00Z"));
  await askForEverything(page);
  await page.route("**/api/location", async route => {
    const original = await route.fetch();
    await route.fulfill({ json: { ...await original.json(), status: "published" } });
  });
  const requests: boolean[] = [];
  await page.route("**/api/places?**", route => route.fulfill({ json: { items: [], total: 0 } }));
  await page.route("**/api/city-search", route => {
    requests.push(route.request().postDataJSON().with_hours);
    const base = { category: "Food", area: "Example", lat: 13, lon: 77, metres: null };
    return route.fulfill({ json: { items: [
      { ...base, id: "day", name: "Day fixture", hours: "09:00-18:00" },
      { ...base, id: "night", name: "Night fixture", hours: "19:00-01:00" },
      { ...base, id: "unknown", name: "Unknown fixture" },
    ] } });
  });
  await page.goto("/bengaluru/search?q=Khaaja+Chowk&lang=en");
  const local = page.getByTestId("kodigehalli-hits");
  const city = page.getByTestId("city-search");
  await expect(local).toContainText("Open · till 11 pm");
  await expect(city.getByRole("link")).toHaveCount(3);
  await expect(city).toContainText("Closed · opens 7 pm");
  const toggle = page.getByRole("button", { name: "Open now", exact: true });
  await toggle.click();
  await expect(city.getByRole("link")).toHaveCount(1);
  await expect(city).toContainText("Day fixture");
  await expect(local).toContainText("Khaaja Chowk");
  expect(requests).toContain(true);
  await toggle.click();
  await expect(city.getByRole("link")).toHaveCount(3);
});

test("duplicate detection needs an ID or both a matching name and close position", () => {
  const point = { id: "a", name: "Blue-Mart", lat: 13, lon: 77 };
  expect(alreadyShown({ id: "a", name: "Blue" }, [point])).toBe(true);
  expect(alreadyShown({ name: "Blue Mart", lat: 13.0001, lon: 77 }, [point])).toBe(true);
  expect(alreadyShown({ name: "Blue Mart", lat: 13.01, lon: 77 }, [point])).toBe(false);
  expect(alreadyShown({ name: "Blue Mart" }, [point])).toBe(false);
  expect(alreadyShown({ name: "Green Mart", lat: 13, lon: 77 }, [point])).toBe(false);
});

test("daily AM/PM ranges respect noon, midnight and malformed schedules", () => {
  const schedule = "Monday–Sunday: 10:00 AM – 10:00 PM";
  expect(openLabel(schedule, false, 599)?.open).toBe(false);
  expect(openLabel(schedule, false, 600)?.open).toBe(true);
  expect(openLabel(schedule, false, 1320)?.open).toBe(false);
  expect(openLabel("Monday-Sunday: 12:00 PM - 12:00 AM", false, 720)?.open).toBe(true);
  expect(openLabel("Monday-Sunday: 12:00 PM - 12:00 AM", false, 0)?.open).toBe(false);
  expect(openLabel("Monday-Sunday: 10:00 - 10:00 PM", false, 600)).toBeNull();
});

test("a resident alias shows the landmark without an invented distance", async ({ page }) => {
  await page.goto("/bengaluru/search?q=" + encodeURIComponent("ಕ್ಯೂ ಮಾರ್ಟ್") + "&lang=en");
  const tip = page.getByTestId("kodigehalli-hits").getByRole("link", { name: /Q-Mart/ });
  await expect(tip).toContainText("Opposite Sowmya Sankalp Apartment");
  await expect(tip).not.toContainText("within 100 m");
  await expect(tip).not.toHaveAttribute("href", /radius=/);
  await page.goto("/bengaluru/search?q=The+Daily+Shop&lang=en");
  await expect(page.getByTestId("kodigehalli-hits")).toContainText("ValueBasket");
});

test("phone previews of published search controls and local matches", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T06:30:00Z"));
  const local = page.getByTestId("kodigehalli-hits");
  for (const [query, name, file] of [
    ["Q Mart", "Q-Mart", "Q-Mart"],
    ["The Daily Shop", "ValueBasket", "ValueBasket"],
    ["Khaaja Chowk", "Khaaja Chowk", "Open-now"],
  ]) {
    await page.goto("/bengaluru/search?q=" + encodeURIComponent(query) + "&lang=en");
    await expect(local).toContainText(name);
    if (file === "Open-now") {
      await page.getByRole("button", { name: "Open now", exact: true }).click();
      await expect(local).toContainText("Open · till 11 pm");
    }
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    await page.screenshot({ path: "search-previews/" + file + ".png", animations: "disabled", scale: "css" });
  }
});

const publishedCity = async (page: import("@playwright/test").Page) => {
  await askForEverything(page);
  await page.route("**/api/location", async route => {
    const original = await route.fetch();
    await route.fulfill({ json: { ...await original.json(), status: "published" } });
  });
};

test("recent searches stay on the phone and can be cleared", async ({ page }) => {
  await page.goto("/bengaluru/search?lang=en");
  const form = page.getByRole("main").getByRole("search");
  const box = form.getByRole("combobox");
  const button = form.getByRole("button", { name: "Search", exact: true });
  for (const q of ["Bakery", "Khaaja Chowk", "bakery", "9876543210"]) {
    await box.fill(q);
    await button.click();
    await expect(page).toHaveURL(new RegExp("q=" + q.replace(" ", "(%20|\\+)")));
  }
  await box.fill("");
  await box.focus();
  const list = page.getByRole("listbox", { name: "Recent searches" });
  await expect(list.getByRole("option")).toHaveText([/bakery/, /Khaaja Chowk/, /Clear recent searches/]); // no repeat, no phone number
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/q=Khaaja/);
  // Another town keeps its own list.
  await page.goto("/search?lang=en");
  await box.focus();
  await expect(list).toHaveCount(0);
  await page.goto("/bengaluru/search?lang=en");
  await box.focus();
  await list.getByRole("option", { name: "Clear recent searches" }).click();
  await expect(list).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("mana-ooru-recent")))).toEqual([]);
  await box.fill("Bakery");
  await button.click();
  await page.goto("/bengaluru/delete-my-data?lang=en");
  await page.getByRole("button", { name: "Clear my searches" }).click();
  await expect(page.getByText("Your recent searches are cleared.")).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("mana-ooru-recent")))).toEqual([]);
});

test("similar names say so, and an empty search offers a way on", async ({ page }) => {
  await publishedCity(page);
  await page.route("**/api/city-search", route => {
    const { q, km } = route.request().postDataJSON();
    const hit = { id: "a", name: "Apollo Fixture", category: "Pharmacies", area: "Example", lat: 13.02, lon: 77.73, metres: null, similar: true };
    return route.fulfill({ json: { items: q === "apolo" && !km ? [hit] : [] } });
  });
  await page.goto("/bengaluru/search?q=apolo&lang=en");
  const city = page.getByTestId("city-search");
  await expect(city).toContainText("These names sound similar");
  await city.getByRole("button", { name: "2 km", exact: true }).click();
  await city.getByRole("button", { name: "Search all areas" }).click();
  await expect(city).toContainText("Apollo Fixture");
  await page.goto("/bengaluru/search?q=zzqqxx&lang=en");
  await page.getByRole("link", { name: "Medical shop" }).click();
  await expect(page).toHaveURL(/q=Medical%20shop/);
  await expect(page.getByTestId("kodigehalli-hits").getByRole("link").first()).toBeVisible();
});

test("without a connection the bundled places still come up", async ({ page }) => {
  await publishedCity(page);
  await page.route("**/api/city-search", route => route.abort("internetdisconnected"));
  await page.goto("/bengaluru/search?q=Khaaja+Chowk&lang=en");
  await expect(page.getByTestId("kodigehalli-hits")).toContainText("Khaaja Chowk");
  await expect(page.getByTestId("city-search")).toContainText("City search unavailable");
});

test("the phone reads everyday words like the server", () => {
  const row = { name: "Blue", area: "Hoodi", category: "pharmacies" };
  for (const query of ["mandula dukanam", "medicalshop", "where can i buy medicines", "ಔಷಧಿ ಅಂಗಡಿ"]) expect(placeMatcher(query)(row), query).toBe(true);
  expect(placeMatcher("barber shop")({ ...row, category: "salons" })).toBe(true);
  expect(placeMatcher("blue shop")({ ...row, name: "Blue Shop" })).toBe(true);
});

test("typing the next search while the last one is still opening keeps what was typed", async ({ page }) => {
  await page.goto("/bengaluru/search?lang=en");
  const box = page.getByRole("main").getByRole("search").getByRole("combobox");
  await box.fill("bakery");
  // Type at the very moment the address changes, before the page for it is drawn.
  await box.evaluate((el: HTMLInputElement) => {
    const push = history.pushState.bind(history);
    history.pushState = (...a: Parameters<typeof push>) => {
      push(...a);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, "temple");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
  });
  await box.press("Enter");
  await expect(page).toHaveURL(/q=bakery/);
  await expect(page.getByTestId("kodigehalli-hits").getByRole("link").first()).toBeVisible();
  await expect(box).toHaveValue("temple");
});

test("the list stays open when the box is used again straight away", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mana-ooru-recent:bengaluru", JSON.stringify(["bakery"])));
  await page.goto("/bengaluru/search?lang=en");
  const box = page.getByRole("main").getByRole("search").getByRole("combobox");
  await box.focus();
  await box.evaluate((el: HTMLInputElement) => { el.blur(); el.focus(); });
  await page.waitForTimeout(400);
  await expect(page.getByRole("listbox", { name: "Recent searches" })).toBeVisible();
});
