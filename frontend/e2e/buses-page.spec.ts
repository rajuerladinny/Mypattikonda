import { expect, test, type Page } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* The top of a town's Buses page: its bus stand, where people go from it and the railway station, in every town. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("the bus stand, the roads and the station come first, with no promise of times", async ({ page }) => {
  const w = watchErrors(page);
  const asked: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/buses/page")) asked.push(r.url()); });
  await page.goto("/buses?lang=en");
  await expect(page).toHaveTitle(/Pattikonda bus stand: distances to Guntakal, Adoni, Gooty/);
  await expect(page.locator("h1")).toHaveText("Buses from Pattikonda");
  const stand = page.getByTestId("bus-stand");
  await expect(stand).toContainText("Pattikonda RTC bus stand");
  await expect(stand).toContainText("≈ 300 m from the town centre");
  await expect(stand.getByRole("link", { name: "Open the route" })).toHaveAttribute("href", /destination=15\.39426%2C77\.49843/);
  await expect(page.getByTestId("station-to-bus-stand")).toContainText("Guntakal Junction (GTL)");
  await expect(page.locator(".bus-board")).toHaveCount(0);
  await expect(page.locator(".bus-go-next")).toHaveCount(0);
  expect(asked).toEqual([]); // the page carries this answer itself
  await page.getByTestId("where-to").getByRole("link", { name: /Gooty 37 km/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pattikonda to Gooty distance");
  await expect(page.getByRole("link", { name: /Pattikonda to Gooty buses/ })).toBeVisible(); // and the bus page of that road
  w.check();
});

test("every town shows what it has, on a small phone too", async ({ page }) => {
  const w = watchErrors(page);
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [town, name, km] of [["adoni", "ఆదోని ఆర్టీసీ బస్టాండ్", "2.1"], ["guntakal", "గుంతకల్లు ఆర్టీసీ బస్టాండ్", "1.9"], ["gooty", "గుత్తి ఆర్టీసీ బస్టాండ్", "4.5"],
    ["kurnool", "కర్నూలు ఆర్టీసీ బస్టాండ్", "1.1"], ["anantapur", "అనంతపురం ఆర్టీసీ బస్టాండ్", "1.3"]]) {
    await page.goto(`/${town}/buses?lang=te`);
    await expect(page.getByTestId("bus-stand"), town).toContainText(name);
    await expect(page.getByTestId("where-to").locator("li").first(), town).toContainText("కి.మీ.");
    await expect(page.getByTestId("station-to-bus-stand"), town).toContainText(km);
    await fits(page);
  }
  await page.goto("/bengaluru/buses?lang=kn"); // several bus stations and none measured: no guess, and its own parts stay
  await expect(page.getByRole("link", { name: "Namma BMTC ↗" })).toBeVisible();
  await expect(page.getByTestId("bus-stand")).toHaveCount(0);
  await fits(page);
  w.check();
});

test("how far the stand is from the reader, in the town and far from it", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 15.3954, longitude: 77.5014 });
  await page.goto("/buses?lang=en");
  const stand = page.getByTestId("bus-stand");
  await stand.getByRole("button", { name: "How far from me?" }).click();
  await expect(stand).toContainText("≈ 300 m from you");
  await context.setGeolocation({ latitude: 17.385, longitude: 78.4867 });
  await stand.getByRole("button", { name: "How far from me?" }).click();
  await expect(stand).toContainText(/≈ 24\d\.\d km from you/);
});

test("the location refused says so and keeps the page", async ({ page, context }) => {
  await context.clearPermissions();
  await page.goto("/buses?lang=en");
  await page.getByRole("button", { name: "How far from me?" }).click();
  await expect(page.getByRole("alert")).toContainText("Couldn't get your location");
  await expect(page.getByTestId("bus-stand")).toContainText("from the town centre");
});

test("the form for a bus time opens in its place", async ({ page }) => {
  await page.goto("/gooty/buses?lang=en");
  await expect(page.getByLabel("Leaves at")).toHaveCount(0);
  await page.getByRole("button", { name: /Know a bus time\?/ }).click();
  await expect(page.getByLabel("Bus to")).toBeVisible();
  await expect(page.getByLabel("Leaves at")).toBeVisible();
});

test("with times, the next buses come before the places and each place gives its own", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-29T09:00:00+05:30"));
  const bus = (id: number, time: string) => ({ id, time, type: "pv", type_en: "Palle Velugu", type_te: "పల్లె వెలుగు", women_free: true, via: null, service_no: null, days: [], note: null });
  await page.route("**/api/buses/board*", (r) => r.fulfill({ json: { now: "", weekday: 1, routes: [{ slug: "pattikonda-to-gooty", origin: "Pattikonda", origin_te: null, destination: "Gooty",
    destination_te: "గుత్తి", boarding_point: "x", operator: "x", last_checked: null, travel_minutes: 60, departures: [bus(1, "07:15"), bus(2, "10:30")] }] } }));
  await page.goto("/buses?lang=en");
  await expect(page.locator(".bus-board")).toContainText("10:30");
  const next = page.getByTestId("where-to").getByRole("link", { name: /Next 10:30/ });
  await expect(next).toHaveAttribute("href", "/buses/pattikonda-to-gooty");
  const [board, places] = await Promise.all([page.locator(".bus-board").boundingBox(), page.getByTestId("where-to").boundingBox()]);
  expect(board!.y).toBeLessThan(places!.y);
});
