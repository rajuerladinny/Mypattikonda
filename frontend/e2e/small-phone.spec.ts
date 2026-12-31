import { expect, test } from "@playwright/test";
import { watchErrors } from "./helpers";
import type { Ooru } from "../src/ooru";

/* A 360-pixel-wide phone, in Telugu, whose words are the longest: what matters stands in the first screen, on whole lines. */
test.use({ viewport: { width: 360, height: 640 } });

test("a town's first screen fits a smaller phone", async ({ page }) => {
  const log = watchErrors(page);
  await page.goto("/anantapur?lang=te");
  const hero = page.locator(".town-hero");
  await expect(hero.getByRole("button", { name: "వెతకండి", exact: true })).toBeVisible(); // a magnifier, still named
  expect((await hero.locator(".town-hero-credit").boundingBox())!.height).toBeLessThan(26);
  const near = (await hero.getByRole("button", { name: /మీ దగ్గరి చోట్లు/ }).boundingBox())!;
  const change = (await hero.getByRole("button", { name: /ఊరు మార్చండి/ }).boundingBox())!;
  expect(Math.abs(near.y - change.y)).toBeLessThan(12); // side by side
  expect((await page.locator(".today-card").first().boundingBox())!.y).toBeLessThan(560);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  log.check();
});

test("the line about a nearby town: one line of buttons, the city's name in the page's letters", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.98, longitude: 77.68 });
  await page.route("**/api/locations", async (route) => {
    const list = await (await route.fetch()).json() as Ooru[];
    const rest = list.filter((t) => t.slug !== "bengaluru");
    await route.fulfill({ json: [...rest, { ...rest[0], slug: "bengaluru", name_en: "Bengaluru", name_te: "ಬೆಂಗಳೂರು", second_lang: "kn", status: "published", latitude: 12.9716, longitude: 77.5946 }] });
  });
  await page.route("**/anantapur?lang=te", async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: (await answer.text()).replace(/<script[^>]*id="page-data"[\s\S]*?<\/script>/, "") });
  });
  await page.goto("/anantapur?lang=te");
  const go = page.getByRole("button", { name: "బెంగళూరుకి మారండి" });
  const stay = page.getByRole("button", { name: "అనంతపురంలోనే ఉండండి" });
  await expect(go).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText("మీరు బెంగళూరు దగ్గర")).toBeVisible();
  const [a, b] = [(await go.boundingBox())!, (await stay.boundingBox())!];
  expect(a.height).toBeLessThan(46);
  expect(Math.abs(a.y - b.y)).toBeLessThan(2);
  expect(a.x).toBeGreaterThan(4);
  expect(b.x + b.width).toBeLessThan(356);
});
