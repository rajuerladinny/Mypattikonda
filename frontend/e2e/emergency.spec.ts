import { expect, test } from "@playwright/test";

const FIRST = ["112", "108", "100", "101"];

for (const town of ["pattikonda", "kurnool", "gooty", "bengaluru"])
  test(`${town}: the four emergency numbers can be tapped`, async ({ page }) => {
    await page.goto(`/${town}/emergency?lang=en`);
    await expect(page.locator("a.dial-emergency .dial-num")).toHaveText(FIRST);
    for (const n of FIRST) await expect(page.locator(`a.dial-emergency[href="tel:${n}"]`)).toBeVisible();
    await expect(page.locator('main a[href="tel:1098"]')).toBeVisible();
  });

test("they show even when the list can't be loaded", async ({ page }) => {
  await page.route(/\/api\/essential-numbers/, (r) => r.fulfill({ status: 503, body: "" }));
  await page.goto("/kurnool/emergency?lang=te");
  await expect(page.locator("a.dial-emergency .dial-num")).toHaveText(FIRST);
  await expect(page.locator('a.dial-emergency[href="tel:108"]')).toContainText("అంబులెన్స్");
});

test("Bengaluru's page is in Kannada", async ({ page }) => {
  await page.goto("/bengaluru/emergency?lang=kn");
  await expect(page.locator("main h1")).toHaveText("ತುರ್ತು ಮತ್ತು ಸಹಾಯವಾಣಿ ಸಂಖ್ಯೆಗಳು");
  await expect(page.locator('a.dial-emergency[href="tel:108"]')).toHaveText(/ಆಂಬ್ಯುಲೆನ್ಸ್/);
});
