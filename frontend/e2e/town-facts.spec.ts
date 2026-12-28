import { expect, test } from "@playwright/test";
import { freshStart } from "./helpers";

test.beforeEach(({ page }) => freshStart(page));

test("a town's own page answers its name: facts, sources and roads", async ({ page }) => {
  await page.goto("/guntakal/about");
  const box = page.getByTestId("town-glance");
  await expect(page.getByRole("heading", { level: 1, name: "About Guntakal" })).toBeVisible();
  await expect(box).toContainText("515801");
  await expect(box).toContainText("Guntakal Junction");
  await expect(box.getByRole("link", { name: /Hospitals and pharmacies/ })).toHaveAttribute("href", "/guntakal/doctors");
  await box.getByText("Where these facts come from").click();
  await expect(box).toContainText("Census of India 2011");
  await expect(page.getByRole("heading", { name: "Guntakal railway division" })).toBeVisible();
  await box.getByRole("link", { name: /^Kasapuram\s*5 km/ }).click();
  await expect(page).toHaveURL(/\/distance\/guntakal-to-kasapuram$/);
});

test("the home page has the same facts, in the town's own language too", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("town-glance")).toContainText("518380");
  await page.goto("/vijayawada");
  await expect(page.getByTestId("town-glance")).toContainText("1,034,358");
  await page.goto("/bengaluru/about?lang=kn");
  await expect(page.getByTestId("town-glance")).toContainText("ಕರ್ನಾಟಕದ ರಾಜಧಾನಿ");
  await expect(page.getByTestId("town-glance").getByText(/[\u0C00-\u0C7F]/)).toHaveCount(0); // no Telugu on a Kannada page
});
