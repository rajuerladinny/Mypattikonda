import { expect, test } from "@playwright/test";
import { EDITOR, freshStart, signIn } from "./helpers";

test("an admin sees everything one account did", async ({ page }) => {
  await freshStart(page);
  const name = `Quiet ${Date.now()}`;
  const { token } = await (await page.request.post("/api/admin/login", { data: EDITOR })).json();
  const made = await page.request.post("/api/admin/users", { headers: { Authorization: `Bearer ${token}` },
    data: { email: `quiet-${Date.now()}@example.com`, name, password: "a long test password 2026", role: "editor" } });
  expect(made.ok()).toBeTruthy();
  await signIn(page);
  await page.goto("/admin?tab=Activity&lang=en");
  const answer = page.waitForResponse((r) => r.url().includes("/admin/activity") && r.url().includes("user_id="));
  await page.getByLabel("Changes made by").selectOption({ label: name });
  expect(await (await answer).json()).toEqual([]); // this account changed nothing
  await expect(page.locator(".admin-table tbody tr")).toHaveCount(0);
});
