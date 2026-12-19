import {test,expect} from "@playwright/test";

test("a booking shortcut only carries a free slot into time selection",async({page})=>{
  const day=(n:number)=>new Date(Date.now()+86400000*n).toISOString().slice(0,10);
  let writes=0;
  page.on("request",r=>{if(r.method()==="POST"&&r.url().includes("home-services"))writes++;});
  await page.route("**/api/home-services/workers/777",r=>r.fulfill({json:{
    id:777,name:"Demo Plumber",area:"Kodigehalli",skills:["plumber"],jobs_done:0,rating_count:0,photo:null,reviews:[],
    days:[{day:day(0),slots:{"08-11":"taken","11-14":"past"}},{day:day(1),slots:{"08-11":"off","11-14":"free","14-17":"free"}}]
  }}));
  await page.goto("/bengaluru/home-services/w/777?lang=en");
  const panel=page.locator("#hs-book section");
  await expect(panel.getByRole("button")).toHaveCount(2);
  await panel.getByRole("button").last().click();
  await expect(panel.getByRole("button").last()).toHaveAttribute("aria-pressed","true");
  await page.locator("#hs-problem").fill("Leaking tap");
  await page.locator(".hs-next").click();
  await expect(page.locator('.hs-slot[aria-checked=true]')).toContainText("2 – 5 pm");
  expect(writes).toBe(0);
});
