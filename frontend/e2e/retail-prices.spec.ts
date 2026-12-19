import { test, expect } from "@playwright/test";

const url="/bengaluru/neighbourhood?tab=home&lang=en&show=prices";
const near="ChIJHzz7gF8RrjsRWqB2fPIMgJo";
const far="ovt-95f966f8-26ea-44c3-8b35-";
const quote={ref_id:near,product:"tomato",grams:250,paise:1000};

test("compare shelf prices per kg across radii",async({page})=>{
  const day=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date());
  await page.route("**/api/retail-prices",route=>route.fulfill({json:{day,quotes:[
    quote,{...quote,ref_id:far,grams:1000,paise:4800},{...quote,ref_id:"missing",paise:1}
  ]}}));
  await page.goto(url);
  const cards=page.locator(".retail article");
  for(const km of [1,3,5,1]){
    await page.locator(".hg-range").getByText(km+" km",{exact:true}).click();
    await expect(cards).toHaveCount(km===5?2:1);
    await expect(cards.first()).toContainText("₹40/kg");
    await expect(page.getByText("Lowest listed")).toHaveCount(km===5?1:0);
    if(km===5) await expect(cards.last()).toContainText("₹48/kg");
  }
});

test("ignore expired quotes and keep private notes on device",async({page})=>{
  const posts:string[]=[];
  page.on("request",r=>{if(r.method()==="POST"&&r.url().includes("retail-prices"))posts.push(r.url());});
  await page.route("**/api/retail-prices",route=>route.fulfill({json:{day:"2000-01-01",quotes:[quote]}}));
  await page.goto(url);
  const panel=page.locator(".retail");
  await expect(panel).toContainText("No prices here today");
  await panel.getByLabel("Shop").selectOption(near);
  await panel.getByLabel("Weight (g)").fill("500");
  await panel.getByLabel("Pack price (₹)").fill("21.50");
  await panel.getByText("Save my note").click();
  await page.reload();
  await expect(panel).toContainText("₹43/kg");
  await panel.getByText("Onion").click();
  await expect(panel.locator("article")).toHaveCount(0);
  await panel.getByText("Tomato").click();
  await panel.getByText("Remove note").click();
  await expect(panel).toContainText("No prices here today");
  expect(posts).toEqual([]);
});
