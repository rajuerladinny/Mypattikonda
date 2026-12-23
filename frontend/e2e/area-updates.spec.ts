import { test, expect, type Page } from "@playwright/test";
import { askForEverything, watchErrors } from "./helpers";

const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const whitefield = { slug: "whitefield", name_en: "Whitefield", name_te: "ವೈಟ್‌ಫೀಲ್ಡ್" };
const base = { area: null, title_te: null, body_en: null, body_te: null, place: null, expiry_given: true, upcoming: false,
  source_kind: "editor", source: null, url: "/notices", token: null, report_id: null };
const sample = () => [
  { ...base, id: "n1", group: "outage", kind: "power", area: whitefield, title_en: "SAMPLE: power cut, 4th Cross", title_te: "ಮಾದರಿ: ವಿದ್ಯುತ್ ವ್ಯತ್ಯಯ",
    place: "4th Cross", at: at(-60), expires_at: at(120), source: "SAMPLE provider message", report_id: 1 },
  { ...base, id: "n2", group: "road", kind: "road", title_en: "SAMPLE: road closed for repair", at: at(-300), expires_at: at(9000), expiry_given: false,
    source_kind: "resident", report_id: 2 },
  { ...base, id: "n3", group: "outage", kind: "water", title_en: "SAMPLE: already over", at: at(-300), expires_at: at(-1) },
  { ...base, id: "c1", group: "clinic", kind: "token", area: whitefield, title_en: "SAMPLE Doctor", place: "SAMPLE clinic", at: at(-5), expires_at: at(300),
    source_kind: "clinic", token: { now: 14, state: "running", at: at(-5) }, url: "/doctors" },
  { ...base, id: "e1", group: "event", kind: "community", title_en: "SAMPLE: park clean-up", place: "Lake park", at: at(1500), expires_at: at(1680), upcoming: true, url: "/events" },
];

/** Stands in for the phone's push service and our saved choices, and records what the page asks for. */
async function fakePush(page: Page) {
  const saved = { topics: ["prices"] as string[], area: null as string | null, on: true };
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/sample", toJSON: () => ({ endpoint: sub.endpoint, keys: { p256dh: "x", auth: "y" } }),
      unsubscribe: async () => { sessionStorage.setItem("push-off", "1"); return true; } };
    const reg = { pushManager: { getSubscription: async () => (sessionStorage.getItem("push-off") ? null : sub), subscribe: async () => { sessionStorage.removeItem("push-off"); return sub; } } };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
      register: async () => reg, getRegistration: async () => reg, ready: Promise.resolve(reg), addEventListener() {}, removeEventListener() {}, controller: null } });
    w.PushManager = class {};
    w.Notification = class { static permission = "granted"; static requestPermission = async () => "granted"; };
  });
  await page.route("**/api/push/config", (r) => r.fulfill({ json: { public_key: "BAAA", topics: [] } }));
  await page.route("**/api/push/status", (r) => r.fulfill({ json: { subscribed: saved.on, topics: saved.topics, lang: "en", area: saved.area } }));
  await page.route("**/api/push/subscribe", (r) => { const b = r.request().postDataJSON(); Object.assign(saved, { topics: b.topics, area: b.area, on: true }); return r.fulfill({ status: 204 }); });
  await page.route("**/api/push/unsubscribe", (r) => { saved.on = false; return r.fulfill({ status: 204 }); });
  return saved;
}

test("one feed with source and end time, filtered by type and area", async ({ page }) => {
  const watch = watchErrors(page);
  const asked: (string | null)[] = [];
  await page.route("**/api/area-updates*", (r) => { asked.push(new URL(r.request().url()).searchParams.get("area"));
    return r.fulfill({ json: { updated_at: at(0), items: sample() } }); });
  await page.goto("/bengaluru/updates?lang=en");
  const items = page.getByTestId("au-item");
  await expect(items).toHaveCount(4); // the one that is over isn't shown, even if the phone still has it
  await expect(page.getByText("already over")).toHaveCount(0);
  await expect(items.first()).toContainText("Source: SAMPLE provider message");
  await expect(items.first()).toContainText("Ends");
  await expect(items.nth(1)).toContainText("No end time given");
  await expect(items.nth(1)).toContainText("a resident's report");
  await expect(items.nth(2)).toContainText("Token 14 now");
  await expect(page.getByRole("heading", { name: "In the next 7 days" })).toBeVisible();
  await expect(items.first().getByRole("button", { name: /Report/ })).toBeVisible();
  await page.getByRole("button", { name: /^Clinics/ }).click();
  await expect(items).toHaveCount(1);
  await expect(page).toHaveURL(/show=clinic/);
  await page.getByRole("button", { name: /^All/ }).click();
  await page.locator("#area-pick").selectOption("whitefield");
  await expect.poll(() => asked.at(-1)).toBe("whitefield");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(wide).toBeLessThanOrEqual(0);
  watch.check();
});

test("an update leaves the page when its time is up", async ({ page }) => {
  await page.clock.install();
  await page.route("**/api/area-updates*", (r) => r.fulfill({ json: { updated_at: at(0), items: [sample()[0]] } }));
  await page.goto("/bengaluru/updates?lang=en");
  await expect(page.getByTestId("au-item")).toHaveCount(1);
  await page.clock.fastForward("02:05:00");
  await expect(page.getByTestId("au-item")).toHaveCount(0);
  await expect(page.getByTestId("au-empty")).toContainText("doesn't mean there is no outage");
});

test("area alerts turn on, move and stop without touching other alerts", async ({ page }) => {
  const saved = await fakePush(page);
  await page.route("**/api/area-updates*", (r) => r.fulfill({ json: { updated_at: at(0), items: [] } }));
  await page.goto("/bengaluru/updates?lang=en");
  const box = page.getByTestId("au-alerts");
  await expect(box).toContainText("city-wide notices only");
  await page.locator("#area-pick").selectOption("whitefield");
  await box.getByRole("button", { name: "Turn on for Whitefield" }).click();
  await expect(box).toContainText("on for Whitefield");
  expect(saved).toMatchObject({ topics: ["prices", "notices"], area: "whitefield" });
  await page.locator("#area-pick").selectOption("jayanagar");
  await expect(box).toContainText("on for Whitefield"); // still true until the phone is moved
  await box.getByRole("button", { name: "Switch to Jayanagar" }).click();
  await expect(box).toContainText("on for Jayanagar");
  expect(saved.area).toBe("jayanagar");
  await box.getByRole("button", { name: "Stop these alerts" }).click();
  await expect(box.getByRole("button", { name: "Turn on for Jayanagar" })).toBeVisible();
  expect(saved).toMatchObject({ topics: ["prices"], on: true }); // the price alert stays
  saved.topics = ["notices"];
  await page.reload();
  await box.getByRole("button", { name: "Stop these alerts" }).click();
  await expect(box.getByRole("button", { name: /Turn on/ })).toBeVisible();
  expect(saved.on).toBe(false); // nothing left: the phone is unsubscribed
});

test("Home opens the feed, and it reads in Kannada and Telugu", async ({ page }) => {
  await page.route("**/api/area-updates*", (r) => r.fulfill({ json: { updated_at: at(0), items: sample() } }));
  await askForEverything(page);
  await page.route("**/api/sections*", async (r) => r.fulfill({ json: { ...await (await r.fetch()).json(), updates: 2 } })); // the link shows only where there are some
  await page.goto("/?lang=en");
  await page.getByTestId("my-ooru").getByRole("link", { name: /Area updates/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Area updates" })).toBeVisible();
  await page.goto("/bengaluru/updates?lang=kn");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ಪ್ರದೇಶದ ಮಾಹಿತಿ");
  await expect(page.getByTestId("au-item").first()).toContainText("ಮಾದರಿ: ವಿದ್ಯುತ್ ವ್ಯತ್ಯಯ");
  await page.goto("/?ooru=pattikonda&lang=te");
  await page.goto("/updates?lang=te");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ప్రాంత సమాచారం");
});

test("neighbours say an outage is theirs too, take it back, and say it is over", async ({ page }) => {
  const watch = watchErrors(page);
  const sent: unknown[] = [];
  const shown = { out: 4, back: 0, back_at: null as string | null };
  const power = () => ({ ...sample()[0], outage: { ...shown } });
  await page.route("**/api/area-updates*", (r) => r.fulfill({ json: { updated_at: at(-1), items: [power(), sample()[1]] } }));
  await page.route("**/api/area-updates/outage/1", (r) => {
    const { answer, device } = r.request().postDataJSON();
    expect(device).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    sent.push(answer);
    const json = { out: answer === "out" ? 5 : 4, back: answer === "back" ? 3 : 0, back_at: answer === "back" ? at(0) : null, at: at(0) };
    return r.fulfill({ json });
  });
  await page.goto("/bengaluru/updates?lang=en");
  const box = page.getByTestId("outage-answers");
  await expect(box).toHaveCount(1); // the road notice has no such buttons
  await expect(box).toContainText("4 say it's out");
  const out = box.getByRole("button", { name: "My power is out too" });
  await out.click();
  await expect(box).toContainText("5 say it's out");
  await expect(out).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(out).toHaveAttribute("aria-pressed", "true"); // the phone remembers
  await out.click();
  await expect(out).toHaveAttribute("aria-pressed", "false");
  await box.getByRole("button", { name: "Power is back" }).click();
  await expect(box).toContainText("Neighbours say it's back");
  await expect(box.getByRole("button", { name: "Still out here" })).toBeVisible();
  expect(sent).toEqual(["out", null, "back"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  watch.check();
});
