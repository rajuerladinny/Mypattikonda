import { expect, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* Petrol bunks, post offices and police stations on a town's Services page, and its Cinemas page, from the open map. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

test("Services: petrol bunks, post offices and police stations each have a button", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/kurnool/services?lang=en");
  const kinds = page.getByTestId("town-kinds"), list = page.getByTestId("town-places");
  for (const [button, label] of [["Petrol bunks", /petrol bunk|cng station/i], ["Post offices", /post office/i], ["Police stations", /police station/i]] as const) {
    await kinds.getByRole("button", { name: button, exact: true }).click();
    await expect(list.locator(".shop-info > small").first()).toHaveText(label);
  }
  await expect(page).toHaveURL(/kind=police/);
  await expect(list.locator(".shop-mine")).toHaveCount(0); // nobody claims a police station
  w.check();
});

test("Emergency leads to the police stations, and distances are headed in Telugu", async ({ page }) => {
  await page.goto("/anantapur/emergency?lang=te");
  await page.getByRole("link", { name: /మ్యాప్‌లో పోలీస్ స్టేషన్లు/ }).click();
  await expect(page).toHaveURL(/\/anantapur\/services\?kind=police/);
  await expect(page.getByTestId("town-kinds").getByRole("button", { name: "పోలీస్ స్టేషన్లు" })).toBeInViewport({ ratio: 0.9 });
  const list = page.getByTestId("town-places");
  await expect(list.locator(".shop-info > small").first()).toHaveText("పోలీస్ స్టేషన్");
  const heads = list.getByTestId("near-section");
  await expect(heads.first()).toBeVisible();
  for (const text of await heads.allTextContents()) expect(text).not.toMatch(/Next door|Short walk|Auto ride|under|beyond/);
});

test("Cinemas: the theatres on the map, with no claim about shows", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/anantapur/cinemas?lang=en");
  await expect(page.locator("h1")).toHaveText("Cinemas in Anantapur");
  await expect(page.locator("main")).toContainText("some may have closed");
  await expect(page.locator("main")).not.toContainText("Theatre listings are being checked");
  const list = page.getByTestId("town-places");
  await expect(list.locator("[data-place]")).toHaveCount(9);
  await expect(list).toContainText("Gowri Theater");
  await expect(list).toContainText("Ganga Talkies");
  w.check();
});

test("Bengaluru's pages stay as they were", async ({ page }) => {
  await page.goto("/bengaluru/cinemas?lang=en");
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByTestId("town-places")).toHaveCount(0);
  await page.goto("/bengaluru/emergency?lang=en");
  await expect(page.locator("a[href*='kind=police']")).toHaveCount(0);
});
