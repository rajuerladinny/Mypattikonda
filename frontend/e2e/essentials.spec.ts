import {test,expect} from "@playwright/test";

test("personalised essentials remember the chosen categories and respect radius",async({page})=>{
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en");
  const g=page.locator(".hg");
  const button=(name:string)=>g.getByRole("button",{name,exact:true});
  await button("Personalise shortcuts").click();
  await expect(button("Apartments")).toBeDisabled();
  await button("6 · Bakeries").click();
  await button("Apartments").click();
  await page.reload();
  await button("1 km").click();
  await expect(g.locator(".hg-grid a").last()).toHaveAttribute("href",/radius=1&category=apartments/);
  await button("Personalise shortcuts").click();
  await button("Restore defaults").click();
  await expect(g.locator(".hg-grid a").last()).toHaveAttribute("href",/category=bakeries/);
});
