import { expect, test, type Page } from "@playwright/test";
import { watchErrors } from "./helpers";

/* Invite neighbours: a link made by choice, counted once per phone and only when that person taps to go on. (M15) */

const quiet = (page: Page) => page.addInitScript(() => localStorage.setItem("mana-ooru-tour-done", "1"));

test("make a link, a neighbour uses it once, then delete it", async ({ page, browser }) => {
  const errors = watchErrors(page);
  await quiet(page);
  await page.goto("/bengaluru/invite?lang=kn");
  expect(await page.evaluate(() => localStorage.getItem("mana-ooru-invite:bengaluru"))).toBeNull(); // nothing until asked
  await page.getByRole("button", { name: "ನನ್ನ ಆಹ್ವಾನ ಲಿಂಕ್ ಮಾಡಿ" }).click();
  const count = page.getByTestId("invite-count");
  await expect(count).toContainText("0");
  const link = (await page.getByTestId("invite-link").textContent())!;
  expect(link).toMatch(/\/bengaluru\/invite\/[0-9a-f]{12}\?lang=kn$/);

  const phone = await browser.newContext();
  const neighbour = await phone.newPage();
  await quiet(neighbour);
  await neighbour.goto(link);
  await expect(neighbour.getByTestId("invite-note")).toBeVisible();
  await page.reload();
  await expect(count).toContainText("0"); // opening it is not enough
  const used = neighbour.waitForResponse((r) => r.url().endsWith("/use") && r.status() === 204);
  await neighbour.getByRole("button", { name: /ತೆರೆಯಿರಿ/ }).click();
  await used;
  await expect(neighbour).toHaveURL(/\/bengaluru\/?(\?lang=kn)?$/);
  await expect(neighbour.locator("html")).toHaveAttribute("lang", "kn");
  await page.reload();
  await expect(count).toContainText("1");
  await neighbour.goto(link); // the same phone again: not counted, and not told it would be
  await expect(neighbour.getByRole("button", { name: /ತೆರೆಯಿರಿ/ })).toBeVisible();
  await expect(neighbour.getByTestId("invite-note")).toHaveCount(0);
  await phone.close();

  await page.goto(link);
  await page.getByRole("link", { name: /ಇದು ನಿಮ್ಮದೇ ಲಿಂಕ್/ }).click();
  await page.getByRole("button", { name: "ನನ್ನ ಲಿಂಕ್ ಅಳಿಸಿ" }).click();
  await page.getByRole("button", { name: "ಅಳಿಸಿ", exact: true }).click();
  await expect(page.getByRole("button", { name: "ನನ್ನ ಆಹ್ವಾನ ಲಿಂಕ್ ಮಾಡಿ" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("mana-ooru-invite:bengaluru"))).toBeNull();
  errors.check();
});

test("going on without being counted sends nothing", async ({ page }) => {
  await quiet(page);
  const sent: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/invites")) sent.push(r.url()); });
  await page.goto("/invite/0123456789ab?lang=en");
  await page.getByRole("link", { name: "Go on without being counted" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(sent).toEqual([]);
});
