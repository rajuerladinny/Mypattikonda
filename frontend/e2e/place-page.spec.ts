import { expect, test } from "@playwright/test";
import { watchErrors } from "./helpers";

/* A place to visit: the way from each town, what is closest, and its trips. The top card is in temple-page.spec.ts. */

test("a temple's page: its distance from each town, the closest places and its trips", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/visit/kasapuram?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kasapuram");
  const towns = page.locator(".place-towns li");
  await expect(towns.first()).toHaveClass("is-mine");
  await expect(towns.first()).toContainText("Your townPattikonda28 km");
  await expect(towns.nth(1)).toHaveText("Guntakal5 km");
  await expect(towns.filter({ hasText: "Gooty" }).getByRole("link")).toHaveAttribute("href", "/distance/gooty-to-kasapuram");
  const next = page.locator(".visit-far");
  await expect(next.getByRole("link")).toHaveCount(3);
  await expect(next.getByRole("link").first()).toContainText("Gooty Fort34 km by road");
  await expect(page.locator(".visit-trips")).toContainText("56 km by road in all");
  await page.locator("summary", { hasText: "Before you go" }).click();
  await expect(page.getByText("Festival days are very crowded.")).toBeVisible();
  await next.getByRole("link").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Gooty Fort");
  w.check();
});

test("every town's places use the page, without sideways scrolling; Gurugram keeps its own", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const [path, name] of [["/visit/kasapuram?lang=te", "కసాపురం"], ["/visit/urukunda-eranna-swamy?lang=en", "Urukunda"], ["/visit/mantralayam?lang=en", "Mantralayam – Alampur Jogulamba"],
    ["/gooty/visit/gooty-fort?lang=en", "Gooty Fort"], ["/bengaluru/visit/dodda-basavana-gudi?lang=kn", "ದೊಡ್ಡ ಬಸವನ ಗುಡಿ"], ["/visakhapatnam/visit/simhachalam?lang=en", "Simhachalam"]]) {
    await page.goto(path);
    await expect(page.locator(".place-page")).toContainText(name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
  }
  await page.goto("/gurugram/visit/sheetla-mata-temple-gurugram?lang=en");
  await expect(page.locator(".place-head")).toContainText("Sheetla Mata");
  await expect(page.locator(".place-page")).toHaveCount(0);
});
