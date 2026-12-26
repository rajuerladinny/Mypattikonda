import { test, expect } from "@playwright/test";

test.use({viewport:{width:390,height:980},reducedMotion:"reduce"});

test("four Visakhapatnam days with clock times, official hours and the way back",async({page})=>{
  await page.goto("/journey?lang=en");
  await page.locator('a[href*="/journey/visakhapatnam"]').first().click();
  const trip=page.locator(".hyd"), cards=page.locator(".hyd-card");
  await expect(trip.locator("h1")).toHaveText("Visakhapatnam");
  await expect(cards).toHaveCount(6);
  await expect(cards.nth(2)).toContainText("10:25 am – 11:40 am");
  await expect(cards.nth(3)).toContainText("2:00 pm – 2:45 pm"); // the submarine opens at 2
  await expect(cards.nth(3)).toContainText("Adult ₹40 · child ₹20");
  for(const [day,first] of [[1,"Simhachalam"],[2,"Thotlakonda"],[3,"Borra Caves"]] as const) {
    await trip.locator(".hyd-days button").nth(day).click();
    await expect(cards.first()).toContainText(first);
    await expect(trip.locator('.hyd-open[data-late="true"]')).toHaveCount(0);
    await trip.locator(".hyd-photo img").evaluate((el:HTMLImageElement)=>el.decode());
  }
  await expect(cards.first()).toContainText("10:00 am – 11:15 am"); // opens at 10, so the day starts then
  await expect(trip.locator(".hyd-centre")).toContainText(/leave by about 7:\d\d am/);
  await expect(trip.getByText("Check cab kilometres")).toBeVisible();
  const message=new URL((await trip.locator('a[href^="https://wa.me/"]').getAttribute("href"))!).searchParams.get("text")!;
  for(const text of ["Visakhapatnam","2:00 pm · INS Kursura","Kailasagiri","Araku Coffee Museum","/journey/visakhapatnam?"]) expect(message).toContain(text);
});

test("Monday closes both museums, and the weekend has its own aircraft museum hours",async({page})=>{
  await page.goto("/journey/visakhapatnam?day=1&start=2027-01-04&lang=en"); // a Monday
  const cards=page.locator(".hyd-card");
  await expect(cards.filter({hasText:"Closed on Mondays"})).toHaveCount(2);
  await expect(cards.nth(4).locator(".hyd-open")).toContainText("2:00 pm – 8:00 pm");
  await expect(page.locator(".hyd-next")).toContainText("RK Beach");
  await page.locator("input[type=date]").fill("2027-01-09"); // a Saturday
  await expect(cards.filter({hasText:"Closed on"})).toHaveCount(0);
  await expect(cards.nth(4).locator(".hyd-open")).toContainText("10:00 am – 8:30 pm");
});

test("tickets fill the budget, visits stay apart from Hyderabad's, and Telugu and Kannada fit",async({page})=>{
  await page.goto("/journey/visakhapatnam?lang=en");
  const budget=page.locator(".hyd-budget");
  await budget.locator("summary").click();
  await budget.getByLabel("Children among them").fill("2");
  await budget.getByRole("button",{name:"Fill tickets"}).click();
  await expect(budget.getByLabel("Tickets & extras")).toHaveValue("340"); // 2 × (40 + 70) + 2 × (20 + 40)
  await page.locator(".hyd-mark").first().click();
  expect(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes(":visits:")))).toEqual(["mana:viz:visits:v1:undated"]);
  await page.locator(".hyd-credits summary").click();
  await expect(page.locator(".hyd-credits li")).toHaveCount(17);
  await page.setViewportSize({width:360,height:800});
  for(const [town,lang,name] of [["","te","విశాఖపట్నం"],["/bengaluru","kn","ವಿಶಾಖಪಟ್ಟಣ"]]) {
    await page.goto(`${town}/journey/visakhapatnam?day=2&lang=${lang}`);
    await expect(page.locator(".hyd h1")).toHaveText(name);
    expect(await page.locator(".hyd").evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
  }
  await page.goto("/visakhapatnam/visit?lang=en");
  await expect(page.locator('a[href="/visakhapatnam/journey/visakhapatnam"]').first()).toBeVisible();
});
