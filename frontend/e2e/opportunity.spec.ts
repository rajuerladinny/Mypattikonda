import { test, expect } from "@playwright/test";

test("opportunity map separates public requests from directory pins across every radius", async ({ page }) => {
  const categories = [
    "kirana",
    "pharmacies",
    "schools",
    "colleges",
    "tuition-preschools",
    "bakeries",
    "fruit-veg-flowers",
    "hospitals",
    "auto-repair",
    "transport-stops",
  ];
  const added = categories.flatMap((category) =>
    [0, 1, 2, 3, 4, 5].map((i) => ({
      category,
      id: category + "-example-" + i,
      name: "Example " + category + " " + (i === 1 ? 0 : i),
      area: "Kodigehalli",
      type: "Example",
      list: "retail",
      band: 100,
      lat: 13.004874 + [0.00001, 0.00002, 0.015, 0.036, 0.06, 0.002][i],
      lon: 77.730565,
      pos: i === 5 ? "estimate" : "editor",
    })),
  );
  await page.route("**/api/area-places**", (r) => r.fulfill({ json: { positions: {}, added } }));
  await page.route("**/api/neighbour-needs*", (r) => {
    const radius = Number(new URL(r.request().url()).searchParams.get("radius"));
    return r.fulfill({
      json: {
        week: "2026-12-14",
        through: "2026-12-20",
        needs: categories.map((category) => ({ category, count: radius === 1 ? 2 : radius * 4 })),
      },
    });
  });
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en");
  const g = page.locator(".hg");
  await g.getByRole("button", { name: /Business opportunity map/ }).click();
  const panel = g.getByRole("region", { name: "Business opportunity map" });
  const select = panel.getByRole("combobox");
  const stats = panel.getByTestId("op-stats").locator("b");
  await expect(select.locator("option")).toHaveCount(10);
  const previous = new Map<string, number>();
  for (const km of [1, 3, 5]) {
    await g.getByRole("button", { name: km + " km", exact: true }).click();
    await expect(stats.first()).toHaveText(km === 1 ? "—" : String(km * 4));
    await expect(stats.nth(1)).toHaveText(/^\d+$/);
    if (km > 1) await expect(select).toHaveValue("transport-stops");
    for (const c of categories) {
      await select.selectOption(c);
      await expect(panel.locator("ol")).toContainText("Example " + c + " 0");
      await expect(panel.locator("ol button").filter({ hasText: "Example " + c + " 0" })).toHaveCount(1);
      await expect(panel.locator("details")).toContainText("Example " + c + " 5");
      const n = Number(await stats.nth(1).innerText());
      expect(n).toBeGreaterThan(previous.get(c) ?? 0);
      previous.set(c, n);
      expect(await panel.locator("svg[role=img] circle").count()).toBe(n + 2);
    }
  }
  await expect(panel.getByText(/List my business/)).toHaveAttribute("href", /list-your-shop/);
  await panel.getByText(/Request a service/).click();
  await expect(g.locator(".radar")).toBeVisible();
});
