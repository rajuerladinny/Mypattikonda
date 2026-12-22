import { test, expect } from "@playwright/test";

const url = "/bengaluru/map?pilot=kodigehalli&view=list&radius=1&lang=en";
test.use({ viewport:{width:390,height:844}, reducedMotion:"reduce" });

test("map heading follows GPS, radius, saved area and reset without changing category", async ({page, context}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({latitude:12.97,longitude:77.59});
  await page.route("**/api/localities", route => route.fulfill({json:{localities:[
    {name:"Sample Tech Park", name_kn:"ಮಾದರಿ ಟೆಕ್ ಪಾರ್ಕ್", lat:12.971, lon:77.59},
    {name:"Sample Gardens", name_kn:"ಮಾದರಿ ಉದ್ಯಾನ", lat:12.99,lon:77.62}
  ]}}));
  await page.route("**/api/nearby/summary?*",route => route.fulfill({json:{counts:{},nearest:{},total:0,covered:true}}));
  await page.goto(url+"&category=restaurants");
  const heading = page.getByTestId("map-heading");
  const change = page.getByTestId("start-change");
  await expect(heading).toContainText("Kodigehalli");
  await change.click();
  await page.getByTestId("apartment-here").click();
  await expect(heading.locator("h1")).toHaveText("Near Sample Tech Park");
  await expect(heading).toContainText("Within 1 km of your location");
  await expect(heading).not.toContainText("Sowmya Sankalp");
  await expect(page).toHaveTitle(/Near Sample Tech Park/);
  await page.evaluate(async () => { await document.fonts.ready; window.scrollTo({top:0,behavior:"instant"}); });
  await page.screenshot({path:"search-previews/Map-location.png",scale:"css",animations:"disabled",clip:{x:0,y:0,width:390,height:490}});
  await page.locator(".start-km button").filter({hasText:"3 km"}).click();
  await expect(heading).toContainText("Within 3 km");
  await expect(page).toHaveURL(/category=restaurants/);
  await page.reload();
  await expect(heading).toContainText("Near Sample Tech Park");
  await change.click();
  await page.getByTestId("apartment-search").fill("Sample Gardens");
  await page.getByTestId("area-option").first().click();
  await expect(heading.locator("h1")).toHaveText("Sample Gardens");
  await change.click();
  await page.getByTestId("apartment-search").fill("Sowmya Sankalp");
  await page.locator(".apt-option").filter({hasText:"Sowmya Sankalp"}).first().click();
  await expect(heading).toContainText("Kodigehalli");
  await expect(heading).toContainText("Sowmya Sankalp");
});

test("GPS without a close locality never borrows the default neighbourhood", async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem("mana-ooru-apartment:bengaluru","my-location");
    localStorage.setItem("mana-ooru-here:bengaluru",JSON.stringify({lat:12.97,lon:77.59}));
  });
  await page.route("**/api/localities", route => route.fulfill({json:{localities:[
    {name:"Too far",lat:13.11,lon:77.54}
  ]}}));
  await page.route("**/api/nearby/summary?*",route => route.fulfill({json:{counts:{},nearest:{},total:0,covered:true}}));
  await page.goto(url.replace("lang=en","lang=kn"));
  await expect(page.getByTestId("map-heading").locator("h1")).toHaveText("ನಿಮ್ಮ ಸ್ಥಳದ ಹತ್ತಿರ");
  await expect(page.getByTestId("map-heading")).not.toContainText("ಸೌಮ್ಯ");
});
