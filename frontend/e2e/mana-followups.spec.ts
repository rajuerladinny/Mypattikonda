import { test, expect } from "@playwright/test";

test.use({viewport:{width:390,height:844}, reducedMotion:"reduce"});

test("exact days use IST history, reject unsupported requests and never substitute a missing day", async ({page}) => {
  const day = (n:number) => new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date(Date.now()-n*86400000));
  let calls = 0;
  await page.route("**/api/market-prices?*", route => {
    // The shared footer and offline cache request seven days independently.
    if (new URL(route.request().url()).searchParams.get("days") !== "30") return route.continue();
    calls++;
    const row = {price_date:day(1), min_rupees:16, max_rupees:24, source:"Sample market"};
    return route.fulfill({json:{commodity:"tomato",market:"Pattikonda",unit:"kg",
      latest:{...row,price_date:day(-1)},history:[row,{...row,price_date:day(3),min_rupees:12}]}});
  });
  await page.goto("/search?mode=mana&lang=en");
  const panel = page.locator(".mana");
  const input = panel.locator("input[type=search]");
  const ask = async (s:string) => { await input.fill(s); await input.press("Enter"); };
  await ask("tomato price tomorrow");
  await expect(panel.locator(".mana-answer")).toContainText("yesterday");
  await ask("How much for 5 kg tomatoes?");
  await expect(panel.locator(".mana-answer")).toContainText("unit prices only");
  expect(calls).toBe(0);
  await ask("Tomato price today");
  await expect(panel.locator(".mana-answer")).toContainText("No report for this date");
  await expect(panel.locator(".mana-price")).toHaveCount(0);
  expect(calls).toBe(1);
  await ask("What about yesterday?");
  await expect(panel.locator(".mana-price")).toContainText("₹16");
  await expect(panel.locator(".mana-history")).toBeVisible();
  await panel.getByRole("button",{name:"Compare",exact:true}).click();
  await expect(panel.locator(".mana-price")).toHaveCount(2);
  await expect(panel.locator(".mana-price").last()).toContainText("₹12");
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  // Keep the tested phone width. Give the full panel room below the sticky header for the capture.
  await page.setViewportSize({width:390,height:1100});
  await page.evaluate(() => window.scrollTo({top:0,behavior:"instant"}));
  await panel.screenshot({path:"search-previews/Mana-comparison.png",scale:"css",animations:"disabled"});
  await panel.getByRole("button",{name:"Clear"}).click();
  await ask("Yesterday");
  await expect(panel.locator(".mana-answer")).toContainText("Try one topic");
});

test("ask before substituting town and allow widening an empty open-only bakery search", async ({page}) => {
  const sent:string[]=[];
  await page.route("**/api/places?*", route => {
    const params = new URL(route.request().url()).searchParams;
    sent.push(params.get("q") ?? "");
    return route.fulfill({json:{items:[{slug:"sample-bakes",category:{group:"shops",slug:"bakeries"},
      name_en:"Sample Bakes",is_fictional:false,verified:true,open_status:null}]}});
  });
  await page.goto("/search?mode=mana&lang=en");
  const panel = page.locator(".mana");
  const input = panel.locator("input[type=search]");
  await input.fill("Bakery near Whitefield");
  await input.press("Enter");
  await expect(panel.locator(".mana-answer")).toContainText("location");
  expect(sent).toHaveLength(0);
  await panel.locator(".mana-answer button").click();
  await expect(panel.getByText(/Sample Bakes/)).toBeVisible();
  await panel.getByRole("button",{name:"Open now"}).click();
  await expect(panel.locator(".mana-answer")).toContainText("No matching");
  await panel.getByRole("button",{name:"Show all"}).click();
  await expect(panel.getByText(/Sample Bakes/)).toBeVisible();
  expect(sent.every(q=>q==="bakery")).toBeTruthy();
});

test("simulated Telugu speech retains local context and sends only the commodity", async ({page}) => {
  await page.addInitScript(() => {
    class Speech {
      lang = "";
      onresult?: (e:unknown)=>void;
      onend?: ()=>void;
      start() {
        document.documentElement.dataset.speech = this.lang;
        this.onresult?.({results:[[{transcript:"ఈరోజు టమాట ధర"}]]});
        this.onend?.();
      }
      abort() {}
    }
    Object.defineProperty(window,"SpeechRecognition",{value:Speech});
  });
  await page.route("**/api/market-prices?*", route => route.fulfill({json:{
    commodity:"tomato",market:"Pattikonda",unit:"kg",latest:null,history:[]
  }}));
  await page.goto("/search?mode=mana&lang=te");
  const panel = page.locator(".mana");
  const request = page.waitForRequest(req => {
    const url = new URL(req.url());
    return url.pathname === "/api/market-prices" && url.searchParams.get("days") === "30";
  });
  await panel.locator(".mic-btn").click();
  const params = new URL((await request).url()).searchParams;
  expect(params.get("commodity")).toBe("tomato");
  expect(params.has("q")).toBeFalsy();
  await expect(page.locator("html")).toHaveAttribute("data-speech","te-IN");
  await expect(panel.locator(".mana-answer")).toContainText("ఈ తేదీకి నివేదిక లేదు");
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  await panel.screenshot({path:"search-previews/Mana-date-TE.png",scale:"css",animations:"disabled"});
});

test("an upcoming sourced release disappears at expiry even on an idle page", async ({page}) => {
  await page.clock.install();
  await page.route("**/api/tirumala",route => route.fulfill({json:{releases:[
    {id:1,title_en:"Sample opening",opens_at:new Date(Date.now()+15000).toISOString(),source:"Sample bulletin"}
  ]}}));
  await page.goto("/search?mode=mana&lang=en");
  await page.locator(".mana").getByRole("button",{name:"TTD bookings"}).click();
  await expect(page.getByText("Sample opening")).toBeVisible();
  await page.clock.fastForward(20000);
  await expect(page.getByText("Sample opening")).toHaveCount(0);
  await expect(page.locator(".mana-answer")).toContainText("No matching");
});
