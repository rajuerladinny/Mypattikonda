import { test, expect } from "@playwright/test";

test("savings use received quantities and fees and stay on the member device", async ({ page }) => {
  await page.route("**/api/society/space?market=true", (r) =>
    r.fulfill({ json: { society: { name: "Demo Apartments" }, me: "Demo member", posts: [] } }),
  );
  await page.route("**/api/society/space/pool", (r) =>
    r.fulfill({ json: { week: "2026-12-14", through: "2026-12-20", mine: {}, totals: {}, quotes: {} } }),
  );
  const panel = page.getByRole("region", { name: "Collective buying" });
  async function open(member: string) {
    await page.goto("/bengaluru/society/space?market=1&lang=en#" + member);
    await panel.getByText(/Buy together/).click();
    await panel.getByText("My savings").click();
  }
  const input = (name: string) => panel.locator('input[name="' + name + '"]');
  const click = (name: string) => panel.getByText(name, { exact: true }).click();
  async function record() {
    await panel.getByText(/Record purchase/).click();
    await input("kg").fill("5");
    await input("paid").fill("160");
    await input("fees").fill("15");
    await input("rate").fill("40");
    await click("Save purchase");
  }
  await open("demo");
  await record();
  await expect(panel).toContainText("₹25 saved");
  await record();
  await expect(panel).toContainText("Already recorded");
  await click("Cancel");
  await panel.getByLabel("Grocery").selectOption("onion");
  await panel.getByText(/Record purchase/).click();
  await input("kg").fill("1.5");
  await input("paid").fill("45");
  await click("Save purchase");
  await expect(panel).toContainText("₹220 spent · 1/2 compared");
  await expect(panel).toContainText("Onions · No comparison");
  await page.goto("about:blank");
  await open("other");
  await expect(panel).toContainText("₹0 spent");
  await page.goto("about:blank");
  await open("demo");
  await expect(panel).toContainText("₹220 spent");
  await panel.locator("article").filter({ hasText: "Tomatoes" }).getByText("Edit").click();
  await input("paid").fill("195");
  await click("Save purchase");
  await expect(panel).toContainText("₹10 extra");
  page.on("dialog", (d) => d.accept());
  await panel.locator("article").filter({ hasText: "Onions" }).getByText("Delete").click();
  await expect(panel).toContainText("₹210 spent · 1/1 compared");
  await click("Clear all history");
  await expect(panel).toContainText("₹0 spent");
});
