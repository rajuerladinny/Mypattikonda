import { test, expect } from "@playwright/test";

test.use({viewport:{width:390,height:980},reducedMotion:"reduce"});
test("Hyderabad day edits survive reload and WhatsApp carries just the selected plan",async ({page})=>{
  await page.goto("/journey?lang=en");
  await page.locator('a[href*="/journey/hyderabad"]').first().click();
  const trip=page.locator(".hyd");
  await expect(trip.locator("h1")).toHaveText("Hyderabad");
  await trip.locator("input[type=date]").fill("2027-01-05");
  await expect(trip.locator(".hyd-days small")).toHaveCount(4);
  await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo({top:0,behavior:"instant"});});
  await trip.locator("h1").click();
  await trip.locator(".hyd-photo img").evaluate((el:HTMLImageElement)=>el.decode());
  await page.setViewportSize({width:390,height:2050});
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await trip.screenshot({path:"search-previews/Hyderabad-city.png",scale:"css",animations:"disabled"});
  await trip.locator(".hyd-days button").nth(1).click();
  await expect(trip.locator(".hyd-list")).toContainText("Sanghi Temple");
  await trip.locator(".hyd-photo img").evaluate((el:HTMLImageElement)=>el.decode());
  await trip.locator(".hyd-days button").nth(2).click();
  await trip.getByRole("button",{name:"Edit stops"}).click();
  await trip.getByRole("checkbox",{name:"Surendrapuri"}).check();
  await trip.getByRole("button",{name:"Done"}).click();
  await page.reload();
  await expect(trip.locator(".hyd-list li")).toHaveCount(3);
  await trip.getByText("Check cab kilometres").click();
  await trip.getByLabel("Included (km)").fill("250");
  await trip.getByLabel("Round trip (km)").fill("225");
  await expect(trip.locator("output")).toHaveText("25 km remaining");
  await trip.getByLabel("Round trip (km)").fill("260");
  await expect(trip.locator("output")).toHaveText("10 km over the limit");
  const share = new URL((await trip.locator('a[href^="https://wa.me/"]').getAttribute("href"))!);
  const message=share.searchParams.get("text")!;
  for(const text of ["Lake Front Park","Ramoji Film City","Surendrapuri","Swarnagiri","Koti","Closed on Fridays"]) expect(message).toContain(text);
  expect(message).not.toContain("260");
  expect(message).not.toContain("Durgam Cheruvu");
  await page.goto(message.split("\n").at(-1)!);
  await expect(trip.locator(".hyd-list")).toContainText("Surendrapuri");
  await trip.locator(".hyd-days button").last().click();
  await expect(trip.locator("em")).toHaveText("Closed on Fridays");
  await trip.getByRole("button",{name:"Reset stops"}).click();
  await trip.locator(".hyd-days button").nth(2).click();
  await expect(trip.locator(".hyd-list li")).toHaveCount(2);
});

test("Telugu temple circuit and Kannada deep links fit a narrow screen",async ({page})=>{
  await page.emulateMedia({colorScheme:"dark"});
  await page.goto("/journey?trip=hyderabad&day=3&plan=bad&lang=te");
  const trip=page.locator(".hyd");
  await expect(trip.locator(".hyd-list")).toContainText("యాదాద్రి");
  await expect(trip.locator('.hyd-list a[href*="google.com/maps"]')).toHaveCount(2);
  await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo({top:0,behavior:"instant"});});
  await trip.locator(".hyd-photo img").evaluate((el:HTMLImageElement)=>el.decode());
  await page.setViewportSize({width:390,height:2050});
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await trip.screenshot({path:"search-previews/Hyderabad-temples.png",scale:"css",animations:"disabled"});
  await page.setViewportSize({width:360,height:800});
  await page.goto("/bengaluru/journey?trip=hyderabad&day=4&lang=kn");
  await expect(trip.locator("h1")).toHaveText("ಹೈದರಾಬಾದ್");
  await expect(trip.locator(".hyd-list")).toContainText("ಚಾರ್ಮಿನಾರ್");
  expect(await trip.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
});

test("Hyderabad map, driving legs and private family costs",async({page})=>{
  await page.goto("/journey?trip=hyderabad&lang=en&day=4");
  const trip = page.locator(".hyd");
  await trip.locator(".hyd-photo img").evaluate((el:HTMLImageElement)=>el.decode());
  await trip.getByRole("button",{name:"Route map"}).click();
  await expect(trip.locator(".hyd-pin")).toHaveCount(5);
  await trip.locator(".hyd-pin").first().click();
  await expect(trip.locator(".leaflet-popup-content")).toHaveText("Charminar");
  await trip.locator(".hyd-focus").selectOption("1");
  await expect(trip.locator(".leaflet-popup-content")).toHaveText(["Mecca Masjid"]);
  await expect(trip.locator(".hyd-time")).toHaveCount(4);
  await expect(trip.locator(".hyd-list li").nth(1).locator("a")).toHaveAttribute("href",/origin=Charminar.*destination=Mecca/);
  await trip.locator(".hyd-map").screenshot({path:"search-previews/Hyderabad-map.png",scale:"css",animations:"disabled"});
  await trip.getByRole("button",{name:"Hide map"}).click();
  await trip.locator(".hyd-budget summary").click();
  const budget=trip.locator(".hyd-budget");
  await budget.getByLabel("Room / night").fill("3000");
  await budget.getByLabel("Food / person").fill("500");
  await budget.getByLabel("All transport").fill("4321");
  await expect(budget.locator("section")).toHaveText("₹21,321 · ₹5,330 per person");
  await expect(trip.locator('a[href^="https://wa.me/"]')).not.toHaveAttribute("href",/4321/);
  await budget.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await budget.screenshot({path:"search-previews/Hyderabad-budget.png",scale:"css",animations:"disabled"});
  await budget.getByLabel("Travellers").fill("0");
  await expect(budget.locator("section")).toContainText("at least one");
  await budget.getByLabel("Travellers").fill("4");
  await budget.getByLabel("Children among them").fill("2");
  await budget.getByRole("button",{name:"Fill tickets"}).click();
  await expect(budget.getByLabel("Tickets & extras")).toHaveValue("5000"); // 2 × (1350 + 150) + 2 × (950 + 50)
  await budget.getByLabel("Cab rate").fill("20");
  expect(Number(await budget.getByLabel("All transport").inputValue())).toBeGreaterThan(4000); // Yadadri and back alone is over 100 km
  await expect(trip.locator('a[href^="https://wa.me/"]')).not.toHaveAttribute("href",/5000/);
  await budget.getByRole("button",{name:"Reset budget"}).click();
  await expect(budget.locator("strong")).toHaveText("₹0");
});

test("nearby visits need confirmation, persist privately and reset by trip",async({page,context})=>{
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({latitude:17.36163,longitude:78.47467,accuracy:15});
  await page.goto("/journey?trip=hyderabad&day=4&lang=en");
  const trip=page.locator(".hyd");
  const panel=trip.locator(".hyd-visits");
  const share=trip.locator('a[href^="https://wa.me/"]');
  await expect(panel).toContainText("0/5");
  const before=await share.getAttribute("href");
  await expect(panel.locator(".hyd-match")).toHaveCount(0);
  await panel.getByText("Check nearby").click();
  await expect(panel.locator(".hyd-match").first()).toContainText("Charminar");
  await expect(panel).toContainText("0/5");
  await panel.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await panel.screenshot({path:"search-previews/Hyderabad-nearby.png",scale:"css",animations:"disabled"});
  await panel.locator(".hyd-match").first().click();
  await expect(panel).toContainText("1/5");
  const next=panel.locator(".hyd-next");
  await expect(next).toContainText("Mecca Masjid");
  await expect(next).toContainText("0.2 km straight-line");
  const link=new URL((await next.locator("a").getAttribute("href"))!);
  expect(link.searchParams.has("origin")).toBe(false);
  expect(link.searchParams.get("destination")).toContain("Mecca Masjid");
  await panel.screenshot({path:"search-previews/Hyderabad-next.png",scale:"css",animations:"disabled"});
  await expect(share).toHaveAttribute("href",before!);
  expect(await page.evaluate(()=>localStorage.getItem("mana:hyd:visits:v1:undated"))).toBe('["Charminar"]');
  await page.reload();
  await expect(panel).toContainText("1/5");
  await page.setViewportSize({width:390,height:2050});
  await trip.locator(".hyd-photo img").evaluate((el:HTMLImageElement)=>el.decode());
  await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo({top:0,behavior:"instant"});});
  await trip.locator(".hyd-board").screenshot({path:"search-previews/Hyderabad-visited.png",scale:"css",animations:"disabled"});
  await trip.locator("input[type=date]").fill("2027-01-10");
  await expect(panel).toContainText("0/5");
  await trip.locator("input[type=date]").fill("");
  await expect(panel).toContainText("1/5");
  await trip.locator(".hyd-mark").first().click();
  await expect(panel).toContainText("0/5");
  await context.setGeolocation({latitude:17.36163,longitude:78.47467,accuracy:800});
  await panel.getByText("Check nearby").click();
  await expect(panel).toContainText("too imprecise");
  await context.setGeolocation({latitude:12.97,longitude:77.59,accuracy:10});
  await panel.getByText("Check nearby").click();
  await expect(panel).toContainText("No stops");
});

test("denied location still allows manual visits and clearing",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,"geolocation",{value:{
    getCurrentPosition:(_:unknown,fail:(err:{code:number})=>void)=>fail({code:1})
  }}));
  await page.goto("/journey?trip=hyderabad&day=3&lang=en");
  const panel=page.locator(".hyd-visits");
  await panel.getByText("Check nearby").click();
  await expect(panel).toContainText("permission is off");
  await page.locator(".hyd-mark").first().click();
  await expect(panel).toContainText("1/2");
  await panel.getByText("Clear trip visits").click();
  await panel.getByText("Clear all four days").click();
  await expect(panel).toContainText("0/2");
});

test("public trip draft stays separate from the family itinerary",async({page,context})=>{
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.goto("/journey/hyderabad?day=3&start=2027-01-05&lang=en");
  const draft=page.locator(".hyd .public-post");
  await draft.locator("summary").click();
  await draft.locator("img").evaluate((image:HTMLImageElement)=>image.decode());
  await draft.getByText("Copy caption").click();
  await expect(draft.getByRole("status")).toHaveText("Copied");
  const text=await page.evaluate(()=>navigator.clipboard.readText());
  expect(text).toContain("Four days in Hyderabad");
  expect(text.trim().endsWith("/journey/hyderabad")).toBeTruthy();
  expect(text).not.toMatch(/2027|day=|plan=|start=/);
  const family=new URL((await page.locator('.hyd a[href^="https://wa.me/"]').getAttribute("href"))!);
  expect(family.searchParams.get("text")).toContain("start=2027-01-05");
  await draft.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await draft.screenshot({path:"search-previews/Hyderabad-public.png",scale:"css",animations:"disabled"});
});

test("daily draft uses the town card date and published information",async({page})=>{
  await page.route("**/api/today*",route=>route.fulfill({json:{
    date:"2027-01-10",weekday:0,events:[],prices:[],buses:[],exams:[],wishes:{wishes:0,condolences:0},
    notices:[{kind:"water",title_en:"Water works",area:"East",starts_at:"2027-01-10T08:00:00Z"}]
  }}));
  await page.goto("/today?lang=en");
  const draft=page.locator(".public-post");
  await draft.locator("summary").click();
  await expect(draft).toContainText("Water works · East");
  await expect(draft).toContainText("2027-01-10");
  await expect(draft).toContainText("/today");
});

test("Friday skips the closed palace in plan order without checking location",async({page})=>{
  await page.goto("/journey/hyderabad?day=4&start=2027-01-05&lang=en");
  const next=page.locator(".hyd-next");
  await expect(next).toContainText("Charminar");
  const mark=page.locator(".hyd-mark");
  for(const i of [0,1]) await mark.nth(i).click();
  await expect(next).toContainText("Laad Bazaar");
  for(const i of [3,4]) await mark.nth(i).click();
  await expect(next).toContainText("closed on Friday");
  await expect(next.locator("a")).toHaveCount(0);
  await mark.nth(2).click();
  await expect(next).toContainText("All stops visited");
});

test("draft city guides include sightseeing and local directions",async({page})=>{
  await page.goto("/hyderabad/visit?lang=en");
  await expect(page.locator('a[href="/hyderabad/journey/hyderabad"]').first()).toBeVisible();
  await expect(page.locator(".visit-card").filter({hasText:"NTR Gardens"})).toBeVisible();
  await page.locator('.visit-card a[href="/hyderabad/visit/charminar"]').click();
  const url=page.locator('a.btn[href^="https://www.google.com/maps/dir/"]').first();
  await expect(url).toHaveAttribute("href",/destination=17\.36\d*%2C78\.47/); // Charminar's own map position
  await page.goto("/visakhapatnam/visit?lang=en");
  await expect(page.locator(".visit-card").filter({hasText:"Ramakrishna Beach"})).toBeVisible();
  await expect(page.locator(".visit-card").filter({hasText:"Charminar"})).toHaveCount(0);
  await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo({top:0,behavior:"instant"});});
  await expect.poll(()=>page.evaluate(async()=>
    (await document.fonts.load('16px "Noto Sans Telugu Variable"', "కైలాసగిరి")).length
  )).toBeGreaterThan(0);
  await page.screenshot({path:"search-previews/Vizag-guide.png",scale:"css",animations:"disabled"});
});

test("a city day plan stays local and a shared plan cannot replace it",async({page})=>{
  await page.goto("/hyderabad/visit?lang=en&area=private");
  const plan=page.locator(".city-day");
  const add=plan.locator("select");
  for(const slug of ["charminar","salarjung-museum","chowmahalla-palace"]) await add.selectOption(slug);
  await plan.getByRole("button",{name:"Move up · Chowmahalla Palace"}).click();
  await page.reload();
  await expect(plan.locator("li a")).toHaveText(["Charminar","Chowmahalla Palace","Salar Jung Museum"]);
  await plan.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await plan.screenshot({path:"search-previews/City-day.png",scale:"css",animations:"disabled"});
  const share=new URL((await plan.locator('a[href^="https://wa.me/"]').getAttribute("href"))!);
  const link=new URL(share.searchParams.get("text")!.trim().split("\n").pop()!);
  expect(link.pathname).toBe("/hyderabad/visit");
  expect([...link.searchParams.keys()]).toEqual(["stops"]);
  expect(link.searchParams.get("stops")).toBe("charminar,chowmahalla-palace,salarjung-museum");
  await plan.getByRole("button",{name:"Remove · Charminar"}).click();
  await page.goto(link.pathname+link.search+"&lang=en");
  await expect(plan.locator("li")).toHaveCount(3);
  await expect(add).toHaveCount(0);
  await plan.getByText("Back to my plan").click();
  await expect(plan.locator("li")).toHaveCount(2);
  await page.goto("/visakhapatnam/visit?lang=en&stops=charminar,kailasagiri,kailasagiri");
  await expect(plan.locator("li a")).toHaveText(["Kailasagiri"]);
  await expect(plan).toContainText("unavailable");
  await page.goto("/vijayawada/visit?lang=te");
  await expect(add).toBeVisible();
  await expect(plan.locator("li")).toHaveCount(0);
});

test("each stop has a clock time, and changed times travel in the shared link",async({page})=>{
  await page.goto("/journey/hyderabad?day=1&lang=en");
  const cards=page.locator(".hyd-card");
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(0)).toContainText("9:00 am – 11:30 am");
  await expect(cards.nth(1)).toContainText("4:00 pm – 5:00 pm"); // Birla Mandir is an evening stop, and shuts from noon to 3
  await expect(page.locator(".hyd-free").first()).toContainText("4 h free");
  await expect(page.locator(".hyd-centre")).toContainText(/leave by about 8:\d\d am/);
  await page.getByRole("button",{name:"More time · Golconda Fort"}).click();
  await expect(cards.nth(0)).toContainText("9:00 am – 11:45 am");
  await page.locator("input[type=time]").fill("15:00");
  await expect(cards.nth(0)).toContainText("3:00 pm – 5:45 pm");
  await expect(cards.nth(0).locator(".hyd-open")).toContainText("runs past this");
  await expect(cards.nth(1)).toContainText("6:15 pm");
  const text=new URL((await page.locator('.hyd a[href^="https://wa.me/"]').getAttribute("href"))!).searchParams.get("text")!;
  expect(text).toContain("3:00 pm · Golconda Fort");
  await page.goto(text.split("\n").at(-1)!);
  await expect(cards.nth(0)).toContainText("3:00 pm – 5:45 pm");
  await page.getByRole("button",{name:"Reset stops"}).click();
  await expect(cards.nth(0)).toContainText("9:00 am – 11:30 am");
  await expect(page).not.toHaveURL(/at=|stay=/);
  await page.goto("/journey/hyderabad?day=1&lang=en&at=99:00&stay=0.7-99.60-x");
  await expect(cards.nth(0)).toContainText("9:00 am – 11:30 am");
});

test("a place shut on Friday takes no time, and low data mode loads no stop photos",async({page})=>{
  await page.goto("/journey/hyderabad?day=4&start=2027-01-05&lang=en");
  const cards=page.locator(".hyd-card");
  await expect(cards.nth(2)).toContainText("Closed on Fridays");
  await expect(cards.nth(2).locator(".hyd-stay")).toHaveCount(0);
  await expect(cards.nth(3)).toContainText("12:00 pm – 1:15 pm");
  await expect(cards.nth(0).locator("img")).toHaveCount(1);
  await page.locator(".hyd-credits summary").click();
  await expect(page.locator(".hyd-credits li")).toHaveCount(18);
  await page.evaluate(()=>localStorage.setItem("mana-low-data","on"));
  await page.reload();
  await expect(cards).toHaveCount(5);
  await expect(page.locator(".hyd-thumb img")).toHaveCount(0);
});
