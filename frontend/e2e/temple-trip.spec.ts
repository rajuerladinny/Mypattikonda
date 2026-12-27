import { expect, test } from "@playwright/test";
import { arrival, drive, during, indiaToday, readPlan } from "../src/components/templeTrip";
import { freshStart, watchErrors } from "./helpers";

const daily = (...t: [string, string][]) => t.map(([opens, closes]) => ({ days: [0, 1, 2, 3, 4, 5, 6], opens, closes }));

test("trip sums: distance, arrival, festival days and bad links", () => {
  expect(drive(100, null)).toEqual({ road: 130, checked: false, least: 135, most: 195 });
  expect(drive(100, 120)).toMatchObject({ road: 120, checked: true, least: 120, most: 180 });
  const hours = daily(["06:00", "14:00"], ["16:00", "20:30"]), at = (h: number, m = 0) => h * 60 + m;
  expect(arrival(hours, "2026-12-24", at(7), at(9))).toBe("open");
  expect(arrival(hours, "2026-12-24", at(5), at(7))).toBe("early");
  expect(arrival(hours, "2026-12-24", at(13), at(15))).toBe("gap");
  expect(arrival(hours, "2026-12-24", at(19), at(21))).toBe("past");
  expect(arrival(hours, "2026-12-24", at(25), at(27))).toBe("past");
  expect(arrival([], "2026-12-24", at(7), at(9))).toBe("unknown");
  // Thursday 24 December 2026 is day 3 when Monday is 0.
  expect(arrival([{ days: [3], opens: "06:00", closes: "20:00" }], "2026-12-24", at(7), at(9))).toBe("open");
  expect(arrival([{ days: [4], opens: "06:00", closes: "20:00" }], "2026-12-24", at(7), at(9))).toBe("past");
  const days = [{ first: "2026-12-20", last: "2026-12-29" }];
  expect(during(days, "2026-12-29", 1, "2026-12-29")).toHaveLength(1);
  expect(during(days, "2026-12-30", 1, "2026-12-29")).toHaveLength(0);
  expect(during(days, "2026-12-29", 1, "2026-12-30")).toHaveLength(0); // over in India
  expect(during(days, "2026-12-18", 3, "2026-12-18")).toHaveLength(1);
  // 18:30 UTC is midnight in India.
  expect(indiaToday(Date.parse("2026-12-29T18:29:59Z"))).toBe("2026-12-29");
  expect(indiaToday(Date.parse("2026-12-29T18:30:00Z"))).toBe("2026-12-30");
  expect(readPlan(new URLSearchParams("t=x&d=2026-02-31&n=9&by=ship&at=29:00"), "2026-12-22")).toEqual({ temple: "mantralayam", date: "2026-12-23", days: 1, by: "car", at: "05:00" });
});

test("a family plans a trip, and the link opens the same plan without their costs", async ({ page, context }) => {
  await freshStart(page);
  const watch = watchErrors(page);
  await page.goto("/pilgrimage?lang=en");
  await page.locator("article", { hasText: "Srisailam" }).getByRole("link", { name: /Plan this trip/ }).click();
  const plan = page.getByTestId("temple-plan");
  await expect(plan).toContainText("tiger reserve");
  await page.getByLabel("How long").selectOption("2");
  await expect(plan).toContainText("We can't see whether rooms are free");
  await expect(plan).toContainText(/Our estimate from the straight-line distance|40–60 km an hour/);
  await expect(plan).toContainText("6:00 am – 3:30 pm, 6:00 pm – 10:00 pm");
  await expect(plan).toContainText("From the government's tourism site, not the temple");
  await page.getByLabel("Trouble with steps").check();
  await expect(plan).toContainText("no checked details on ramps");
  await expect(plan).toContainText("We don't guess prices");
  await page.getByLabel("People", { exact: true }).fill("4");
  await page.getByLabel(/Fuel or fares/).fill("3000");
  await page.getByLabel(/Rooms per night/).fill("1500");
  await page.getByLabel(/Food, each/).fill("200");
  await expect(page.getByTestId("trip-cost")).toContainText("₹6,100"); // 3000 + 1500 + 200 x 4 people x 2 days
  await expect(page.getByTestId("trip-cost")).toContainText("₹1,525 each");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(page.url()).not.toMatch(/3000|1500|steps/);
  const other = await (await context.browser()!.newContext()).newPage();
  await other.goto(page.url());
  await expect(other.getByLabel("How long")).toHaveValue("2");
  await expect(other.getByRole("combobox", { name: /^Temple/ })).toHaveValue("srisailam");
  await expect(other.getByLabel(/Fuel or fares/)).toHaveValue("");
  await other.context().close();
  await page.getByLabel("Going by").selectOption("bus");
  await expect(plan).not.toContainText("40–60 km");
  watch.check();
});

test("an old link asks for a new date", async ({ page }) => {
  await freshStart(page);
  await page.goto("/temple-trip?t=yaganti&d=2026-01-05&lang=en");
  await expect(page.getByText("This date is over")).toBeVisible();
  await expect(page.getByTestId("temple-plan")).toHaveCount(0);
});

test("the newer temples say where hours come from, and say so when there are none", async ({ page }) => {
  await freshStart(page);
  await page.goto("/pilgrimage?lang=en");
  await expect(page.getByRole("link", { name: /Plan this trip/ })).toHaveCount(10);
  await page.locator("article", { hasText: "Srikalahasti" }).getByRole("link", { name: /Plan this trip/ }).click();
  const plan = page.getByTestId("temple-plan"), temple = page.getByRole("combobox", { name: /^Temple/ });
  await expect(plan).toContainText("We have no checked hours.");
  await expect(plan.getByRole("link", { name: /Temple office/ })).toHaveAttribute("href", "tel:08578222240");
  await temple.selectOption("arunachalam");
  await expect(plan).toContainText("From the temple's own site");
  await expect(plan).toContainText("about 14 km");
  await temple.selectOption("lepakshi");
  await expect(plan).toContainText("From the government's tourism site, not the temple");
  await temple.selectOption("ahobilam");
  await expect(plan).toContainText("Upper Ahobilam: 7:00 am – 1:00 pm, 2:00 – 7:00 pm");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
