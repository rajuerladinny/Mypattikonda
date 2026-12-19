import {test,expect} from "@playwright/test";

test("street contribution requires explicit confirmation and distinguishes pending reports",async({page,context})=>{
  const added=["Demo Grocery","Demo Pharmacy","Demo Bakery"].map((name,i)=>({name,id:"example"+i,category:"kirana",area:"Sample Street",band:250,list:"retail",type:"grocery",...(i===2?{lat:13.005,lon:77.73,pos:"osm"}:{})}));
  await page.route("**/api/area-places?*",r=>r.fulfill({json:{positions:{},added}}));
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({latitude:13.005,longitude:77.73,accuracy:10});
  let writes=0;
  await page.route("**/api/local-positions/*",r=>{writes++;return r.fulfill({json:{saved:false,by:null}});});
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en");
  const g=page.locator(".hg");
  await g.getByText("Gaps",{exact:true}).click();
  await g.getByText(/Check businesses/).click();
  const panel=g.locator(".street-pins");
  await panel.locator("summary").click();
  await panel.locator("select").selectOption("Sample Street");
  await expect(panel).toContainText("1/3 shops mapped");
  const start=panel.getByRole("button",{name:"I'm at Demo Grocery"});
  await start.click();
  await panel.getByText("Cancel").click();
  expect(writes).toBe(0);
  await start.click();
  await panel.getByTestId("im-here-yes").click();
  await expect(panel).toContainText("Waiting for another resident");
  await expect(panel).toContainText("1/3 shops mapped");
  expect(writes).toBe(1);
});
