import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("the best known place comes first, then what is close by, the trips and the far ones", async ({ page }) => {
  await page.goto("/visit?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Places to visit near Pattikonda");
  const lead = page.getByTestId("visit-lead");
  await expect(lead).toContainText("Best known");
  await expect(lead).toContainText("Mantralayam");
  await expect(lead).toContainText("70 km by road");
  const close = page.getByRole("region", { name: "Within 40 km" });
  await expect(close.getByRole("link", { name: /Kasapuram/ })).toContainText("28 km by road");
  await expect(close.getByRole("link", { name: /Kasapuram/ })).not.toContainText(/Open now|Closed/); // hours not from the temple
  await expect(page.getByRole("region", { name: "Ready-made trips" }).getByRole("link").first()).toContainText("km by road in all");
  await expect(page.getByRole("region", { name: "Worth a longer trip" }).getByRole("link", { name: /Urukunda/ })).toContainText("Distance not measured yet");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await lead.click();
  await expect(page).toHaveURL(/\/visit\/mantralayam/);
});

test("search and the quick choices show one list, in either script", async ({ page }) => {
  await page.goto("/visit?lang=en");
  const box = page.getByRole("searchbox", { name: "Search a place" });
  await box.fill("yaganti");
  await expect(page.getByTestId("visit-found").getByRole("link")).toHaveCount(1);
  await box.fill("మహానంది");
  await expect(page.getByTestId("visit-found").getByRole("link")).toContainText(["Mahanandi"]);
  await box.fill("zzzz");
  await expect(page.getByTestId("visit-found")).toContainText("No place by that name");
  await box.fill("");
  await page.getByRole("button", { name: /^Forts and heritage/ }).click();
  await expect(page.getByTestId("visit-found").getByRole("link")).toContainText(["Gooty Fort"]);
  await page.getByRole("button", { name: /^All/ }).click();
  await expect(page.getByTestId("visit-lead")).toBeVisible();
});

test("Near me puts the closest place to the reader first and keeps the position on the phone", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 15.11, longitude: 77.63 }); // by Gooty
  const asked: string[] = [];
  page.on("request", (r) => asked.push(r.url() + (r.postData() ?? "")));
  await page.goto("/visit?lang=en");
  await page.getByTestId("visit-near-me").click();
  const first = page.getByTestId("visit-found").getByRole("link").first();
  await expect(first).toContainText("Gooty Fort");
  await expect(first).toContainText("from you, straight line");
  expect(asked.filter((u) => u.includes("15.11"))).toEqual([]);
  await page.getByTestId("visit-near-me").click();
  await expect(page.getByTestId("visit-lead")).toBeVisible();
});

test("other towns get the page from their own places", async ({ page }) => {
  await page.goto("/hyderabad/visit?lang=en");
  await expect(page.getByTestId("visit-lead")).toContainText("Charminar");
  await expect(page.locator('a.tell-card[href="/hyderabad/journey/hyderabad"]')).toContainText("Four days in Hyderabad");
  await expect(page.getByRole("link", { name: /Trip to Mantralayam/ })).toContainText("2 days");
  await expect(page.getByText("Day trip to Mantralayam")).toHaveCount(0);
  await page.goto("/bengaluru/visit?lang=kn");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ಬೆಂಗಳೂರು: ನೋಡಬೇಕಾದ ಸ್ಥಳಗಳು");
  await expect(page.getByRole("heading", { name: "ಸಿದ್ಧ ಪ್ರವಾಸಗಳು" })).toBeVisible();
  await page.goto("/anantapur/visit?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Places to visit near Anantapur");
  await expect(page.getByTestId("visit-lead")).not.toContainText("Best known"); // the town hasn't chosen one
});

test("a bus route without times says so in its title, and the word bus stays", async ({ page }) => {
  await page.goto("/buses/pattikonda-to-gooty?lang=en");
  await expect(page).toHaveTitle(/^Pattikonda to Gooty bus: 37 km, where to board/);
});
