import { expect, test } from "@playwright/test";

/* A page per metro station of Bengaluru, and the list of them on the metro page. */
test("from the list to a station, its places and the next station", async ({ page }) => {
  await page.goto("/bengaluru/metro?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Namma Metro stations");
  await page.getByTestId("metro-stations").getByRole("link", { name: "Indiranagar", exact: true }).click();
  await expect(page).toHaveURL(/\/metro\/indiranagar/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Indiranagar metro station");
  const kinds = page.getByTestId("ms-kinds").getByRole("button");
  await expect(kinds.first()).toHaveAttribute("aria-pressed", "true");
  const before = await page.getByTestId("ms-places").innerText();
  await kinds.nth(1).click();
  await expect(kinds.nth(1)).toHaveAttribute("aria-pressed", "true");
  expect(await page.getByTestId("ms-places").innerText()).not.toBe(before);
  await expect(page.locator(".ms-map .ms-spot")).toHaveCount(await page.getByTestId("ms-places").locator("li").count());
  await page.getByTestId("ms-close").getByRole("button").first().click();
  await expect(kinds.nth(1)).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("link", { name: "Halasuru →" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Halasuru metro station");
  await page.getByRole("link", { name: "Fares from here" }).click();
  await expect(page.locator("#metro-from")).toHaveValue("halasuru");
});

test("an area page leads to its station; an unknown station says so", async ({ page }) => {
  await page.goto("/bengaluru/near/indiranagar?lang=en");
  await page.locator('.area-top a[href*="/metro/"]').click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Indiranagar metro station");
  await page.goto("/bengaluru/metro/nowhere");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that page");
});

test("fits small phones in both languages", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, word] of [["/bengaluru/metro/jayadeva-hospital?lang=kn", "ಜಯದೇವ ಆಸ್ಪತ್ರೆ ಮೆಟ್ರೋ ನಿಲ್ದಾಣ"], ["/bengaluru/metro/infosys-foundation-konappana-agrahara?lang=en", "Infosys Foundation Konappana Agrahara metro station"]]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(word);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});
