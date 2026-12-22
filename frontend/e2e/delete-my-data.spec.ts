import { expect, test } from "@playwright/test";
import { freshStart, signIn } from "./helpers";

test("someone asks, an editor calls, and everything under the number goes", async ({ page }) => {
  const phone = "9" + String(Date.now()).slice(-9);
  await freshStart(page);
  const made = await page.request.post("/api/feedback", { data: { rating: 4, topic: "other", message: "Please call me about this", contact_phone: phone, call_ok: true }, headers: { "X-Location": "pattikonda" } });
  expect(made.ok(), await made.text()).toBeTruthy();

  await page.goto("/privacy?lang=en");
  await page.locator("main").getByRole("link", { name: "Delete my data" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Delete my data");
  await page.getByLabel("Your mobile number").fill(phone);
  await page.getByRole("button", { name: "Ask us to delete it" }).click();
  await expect(page.getByText("Nothing is deleted before the call.")).toBeVisible();

  await signIn(page);
  await page.goto("/admin?tab=Delete%20requests&lang=en");
  const card = page.getByTestId("data-request").filter({ hasText: phone });
  await expect(card).toContainText("Feedback: 1");
  const erase = card.getByRole("button", { name: "Delete everything listed" });
  await expect(erase).toBeDisabled(); // the call comes first
  await card.getByRole("checkbox").check();
  page.once("dialog", (d) => void d.accept());
  await erase.click();
  await expect(card).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Closed" })).toBeVisible();
  await expect(page.getByText(phone)).toHaveCount(0);
});

test("the phone forgets where it was", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await freshStart(page);
  await page.evaluate(() => {
    localStorage.setItem("mana-ooru-here:bengaluru", JSON.stringify({ lat: 13.0049, lon: 77.7306 }));
    localStorage.setItem("mana-ooru-apartment:bengaluru", "my-location");
    localStorage.setItem("mana-ooru-locate:bengaluru", JSON.stringify({ step: "here" }));
  });
  await page.goto("/bengaluru/delete-my-data?lang=en");
  await page.getByRole("button", { name: "Forget my location" }).click();
  await expect(page.getByText("Your location is forgotten.")).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /here:|apartment:|locate:/.test(k)))).toEqual([]);
  await page.reload();
  await expect(page.getByText("This phone doesn't remember your location.")).toBeVisible();
});

test("opening a page never asks for location or alerts by itself", async ({ page }) => {
  await freshStart(page);
  await page.addInitScript(() => {
    const asked: string[] = ((window as unknown as { asked: string[] }).asked = []);
    Geolocation.prototype.getCurrentPosition = () => { asked.push("location"); };
    Geolocation.prototype.watchPosition = () => { asked.push("location"); return 0; };
    if ("Notification" in window) Notification.requestPermission = () => { asked.push("alerts"); return Promise.resolve("default"); };
    if ("PushManager" in window) PushManager.prototype.subscribe = () => { asked.push("alerts"); return Promise.reject(new Error("no")); };
  });
  for (const path of ["/", "/bengaluru", "/bengaluru/shops", "/bengaluru/map", "/map", "/alerts", "/market-prices", "/issues", "/buses", "/bengaluru/issues", "/today", "/bengaluru/delete-my-data"]) {
    await page.goto(path);
    await expect(page.locator("main h1, main h2").first()).toBeVisible();
    await expect(page.getByText("Something went wrong on this page")).toHaveCount(0);
    await page.waitForTimeout(300); // effects that run just after the first paint
    expect(await page.evaluate(() => (window as unknown as { asked: string[] }).asked), path).toEqual([]);
  }
});
