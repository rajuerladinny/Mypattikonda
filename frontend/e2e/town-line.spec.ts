import { expect, test } from "@playwright/test";
import { watchErrors } from "./helpers";
import type { Ooru } from "../src/ooru";

test("a Telugu page names Bengaluru in Telugu letters, in the line and in Change town", async ({ page, context }) => {
  const log = watchErrors(page);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.98, longitude: 77.68 });
  await page.route("**/api/locations", async (route) => {
    const list = await (await route.fetch()).json() as Ooru[];
    const rest = list.filter((t) => t.slug !== "bengaluru");
    await route.fulfill({ json: [...rest, { ...rest[0], slug: "bengaluru", name_en: "Bengaluru", name_te: "ಬೆಂಗಳೂರು", second_lang: "kn", district: "Bengaluru Urban", district_te: "ಬೆಂಗಳೂರು ನಗರ", state: "Karnataka", status: "published", latitude: 12.9716, longitude: 77.5946 }] });
  });
  await page.route("**/anantapur?lang=te", async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: (await answer.text()).replace(/<script[^>]*id="page-data"[\s\S]*?<\/script>/, "") });
  });
  await page.goto("/anantapur?lang=te");
  const line = page.locator(".town-suggest");
  await expect(line).toContainText("మీరు బెంగళూరు దగ్గర", { timeout: 12_000 });
  await expect(line.getByRole("button", { name: "బెంగళూరుకి మారండి" })).toBeVisible();
  await expect(line.getByRole("button", { name: "అనంతపురంలోనే ఉండండి" })).toBeVisible();
  await expect(line).not.toContainText(/[\u0C80-\u0CFF]/); // no Kannada letters

  await page.getByRole("button", { name: /ఊరు మార్చండి/ }).first().click();
  const panel = page.getByTestId("town-panel");
  await expect(panel.getByRole("listitem").filter({ hasText: "బెంగళూరు" })).toHaveCount(1);
  await panel.getByRole("button", { name: "నా ఊరు కనుగొను" }).click();
  await expect(panel).toContainText("మీరు బెంగళూరు దగ్గర");
  await expect(panel).toContainText("బెంగళూరు నగర జిల్లా · కర్ణాటక");
  await expect(panel).not.toContainText(/[\u0C80-\u0CFF]/);
  log.check();
});
