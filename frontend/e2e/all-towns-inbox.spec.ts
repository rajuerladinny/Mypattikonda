import { expect, test } from "@playwright/test";
import { freshStart, signIn, watchErrors } from "./helpers";

/* Admin -> Inbox: every town's messages in one list, answered in their own town, and "somebody wrote" on this phone. */
test("an admin reads and answers every town's messages in one Inbox, and turns the phone alert on", async ({ page, request }) => {
  const log = watchErrors(page);
  await page.addInitScript(() => {
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/e2e-message", toJSON: () => ({ endpoint: sub.endpoint, keys: { p256dh: "B".padEnd(87, "x"), auth: "authsecret123" } }) };
    const reg = { pushManager: { getSubscription: async () => sub, subscribe: async () => sub } };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register: async () => reg, getRegistration: async () => reg, ready: Promise.resolve(reg),
      addEventListener() {}, removeEventListener() {}, controller: null } });
    const w = window as unknown as Record<string, unknown>;
    w.PushManager = class {};
    w.Notification = class { static permission = "granted"; static requestPermission = async () => "granted"; };
  });
  const refs: Record<string, string> = {};
  for (const town of ["adoni", "bengaluru"]) {
    const r = await request.post("/api/submissions", { headers: { "X-Location": town }, data: { kind: "other", message: `SAMPLE message from ${town}: how do I add my shop?`, reply_contact: "sample@example.com" } });
    expect(r.status()).toBe(201);
    refs[town] = (await r.json()).reference;
  }
  await freshStart(page);
  await signIn(page); // in Pattikonda
  await page.route("**/api/admin/messages/waiting*", (r) => r.fulfill({ json: [
    { slug: "adoni", name_en: "Adoni", name_te: "ఆదోని", second_lang: "te", kind: "messages", count: 1, path: "/adoni/admin?tab=Inbox" },
    { slug: "adoni", name_en: "Adoni", name_te: "ఆదోని", second_lang: "te", kind: "claims", count: 2, path: "/adoni/admin?tab=Pilot" }] }));
  await page.goto("/admin?tab=Inbox&lang=en");
  const row = (town: string) => page.locator(`[data-ref="${refs[town]}"]`);
  await expect(row("adoni").getByTestId("sub-town")).toHaveText("Adoni");
  await expect(row("bengaluru").getByTestId("sub-town")).toHaveText("Bengaluru");
  await expect(row("adoni").getByRole("link", { name: "sample@example.com" })).toHaveAttribute("href", "mailto:sample@example.com");
  await expect(page.getByTestId("also-waiting").getByRole("link")).toHaveText(['Adoni · "This is my shop" · 2']);
  const box = page.getByTestId("message-alerts");
  await box.getByRole("button", { name: "Turn on for this phone" }).click(); // the real server answers
  await expect(box.getByRole("button", { name: "On. Tap to stop" })).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const town of ["adoni", "bengaluru"]) {
    await row(town).getByRole("button", { name: "Resolve" }).click();
    await expect(row(town)).toHaveCount(0);
  }
  await page.getByLabel("From").selectOption("here"); // only Pattikonda's
  await expect(page.getByTestId("sub-town")).toHaveCount(0);
  await box.getByRole("button", { name: "On. Tap to stop" }).click();
  await expect(box.getByRole("button", { name: "Turn on for this phone" })).toBeVisible();
  log.check();
});
