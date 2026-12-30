import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("Guntakal distances fit on a phone and reset to the full guide", async ({ page }) => {
  await page.goto("/guntakal/visit?lang=en");
  const distance = page.getByRole("group", { name: "Distance", exact: true });
  await expect(distance.getByRole("button")).toHaveCount(4);
  await expect(distance.getByText("Within 100 km")).toBeInViewport();
  await distance.getByText("Within 50 km").click();
  await expect(page.getByTestId("visit-found")).toContainText("Kasapuram");
  await expect(page.getByTestId("visit-found")).toContainText("5 km by road");
  await distance.getByText("Any distance").click();
  await expect(page.getByTestId("visit-lead")).toBeVisible();
});

test("a draft explains its status and a published town omits the notice", async ({ page }) => {
  const preview = page.getByText(/Preview · We’re checking/);
  const response = await page.goto("/gurugram/?lang=en");
  expect(await response?.text()).toContain('name="robots" content="noindex');
  await expect(preview).toBeVisible();
  await page.goto("/?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Pattikonda");
  await expect(preview).toHaveCount(0);
});

test("city rentals offer an explicit opt-in", async ({ page }) => {
  await page.goto("/bengaluru/rentals?lang=en");
  const alerts = page.getByRole("link", { name: "Get rental alerts for my area" });
  await expect(alerts).toHaveAttribute("href", /\/bengaluru\/alerts\?topic=rentals/);
  await expect(page.getByText("Homes, rooms, PGs and shops for rent in Bengaluru.")).toBeVisible();
});
