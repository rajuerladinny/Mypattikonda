import { expect, test } from "@playwright/test";
import { EDITOR, freshStart, signIn, watchErrors } from "./helpers";

/* Opening a city: an admin runs its check, and a native speaker corrects an area name, which the site shows at once. */
test("an admin checks a city and corrects an area name", async ({ page, request }) => {
  const log = watchErrors(page);
  const token = (await (await request.post("/api/admin/login", { data: EDITOR })).json()).token as string;
  const here = { Authorization: `Bearer ${token}`, "X-Location": "vijayawada" };
  await request.delete("/api/admin/area-names?name=Patamata", { headers: here });
  const onSite = async () => (await (await request.get("/api/localities", { headers: here })).json()).localities.find((l: { name: string }) => l.name === "Patamata").name_local as string;
  const before = await onSite();

  await freshStart(page);
  await signIn(page);
  await page.goto("/admin?tab=" + encodeURIComponent("Mana Ooru towns"));
  const check = page.getByTestId("city-check-vijayawada");
  await check.getByRole("button", { name: "Run the check" }).click();
  await expect(check).toContainText("Not ready yet", { timeout: 20_000 });
  await expect(check).toContainText("✅ Every place in the list is on the server");
  await expect(check).toContainText("⬜ A native speaker checked the names of areas with a page");
  await check.getByRole("link", { name: /Check the names/ }).click();

  const names = page.getByTestId("area-names");
  const review=names.getByTestId("launch-review");
  await review.locator("summary").click();
  await expect(review.getByRole("link",{name:"తెలుగు"}).first()).toHaveAttribute("href",/vijayawada\/near\/.+lang=te/);
  await expect(review.getByRole("link",{name:"English"})).toHaveCount(7);
  await page.setViewportSize({width:390,height:1580});
  await page.evaluate(async()=>{await document.fonts.ready;});
  await review.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await review.screenshot({path:"search-previews/City-review.png",scale:"css",animations:"disabled"});
  await review.locator("summary").click();
  await names.getByLabel("Find an area (English or local name)").fill("Patamata");
  const row = names.locator('[data-area="Patamata"]');
  await expect(row.getByRole("button", { name: "Right" })).toBeVisible();
  await row.getByRole("textbox").fill("Patamata");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByRole("alert")).toContainText("Write the name in Telugu letters.");
  await row.getByRole("textbox").fill("పటమట పరీక్ష"); // "Patamata test": put back below
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row).toContainText("The map data said: " + before);
  expect(await onSite()).toBe("పటమట పరీక్ష");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await row.getByRole("button", { name: "Undo" }).click();
  await expect(row.getByRole("button", { name: "Right" })).toBeVisible();
  expect(await onSite()).toBe(before);
  log.check();
});
