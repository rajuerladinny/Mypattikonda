import { expect, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* A city's bank list has over a thousand branches: it opens with the first 60, and search looks through all of them. */
test("Hyderabad's bank list opens short and finds any branch by its words", async ({ page }) => {
  const branch = (n: number, over = {}) => ({ ifsc: `SBIN00${String(n).padStart(5, "0")}`, bank: "State Bank of India", bank_te: "స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా", branch: `Branch ${n}`,
    area: "Pattikonda", address: "Koti, Hyderabad 500001", phone: null, micr: null, swift: null, neft: true, rtgs: true, imps: true, upi: true, has_atm: null, note: null,
    source: null, checked_on: null, ...over });
  const branches = [...Array.from({ length: 150 }, (_, i) => branch(i)), branch(900, { bank: "HDFC Bank", branch: "Madhapur", address: "Madhapur, Hyderabad 500081" })];
  await page.route("**/api/banks", (r) => r.fulfill({ json: { in_town: branches.length, banks_in_town: 2, branches } }));
  await freshStart(page);
  const w = watchErrors(page);
  await page.goto("/banks?lang=en");
  await expect(page.locator("article")).toHaveCount(60);
  await page.getByRole("button", { name: "Show more (91 left)" }).click();
  await expect(page.locator("article")).toHaveCount(120);
  await page.getByLabel("Find a bank or code").fill("hdfc 500081");
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "HDFC Bank" })).toBeVisible();
  w.check();
});
