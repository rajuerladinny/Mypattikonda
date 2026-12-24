import { expect, test } from "@playwright/test";
import { freshStart } from "./helpers";

test.use({ viewport: { width: 320, height: 640 }, colorScheme: "dark", reducedMotion: "reduce" });

for (const lang of ["en", "te", "kn"]) {
  test("Mana deep link survives reload and back on a narrow screen, " + lang, async ({ page }) => {
    await freshStart(page);
    await page.goto("/search?mode=mana&lang=" + lang);
    const input = page.locator(".mana input[type=search]");
    const checkSearch = async () => {
      await expect(input).toBeVisible();
      const params = new URL(page.url()).searchParams;
      expect(params.get("mode")).toBe("mana");
      expect(params.get("lang")).toBe(lang);
      await input.focus();
      await expect(input).toBeFocused();
      await expect.poll(() => input.evaluate(el => {
        const box = el.getBoundingClientRect();
        return box.left >= -1 && box.right <= document.documentElement.clientWidth + 1;
      })).toBe(true);
    };
    await checkSearch();
    await page.reload();
    await checkSearch();
    await page.goto("/?lang=" + lang);
    const links = page.getByTestId("my-ooru").locator(".mo-tiles a");
    await expect(links.first()).toBeVisible();
    const names = await links.allTextContents();
    expect(names.length).toBeGreaterThan(0);
    await page.goBack();
    await checkSearch();
    await page.goForward();
    await expect(links).toHaveText(names);
  });
}
