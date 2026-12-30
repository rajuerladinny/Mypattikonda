import { expect, test } from "@playwright/test";

/* A suggested trip: the town's own title and road distance, stops that open, other towns, and the fuel share. */
test("a trip names its town, opens a stop and leads to the same trip from another town", async ({ page }) => {
  await page.goto("/gooty/visit/trips/nandyal-temple-circuit?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Gooty to Yaganti, Mahanandi and Ahobilam");
  await expect(page).toHaveTitle(/^Gooty to Yaganti, Mahanandi and Ahobilam: \d+ km trip/);
  await expect(page.getByTestId("trip-road")).toContainText("Gooty to Yaganti 73 km");
  const second = page.getByRole("button", { name: "Mahanandi" });
  await expect(second).toHaveAttribute("aria-expanded", "false");
  await second.click();
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".plan-stop:visible")).toHaveCount(1);
  await expect(page.locator(".plan-stop:visible").getByRole("link", { name: /Timings and details/ })).toHaveAttribute("href", /\/gooty\/visit\/mahanandi$/);
  await page.locator(".plan-from").getByRole("link", { name: /Pattikonda/ }).click();
  await expect(page).toHaveURL(/:\d+\/visit\/trips\/nandyal-temple-circuit/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pattikonda to Yaganti, Mahanandi and Ahobilam");
});

test("the fuel share gives litres first, and rupees only from a typed price", async ({ page }) => {
  await page.goto("/anantapur/visit/trips/kasapuram-day-trip?lang=en");
  const sum = page.locator(".plan-sum");
  await expect(sum).toContainText("11.3 litres");
  await expect(sum).not.toContainText("₹");
  await page.getByLabel(/Fuel price today/).fill("100");
  await expect(sum).toContainText("₹283 each");
  await page.getByLabel(/People/).fill("2");
  await expect(sum).toContainText("₹567 each");
  await page.reload();
  await expect(page.getByLabel(/Fuel price today/)).toHaveValue("100");
});

test("fits small phones in Telugu and Kannada", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, word] of [["/gooty/visit/trips/nandyal-temple-circuit?lang=te", "గుత్తి నుండి యాగంటి"], ["/bengaluru/visit/trips/nandi-ghati-subramanya?lang=kn", "ಘಾಟಿ"]]) {
    await page.goto(path);
    await expect(page.locator(".plan h1")).toContainText(word);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});
