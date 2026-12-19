import {test,expect} from "@playwright/test";

test("spelling review keeps different branches and approximate pins separate",async({page})=>{
  const added=["Sample Pharmacy","Sample Pharmaci","Sample Pharmacc","Sample Pharmacx","Sample Pharmacy2"].map((name,i)=>({
    id:"sample-"+i,name,area:"Demo Lane",category:"pharmacies",type:"pharmacy",list:"retail",band:500,
    pos:i===3?"estimate":"editor",lat:13.005+i*0.0001,lon:i===2?77.74:77.73
  }));
  await page.route("**/api/area-places?*",r=>r.fulfill({json:{added,positions:{}}}));
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en");
  const g=page.locator(".hg");
  await g.getByText("Gaps",{exact:true}).click();
  await g.getByText(/Check businesses/).click();
  await g.getByText(/Similar spelling/).click();
  const pairs=g.locator(".hg-box").filter({hasText:"One character differs"}).filter({hasText:"Sample"});
  await expect(pairs).toHaveCount(1);
  await expect(pairs).toContainText("Sample Pharmaci");
  await expect(pairs.getByRole("link",{name:/Report as duplicate/})).toHaveAttribute("href",/mapRef=sample-0.*otherId=sample-1/);
});
