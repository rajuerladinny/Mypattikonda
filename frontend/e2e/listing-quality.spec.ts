import { expect, test } from "@playwright/test";
import { freshStart, signIn } from "./helpers";

test("listing quality filters conflicts and records a field decision", async ({ page }) => {
  await freshStart(page);
  await signIn(page);
  await page.goto("/admin?tab=Listing+quality&lang=en");
  const panel = page.locator('section[aria-labelledby="quality-title"]');
  await expect(panel).toContainText("draft and published listings");
  // Use fictional rows for the shared screenshots. Never capture a live editor inbox.
  const fields = ["name", "contact", "hours", "pin"].map((field, i) => ({
    field, state: ["checked", "missing", "stale", "unchecked"][i], version: "v" + i,
    value: ["Sample Bakery", "", "Mon–Sat 08:00–19:00", "15.4, 77.5"][i],
    date: i === 2 ? "2026-05-16" : null, source: i === 2 ? "editor" : null,
  }));
  const row = { name: "Sample Bakery", slug: "sample-bakery", category: "Bakeries",
    status: "published", claims: 0, reports: 1, area: "Market Road", fields,
    flags: ["report", "hours", "contact"], source: "Sample data" };
  const rows = [row, { ...row, slug: "example", name: "Example Store", category: "Groceries",
    reports: 0, flags: ["pin"], area: "Bus stand" }];
  await page.route("**/api/admin/listing-quality", route => route.fulfill({ json: { age_days: 90, closures: [], rows } }));
  await page.route("**/api/admin/listing-quality/sample-bakery", route => {
    const data = route.request().postDataJSON();
    expect(data).toMatchObject({ field: "hours", decision: "dispute", source: "editor" });
    fields[2].state = "disputed";
    row.flags.push("conflict");
    return route.fulfill({ json: {} });
  });
  await panel.getByRole("button", {name: "Refresh"}).click();
  await expect(panel.getByRole("article")).toHaveCount(2);
  await expect(panel).toContainText("Sample Bakery");
  await panel.screenshot({ path: "search-previews/Listing-quality.png", animations: "disabled", scale: "css" });
  await panel.getByLabel("Review queue").selectOption("report");
  await expect(panel.getByRole("article")).toHaveCount(1);
  const card = panel.getByRole("article");
  await card.getByText("Review details", {exact:true}).click();
  await card.locator("summary").filter({hasText: "Hours"}).click();
  await card.locator("details[open] > .grid").getByLabel("Private review reason").fill("Posted times differ from the listing");
  await card.getByRole("button", { name: "Confirm field" }).focus();
  await expect(page.locator(".script-typing")).toHaveCount(0);
  await card.screenshot({ path: "search-previews/Field-review.png", animations: "disabled", scale: "css" });
  await card.getByRole("button", { name: "Flag dispute" }).click();
  await expect(card).toContainText("Disputed or changed");
});
