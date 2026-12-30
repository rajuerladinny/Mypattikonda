import { expect, test } from "@playwright/test";
import { askForEverything } from "./helpers";

/* The weather and timings pages say what matters now. The forecast is made up: tests must not depend on the sky. */

const DAYS = ["28", "29", "30"].map((d, n) => ({ date: `2026-12-${d}`, min_c: 20 + n, max_c: 25 + n * 3, rain_mm: n === 1 ? 2.4 : 0, rain_prob: null, symbol: "clearsky_day" }));
const forecast = (fetched_at: string, symbol: string) => ({ current: { temp_c: 25, humidity: 50, wind_kmh: 9, symbol }, days: DAYS, rain_alert: null, warnings: [],
  line: { en: "Some rain likely in Pattikonda on Tue 29.", te: "వర్షం పడే అవకాశం: మంగళ 29.", kn: "ಮಳೆ ಸಾಧ್ಯತೆ ಮಂಗಳ 29." }, fetched_at, attribution: "Test", stale: false });

test("in the evening today's row gives only the night's low, not a high the day has passed", async ({ page }) => {
  await askForEverything(page);
  const late = forecast("2026-12-28T20:00:00+05:30", "clearsky_night");
  let body = { ...late, days: late.days.map((d, n) => (n ? d : { ...d, rest: true })) }; // only the hours left (backend weather.py)
  await page.clock.setFixedTime(new Date("2026-12-28T20:05:00+05:30"));
  await page.route("**/api/weather*", (r) => r.fulfill({ json: body }));
  await page.goto("/weather?lang=en");
  const card = page.getByTestId("week-weather"), rows = card.locator(".day-week li");
  await expect(card.locator(".day-say")).toHaveText("Some rain likely in Pattikonda on Tue 29.");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("down to 20°");
  await expect(rows.first()).not.toContainText("25°");
  await expect(card.locator(".day-now")).toContainText("🌙");
  // A clear-sky symbol on a day with rain would contradict the line under it.
  await expect(rows.nth(1)).toContainText("Rain 2.4 mm");
  await expect(rows.nth(1).getByRole("img", { name: "Light rain" })).toBeVisible();

  body = forecast("2026-12-28T08:00:00+05:30", "clearsky_day");
  await page.clock.setFixedTime(new Date("2026-12-28T08:05:00+05:30"));
  await page.reload();
  await expect(rows.first()).toContainText("Today");
  await expect(rows.first()).toContainText("25°");
});

test("the timings page says whether Rahu kalam is on now", async ({ page }) => {
  const P = (start: string, end: string) => ({ start, end });
  const day = (date: string, weekday: number, rahu: { start: string; end: string }) => ({ date, weekday, sunrise: "06:44", sunset: "17:57", noon: "12:20", day_length: "11:13",
    rahu, yamagandam: P("10:56", "12:21"), gulika: P("13:45", "15:09") });
  await askForEverything(page);
  await page.route("**/api/timings*", (r) => r.fulfill({ json: { town: "Pattikonda", days: [day("2026-12-28", 0, P("08:08", "09:32")), day("2026-12-29", 1, P("15:09", "16:33"))] } }));
  const state = page.locator(".day-state");
  for (const [at, says] of [["06:20", "Starts in 1 h 48 min"], ["08:40", "On now, ends in 52 min"], ["20:00", "Over for today · Tuesday: 3:09 pm"]]) {
    await page.clock.setFixedTime(new Date(`2026-12-28T${at}:00+05:30`));
    await page.goto("/timings?lang=en");
    await expect(state).toHaveText(says);
  }
  await expect(page.locator(".day-time")).toHaveText("8:08 am – 9:32 am");
});
