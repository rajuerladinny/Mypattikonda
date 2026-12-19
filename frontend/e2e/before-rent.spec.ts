import {test,expect} from "@playwright/test";

test("home comparison includes monthly travel, resets on change and keeps the saved origin",async({page})=>{
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en&show=rent");
  const panel=page.locator(".rent-check");
  const homes=panel.locator("select");
  await homes.last().selectOption({label:"Jai Gardenia"});
  await expect(homes.first().locator("option:checked")).toHaveText("Sowmya Sankalp");
  const fields=panel.locator("input");
  const amounts=["30000","2000","1200","28500","2500","3400"];
  for(let i=0;i<amounts.length;i++)await fields.nth(i).fill(amounts[i]);
  await expect(panel.getByRole("status")).toContainText("₹1,200 less");
  await expect(panel.getByRole("status")).toContainText("₹14,400");
  await page.getByRole("button",{name:"1 km",exact:true}).click();
  await expect(panel).toContainText("Daily needs around each home · 1 km");
  await homes.last().selectOption({label:"Kristal Citrine Apartment"});
  await expect(fields.last()).toHaveValue("");
  await expect(panel.getByRole("status")).toHaveCount(0);
  await page.reload();
  await expect(fields.first()).toHaveValue("");
  await expect(homes.first().locator("option:checked")).toHaveText("Sowmya Sankalp");
});
