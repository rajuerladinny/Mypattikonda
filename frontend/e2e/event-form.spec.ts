import { expect, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* Sending an event: mostly taps, a preview, and the day and time reach the server as India's time. */
const at = async (page: import("@playwright/test").Page, day: string) => { await freshStart(page); await page.clock.setFixedTime(new Date(`${day}T10:00:00+05:30`)); };

test("a festival event is sent with taps for the day and the time", async ({ page }) => {
  await at(page, "2027-01-05");
  const log = watchErrors(page);
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/events/submit", (r) => { sent.push(r.request().postDataJSON()); return r.fulfill({ status: 201, json: { reference: "PTK-SAMPLE" } }); });
  await page.goto("/events/submit?lang=en");
  await page.getByRole("button", { name: "Sports" }).click();
  await page.getByLabel("Event name").fill("SAMPLE kabaddi match");
  await page.getByLabel("Where").fill("SAMPLE ground");
  await page.getByLabel(/Your phone or email/).fill("9000000000");
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByRole("alert")).toHaveText("Choose the day.");
  await page.getByRole("button", { name: /^Kanuma/ }).click();
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByRole("alert")).toHaveText("Choose the time.");
  await page.getByRole("button", { name: "4:00 pm" }).click();
  await expect(page.getByTestId("event-preview")).toContainText(/SAMPLE kabaddi match.*16 Jan.*4:00 pm.*SAMPLE ground/);
  expect(sent).toEqual([]);
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByRole("status")).toContainText("PTK-SAMPLE");
  expect(sent).toEqual([{ kind: "sports", title: "SAMPLE kabaddi match", starts_at: "2027-01-16T16:00:00+05:30", venue: "SAMPLE ground", description: null, contact: "9000000000", website: null }]);
  log.check();
});

test("another day and time can be typed, and the real server accepts it", async ({ page }) => {
  await freshStart(page);
  await page.goto("/events/submit?lang=en");
  await page.getByLabel("Event name").fill("SAMPLE school day");
  await page.getByLabel("Where").fill("SAMPLE school");
  await page.getByLabel(/Your phone or email/).fill("9000000000");
  await page.getByRole("button", { name: "Another day" }).click();
  await page.locator('input[type="date"]').fill(new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Another time" }).click();
  await page.locator('input[type="time"]').fill("11:30");
  await expect(page.getByTestId("event-preview")).toContainText("11:30 am");
  await page.getByText("Add more details").click();
  await page.getByLabel("Details", { exact: true }).fill("SAMPLE details");
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByRole("status")).toContainText("PTK-");
  await page.goto("/events?lang=en");
  await expect(page.getByText("SAMPLE school day")).toHaveCount(0); // a draft until an editor approves it
});

test("festival days go away after the festival, and the form fits small phones in every language", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [day, path, shown] of [["2027-01-05", "/events/submit?lang=te", "భోగి"], ["2027-01-05", "/bengaluru/events/submit?lang=kn", "ಭೋಗಿ"], ["2027-01-20", "/events/submit?lang=en", ""]]) {
    await at(page, day);
    await page.goto(path);
    await expect(page.locator(".ev-kinds button")).toHaveCount(6);
    if (shown) await expect(page.locator(".ev-picks").first()).toContainText(shown);
    else await expect(page.locator(".ev-picks").first().getByRole("button")).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});
