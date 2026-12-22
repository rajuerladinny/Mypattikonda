import { expect, test } from "@playwright/test";

const AREAS = { areas: [{ slug: "hoodi", name: "Hoodi", name_local: "హూడి" }, { slug: "kallur", name: "Kallur", name_local: null }] };

test("a city's home page leads to its best-known areas and to all of them", async ({ page }) => {
  await page.route("**/api/near-top", (r) => r.fulfill({ json: AREAS }));
  await page.goto("/kurnool/?lang=te");
  const box = page.getByTestId("area-links");
  await expect(async () => { await page.mouse.wheel(0, 900); await expect(box).toBeVisible({ timeout: 500 }); }).toPass({ timeout: 30_000 });
  await expect(box.getByRole("link")).toHaveText(["హూడి", "Kallur", "అన్ని ప్రాంతాలు →"]);
  await expect(box.getByRole("link", { name: "Kallur" })).toHaveAttribute("href", "/kurnool/near/kallur");
  await expect(box.getByRole("link", { name: /అన్ని/ })).toHaveAttribute("href", "/kurnool/near");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("a town without area pages shows no area links", async ({ page }) => {
  await page.route("**/api/near-top", (r) => r.fulfill({ json: { areas: [] } }));
  const asked = page.waitForResponse("**/api/near-top");
  await page.goto("/");
  await expect(async () => { await page.mouse.wheel(0, 900); await expect(page.getByRole("contentinfo")).toBeInViewport({ timeout: 500 }); }).toPass({ timeout: 30_000 });
  await asked;
  await expect(page.getByTestId("area-links")).toHaveCount(0);
});
