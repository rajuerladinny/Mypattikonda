import { test, expect } from "@playwright/test";

test("pilot puts My neighbourhood on screen and keeps the mobile shortcuts usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.route("**/api/neighbour-needs/pulse?radius=3", (r) =>
    r.fulfill({
      json: {
        week: "2026-12-14",
        through: "2026-12-20",
        as_of: "2026-12-19T14:00:00Z",
        needs: [
          { category: "schools", count: 5 },
          { category: "kirana", count: 4 },
        ],
        updates: [],
        history: [],
      },
    }),
  );
  await page.goto("/bengaluru/?lang=en");
  const hero = page.locator(".ah-hero"),
    dock = page.locator(".area-dock");
  await expect(hero.getByRole("link", { name: "My neighbourhood" })).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".ah-cards a")).toHaveCount(6);
  await expect(page.locator(".ah-counts")).toContainText("9Published requests");
  await expect(page.locator(".ah-peek")).toHaveCount(0);
  await hero.getByTestId("start-change").click();
  await expect(page.locator(".apt-backdrop")).toBeVisible();
  await expect(dock.locator("nav")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(dock.locator("nav")).toBeVisible();
  await hero.getByRole("link", { name: "My neighbourhood" }).click();
  await expect(page.locator(".hg")).toBeVisible();
  await page.locator(".pulse-link").click();
  await expect(page.locator(".pulse")).toBeVisible();
  await dock.getByRole("link", { name: "My Area" }).click();
  await expect(page.locator(".hg")).toBeVisible();
  await dock.getByRole("button", { name: "More" }).click();
  await expect(page.locator('[data-tour="menu"]')).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await dock.getByRole("link", { name: "Home" }).click();
  await page.locator(".ah-cards").getByText("Demand radar").click();
  await expect(page.locator(".radar")).toBeVisible();
  await dock.getByRole("link", { name: "Home" }).click();
  await page.locator(".ah-cards").getByText("My savings").click();
  await expect(page.getByText(/My savings opens with/)).toBeVisible();
  await page.goto("/bengaluru/?lang=kn");
  await expect(hero.getByRole("link", { name: "ನನ್ನ ಸುತ್ತಮುತ್ತ" })).toBeInViewport({ ratio: 1 });
  await expect(dock.getByText("ನನ್ನ ಪ್ರದೇಶ")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(dock).toBeHidden();
  await expect(hero).toBeVisible();
});

test("the savings shortcut opens the member ledger and homepage totals require a tap", async ({ page }) => {
  await page.route("**/api/society/space?market=true", (r) =>
    r.fulfill({ json: { society: { name: "Demo Apartments" }, me: "Demo member", posts: [] } }),
  );
  await page.route("**/api/society/space/pool", (r) =>
    r.fulfill({ json: { week: "2026-12-14", through: "2026-12-20", mine: {}, totals: {}, quotes: {} } }),
  );
  await page.goto("/bengaluru/society/space?market=1&lang=en#example");
  await expect(page.getByText(/Demo member/).first()).toBeVisible();
  await page.goto("/bengaluru/?lang=en");
  await page.locator(".ah-cards").getByText("My savings").click();
  const ledger = page.getByRole("region", { name: "Collective buying" });
  await ledger.getByText(/Record purchase/).click();
  await ledger.locator('[name="kg"]').fill("2");
  await ledger.locator('[name="paid"]').fill("50");
  await ledger.locator('[name="rate"]').fill("40");
  await ledger.getByText("Save purchase").click();
  await expect(ledger).toContainText("₹30 saved");
  await page.goto("/bengaluru/?lang=en");
  const summary = page.locator(".ah-peek");
  await expect(summary).not.toContainText("₹30");
  await summary.click();
  await expect(summary).toContainText("₹30 saved");
  await summary.click();
  await expect(summary).not.toContainText("₹30");
});
