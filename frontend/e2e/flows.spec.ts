import { expect, test } from "@playwright/test";
import { freshStart, signIn, watchErrors } from "./helpers";

/* Whole jobs from start to finish: a resident sends something, an editor checks it, it appears. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

test("a resident's town story is checked by an editor, then shown", async ({ page }) => {
  const w = watchErrors(page);
  const title = `Test story ${Date.now()}`;
  await page.goto("/local-news/post?c=heritage");
  await page.locator("#n-title").fill(title);
  await page.locator("#n-body").fill("How the whole village gathers for the Jatara every year, as my grandmother told it. ".repeat(3));
  await page.locator("#n-name").fill("Test Resident");
  await page.locator("#n-phone").fill("9848012345");
  await page.locator("input[type=checkbox][required]").check();
  await page.getByRole("button", { name: "Send for checking" }).click();
  await expect(page.getByRole("status")).toContainText("Thank you");

  // Not public before an editor checks it.
  await page.goto("/stories");
  await expect(page.getByText(title)).toHaveCount(0);

  await signIn(page);
  await page.getByRole("tab", { name: "Local news" }).click();
  const row = page.locator("tr", { hasText: title });
  await row.getByRole("button", { name: "Publish" }).click();
  await expect(row).toHaveCount(0); // leaves the "Waiting" list
  await page.getByRole("button", { name: "Published", exact: true }).click();
  await expect(page.locator("tr", { hasText: title }).getByRole("button", { name: "Unpublish" })).toBeVisible();

  await page.goto("/stories");
  await expect(page.getByText(title)).toBeVisible();
  w.check();
});

test("editor sign-in refuses a wrong password", async ({ page }) => {
  await page.goto("/admin");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("incorrect");
});

test("every editor tab opens without crashing", async ({ page }) => {
  const w = watchErrors(page);
  await signIn(page);
  const tabs = page.getByRole("tab");
  const n = await tabs.count();
  expect(n).toBeGreaterThan(10);
  for (let i = 0; i < n; i++) {
    await tabs.nth(i).click();
    await expect(tabs.nth(i)).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toBeVisible();
  }
  await page.waitForLoadState("networkidle");
  w.check();
});

test("map shows places", async ({ page }) => {
  const w = watchErrors(page);
  await page.goto("/map");
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(page.locator(".leaflet-marker-icon, .leaflet-interactive").first()).toBeVisible();
  w.check();
});

test("quiz results screen has its heading", async ({ page }) => {
  // A test-only quiz, answered by the test itself; nothing is stored on the server.
  const q = (n: number) => ({ kind: "history", en: `Question ${n}`, te: `ప్రశ్న ${n}`, options: [{ en: "A", te: "A" }, { en: "B", te: "B" }], answer: 0, link: "/stories" });
  const quiz = { enabled: true, week: "2099-W01", number: 3, next: "2099-01-05", questions: [1, 2, 3, 4, 5].map(q), stats: { players: 0, average: null } };
  await page.route(/\/api\/games\/quiz(\?|$)/, (r) => r.fulfill({ json: quiz }));
  await page.route(/\/api\/games\/quiz\/result/, (r) => r.fulfill({ json: { players: 1, average: 5 } }));
  await page.goto("/quiz");
  await expect(page.locator("h1")).toContainText("How well do you know");
  await page.getByRole("button", { name: /Start/ }).click();
  for (let i = 0; i < 5; i++) {
    await page.locator(".qz-option").first().click();
    await page.locator(".qz-next").click();
  }
  await expect(page.locator("h1")).toContainText("Town quiz #3");
});
