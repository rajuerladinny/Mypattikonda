import {test,expect} from "@playwright/test";

test("private market comparison stays on the active members page",async({page})=>{
  const posts=["Bookshelf","Reading desk","Lamp","Chair"].map((title,i)=>({
    id:i+1,kind:"buy-sell",created_at:new Date().toISOString(),body:"Sample item in good condition.",by:"Demo resident",
    market:{title,trade:i===1?"exchange":"sell",status:"available",price:i===1?null:1200,has_photo:false}
  }));
  await page.route("**/api/society/space?market=true",route=>route.fulfill({json:{society:{name:"Sample Apartments"},me:"Demo member",posts}}));
  await page.goto("/bengaluru/society/space?market=1&lang=en#sample");
  const click=(name:string)=>page.getByRole("button",{name,exact:true}).click();
  for(const item of ["Bookshelf","Reading desk","Lamp"])await click("Shortlist · "+item);
  await expect(page.getByText("Shortlist · Chair")).toBeDisabled();
  await click("Remove pick · Lamp");
  await click("Compare picks");
  await expect(page.locator(".market-card")).toHaveCount(2);
  await expect(page.getByText("Reading desk",{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByText("My shortlist · 0/3")).toBeVisible();
});
