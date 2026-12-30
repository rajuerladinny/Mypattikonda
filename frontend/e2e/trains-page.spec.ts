import { expect, test, type Page } from "@playwright/test";
import { askForEverything, freshStart, watchErrors } from "./helpers";

/* The Trains page, on a Wednesday at 4:15 pm. Trains and times are made up. */
const at = "2026-12-30T16:15:00+05:30";
const train = (id: number, name: string, destination: string, departs: string, goes: object[], more = {}) =>
  ({ id, number: String(10000 + id), name, name_te: null, origin: "Start", destination, arrives: null, departs, days: [], platform: null, note: null, goes, ...more });
const hyd = (place: string, time: string, day = 0) => ({ to: "hyderabad", place, at: time, day });
const station = (code: string, name: string, more: object) => ({ code, slug: null, name_en: name, name_te: name, lat: 15.1, lon: 77.3, own: false, km: 33, walk_km: null, from_road: 2,
  town_en: null, town_te: null, today: 0, next: null, ...more });
const guntakal = station("GTL", "Guntakal Junction", { slug: "pattikonda-to-guntakal", town_en: "Guntakal", town_te: "గుంతకల్లు", today: 4, next: "2026-12-30T16:40:00+05:30" });
const adoni = station("AD", "Adoni", { slug: "pattikonda-to-adoni", km: 35, town_en: "Adoni", town_te: "ఆదోని" });
const full = { own_station: false, station: guntakal, stations: [guntakal, adoni], checked: "2026-12-30",
  trains: [train(3, "Sample Fast", "Secunderabad", "05:20", [hyd("Secunderabad", "12:10")]), train(1, "Sample Express", "Hyderabad", "16:40", [hyd("Hyderabad", "23:55")], { platform: "3" }),
    train(9, "Test Weekly", "Hyderabad", "20:10", [hyd("Hyderabad", "03:20", 1)], { days: [6] }), train(2, "Example Mail", "Hyderabad", "17:50", [hyd("Hyderabad", "00:30", 1)])],
  places: [{ key: "hyderabad", name_en: "Hyderabad", name_te: "హైదరాబాద్", trains: 4 }] };
const none = { ...full, station: adoni, trains: [], places: [], checked: null };

async function open(page: Page, path: string) {
  await freshStart(page);
  await page.clock.setFixedTime(new Date(at));
  await askForEverything(page);
  await page.route(/\/api\/trains\/page/, (r) => r.fulfill({ json: r.request().url().includes("station=AD") ? none : full }));
  await page.goto(path);
}

test("a town without a station: the ones nearby, the next train and when to leave home", async ({ page }) => {
  const w = watchErrors(page);
  await open(page, "/trains?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Trains near Pattikonda");
  await expect(page.getByTestId("next-train")).toContainText(/in 25 min.*4:40 pm.*Sample Express · 10001.*Reaches Hyderabad 11:55 pm.*Platform 3/is);
  await expect(page.getByTestId("reach")).toContainText(/Example Mail.*5:50 pm.*55 min.*Leave Pattikonda by.*4:25 pm/is); // the 4:40 can't be caught any more
  await page.getByTestId("stations").getByRole("link", { name: /Adoni/ }).click();
  await expect(page).toHaveURL(/station=AD/);
  await expect(page.getByTestId("next-train")).toContainText("Train times are coming");
  await expect(page.getByTestId("reach")).toHaveCount(0);
  w.check();
});

test("the trains to one place: left, next, not today, and the days of a weekly train", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await open(page, "/trains?lang=en");
  await page.getByTestId("train-places").getByRole("link", { name: /Hyderabad/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guntakal to Hyderabad");
  const rows = page.getByTestId("train-list").getByRole("listitem");
  await expect(rows).toHaveText([/5:20 am.*Reaches Secunderabad 12:10 pm.*left/is, /4:40 pm.*next/is, /5:50 pm.*12:30 am next day/is, /8:10 pm.*not today/is]);
  await expect(page.getByText("Sample Express · 7 h 15 min")).toHaveCount(0);
  await expect(page.locator(".market-facts")).toContainText(/Example Mail · 6 h 40 min.*5:20 am.*8:10 pm/is);
  await page.getByRole("button", { name: "Tomorrow" }).click();
  await expect(rows).toHaveCount(3);
  await page.getByRole("button", { name: "Any day" }).click();
  await expect(page.locator(".train-week .on")).toHaveText("Sun");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("link", { name: /All trains from Guntakal/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Trains near Pattikonda");
});

test("in Telugu the places are in Telugu, and without trains nothing is promised", async ({ page }) => {
  await open(page, "/trains?lang=te");
  await expect(page.getByTestId("next-train")).toContainText("హైదరాబాద్");
  await page.unroute(/\/api\/trains\/page/);
  await page.goto("/guntakal/trains?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Trains from Guntakal");
  await expect(page.getByTestId("next-train")).toContainText("Train times are coming");
  await expect(page.getByTestId("stations")).not.toContainText("Guntakal");
});
