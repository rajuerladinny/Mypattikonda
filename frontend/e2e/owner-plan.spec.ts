import { expect, test } from "@playwright/test";
import { EDITOR, freshStart, watchErrors } from "./helpers";

/* An owner asks for a plan and answers the price question; the editor starts the plan; the shop is marked "Sponsored", not checked. */
test("an owner asks for a plan, an editor starts it, and the shop is marked Sponsored", async ({ page, request }) => {
  test.setTimeout(60_000);
  const log = watchErrors(page);
  const auth = { Authorization: `Bearer ${(await (await request.post("/api/admin/login", { data: EDITOR })).json()).token}` };
  const slug = "test-plan-shop"; // its own shop, not an example one: the Shops page leaves those out
  await request.post("/api/admin/places", { headers: auth, data: { slug, category_slug: "mobile-shops", name_en: "Test Plan Shop" } }); // still there after an earlier run
  expect((await request.post(`/api/admin/places/${slug}/status/published`, { headers: auth })).ok()).toBe(true);
  const key = ((await (await request.post(`/api/admin/places/${slug}/owner-link`, { headers: auth })).json()).url as string).split("#")[1];
  const stopAll = async () => {
    for (const p of await (await request.get("/api/admin/plans", { headers: auth })).json()) if (p.place.slug === slug && p.status === "published") await request.post(`/api/admin/plans/${p.id}/stop`, { headers: auth });
  };
  await stopAll();
  await request.delete("/api/owner/plan/ask", { headers: { "X-Owner-Key": key } });

  await freshStart(page);
  await page.goto(`/owner?lang=en#${key}`);
  const plan = page.getByTestId("owner-plan");
  await expect(plan).toContainText("Your listing stays free");
  await expect(plan.getByRole("button", { name: "Ask to stop my plan" })).toHaveCount(0);
  await plan.getByRole("radio", { name: /₹199/ }).check();
  await expect(plan.getByTestId("price-trial")).toContainText("Saved.");
  await plan.getByRole("radio", { name: /Premium/ }).check();
  await plan.getByLabel("For how long").selectOption("3");
  await plan.getByRole("button", { name: "Ask for this plan" }).click();
  await expect(plan).toContainText("You asked for Premium, 3 months. An editor will call you. Pay nothing before that.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.reload();
  await expect(plan.getByRole("radio", { name: /₹199/ })).toBeChecked();
  await page.goto("/shops?lang=en");
  const card = page.locator("article.card", { has: page.locator(`a[href$="/shops/${slug}"]`) }).first();
  await expect(card).toBeVisible();
  await expect(page.locator(".paid-label")).toHaveCount(0);

  await request.post("/api/admin/plans", { headers: auth, data: { place_slug: slug, plan: "premium", months: 3 } });
  await page.reload();
  await expect(card.locator(".paid-label")).toHaveText("Sponsored");
  await expect(page.getByTestId("paid-note")).toContainText("look for “Checked by editors”");
  await page.goto(`/owner?lang=en#${key}`);
  await expect(plan).toContainText("It ends by itself");
  await plan.getByRole("button", { name: "Ask to stop my plan" }).click();
  await expect(plan).toContainText("You asked to stop your plan");
  await plan.getByRole("button", { name: "Cancel this request" }).click();
  await expect(plan.getByRole("button", { name: "Ask to stop my plan" })).toBeVisible();
  await stopAll();
  await request.post(`/api/admin/places/${slug}/status/archived`, { headers: auth });
  log.check();
});
