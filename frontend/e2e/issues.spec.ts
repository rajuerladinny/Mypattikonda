import { expect, test } from "@playwright/test";
import { freshStart, signIn, watchErrors } from "./helpers";

// A 1×1 picture is too small to matter here; the browser makes a real one.
const picture = async (page: import("@playwright/test").Page) => Buffer.from(await page.evaluate(() => {
  const c = document.createElement("canvas"); c.width = 640; c.height = 420;
  const x = c.getContext("2d")!; x.fillStyle = "#4a7"; x.fillRect(0, 0, 640, 420); x.fillStyle = "#fff"; x.font = "60px sans-serif"; x.fillText("TEST PHOTO", 120, 220);
  return c.toDataURL("image/jpeg").split(",")[1];
}), "base64");
const fits = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("a local issue: reported, checked, answered by a neighbour, corrected and withdrawn", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const log = watchErrors(page);
  const place = `Test corner ${Date.now()}`;
  await freshStart(page);
  await page.goto("/issues?lang=en");
  await expect(page.getByText("Mana Ooru is not a government office", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: /Report an issue/ }).click();
  await page.getByRole("button", { name: "Send for checking" }).click(); // empty: says what is missing
  await expect(page.getByText("Please say where.")).toBeVisible();
  await page.getByLabel(/Streetlight not working/).check();
  await page.getByLabel("Where?").fill(place);
  await page.getByLabel("What do you see, and since when?").fill("The light by the bus stop has been off for a week.");
  await page.getByLabel("Photo (optional)").setInputFiles({ name: "light.jpg", mimeType: "image/jpeg", buffer: await picture(page) });
  await page.getByLabel("Your phone (optional)").fill("9876500000");
  await page.getByLabel(/I saw this myself/).check();
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "Send for checking" }).click();
  await expect(page.getByText(/^CIV-/)).toBeVisible();
  await page.goto("/issues");
  await expect(page.getByText(place)).toHaveCount(0); // not until it's checked

  const other = await browser.newContext(), editor = await other.newPage();
  await signIn(editor);
  await editor.goto("/admin?tab=Local%20issues");
  const row = editor.getByTestId("admin-issue").filter({ hasText: place });
  await expect(row).toContainText("9876500000");
  await row.getByRole("button", { name: "Publish" }).click();
  await row.getByText("Add an update").click();
  await row.getByLabel("What was said").fill("TEST: the lamp will be changed this week.");
  await row.getByLabel(/^Source/).fill("TEST office, by phone");
  await row.getByRole("button", { name: "Add", exact: true }).click();

  // the same other phone, as a neighbour
  await editor.goto("/issues");
  await editor.getByTestId("issue").filter({ hasText: place }).click();
  await expect(editor.getByTestId("update").first()).toContainText("Office");
  await expect(editor.getByTestId("update").first()).toContainText("TEST office, by phone");
  await expect(editor.getByText("9876500000")).toHaveCount(0);
  await editor.getByRole("button", { name: /I see it too/ }).click();
  await expect(editor.getByText("1 see it too · 0 say it's fixed")).toBeVisible();

  await page.goto("/issues/mine");
  const mine = page.getByTestId("mine");
  await expect(mine).toContainText("1 more see it too");
  await mine.getByRole("button", { name: /It's fixed/ }).click();
  await expect(mine).toContainText("Marked fixed");
  await mine.getByRole("button", { name: "It's still broken" }).click();
  await mine.getByRole("button", { name: /Correct it/ }).click();
  await mine.getByLabel("What do you see, and since when?").fill("Two lights by the bus stop have been off for a week.");
  await mine.getByLabel("Delete the photo").check();
  await mine.getByRole("button", { name: "Send for checking" }).click();
  await expect(mine).toContainText("Waiting for an editor's check");
  await expect(mine.locator("img")).toHaveCount(0);
  await editor.reload();
  await expect(editor.getByRole("heading", { name: "This issue isn't here" })).toBeVisible();

  page.once("dialog", (d) => void d.accept());
  await mine.getByRole("button", { name: /Withdraw it/ }).click();
  await expect(page.getByText("No report has been sent from this phone.")).toBeVisible();
  await editor.goto("/admin?tab=Local%20issues");
  await expect(editor.getByText(place)).toHaveCount(0);
  await other.close();
  log.check();
});

test("local issue pages fit the phone in Kannada and Telugu", async ({ page }) => {
  const log = watchErrors(page);
  for (const [town, lang, name] of [["bengaluru", "kn", "ಸ್ಥಳೀಯ ಸಮಸ್ಯೆಗಳು"], ["pattikonda", "te", "స్థానిక సమస్యలు"]]) {
    for (const path of ["", "/report", "/mine"]) {
      await page.goto(`/${town}/issues${path}?lang=${lang}`);
      await expect(page.locator("main h1")).toBeVisible();
      await expect(page.locator(".crumbs")).toContainText(name);
      expect(await fits(page), `${town} ${path}`).toBe(true);
    }
  }
  log.check();
});
