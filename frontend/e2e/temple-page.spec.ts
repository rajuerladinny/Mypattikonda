import { expect, test } from "@playwright/test";

/* A temple's page answers first: when it opens, how far, the way there and the phone. */

test("hours from the temple itself: state, distance and route at the top, said once", async ({ page }) => {
  await page.goto("/visit/mantralayam?lang=en");
  const top = page.locator(".temple-top");
  await expect(top).toContainText("Every day");
  await expect(top.locator("strong")).toHaveText(["6:00 am – 2:00 pm", "4:00 pm – 8:30 pm"]);
  await expect(top.locator(".day-state")).toHaveText(/^(Open now|Opens|Closed now)/);
  await expect(top).toContainText("about 70 km by road from Pattikonda");
  await expect(top.getByRole("link", { name: /Open the route/ })).toHaveAttribute("href", /google\.com\/maps/);
  await expect(page.locator("aside.visit .hours")).toHaveCount(0);
});

test("hours only travel guides give are never shown as open now", async ({ page }) => {
  await page.goto("/visit/urukunda-eranna-swamy?lang=en");
  const top = page.locator(".temple-top");
  await expect(top).toContainText("Not confirmed by the temple. Call before you go.");
  await expect(page.locator("main")).not.toContainText("Open now");
  await expect(top.getByRole("link", { name: /94910 00738/ })).toHaveAttribute("href", /^tel:/);
  await page.goto("/visit/yaganti?lang=en"); // no number to call
  await expect(top).toContainText("Not confirmed by the temple. Check before you go.");
});

test("no hours: says so and asks; Telugu pages have a Telugu summary", async ({ page }) => {
  await page.goto("/visit/tadipatri-bugga-ramalingeswara?lang=en");
  await expect(page.locator(".temple-top")).toContainText("We don't have confirmed timings yet.");
  await page.goto("/visit/mantralayam?lang=te");
  await expect(page.locator(".place-about")).toContainText("రాఘవేంద్ర స్వామి బృందావనం");
  await expect(page.locator(".temple-top")).toContainText("ప్రతి రోజూ");
});
