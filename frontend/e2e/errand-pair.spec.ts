import {test,expect} from "@playwright/test";

test("two-stop comparison uses mapped places within the radius and excludes estimates",async({page})=>{
  const added=["Demo Grocery","Demo Pharmacy","Demo Estimate"].map((name,i)=>({
    id:"errand-"+i,name,area:"Demo Street",category:i?"pharmacies":"kirana",type:"shop",list:"retail",band:250,
    pos:i===2?"estimate":"editor",lat:13.004874+[0.001,0.002,0][i],lon:77.730565
  }));
  await page.route("**/api/area-places?*",r=>r.fulfill({json:{positions:{},added}}));
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en&show=daily");
  const panel=page.locator(".errands");
  await panel.locator("summary").click();
  await page.getByRole("button",{name:"1 km",exact:true}).click();
  await expect(panel).toContainText("445 m · one loop");
  await expect(panel).toContainText("667 m · two separate return trips");
  await expect(panel).not.toContainText("Demo Estimate");
  await expect(panel.locator("a")).toHaveCount(2);
  await panel.getByRole("checkbox").check();
  await expect(panel).toContainText("No mapped pair");
});
