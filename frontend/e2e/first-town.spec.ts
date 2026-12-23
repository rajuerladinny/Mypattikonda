import { expect, test } from "@playwright/test";
import { askForEverything, freshStart, watchErrors } from "./helpers";

/* The Play Store app opens the plain address. Its first opening asks for the town; the website never does. */
const town = (slug: string, name_en: string, name_te: string) => ({ slug, name_en, name_te, district: "Kurnool", district_te: "కర్నూలు", state: "Andhra Pradesh", latitude: 15.6, longitude: 77.3, kind: "town", second_lang: "te" });
const TOWNS = [town("visakhapatnam", "Visakhapatnam", "విశాఖపట్నం"), town("pattikonda", "Pattikonda", "పత్తికొండ"), town("adoni", "Adoni", "ఆదోని")];

test("the app asks for the town once, then opens there", async ({ page }) => {
  const log = watchErrors(page);
  await freshStart(page);
  await askForEverything(page);
  await page.route(/\/api\/locations(\?|$)/, r => r.fulfill({ json: TOWNS }));
  await page.goto("/?source=android-app&lang=en");
  const box = page.getByTestId("first-town");
  await expect(box.getByRole("heading", { name: /Which is your town/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // The longest name stays on one line on a small phone.
  await page.setViewportSize({ width: 360, height: 640 });
  expect(await box.getByText("Visakhapatnam").evaluate(e => { const r = document.createRange(); r.selectNodeContents(e.firstChild!); return r.getClientRects().length; })).toBe(1);
  await box.getByRole("button", { name: /Pattikonda/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/?source=android-app&lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(box).toHaveCount(0);

  await page.goto("/?lang=en"); // the website, on a phone that never chose
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(box).toHaveCount(0);
  await page.goto("/?source=android-app&lang=en");
  await page.route("**/adoni/**", r => r.fulfill({ contentType: "text/html", body: "<title>Adoni</title>" }));
  await box.getByRole("button", { name: /Adoni/ }).click();
  await expect(page).toHaveURL(/\/adoni\/$/);
  log.check();
});
