import { expect, test, type Page } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* The Alerts page when things go wrong: blocked, no signal, or a changed alert address. The test plays the phone's push service. */
const at = (id: string) => `https://fcm.googleapis.com/fcm/send/${id}`;

async function phone(page: Page, permission: "granted" | "denied", endpoint: string) {
  await page.addInitScript(([permission, endpoint]) => {
    const w = window as unknown as Record<string, unknown>;
    const sub = { endpoint, toJSON: () => ({ endpoint, keys: { p256dh: "B" + "x".repeat(86), auth: "authsecret123" } }) };
    const shown: string[] = [];
    const reg = { update: async () => undefined, showNotification: async (title: string) => { shown.push(title); },
      pushManager: { getSubscription: async () => (w.Notification as { permission: string }).permission === "granted" ? sub : null, subscribe: async () => sub } };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: async () => reg, register: async () => reg, ready: Promise.resolve(reg), addEventListener() {}, controller: null } });
    const status = new EventTarget();
    navigator.permissions.query = async () => status as PermissionStatus;
    Object.assign(w, { PushManager: class {}, Notification: { permission, requestPermission: async () => permission }, shown,
      allow: () => { (w.Notification as { permission: string }).permission = "granted"; status.dispatchEvent(new Event("change")); } });
  }, [permission, endpoint] as const);
}

test("blocked alerts: says how to allow them, and notices when they are", async ({ page }) => {
  await phone(page, "denied", at("blocked"));
  await freshStart(page);
  const watch = watchErrors(page);
  await page.goto("/alerts?lang=en");
  const blocked = page.getByTestId("alerts-blocked");
  await expect(blocked).toContainText("tap the icon at the left of the address");
  await expect(blocked).toContainText("App info");
  await page.evaluate(() => (window as unknown as { allow: () => void }).allow());
  await expect(blocked).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Turn on alerts" })).toBeVisible();
  watch.check();
});

test("without a signal the choices are never replaced by the usual ones", async ({ page }) => {
  await phone(page, "granted", at("offline"));
  await freshStart(page);
  await page.route("**/api/push/status", (r) => r.abort());
  await page.goto("/alerts?lang=en");
  await expect(page.getByTestId("alerts-offline")).toContainText("They haven't changed");
  await expect(page.locator("main input[type=checkbox]")).toHaveCount(0);
  await page.unroute("**/api/push/status");
  await page.route("**/api/push/status", (r) => r.fulfill({ json: { subscribed: true, topics: ["exams"], lang: "en", area: null } }));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("main input[type=checkbox]:checked")).toHaveCount(1);
  await page.getByRole("button", { name: "Show a test alert" }).click();
  await expect(page.getByTestId("test-alert")).toContainText("allow notifications for your browser");
  expect(await page.evaluate(() => (window as unknown as { shown: string[] }).shown)).toEqual(["Test alert"]);
});

test("a phone whose alert address changed keeps its alerts", async ({ page }) => {
  const id = `changed-${Date.now()}`, headers = { "X-Location": "pattikonda" };
  const keys = { p256dh: "B" + "x".repeat(86), auth: "authsecret123" };
  expect((await page.request.post("/api/push/subscribe", { headers, data: { endpoint: at(id), keys, topics: ["exams"], lang: "en" } })).status()).toBe(204);
  await phone(page, "granted", at(`${id}-new`));
  await page.addInitScript((old) => { if (!localStorage.getItem("mana-push")) localStorage.setItem("mana-push", old); }, at(id));
  await page.goto("/?lang=en");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("mana-push"))).toBe(at(`${id}-new`));
  const status = await (await page.request.post("/api/push/status", { headers, data: { endpoint: at(`${id}-new`) } })).json();
  expect(status).toMatchObject({ subscribed: true, topics: ["exams"] });
  await page.request.post("/api/push/unsubscribe", { headers, data: { endpoint: at(`${id}-new`) } });
});
