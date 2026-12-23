import { expect, test } from "@playwright/test";
import { askForEverything, watchErrors } from "./helpers";

/* The posting rules before a phone's first post, and hiding one person's posts on a phone. */
test.use({ storageState: { cookies: [], origins: [] } });

const QUESTION = "Where can I get a ration card form?";

test("the first post asks to agree to the rules; Not now sends nothing", async ({ page }) => {
  const watch = watchErrors(page);
  let sent = 0;
  await page.route("**/api/questions", (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sent += 1;
    return route.fulfill({ status: 201, json: { reference: "Q-TEST-1", key: "k", message: "ok" } });
  });
  await page.goto("/ask/new?lang=en");
  const box = page.locator("form").filter({ has: page.locator("#aq-t") });
  await box.locator("#aq-t").fill(QUESTION);
  await box.getByRole("button", { name: "Send for checking" }).click();
  const rules = page.getByTestId("posting-rules");
  await expect(rules).toBeVisible();
  await expect(rules).toContainText("No abuse, hate, threats or adult content.");
  await rules.getByRole("button", { name: "Not now" }).click();
  await expect(rules).toHaveCount(0);
  await expect(page.getByText("Not sent. Agree to the posting rules")).toBeVisible();
  expect(sent).toBe(0);
  await expect(box.locator("#aq-t")).toHaveValue(QUESTION);

  await box.getByRole("button", { name: "Send for checking" }).click();
  await rules.getByRole("button", { name: "I agree, send it" }).click();
  await expect.poll(() => sent).toBe(1);
  await page.goto("/ask/new?lang=en"); // the next post doesn't ask again
  await box.locator("#aq-t").fill(QUESTION);
  await box.getByRole("button", { name: "Send for checking" }).click();
  await expect.poll(() => sent).toBe(2);
  await expect(rules).toHaveCount(0);
  watch.check();
});

test("hide one person's posts, undo it, and find them again on Delete my data", async ({ page }) => {
  const watch = watchErrors(page);
  const post = (id: number, title: string, author: string, contact_name: string) => ({
    id, kind: "sell", title, description: "Good condition.", area: null, price_rupees: 500, photo: null, town: null, lang: "en",
    contact_name, contact_phone: "9000000000", author, published_at: "2026-12-20T08:00:00Z", expires_on: "2027-01-20", status: "published",
  });
  await askForEverything(page);
  await page.route("**/api/board*", (route) => route.fulfill({ json: [
    post(1, "Sample item one", "paaa", "Sample Writer"), post(2, "Sample item two", "paaa", "Sample Writer"), post(3, "Sample item three", "pbbb", "Other Writer")] }));
  await page.goto("/board?lang=en");
  await expect(page.getByText("Sample item one")).toBeVisible();
  await page.getByRole("button", { name: "Hide this person's posts" }).first().click();
  await expect(page.getByText("Sample item one")).toHaveCount(0);
  await expect(page.getByText("Sample item two")).toHaveCount(0);
  await expect(page.getByText("Sample item three")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Sample item two")).toBeVisible();

  await page.getByRole("button", { name: "Hide this person's posts" }).first().click();
  await page.goto("/delete-my-data?lang=en");
  const list = page.getByTestId("hidden-people");
  await expect(list).toContainText("hid on this phone: 1.");
  await list.getByRole("button", { name: "Show again: Sample Writer" }).click();
  await expect(list).toContainText("You haven't hidden anyone's posts");
  await page.goto("/board?lang=en");
  await expect(page.getByText("Sample item one")).toBeVisible();
  watch.check();
});
