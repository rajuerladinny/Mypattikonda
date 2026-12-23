import { expect, test } from "@playwright/test";
import { askForEverything } from "./helpers";

/* "This week" writes itself every Monday: it is found from the home page, reads well on a phone and is sent on as it stands. */

const digest = { id: 1, week_start: "2026-12-21", status: "published", published_at: "2026-12-21T05:10:00+05:30", by_site: true,
  text_en: "📰 *This week in Pattikonda* (Mon 21 – Sun 27)\n\n⏳ *Last dates*\nThu 31 Dec:\n• Sample scholarship\nhttps://mana-ooru.com/deadlines",
  text_te: "📰 *ఈ వారం పత్తికొండ* (సోమ 21 – ఆది 27)\n\n⏳ *చివరి తేదీలు*\nగురు 31 డిసెంబర్:\n• నమూనా స్కాలర్‌షిప్" };

test("this week's page says the site wrote it and sends the same words on", async ({ page }) => {
  await page.route("**/api/this-week*", (r) => r.fulfill({ json: { digest, weeks: [digest.week_start] } }));
  await page.goto("/this-week?lang=en");
  const box = page.locator("article");
  await expect(box).toContainText("Sample scholarship");
  await expect(box.getByRole("link", { name: "https://mana-ooru.com/deadlines" })).toBeVisible();
  await expect(box).toContainText("Put together by the site");
  const sent = new URL((await box.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href"))!).searchParams.get("text");
  expect(sent).toBe(digest.text_en);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.unroute("**/api/this-week*");
  await page.route("**/api/this-week*", (r) => r.fulfill({ json: { digest: { ...digest, by_site: false }, weeks: [digest.week_start] } }));
  await page.goto("/this-week?lang=te");
  await expect(box).toContainText("నమూనా స్కాలర్‌షిప్");
  await expect(box).not.toContainText("సైటే"); // an editor's own words
});

test("the home page leads to this week only when there is one", async ({ page, request }) => {
  const filled = (await (await request.get("/api/sections", { headers: { "X-Location": "pattikonda" } })).json()) as Record<string, number>;
  await askForEverything(page);
  for (const n of [1, 0]) {
    await page.unroute("**/api/sections*");
    await page.route("**/api/sections*", (r) => r.fulfill({ json: { ...filled, this_week: n } }));
    const loaded = page.waitForResponse("**/api/sections*");
    await page.goto("/?lang=en");
    await loaded;
    await expect(page.locator('a[href^="/timings"]').first()).toBeVisible();
    await expect(page.getByRole("link", { name: "This week in Pattikonda" })).toHaveCount(n);
  }
});

test("one tap asks for the Sunday message and keeps the alerts the phone already had", async ({ page }) => {
  await page.addInitScript(() => { // a phone that allows notifications and already has alerts
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/test", toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/test", keys: { auth: "a".repeat(16), p256dh: "b".repeat(60) } }) };
    const reg = { pushManager: { getSubscription: async () => sub } };
    Object.defineProperty(navigator.serviceWorker, "getRegistration", { value: async () => reg });
    Object.defineProperty(navigator.serviceWorker, "ready", { value: Promise.resolve(reg) });
    Notification.requestPermission = async () => "granted";
  });
  let asked: string[] = [];
  await page.route("**/api/push/status", (r) => r.fulfill({ json: { subscribed: true, topics: ["notices"], lang: "en", area: null } }));
  await page.route("**/api/push/subscribe", (r) => { asked = r.request().postDataJSON().topics; return r.fulfill({ status: 204 }); });
  await page.route("**/api/this-week*", (r) => r.fulfill({ json: { digest, weeks: [digest.week_start] } }));
  await page.goto("/this-week?lang=en");
  await page.getByRole("button", { name: "Tell me every Sunday" }).click();
  await expect(page.getByText("On: one message every Sunday evening")).toBeVisible();
  expect(asked).toEqual(["notices", "week"]);
});
