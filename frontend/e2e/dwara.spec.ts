import { expect, test } from "@playwright/test";

test("Tirumala festival guidance follows India dates and replaces regular entry advice", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-19T18:29:00Z") });
  await page.goto("/tirumala?lang=en");
  const festival = page.locator('[aria-labelledby="dwara-title"]');
  await expect(page.locator("#ways-h")).toBeVisible();
  await expect(festival).toHaveCount(0);
  await page.clock.fastForward(60000);
  await expect(festival).toContainText("Token required");
  await expect(festival).toContainText("22–29 Dec");
  await expect(festival.getByTestId("dwara-wishes")).toContainText("Vaikunta Ekadasi wishes to everyone");
  await expect(page.locator("#ways-h")).toHaveCount(0);
  await expect(page.locator("#fees-h")).toHaveCount(0);
  await expect(page.locator("#news-h")).toHaveCount(0);
  const crowd = festival.getByTestId("dwara-crowd-report");
  await expect(crowd).toContainText("20 Dec TTD report");
  await expect(crowd).toContainText("not a live wait");
  await expect(crowd.getByRole("link")).toHaveAttribute("href", "https://news.tirumala.org/total-pilgrims-who-had-darshan-on-19-12-2026-72652/");
  await expect(festival.locator("a")).toHaveCount(4);
  for (const link of await festival.locator("a").all()) {
    await expect(link).toHaveAttribute("href", /^https:\/\/(news|www)\.tirumala\.org\//);
  }
  await page.clock.fastForward(10 * 86400000);
  await expect(festival).toHaveCount(0);
  await expect(page.locator("#ways-h")).toBeVisible();
});

test("Home wishes Vaikunta Ekadasi in Kannada during the festival", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-21T06:00:00Z") });
  await page.goto("/bengaluru?lang=kn");
  await expect(page.getByTestId("dwara-wish")).toContainText("ವೈಕುಂಠ ಏಕಾದಶಿಯ ಶುಭಾಶಯಗಳು");
});

test("Tirumala page shows Vaikunta Ekadasi across India during the festival, with temple links and a local link", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-21T06:00:00Z") });
  await page.goto("/pattikonda/tirumala?lang=te");
  const india = page.getByTestId("ekadasi-india");
  await expect(india.getByRole("heading", { level: 2 })).toHaveText(/దేశమంతటా వైకుంఠ ఏకాదశి/);
  await expect(india.locator("article")).toHaveCount(4);
  await expect(india.locator("[data-temple=srirangam] a")).toHaveAttribute("href", "https://srirangamranganathar.hrce.tn.gov.in/");
  await expect(india.locator("[data-temple=triplicane] a")).toHaveAttribute("href", "https://parthasarathy.hrce.tn.gov.in/hrcehome/index_temple.php?tid=5");
  await expect(india.locator("[data-temple=bhadrachalam] a")).toHaveAttribute("href", "https://bhadradritemple.telangana.gov.in/");
  await expect(india.getByRole("link", { name: /మీ దగ్గర ఆలయాలు/ })).toHaveAttribute("href", /\/temples$/);
  await page.clock.fastForward(10 * 86400000);
  await expect(india).toHaveCount(0);
});
