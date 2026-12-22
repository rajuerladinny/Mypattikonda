import { expect, test, type Page } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* The alert buttons at pilot shops. The phone's push service is played by the test; the site's answers are samples. */
const FCM = "https://fcm.googleapis.com/fcm/send/sample";
const now = new Date().toISOString();
const item = { id: 7, name: "Sample toor dal", qty: 500, unit: "g", paise: 9000, was_paise: null, offer_until: null, per: "kg", per_paise: 18000, state: "in", confirmed_at: now };

async function fakePush(page: Page, permission: "granted" | "denied") {
  await page.addInitScript(([endpoint, permission]) => {
    const w = window as unknown as Record<string, unknown>;
    let sub: unknown = null;
    const made = { endpoint, toJSON: () => ({ endpoint, keys: { p256dh: "B" + "x".repeat(86), auth: "authsecret123" } }) };
    const reg = { pushManager: { getSubscription: async () => sub ?? (sessionStorage.getItem("sub") ? made : null), subscribe: async () => { sessionStorage.setItem("sub", "1"); return (sub = made); } } };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: async () => reg, register: async () => reg, ready: Promise.resolve(reg), addEventListener() {}, controller: null } });
    w.PushManager = class {};
    w.Notification = { permission, requestPermission: async () => permission };
  }, [FCM, permission] as const);
}

async function pilotShop(page: Page) {
  const slug = await page.evaluate(async () => { const r = await (await fetch("/api/places?group=shops", { headers: { "X-Location": "pattikonda" } })).json(); return (r.items ?? r)[0].slug as string; });
  await page.route(`**/api/places/${slug}`, async (r) => { const real = await r.fetch(); await r.fulfill({ json: { ...(await real.json()), stock_pilot: true } }); });
  await page.route(`**/api/places/${slug}/items`, (r) => r.fulfill({ json: { pilot: true, fresh_hours: 24, items: [item] } }));
  return slug;
}

test("a resident sets a price alert and asks to hear the shop's answer", async ({ page }) => {
  await fakePush(page, "granted");
  await freshStart(page);
  const watch = watchErrors(page), slug = await pilotShop(page);
  let alerts: object[] = [], sent: Record<string, unknown> = {}, asked: Record<string, unknown> = {};
  await page.route("**/api/stock-price-alerts/list", (r) => r.fulfill({ json: alerts }));
  await page.route("**/price-alert", (r) => { sent = r.request().postDataJSON(); alerts = [{ id: 3, item_id: 7, below_paise: sent.below_paise }]; return r.fulfill({ status: 201, json: alerts[0] }); });
  await page.route("**/api/stock-price-alerts/3/delete", (r) => { alerts = []; return r.fulfill({ status: 204 }); });
  await page.route("**/api/reservations/RS-SAMPLE", (r) => r.fulfill({ json: { reference: "RS-SAMPLE", item: "Sample toor dal, 500 g", count: 1, paise: 9000, status: "requested", shop_note: null, created_at: now, hold_until: null } }));
  await page.route("**/api/reservations/RS-SAMPLE/alerts", (r) => { asked = r.request().postDataJSON(); return r.fulfill({ status: 204 }); });
  await page.evaluate((s) => localStorage.setItem("mana-ooru-reservations:pattikonda", JSON.stringify([{ ref: "RS-SAMPLE", key: "sample-key-123", slug: s }])), slug);
  await page.goto(`/shops/${slug}?lang=en`);

  const alert = page.getByTestId("price-alert");
  await alert.getByRole("button", { name: /gets cheaper/ }).click();
  await alert.getByLabel(/At this price/).fill("80");
  await alert.getByRole("button", { name: "Set alert" }).click();
  await expect(alert).toContainText("told once at ₹80 or less");
  expect(sent).toMatchObject({ endpoint: FCM, below_paise: 8000, lang: "en" });
  await alert.getByRole("button", { name: "Remove" }).click();
  await expect(alert.getByRole("button", { name: /gets cheaper/ })).toBeVisible();

  const mine = page.getByTestId("my-reservation");
  await mine.getByRole("button", { name: /Tell me when the shop answers/ }).click();
  await expect(mine).toContainText("will be told when the shop answers");
  expect(asked).toMatchObject({ endpoint: FCM, key: "sample-key-123" });
  await page.reload();
  await expect(mine).toContainText("will be told when the shop answers");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  watch.check();
});

test("a blocked phone is told how to allow alerts", async ({ page }) => {
  await fakePush(page, "denied");
  await freshStart(page);
  const slug = await pilotShop(page);
  await page.goto(`/shops/${slug}?lang=en`);
  const alert = page.getByTestId("price-alert");
  await alert.getByRole("button", { name: /gets cheaper/ }).click();
  await alert.getByLabel(/At this price/).fill("80");
  await alert.getByRole("button", { name: "Set alert" }).click();
  await expect(alert.getByRole("alert")).toContainText("Allow notifications");
});

test("the owner's phone remembers the private link only while alerts are on", async ({ page }) => {
  await fakePush(page, "granted");
  await freshStart(page);
  let on = false;
  await page.route("**/api/owner/me", (r) => r.fulfill({ json: { slug: "sample", name_en: "Sample shop", current: { phone: null, whatsapp: null, summary: null, description: null, hours: [], upi_id: null }, pending: null, pending_at: null } }));
  await page.route("**/api/owner/stock", (r) => r.fulfill({ json: { pilot: true, items: [], reservations: [] } }));
  await page.route("**/api/owner/stock/alerts", (r) => { on = true; expect(r.request().headers()["x-owner-key"]).toBe("sample-owner-key"); return r.fulfill({ status: 204 }); });
  await page.route("**/api/owner/stock/alerts/status", (r) => r.fulfill({ json: { on } }));
  await page.route("**/api/owner/stock/alerts/off", (r) => { on = false; return r.fulfill({ status: 204 }); });
  await page.goto("/owner?lang=en#sample-owner-key");
  const alerts = page.getByTestId("owner-alerts");
  await alerts.getByRole("button", { name: /Tell this phone/ }).click();
  await expect(alerts).toContainText("is told about new requests");
  // Tapping an alert opens a new tab without the link's key.
  await page.evaluate(() => sessionStorage.removeItem("ptk-owner"));
  await page.goto("/owner?lang=en");
  await expect(alerts).toContainText("is told about new requests");
  await alerts.getByRole("button", { name: "Turn off" }).click();
  await expect(alerts.getByRole("button", { name: /Tell this phone/ })).toBeVisible();
  await page.evaluate(() => sessionStorage.removeItem("ptk-owner"));
  await page.goto("/owner?lang=en");
  await expect(page.getByText("Open the private link")).toBeVisible();
});
