import { expect, test } from "@playwright/test";

/* Road distances: the answer first, the other way round, and links from trips and places. */
test("a distance page answers at the top and leads to the route, buses and other distances", async ({ page }) => {
  await page.goto("/distance/mantralayam-to-jogulamba?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mantralayam to Alampur Jogulamba distance");
  await expect(page.locator(".dist-km")).toHaveText("About 87 km by road");
  await expect(page.locator(".dist-facts")).toContainText("about 174 km");
  await expect(page.locator(".dist-facts")).toContainText("about 110 km");
  await expect(page.getByRole("link", { name: "Open the route" })).toHaveAttribute("href", /origin=15\.94268%2C77\.42213.*travelmode=driving/);
  await page.getByRole("link", { name: /Pattikonda – Mantralayam/ }).click();
  await expect(page.locator(".dist-km strong")).toHaveText("70");
  await expect(page).toHaveTitle(/Pattikonda to Mantralayam distance: about 70 km by road/);
});

test("the other way round opens the same page; an unknown one is not found", async ({ page }) => {
  await page.goto("/distance/srisailam-to-pattikonda?lang=en");
  await expect(page).toHaveURL(/\/distance\/pattikonda-to-srisailam/);
  await expect(page.locator(".dist")).toContainText("through Dornala");
  expect((await page.goto("/distance/nowhere-to-gooty"))?.status()).toBe(404);
});

test("places to visit and trips list road distances", async ({ page }) => {
  await page.goto("/visit/trips/kasapuram-day-trip?lang=en");
  await page.getByRole("link", { name: /Gooty – Kasapuram/ }).click();
  await expect(page.locator(".dist-km strong")).toHaveText("34");
  await page.goto("/visit?lang=en");
  await page.getByRole("link", { name: "All distances" }).click();
  await expect(page.locator(".dist .route-list li").first()).toContainText("Pattikonda – ");
});

test("fits small phones in Telugu and Kannada", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, word] of [["/distance/mantralayam-to-jogulamba?lang=te", "సుమారు"], ["/bengaluru/distance/ghati-subramanya-to-bhoga-nandeeshwara?lang=kn", "ಘಾಟಿ ಸುಬ್ರಹ್ಮಣ್ಯ"], ["/distance?lang=te", "రోడ్డు దూరాలు"]]) {
    await page.goto(path);
    await expect(page.locator(".dist")).toContainText(word);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});
