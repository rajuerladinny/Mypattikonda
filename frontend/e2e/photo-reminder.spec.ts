import { expect, test } from "@playwright/test";
import { freshStart, signIn, watchErrors } from "./helpers";

/* Admin -> Photo contest: "photos waiting" messages on this phone, and the other towns that have photos waiting. */
test("an admin turns the photo reminder on and off, and sees other towns' waiting photos", async ({ page }) => {
  const log = watchErrors(page);
  await page.addInitScript(() => {
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/e2e-photo", toJSON: () => ({ endpoint: sub.endpoint, keys: { p256dh: "B".padEnd(87, "x"), auth: "authsecret123" } }) };
    const reg = { pushManager: { getSubscription: async () => sub, subscribe: async () => sub } };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register: async () => reg, getRegistration: async () => reg, ready: Promise.resolve(reg),
      addEventListener() {}, removeEventListener() {}, controller: null } });
    const w = window as unknown as Record<string, unknown>;
    w.PushManager = class {};
    w.Notification = class { static permission = "granted"; static requestPermission = async () => "granted"; };
  });
  await freshStart(page);
  await signIn(page);
  await page.route("**/api/admin/contest/waiting*", (r) => r.fulfill({ json: [{ slug: "pattikonda", name_en: "Pattikonda", count: 1, path: "/admin?tab=Photo%20contest" },
    { slug: "adoni", name_en: "Adoni", count: 2, path: "/adoni/admin?tab=Photo%20contest" }] }));
  await page.goto("/admin?tab=Photo%20contest&lang=en");
  const box = page.getByTestId("photo-reminder");
  await box.getByRole("button", { name: "Turn on for this phone" }).click(); // the real server answers
  await expect(box.getByRole("button", { name: "On. Tap to stop" })).toBeVisible();
  await expect(page.getByTestId("contest-elsewhere").getByRole("link")).toHaveText(["Adoni · 2"]);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.reload();
  await box.getByRole("button", { name: "On. Tap to stop" }).click();
  await expect(box.getByRole("button", { name: "Turn on for this phone" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  log.check();
});
