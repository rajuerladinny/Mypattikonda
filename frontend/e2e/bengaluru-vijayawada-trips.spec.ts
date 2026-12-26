import { test, expect } from "@playwright/test";

test.use({viewport:{width:390,height:980},reducedMotion:"reduce"});

test("four Bengaluru and Mysuru days keep to official hours and come home the same night",async({page})=>{
  await page.goto("/journey?lang=en");
  await page.locator('a[href*="/journey/bengaluru"]').first().click();
  const trip=page.locator(".hyd"), cards=page.locator(".hyd-card");
  await expect(trip.locator("h1")).toHaveText("Bengaluru");
  for(const [day,first] of [[0,"Lalbagh"],[1,"Bannerghatta Zoo"],[2,"Nandi Hills"],[3,"Ranganathaswamy"]] as const) {
    await trip.locator(".hyd-days button").nth(day).click();
    await expect(cards.first()).toContainText(first);
    await expect(trip.locator('.hyd-open[data-late="true"]')).toHaveCount(0);
    await trip.locator(".hyd-photo img").evaluate((el:HTMLImageElement)=>el.decode());
  }
  await expect(trip.locator(".hyd-centre")).toContainText(/leave by about 6:\d\d am.*back (by about|around|about)? ?\d+:\d\d pm/i);
  await expect(cards.filter({hasText:"Mysore Palace"})).toContainText("Adult ₹100 · child ₹50");
  const budget=page.locator(".hyd-budget");
  await budget.locator("summary").click();
  await budget.getByLabel("Children among them").fill("2");
  await budget.getByRole("button",{name:"Fill tickets"}).click();
  await expect(budget.getByLabel("Tickets & extras")).toHaveValue("1420"); // 2 × (100+120+100+120) + 2 × (100+60+50+60)
});

test("Tuesday shuts both zoos, and Sunday has its own hours at Tipu's palace",async({page})=>{
  await page.goto("/journey/bengaluru?day=1&start=2027-01-03&lang=en"); // a Sunday
  const cards=page.locator(".hyd-card");
  await expect(cards.filter({hasText:"Tipu Sultan"}).locator(".hyd-open")).toContainText("8:30 am – 5:00 pm");
  await page.locator("input[type=date]").fill("2027-01-04"); // day 2 is then a Tuesday
  await expect(cards.filter({hasText:"Tipu Sultan"}).locator(".hyd-open")).toContainText("10:00 am – 6:00 pm");
  await page.locator(".hyd-days button").nth(1).click();
  await expect(cards.filter({hasText:"Closed on Tuesdays"})).toHaveCount(1);
});

test("Vijayawada is a three-day trip, without ticket prices nobody official gives",async({page})=>{
  await page.goto("/journey/vijayawada?lang=en");
  const trip=page.locator(".hyd"), cards=page.locator(".hyd-card");
  await expect(trip.locator(".hyd-days button")).toHaveCount(3);
  await expect(trip).toContainText("3 DAYS");
  for(const [day,first] of [[0,"Kanaka Durga"],[1,"Undavalli"],[2,"Kondapalli Fort"]] as const) {
    await trip.locator(".hyd-days button").nth(day).click();
    await expect(cards.first()).toContainText(first);
    await expect(trip.locator('.hyd-open[data-late="true"]')).toHaveCount(0);
    await trip.locator(".hyd-photo img").evaluate((el:HTMLImageElement)=>el.decode());
  }
  await expect(cards.first()).toContainText("10:30 am – 12:30 pm");
  const budget=page.locator(".hyd-budget");
  await budget.locator("summary").click();
  await expect(budget).toContainText("For three days");
  await expect(budget.getByRole("button",{name:"Fill tickets"})).toHaveCount(0);
  await budget.getByLabel("Food / person / day").fill("100");
  await expect(budget.locator("section")).toContainText("₹1,200"); // 4 people × 3 days
  await page.goto("/journey/vijayawada?day=1&start=2027-01-07&lang=en"); // day 2 is a Friday
  await trip.locator(".hyd-days button").nth(1).click();
  await expect(cards.filter({hasText:"Closed on Fridays"})).toHaveCount(2);
});

test("both trips fit small phones in Telugu and Kannada and are linked from the towns' visit pages",async({page})=>{
  await page.setViewportSize({width:360,height:800});
  for(const [path,name] of [["/journey/bengaluru?lang=te","బెంగళూరు"],["/bengaluru/journey/bengaluru?lang=kn","ಬೆಂಗಳೂರು"],
    ["/journey/vijayawada?lang=te","విజయవాడ"],["/bengaluru/journey/vijayawada?lang=kn","ವಿಜಯವಾಡ"]]) {
    await page.goto(path);
    await expect(page.locator(".hyd h1")).toHaveText(name);
    expect(await page.locator(".hyd").evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
  }
  for(const town of ["bengaluru","vijayawada"]) {
    await page.goto(`/${town}/visit?lang=en`);
    await expect(page.locator(`a[href="/${town}/journey/${town}"]`).first()).toBeVisible();
  }
});
