import { expect, test } from "@playwright/test";
import { askForEverything } from "./helpers";

const FIRST = ["112", "108", "100", "101"];

for (const town of ["pattikonda", "kurnool", "gooty", "bengaluru"])
  test(`${town}: the four emergency numbers can be tapped`, async ({ page }) => {
    await page.goto(`/${town}/emergency?lang=en`);
    await expect(page.locator(".call-top b")).toHaveText(FIRST);
    for (const n of FIRST) await expect(page.locator(`.call-top a[href="tel:${n}"]`)).toBeVisible();
    await expect(page.locator('main a[href="tel:1098"]')).toBeVisible();
  });

test("they show even when the list can't be loaded", async ({ page }) => {
  await page.route(/\/api\/essential-numbers/, (r) => r.fulfill({ status: 503, body: "" }));
  await page.goto("/kurnool/emergency?lang=te");
  await expect(page.locator(".call-top b")).toHaveText(FIRST);
  await expect(page.locator('.call-top a[href="tel:108"]')).toContainText("అంబులెన్స్");
});

test("Bengaluru's page is in Kannada", async ({ page }) => {
  await page.goto("/bengaluru/emergency?lang=kn");
  await expect(page.locator("main h1")).toHaveText("ತುರ್ತು ಮತ್ತು ಸಹಾಯವಾಣಿ ಸಂಖ್ಯೆಗಳು");
  await expect(page.locator('.call-top a[href="tel:108"]')).toHaveText(/ಆಂಬ್ಯುಲೆನ್ಸ್/);
});

const place = (slug: string, category: string, name_en: string) => ({ slug, name_en, name_te: name_en, category: { slug: category, group: "services", name_en: category, name_te: category } });

test("the town's own police stations and hospitals open their pages, and there is no empty heading", async ({ page }) => {
  await askForEverything(page);
  let items = [place("sample-station", "police", "Sample Police Station, Kurnool"), place("sample-hospital", "hospitals", "Sample Hospital")];
  await page.route(/\/api\/places\?.*category=police/, (r) => r.fulfill({ json: { items, total: items.length } }));
  await page.goto("/kurnool/emergency?lang=en");
  await expect(page.getByRole("heading", { name: "Police stations in Kurnool" })).toBeVisible();
  // The town is in the heading already, so it isn't repeated on each line.
  await expect(page.locator('.near-help a[href$="/places/sample-station"] b')).toHaveText("Sample Police Station");
  await expect(page.locator('.near-help a[href$="/places/sample-hospital"]')).toBeVisible();
  items = [];
  await page.reload();
  await expect(page.locator('main a[href="tel:1098"]')).toBeVisible();
  await expect(page.locator(".near-help")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Police stations in Kurnool" })).toHaveCount(0);
});
