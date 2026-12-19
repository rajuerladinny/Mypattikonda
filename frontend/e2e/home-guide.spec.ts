import { test, expect } from "@playwright/test";

test("neighbourhood uses local results, saves places and reports only coarse gaps", async ({page})=>{
  const reports: unknown[]=[];
  await page.route("**/api/guide-miss", route=>{
    reports.push(route.request().postDataJSON());
    return route.fulfill({json:{ok:true}});
  });
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en");
  const guide=page.locator(".hg");
  const click=(name:string)=>guide.getByRole("button",{name,exact:true}).click();
  await expect(guide.locator(".hg-grid a")).toHaveCount(6);
  await expect(guide.locator('[role="status"]')).toHaveCount(0);
  await click("Ask local");
  const input=guide.getByLabel("Question");
  for(const [q,category] of [["ಹತ್ತಿರದ ಶಾಲೆಗಳು","Schools"],["కిరాణా","Groceries"],["Ramdev Pharmacy","Medicines"]]){
    await input.fill(q);
    await input.press("Enter");
    await expect(guide.locator("[aria-live] h2")).toContainText(category);
  }
  await click("Save Ramdev Pharmacy");
  await click("Overview");
  await expect(guide.getByText("Saved nearby · 1")).toBeVisible();
  await click("Ask local");
  await input.fill("ZzzNonexistent Pharmacy within 1 km");
  await input.press("Enter");
  await expect(guide.getByText(/No match in the available data/)).toBeVisible();
  await expect.poll(()=>reports).toEqual([{category:"pharmacies",radius:1,reason:"no match"}]);
  await click("Gaps");
  await expect(guide.getByText(/pins to check/)).toBeVisible();
  await expect(guide.locator(".hg-fix").first()).toHaveAttribute("href",/contact.*correction/);
});
