import {test,expect} from "@playwright/test";

test("private dashboard uses published details and aggregate offer activity",async({page})=>{
  await page.route("**/api/owner/me",r=>r.fulfill({json:{name_en:"Sample Grocery",slug:"sample",current:{phone:"0000000000",summary:"Sample",description:"Groceries",hours:[]},pending:{hours:[]},pending_at:"2026-01-01"}}));
  await page.route("**/api/owner/report",r=>r.fulfill({json:{days:30,page_views:160,taps:21,plan:{plan:"plus",ends_on:"2099-01-01",offers_left:2,offers_per_month:4},offers:[{title:"Sample sale",views:100,clicks:10},{title:"Demo",views:100,clicks:15}]}}));
  await page.goto("/bengaluru/owner?lang=en#demo-only");
  const panel=page.getByRole("region",{name:"Published profile"});
  await expect(panel).toContainText("3/5");
  await expect(panel).toContainText("12.5");
  await expect(panel).toContainText("2 / 4");
  await expect(page).toHaveURL(/bengaluru\/owner\?lang=en$/);
  await panel.getByText("+ Opening hours").click();
  await expect(page.locator("#o-hours")).toBeFocused();
});
