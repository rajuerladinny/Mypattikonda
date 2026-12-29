import { expect, type Page, test } from "@playwright/test";

/* The WhatsApp SIM rule page, and its link on the home page until mid-January. */
const on = (page: Page, day: string) => page.clock.setFixedTime(new Date(`${day}T10:00:00+05:30`));

test("the home page leads there, and a tap shows what to do in that case", async ({ page }) => {
  await on(page, "2026-12-30");
  await page.goto("/?lang=en");
  await page.locator(".sim-strip").click();
  await expect(page).toHaveURL(/\/whatsapp-sim/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("WhatsApp SIM rule: what should I do?");
  await expect(page.getByText("You need to do nothing special.")).toBeVisible();
  const other = page.getByRole("button", { name: "My SIM is in another phone" });
  await expect(other).toHaveAttribute("aria-expanded", "false");
  await other.click();
  await expect(other).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Put that SIM in the phone where you use WhatsApp.")).toBeVisible();
  await expect(page.getByText("You need to do nothing special.")).toBeHidden();
  await expect(page.getByRole("link", { name: /Call 1930/ })).toHaveAttribute("href", "tel:1930");
});

test("the link goes away by itself, and the page stays", async ({ page }) => {
  await on(page, "2027-01-16");
  await page.goto("/?lang=en");
  await expect(page.locator(".trip-strip")).toBeVisible();
  await expect(page.locator(".sim-strip")).toHaveCount(0);
  await page.goto("/whatsapp-sim?lang=en");
  await expect(page.locator(".sim-cases li")).toHaveCount(6);
});

test("fits small phones in every language", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, word] of [["/whatsapp-sim?lang=te", "మీది ఏ పరిస్థితి?"], ["/bengaluru/whatsapp-sim?lang=kn", "ನಿಮ್ಮದು ಯಾವ ಸ್ಥಿತಿ?"], ["/gurugram/whatsapp-sim", "Which one is you?"]]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: word })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});
