import { expect, test, type Locator } from "@playwright/test";
import { EDITOR, askForEverything, kodigehalliList, watchErrors } from "./helpers";
import { CATEGORY_PHOTOS } from "../src/components/categoryPhotos";

// "My apartment" opens a sheet: pick an apartment by name, or "📍 Use my location". On the Kodigehalli map page the
// list has no picker of its own: the page's "Distances measured from … Change" line opens the same sheet.
async function pickApartment(panel: Locator, name: string) {
  const own = panel.getByTestId("my-apartment");
  await (await own.count() ? own : panel.page().getByTestId("start-change")).click();
  const sheet = panel.page().getByRole("dialog", { name: /Choose your apartment|Where are you|Measure distances from/ });
  if (name === "📍 Use my location") await sheet.getByTestId("apartment-here").click();
  else await sheet.getByRole("option").filter({ hasText: new RegExp("^" + name) }).first().click();
  await expect(sheet).toHaveCount(0);
}
const sheetGroups = (page: import("@playwright/test").Page) =>
  page.getByRole("dialog").getByRole("listbox").getByRole("group").evaluateAll(gs => gs.map(g => g.getAttribute("aria-label")));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mana-ooru-tour-done", "1"));
});

test("Bengaluru area, local guide and official sources", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/bengaluru/?lang=en");
  const guide = page.locator('section[aria-labelledby="blr-guide"]');
  await expect(guide).toBeVisible();
  await guide.locator("select").selectOption("sarjapur-road");
  for (const [q, href] of [["airport bus", "/buses"], ["ನೀರು", "/notices?kind=water"],
    ["ఉద్యోగం", "/jobs"], ["बिजली", "/notices?kind=power"], ["PG", "/rentals?kind=pg"]]) {
    await guide.locator("#blr-question").fill(q);
    await expect(guide.locator(`a[href="/bengaluru${href}"]`).first()).toBeVisible();
  }
  await guide.locator("#blr-question").fill("water");
  await guide.getByRole("link", { name: /Water supply/ }).click();
  await expect(page.locator("#area-pick")).toHaveValue("sarjapur-road");
  await expect(page.getByRole("link", { name: /BWSSB/ }).first()).toBeVisible();
  await expect(page.locator('a[href*="bescom.karnataka"]')).toHaveCount(0);
  errors.check();
});

test("Android shortcuts use the selected city without rewriting ordinary shared links", async ({page}) => {
  await page.goto("/bengaluru/");
  await expect(page.locator("#blr-question")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("mana-town-chosen", "bengaluru")); // as "Change town" does
  await askForEverything(page); // the test database keeps Bengaluru as a draft, and drafts are never opened this way
  await page.route(/\/api\/locations(\?|$)/, r => r.fulfill({json: [{slug: "bengaluru", name_en: "Bengaluru", name_te: "ಬೆಂಗಳೂರು"}]}));
  await page.goto("/buses?source=android-shortcut");
  await expect(page).toHaveURL(/\/bengaluru\/buses$/);
  await expect(page.getByRole("link", {name: /Namma BMTC/})).toBeVisible();
  await expect(page.locator("main")).not.toContainText("APSRTC");
  for (const page_ of ["shops", "this-week"]) {
    await page.goto(`/${page_}?source=android-shortcut`);
    await expect(page).toHaveURL(new RegExp(`/bengaluru/${page_}`));
  }
  await page.goto("/buses");
  await expect(page).toHaveURL(/:\d+\/buses$/);
  await expect(page.locator("main")).toContainText("APSRTC");
});

test("trip directions swap without changing the saved area", async ({page}) => {
  await page.goto("/bengaluru/?lang=en");
  await page.locator("#area-pick").first().selectOption("whitefield");
  await page.goto("/bengaluru/buses");
  const route = page.locator('a[href*="google.com/maps/dir/"]');
  await expect(route).toHaveAttribute("href", /origin=Whitefield.*destination=Kempegowda.*travelmode=transit/);
  await page.getByRole("button", {name: /Swap/}).click();
  await expect(route).toHaveAttribute("href", /origin=Kempegowda.*destination=Whitefield/);
  await page.locator("#trip-end").selectOption("airport");
  await expect(route).toHaveCount(0);
  await page.goto("/bengaluru/");
  await expect(page.locator("#area-pick").first()).toHaveValue("whitefield");
});

test("notice answers respect area, day, source and expiry", async ({page}) => {
  const now = Date.now();
  const iso = (days: number) => new Date(now + days * 86400000).toISOString();
  const row = { id: 11, title_en: "Test maintenance", source: "Test editor", kind: "water",
    town: {slug:"whitefield", name_en:"Whitefield"}, starts_at: iso(1), ends_at: iso(2) };
  await page.route("**/api/notices*", r => r.fulfill({json:{
    current:[{...row, id:12, title_en:"Expired", starts_at:iso(-2), ends_at:iso(-1)}], upcoming:[row],
  }}));
  await page.goto("/bengaluru/?lang=en");
  await page.locator("#area-pick").first().selectOption("bellandur");
  const input = page.locator("#blr-question");
  const answer = page.getByTestId("notice-answer");
  await input.fill("water tomorrow");
  await expect(answer).toContainText("No matching");
  await input.fill("water Whitefield tomorrow");
  await expect(answer).toContainText("Test maintenance");
  await expect(answer).toContainText("Test editor");
  await input.fill("water Whitefield today");
  await expect(answer).toContainText("No matching");
  await input.fill("water Whitefield");
  await expect(answer).not.toContainText("Expired");
  await expect(page.locator("#area-pick").first()).toHaveValue("bellandur");
});

test("shop quotes are editable and invalid URL inputs stay blank", async ({page}) => {
  await page.goto("/bengaluru/advertise?lang=en");
  await page.locator("main select").first().selectOption({index: 2});
  await page.getByRole("link", {name:/Request a quote.*Plus/}).click();
  await expect(page.locator("#msg")).toHaveValue(/Plus plan for 3 months/);
  await page.locator("#msg").fill("My shop in Whitefield");
  await expect(page.locator("#msg")).toHaveValue("My shop in Whitefield");
  await page.goto("/bengaluru/contact?plan=premium&months=99");
  await expect(page.locator("#msg")).toHaveValue("");
});

test("Bengaluru feeds are opt-in and distinguish schedules from predictions", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/city-transit/**", route => {
    calls++;
    const now = Math.floor(Date.now() / 1000);
    return route.fulfill({json: {available: true, checked: now, updated: now, stop: "Test origin",
      predictions: [{route:"KIA-9", at:"08:00", wait:5, towards:"Test destination"}],
      scheduled: [{route:"KIA-8", at:"08:10", wait:15, towards:"Test airport"}],
      alerts:[{type:"works",place:"Test junction",end:now+90,url:"https://x.com/blrcitytraffic/status/123"}]}});
  });
  await page.goto("/bengaluru/buses?lang=en");
  await page.locator("#trip-start").selectOption("majestic-station");
  expect(calls).toBe(0);
  await page.getByRole("button", {name:/Bus arrivals at origin/}).click();
  await expect(page.getByText("Test destination", {exact:true})).toBeVisible();
  await expect(page.getByText("Test airport", {exact:true})).toBeHidden();
  await page.getByText("See weekday schedule").click();
  await expect(page.getByText("Test airport", {exact:true})).toBeVisible();
  await page.goto("/bengaluru/notices?kind=road");
  await page.getByRole("button", {name:/Bengaluru traffic alerts/}).click();
  await expect(page.getByText("Test junction")).toBeVisible();
  await expect(page.getByText("Road works")).toBeVisible();
  await page.goto("/bengaluru/notices?kind=water");
  await expect(page.getByRole("heading",{name:"Area notices"})).toBeVisible();
  await expect(page.getByRole("button",{name:/Bengaluru traffic alerts/})).toHaveCount(0);
});

test("Metro fares for one-way, group, return, reverse and invalid trips", async ({page}) => {
  await page.route("**/api/city-transit/metro", r => r.fulfill({json:{available:false}}));
  await page.goto("/bengaluru/?lang=en");
  await page.locator("#blr-question").fill("metro fare");
  await page.getByRole("link", {name:/Metro fares/}).first().click();
  const result = page.getByTestId("metro-result");
  await expect(result).toContainText("₹80");
  await expect(page.locator("#metro-from option")).toHaveCount(89);
  await page.locator("#metro-riders").selectOption("3");
  await expect(result).toContainText("₹240");
  await page.locator("#metro-return").check();
  await expect(page.locator("#metro-return")).toBeChecked();
  await expect(page).toHaveURL(/riders=3&return=1/);
  await expect(result).toContainText("₹480");
  await page.getByRole("button", {name:/Swap/}).click();
  await expect(page.locator("#metro-from")).toHaveValue("whitefield");
  await page.reload();
  await expect(result).toContainText("₹480");
  await expect(page.getByText(/Updates unavailable/)).toBeVisible();
  await page.locator("#metro-to").selectOption("whitefield");
  await expect(result).toContainText("different stations");
  await page.goto("/bengaluru/buses?mode=metro&origin=bad&riders=8");
  await expect(result).not.toContainText("₹");
  await expect(page.locator("#metro-riders")).toHaveValue("1");
  await page.goto("/buses?mode=metro");
  await expect(page.locator("main")).toContainText("APSRTC");
  await expect(result).toHaveCount(0);
});

test("Kannada metro alerts and nearby pair", async ({page}) => {
  const now = Math.floor(Date.now()/1000);
  await page.route("**/api/city-transit/metro", r => r.fulfill({json:{available:true,updated:now,alerts:[
    {kn:"ವಿಶೇಷ ಸೇವೆ",en:"Test notice",end:now+600,url:"https://x.com/OfficialBMRCL/status/123"},
    {kn:"ಹಳೆಯ ಸುದ್ದಿ",end:now-5,url:"https://x.com/OfficialBMRCL/status/456"}]}}));
  await page.goto("/bengaluru/buses?mode=metro&lang=kn&origin=whitefield&destination=hopefarm_channasandra");
  await expect(page.getByTestId("metro-result")).toContainText("₹10");
  await expect(page.getByText("ವಿಶೇಷ ಸೇವೆ", {exact:false})).toBeVisible();
  await expect(page.getByText("ಹಳೆಯ ಸುದ್ದಿ", {exact:false})).toHaveCount(0);
});

test("Metro directions, intermediate stops and transfers in both directions", async ({page}) => {
  await page.route("**/api/city-transit/metro", r => r.fulfill({json:{available:false}}));
  await page.goto("/bengaluru/buses?mode=metro&lang=en&origin=whitefield&destination=kalena_agrahara");
  const guide = page.locator("#metro-directions");
  const legs = guide.getByTestId("metro-leg");
  await expect(guide).toContainText("35 stops · 3 changes");
  await expect(legs).toContainText(["Towards Challaghatta","Change at Majestic","Change at Rashtreeya Vidyalaya Road","Change at Jayadeva Hospital"]);
  await legs.first().locator("summary").click();
  await expect(legs.first().locator("li")).toHaveCount(22);
  await page.getByRole("button", {name:/Swap/}).click();
  await expect(legs).toContainText(["Towards SG Palya","Change at Jayadeva Hospital","Change at Rashtreeya Vidyalaya Road","Towards Whitefield"]);
  await expect(guide.locator("details[open]")).toHaveCount(0);
  await page.locator("#metro-from").selectOption("majestic");
  await expect(guide).toContainText("22 stops · Direct");
  await expect(legs).toHaveCount(1);
  await page.locator("#metro-to").selectOption("majestic");
  await expect(guide).toHaveCount(0);
});

test("Kannada journey from an interchange", async ({page}) => {
  await page.goto("/bengaluru/buses?mode=metro&lang=kn&origin=majestic&destination=electronic_city");
  const guide = page.locator("#metro-directions");
  await expect(guide).toContainText("18 ನಿಲ್ದಾಣಗಳು · 1 ಬದಲಾವಣೆ");
  await expect(guide.getByTestId("metro-leg")).toContainText(["ಹಸಿರು ಮಾರ್ಗ","ಹಳದಿ ಮಾರ್ಗ"]);
});

test("Metro favourites survive reload, preserve fare options and work across languages", async ({page}) => {
  await page.goto("/bengaluru/buses?mode=metro&lang=en");
  const drawer = page.locator('[aria-controls="metro-saved"]');
  await page.getByRole("button",{name:"Save route"}).click();
  await page.locator("#metro-to").selectOption("electronic_city");
  await page.locator("#metro-riders").selectOption("2");
  await page.locator("#metro-return").check();
  await expect(page).toHaveURL(/riders=2&return=1/);
  await page.reload();
  await drawer.click();
  const fav = page.getByTestId("metro-favourites");
  await expect(page.locator("#metro-history")).not.toBeChecked();
  await fav.getByRole("button",{name:/^Majestic/}).click();
  await expect(page.getByTestId("metro-result")).toContainText("₹320");
  await expect(page).toHaveURL(/destination=whitefield&riders=2&return=1/);
  await page.goto("/bengaluru/buses?mode=metro&lang=kn");
  await drawer.click();
  await expect(fav).toContainText("ಮೆಜೆಸ್ಟಿಕ್");
  await fav.getByRole("button",{name:/^ತೆಗೆದುಹಾಕಿ/}).click();
  await expect(fav.locator("button")).toHaveCount(0);
});

test("Metro history is opt-in, excludes shared links, and clears independently", async ({page}) => {
  await page.goto("/bengaluru/buses?mode=metro&lang=en");
  const drawer = page.locator('[aria-controls="metro-saved"]');
  await drawer.click();
  const remember = page.locator("#metro-history");
  const recent = page.getByTestId("metro-recent").locator("button");
  await remember.check();
  await page.goto("/bengaluru/buses?mode=metro&lang=en&origin=whitefield&destination=majestic");
  await drawer.click();
  await expect(remember).toBeChecked();
  await page.getByRole("button",{name:"Save route"}).click();
  await page.getByRole("button",{name:/Swap/}).click();
  await expect(recent).toHaveText([/Majestic → Whitefield/]);
  await page.getByRole("button",{name:"Clear history"}).click();
  await expect(recent).toHaveCount(0);
  await expect(remember).toBeChecked();
  await page.locator("#metro-to").selectOption("majestic");
  await expect(page.getByRole("button",{name:"Save route"})).toBeDisabled();
  await page.locator("#metro-to").selectOption("indiranagar");
  await expect(recent).toHaveText([/Majestic → Indiranagar/]);
  await remember.uncheck();
  await page.reload();
  await drawer.click();
  await expect(remember).not.toBeChecked();
  await expect(recent).toHaveCount(0);
  await expect(page.getByTestId("metro-favourites")).toContainText("Whitefield");
});

test("Metro handles invalid history and blocked writes without losing fare results", async ({page}) => {
  await page.addInitScript(() => {
    const key = "mana-ooru:bengaluru:metro:v1";
    localStorage.setItem(key, JSON.stringify({favourites:[null,{origin:"bad",destination:"majestic"}]}));
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k,v) {
      if (k === key) throw new Error("Storage unavailable");
      write.call(this,k,v);
    };
  });
  await page.goto("/bengaluru/buses?mode=metro&lang=en");
  await page.getByRole("button",{name:"Save route"}).click();
  await expect(page.getByText(/Could not update routes/)).toBeVisible();
  await expect(page.getByTestId("metro-result")).toContainText("₹80");
  await expect(page.locator('[aria-controls="metro-saved"]')).toContainText("(0)");
});

test("Metro limits, deduplicates and syncs saved routes across tabs", async ({page, context}) => {
  await page.addInitScript(() => {
    const key = "mana-ooru:bengaluru:metro:v1";
    if (localStorage.getItem(key)) return;
    const routes = ["whitefield","whitefield","indiranagar","electronic_city","rv_road","jayadeva_hospital",
      "kalena_agrahara","bommasandra","madavara","silk_institute","hebbal","btm_layout","hoodi"]
      .map(destination => ({origin:"majestic",destination}));
    localStorage.setItem(key, JSON.stringify({favourites:routes, remember:true, recent:routes}));
  });
  await page.goto("/bengaluru/buses?mode=metro&lang=en&destination=hoodi");
  await page.locator('[aria-controls="metro-saved"]').click();
  await expect(page.getByTestId("metro-recent").locator("button")).toHaveCount(5);
  await expect(page.getByTestId("metro-favourites").locator("button[aria-label]")).toHaveCount(10);
  const save = page.getByRole("button",{name:"Save route"});
  await expect(save).toBeDisabled();
  const other = await context.newPage();
  await other.goto("/bengaluru/buses?mode=metro&lang=en");
  await other.locator('[aria-controls="metro-saved"]').click();
  await other.getByTestId("metro-favourites").locator("button[aria-label]").first().click();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(other.getByTestId("metro-favourites")).toContainText("Hoodi");
  await other.close();
});

test("Neighbourhood service selection scopes skills, ID checks and wider search", async ({page}) => {
  await page.goto("/bengaluru/?lang=en");
  await page.locator("#area-pick").selectOption("whitefield");
  const directory = page.locator("#local-directory");
  await expect(directory).toContainText("Explore Whitefield");
  for (const text of ["tap leak","ಪ್ಲಂಬರ್","ప్లంబర్","प्लंबर"]) {
    await page.locator("#blr-question").fill(text);
    await expect(directory.getByRole("link",{name:"Plumber"})).toBeVisible();
  }
  await directory.getByLabel("ID-checked workers only").check();
  const response = page.waitForResponse(r => r.url().includes("/api/home-services?"));
  await directory.getByRole("link",{name:"Plumber"}).click();
  const data = await response;
  expect(data.ok()).toBe(true);
  const params = new URL(data.url()).searchParams;
  expect(Object.fromEntries(params)).toMatchObject({skill:"plumber",verified:"true",area:"whitefield"});
  await expect(page.locator("#area-pick")).toHaveValue("whitefield");
  await page.locator(".hs-skill").filter({hasText:"Electrician"}).click();
  await expect(page).toHaveURL(/skill=electrician&verified=1/);
  const maps = page.getByRole("link",{name:/Search Google Maps in Whitefield/});
  await expect(page.locator("#hs-workers h2")).toContainText("Electrician");
  await expect(maps).toHaveAttribute("href", /query=Electrician/);
  const url = new URL((await maps.getAttribute("href"))!);
  expect(url.origin).toBe("https://www.google.com");
  expect(url.searchParams.get("query")).toContain("Electrician");
  expect(url.searchParams.get("query")).toContain("Whitefield, Bengaluru");
  await expect(page.getByText(/hasn’t verified these external results/)).toBeVisible();
  await page.getByRole("button",{name:"Search all Bengaluru"}).click();
  await expect(page.locator("#area-pick")).toHaveValue("");
  await expect(page.getByLabel("ID-checked workers only")).toBeChecked();
  await page.goto("/bengaluru/home-services/join");
  await expect(page.locator("#join-areas option")).toHaveCount(19);
  await page.goto("/home-services");
  await expect(page.locator("#area-pick")).toHaveCount(0);
});

test("Neighbourhood shops pass category, opening hours and verification to the area query", async ({page}) => {
  await page.goto("/bengaluru/?lang=en");
  await page.locator("#area-pick").selectOption("sarjapur-road");
  const directory = page.locator("#local-directory");
  await directory.getByRole("button",{name:"Shops"}).click();
  await directory.getByLabel("Editor-verified only").check();
  await directory.getByLabel("Open now").check();
  const response = page.waitForResponse(r => r.url().includes("/api/places?") && r.url().includes("category=kirana"));
  await directory.getByRole("link",{name:"Groceries"}).click();
  const result = await response;
  expect(result.ok()).toBe(true);
  expect(Object.fromEntries(new URL(result.url()).searchParams)).toMatchObject({
    category:"kirana", verified:"true", open_now:"true", area:"sarjapur-road",
  });
  await expect(page.locator("#area-pick")).toHaveValue("sarjapur-road");
  const maps = page.getByRole("link",{name:/Search Google Maps in Sarjapur Road/});
  const url = new URL((await maps.getAttribute("href"))!);
  expect(url.origin).toBe("https://www.google.com");
  expect(url.searchParams.get("query")).toContain("Kirana");
  expect(url.searchParams.get("query")).toContain("Sarjapur Road, Bengaluru");
  await expect(page.getByText(/hasn’t verified these external results/)).toBeVisible();
  await page.getByRole("button",{name:"Search all areas"}).click();
  await expect(page.locator("#area-pick")).toHaveValue("");
  await expect(page).toHaveURL(/category=kirana&verified=1&open=1/);
  await page.goto("/bengaluru/?lang=kn");
  await page.locator("#blr-question").fill("ದಿನಸಿ");
  await expect(directory.getByRole("link",{name:"ದಿನಸಿ"})).toHaveAttribute("href","/bengaluru/shops?category=kirana");
});

test("Kodigehalli pilot uses the Sowmya Sankalp anchor, radius and verified places without changing the saved area", async ({page}) => {
  await page.route("https://tile.openstreetmap.org/**", route => route.abort());
  await page.goto("/bengaluru/?lang=en");
  await page.locator("#area-pick").selectOption("whitefield");
  const response = page.waitForResponse(r => r.url().includes("/api/places?") && r.url().includes("radius_km=3"));
  await page.getByRole("link",{name:/Kodigehalli map/}).click();
  const result = await response;
  expect(result.ok()).toBeTruthy();
  expect(Object.fromEntries(new URL(result.url()).searchParams)).toMatchObject({
    near_lat:"13.004874", near_lng:"77.730565", verified:"true", mapped:"true",
  });
  await expect(page.locator(".leaflet-tooltip")).toContainText("Sowmya Sankalp Apartment");
  await expect(page.locator(".leaflet-overlay-pane path")).toHaveCount(2);
  await expect(page.getByText("Open Sowmya Sankalp map pin")).toBeVisible();
  await page.getByRole("button",{name:"5 km",exact:true}).click();
  await page.getByTestId("category-picker").click();
  await page.locator('.cat-types a[href*="group=shops"]').click();
  await expect(page).toHaveURL(/pilot=kodigehalli&radius=5&group=shops/);
  await page.reload();
  await expect(page.getByText(/Verified places within 5 km/)).toBeVisible();
  await expect(page.getByRole("link",{name:"Suggest a place"})).toHaveAttribute("href","/bengaluru/add-place");
  await page.goto("/bengaluru/");
  await expect(page.locator("#area-pick")).toHaveValue("whitefield");
  await page.locator("#area-pick").selectOption("kodigehalli-kr-puram");
  await page.goto("/bengaluru/map?pilot=kodigehalli&lang=kn&radius=99");
  await expect(page.getByRole("button",{name:"3 ಕಿಮೀ"})).toHaveAttribute("aria-pressed","true");
  await page.goto("/map?pilot=kodigehalli");
  await expect(page.locator(".map-box")).toBeVisible();
  await expect(page.getByTestId("pilot-radius")).toHaveCount(0);
});

test("pilot sheet preview is reversible and imported leads are searchable", async ({ page }, info) => {
  await page.goto("/bengaluru/admin?tab=Pilot&lang=en");
  await page.locator("#em").fill(EDITOR.email);
  await page.locator("#pw").fill(EDITOR.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const queue = page.locator("#pilot-leads");
  const nav = page.locator(".pilot-nav");
  await nav.getByRole("button", {name:"Street survey"}).click();
  await expect(queue).toBeHidden();
  await expect(page.locator("#st-new")).toBeVisible();
  await nav.getByRole("button", {name:"Review places"}).click();
  const id = "QA-" + info.project.name.slice(0, 6) + "-" + Date.now().toString(36);
  const sheet = { name: "test.csv", mimeType: "text/csv",
    buffer: Buffer.from(`ID,Category,Candidate\n${id},Apartment,Example Residence\n`) };
  await queue.locator("input[type=file]").setInputFiles(sheet);
  await expect(queue.getByText(/Preview only · New 1/)).toBeVisible();
  await queue.getByRole("button", {name:"Cancel"}).click();
  await queue.getByRole("searchbox").fill(id);
  await expect(queue.getByText("Nothing here.")).toBeVisible();
  await queue.locator("input[type=file]").setInputFiles(sheet);
  await queue.getByRole("button", {name:"Import eligible leads"}).click();
  await expect(queue.getByText(/Saved · New 1/)).toBeVisible();
  await queue.getByRole("searchbox").fill(id);
  await expect(queue.getByText(id, {exact:true})).toBeVisible();
  await queue.getByRole("button", {name:/≤ 1 km/}).click();
  await expect(queue.getByText("Nothing here.")).toBeVisible();
  await queue.getByRole("button", {name:/Unknown · 1$/}).click();
  await queue.getByRole("searchbox").fill("exampleresidence");
  await expect(queue.getByText(id, {exact:true})).toBeVisible();
  await queue.getByRole("searchbox").fill(id);
  if ((page.viewportSize()?.width ?? 999) <= 680) {
    expect(await queue.locator(".table-scroll").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  const downloaded = page.waitForEvent("download");
  await queue.getByRole("button", {name:/Download this page/}).click();
  expect((await downloaded).suggestedFilename()).toBe("kodigehalli-visit.csv");
  await queue.getByRole("button", {name:"Review", exact:true}).click();
  await expect(queue.locator(".lead-form")).toBeVisible();
  await page.context().setGeolocation({latitude:13.0031,longitude:77.7295,accuracy:8});
  await page.context().grantPermissions(["geolocation"]);
  await queue.getByRole("button",{name:"Use my location for this entrance"}).click();
  await expect(queue.locator('input[id^="ld-latitude-"]')).toHaveValue("13.003100");
  await nav.getByRole("button",{name:"How it works"}).click();
  await expect(page.locator(".pilot-help li")).toHaveCount(4);
  const guide = page.locator(".pilot-help");
  await guide.getByRole("button",{name:"తెలుగు"}).click();
  await expect(guide.locator("h3")).toContainText("సందర్శన");
  await guide.getByRole("button",{name:"ಕನ್ನಡ"}).click();
  await expect(guide.locator("h3")).toContainText("ಭೇಟಿ");
  await nav.getByRole("button", {name:"Progress"}).click();
  await nav.getByRole("button", {name:"Review places"}).click();
  await expect(queue.getByRole("searchbox")).toHaveValue(id);
  await queue.getByRole("button",{name:"Clear filters"}).click();
  await expect(queue.getByRole("searchbox")).toHaveValue("");
});

test("lake guide connects residents to verified categories and local contribution forms", async ({page}) => {
  await page.route("https://tile.openstreetmap.org/**", route => route.abort());
  await page.goto("/bengaluru/?lang=en");
  await page.locator("#area-pick").selectOption("whitefield");
  const guide = page.locator(".lake-guide");
  await guide.getByRole("button",{name:/All 24/}).click();
  await expect(guide.locator(".lake-types a")).toHaveCount(24);
  for (const path of ["/society","/society/space","/list-your-shop","/contact?type=correction"]) {
    await expect(guide.locator(`a[href="/bengaluru${path}"]`)).toBeVisible();
  }
  const pending = page.waitForResponse(r=>r.url().includes("/api/places?") && r.url().includes("category=apartments"));
  await guide.getByRole("link",{name:"Apartments",exact:true}).click();
  const result = await pending;
  expect(result.ok()).toBeTruthy();
  expect(Object.fromEntries(new URL(result.url()).searchParams)).toMatchObject({radius_km:"3",verified:"true",mapped:"true"});
  const hours = page.getByRole("button",{name:"Open now",exact:true});
  await hours.click();
  await expect(hours).toHaveAttribute("aria-pressed","true");
  await expect(page).toHaveURL(/open=1/);
  const wider = page.waitForResponse(r=>r.url().includes("/api/places?") && r.url().includes("radius_km=5") && r.url().includes("open_now=true"));
  await page.getByRole("button",{name:"Expand to 5 km"}).click();
  expect(new URL((await wider).url()).searchParams.get("category")).toBe("apartments");
  await page.reload();
  await expect(page.getByTestId("category-picker")).toHaveAttribute("data-value","apartments");
  await expect(hours).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"Clear filters"}).click();
  await expect(page).not.toHaveURL(/category=|open=1/);
  await page.goto("/bengaluru/?lang=kn");
  await expect(guide.getByRole("link",{name:"ಶಾಲೆಗಳು"})).toHaveAttribute("href",/category=schools/);
  await page.locator("#area-pick").selectOption("sarjapur-road");
  await expect(guide).toHaveCount(0);
});

test("Bengaluru owner lookup and association paths keep private forms separate", async ({page})=>{
  await page.goto("/bengaluru/list-your-shop?lang=en");
  const input = page.getByRole("searchbox",{name:"Business name"});
  await input.fill("QA No Match 84002");
  await page.getByRole("button",{name:"Find my business"}).click();
  await expect(page.getByText(/No matches found/)).toBeVisible();
  await expect(page.locator("#shop_name_te")).toHaveAttribute("lang","kn");
  await page.route("**/api/places?**",route=>route.fulfill({json:{total:2,items:[
    {name_en:"Example Shop",slug:"example-shop",category:{group:"shops",slug:"kirana",name_en:"Groceries"},is_fictional:false},
    {name_en:"Example Sample",slug:"sample-shop",category:{group:"shops",slug:"kirana"},is_fictional:true},
  ]}}));
  await input.fill("Example");
  await page.getByRole("button",{name:"Find my business"}).click();
  await expect(page.locator(".local-match")).toHaveAttribute("href","/bengaluru/shops/example-shop#claim-listing");
  await page.goto("/bengaluru/society?lang=en");
  await expect(page.locator(".local-start li")).toHaveCount(3);
  await page.getByRole("link",{name:/Are you a resident/}).click();
  await expect(page).toHaveURL(/society\/space/);
  await expect(page.locator(".local-start")).toContainText("Wait for approval");
  await page.goto("/list-your-shop?lang=en");
  await expect(page.locator("#shop_name_te")).toHaveAttribute("lang","te");
  await expect(page.locator(".local-start")).toHaveCount(0);
});

test("Kodigehalli list search avoids tiles and preserves filters across views", async ({page}) => {
  let tiles = 0;
  await page.route("https://tile.openstreetmap.org/**", route => { tiles++; return route.abort(); });
  await page.addInitScript(() => Object.defineProperty(navigator,"clipboard",{value:{
    writeText: async (url:string) => sessionStorage.setItem("test-copy",url),
  }}));
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=apartments&view=list&lang=en&ignored=1");
  await expect(page.getByText(/Verified places within 3 km/)).toBeVisible();
  const name = page.getByRole("searchbox",{name:"Place name"});
  await name.fill("Oceanus Classic");
  const pending = page.waitForResponse(r=>r.url().includes("/api/places?") && new URL(r.url()).searchParams.get("q")==="Oceanus Classic");
  await name.press("Enter");
  expect((await pending).ok()).toBeTruthy();
  await expect(page.getByRole("link",{name:/Search Google Maps/})).toHaveAttribute("href",/Oceanus%20Classic/);
  await page.getByRole("button",{name:"Expand to 5 km"}).click();
  await expect(page.getByText(/Verified places within 5 km/)).toBeVisible();
  await page.getByLabel("More options", { exact: true }).click();
  await page.getByRole("button",{name:"Copy link"}).click();
  await expect(page.getByText("Link copied")).toBeVisible();
  const url = new URL(await page.evaluate(()=>sessionStorage.getItem("test-copy")!));
  expect(url.pathname).toBe("/bengaluru/map");
  expect(Object.fromEntries(url.searchParams)).toEqual({pilot:"kodigehalli",radius:"5",category:"apartments",q:"Oceanus Classic",view:"list",lang:"en"});
  expect(tiles).toBe(0);
  await page.getByRole("button",{name:"Map",exact:true}).click();
  await expect(page.locator(".leaflet-tooltip")).toContainText("Sowmya Sankalp");
  await page.getByRole("button",{name:"List",exact:true}).click();
  await expect(page.locator(".map-box")).toHaveCount(0);
  await expect(name).toHaveValue("Oceanus Classic");
  await page.getByRole("button",{name:"Clear filters"}).click();
  await expect(name).toHaveValue("");
});

test("resident dashboard uses a checked apartment and remembers personal choices", async ({page})=>{
  await page.route("**/api/places?**",route=>{
    const p = new URL(route.request().url()).searchParams;
    if(p.get("verified")!=="true" || p.get("mapped")!=="true") return route.continue();
    const apartment = p.get("category")==="apartments";
    const items=[{name_en:apartment?"Test Court":"Example Store",slug:apartment?"test-court":"example-store",
      latitude:13.01,longitude:77.73,distance_km:0.4,verified:true,is_fictional:false,
      category:{slug:apartment?"apartments":"kirana",group:"shops"}}];
    return route.fulfill({json:{total:1,items}});
  });
  await page.route("**/api/offers",route=>route.fulfill({json:[
    {id:77,title:"Test deal",details:"Coupon: SAVE10",starts_on:"2020-01-01",ends_on:"2099-01-01",place:{name_en:"Example"}},
    {id:78,title:"Expired deal",starts_on:"2020-01-01",ends_on:"2020-01-02",place:{name_en:"Example"}},
  ]}));
  expect((await page.goto("/bengaluru/neighbourhood?lang=en"))?.status()).toBe(200);
  const dash=page.locator(".resident");
  const tab=(name:string)=>dash.getByRole("button",{name,exact:true}).first().click();
  const start=dash.getByTestId("resident-start").getByTestId("start-change");
  await expect(start).toContainText("Sowmya Sankalp");
  const query=page.waitForRequest(r=>r.url().includes("/api/places?") && r.url().includes("near_lat=") && !r.url().includes("category=apartments"));
  await pickApartment(dash, "Vikyath Pride");
  await query;
  await expect(start).toContainText("Vikyath Pride");
  await tab("Save");
  await page.reload();
  await expect(start).toContainText("Vikyath Pride"); // the same starting point as the map, remembered on this phone
  await tab("Saved");
  await expect(dash.getByRole("link",{name:"Example Store"})).toBeVisible();
  await tab("Remove");
  await tab("Community");
  await expect(dash.getByRole("link",{name:/Members space/})).toHaveAttribute("href","/bengaluru/society/space");
  await tab("Offers");
  await expect(dash.locator("code")).toHaveText("SAVE10");
  await expect(dash.getByText("Expired deal")).toHaveCount(0);
  await tab("Save offer");
  await tab("Alerts");
  await tab("Power");
  await page.reload();
  await expect(dash.getByRole("button",{name:"Power"})).toHaveAttribute("aria-pressed","false");
  await tab("Ask");
  await expect(dash.locator(".ask-dir")).toBeVisible();
  await tab("Nearby");
  await dash.getByLabel("Nearby category").selectOption("schools");
  await dash.getByText("Admissions checklist").click();
  await dash.getByText("Fees & transport").click();
  await expect(dash.getByRole("link",{name:/Mechanic/})).toHaveAttribute("href",/skill=mechanic&area=kodigehalli-kr-puram/);
  await page.goto("/bengaluru/neighbourhood?lang=kn");
  await expect(dash.locator("h1")).toHaveText("ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್");
  expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy();
});

test("Kodigehalli shops and apartment onboarding stay independent of verification", async ({page})=>{
  await page.route("**/api/places?**",r=>r.fulfill({json:{items:[],total:0}}));
  await page.goto("/bengaluru/neighbourhood?lang=en");
  const dash=page.locator(".resident");
  const shops=dash.locator(".map-shops");
  await expect(shops.getByText("Reliance Smart",{exact:true})).toBeVisible();
  await expect(shops.getByRole("link",{name:"Directions to Reliance Smart"})).toHaveAttribute("href",/destination=13.004571,77.717477$/);
  await expect(shops.getByText(/Mana Ooru hasn’t checked/)).toBeVisible();
  await expect(shops.locator("article")).toHaveCount(4);
  await shops.getByRole("button",{name:"Show more shops"}).click();
  await expect(shops.locator("article")).toHaveCount(9);
  await dash.getByRole("button",{name:"1 km",exact:true}).click();
  await expect(shops.locator("article")).toHaveCount(0);
  await shops.getByRole("button",{name:"Expand to 3 km"}).click();
  await expect(shops.getByText("Reliance Smart",{exact:true})).toBeVisible();
  await dash.getByLabel("Nearby category").selectOption("shops");
  await expect(shops.getByText("Nail Zone",{exact:true})).toBeVisible();
  await dash.getByText("Suggest an apartment",{exact:true}).click();
  await dash.getByLabel("Apartment name").fill("M21 Example Homes");
  await dash.getByLabel("Public road or landmark").fill("Example Road");
  await dash.getByRole("button",{name:"Send to editors"}).click();
  await expect(dash.getByText(/Thanks. Editors check/)).toBeVisible();
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=kirana&lang=en");
  await expect(page.locator(".map-shops")).toBeVisible();
  await page.getByRole("button",{name:"Open now"}).click();
  await expect(page.locator(".map-shops")).toHaveCount(0);
  await page.getByRole("link",{name:"Suggest a place"}).click();
  await expect(page.locator("#ap-cat")).toHaveValue("kirana");
});

test("Kodigehalli Q-Mart resident tip is distinct from verified results", async ({page})=>{
  await page.route("**/api/places?**",r=>r.fulfill({json:{items:[],total:0}}));
  await page.goto("/bengaluru/neighbourhood?lang=en");
  const tip=page.getByTestId("resident-shops");
  await expect(tip).toContainText("Opposite Sowmya Sankalp Apartment");
  await expect(tip.getByRole("link")).toHaveAttribute("href",/query_place_id=ChIJico9iDsRrjsRHGiUMA2YBo4/);
  await page.getByRole("button",{name:"1 km",exact:true}).click();
  await expect(tip).toContainText("Not yet verified");
  await page.getByLabel("Nearby category").selectOption("shops");
  await expect(tip).toContainText("Q-Mart");
  await page.getByLabel("Nearby category").selectOption("schools");
  await expect(tip).toHaveCount(0);
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&lang=en&q=Q+Mart");
  await expect(tip).toContainText("Q-Mart");
  await page.getByRole("button",{name:"Open now"}).click();
  await expect(tip).toHaveCount(0);
});

test("Kodigehalli everyday shops include near-apartment groceries, bakeries and produce", async ({page})=>{
  await page.route("**/api/places?**",r=>r.fulfill({json:{items:[],total:0}}));
  await page.goto("/bengaluru/neighbourhood?lang=en");
  const panel=page.locator(".near-retail");
  await expect(panel.getByText("Kaveri Provision Store")).toBeVisible();
  await page.getByRole("button",{name:"1 km",exact:true}).click();
  await panel.getByRole("button",{name:/See all/}).click();
  await expect(panel.getByText("Aspire Mini Mart")).toBeVisible();
  await expect(panel.getByText("KPN Fresh")).toHaveCount(0);
  await page.getByLabel("Nearby category").selectOption("bakeries");
  await expect(page.getByTestId("resident-shops")).toHaveCount(0);
  await expect(panel.getByRole("link",{name:"Map for Cake Lane"})).toHaveAttribute("href",/query_place_id=ChIJN4u_HCARrjsRt8fFvnWI8G8/);
  await panel.getByRole("button",{name:/See all/}).click();
  await expect(panel.getByText("Cakeism Homemade")).toBeVisible();
  await panel.getByRole("button",{name:"Bakery",exact:true}).click();
  await expect(panel.getByText("Manjushree Bakery & Condiments")).toBeVisible();
  await expect(panel.getByText("Arun Bakery")).toBeVisible();
  const start=panel.getByLabel("Walking directions from");
  await expect(start.locator("option")).toHaveCount(8);
  await start.selectOption({label:"Oceanus Classic"});
  const walk=panel.getByRole("link",{name:/Walk to Arun Bakery/});
  await expect(walk).toHaveAttribute("href",/travelmode=walking/);
  await expect(walk).toHaveAttribute("href",/origin_place_id=ChIJwejeZMERrjsR7zsxhHqsbDI/);
  await expect(walk).toHaveAttribute("href",/destination_place_id=ChIJS5Eg4MURrjsROmUmPRqWAt8/);
  await expect(panel.getByText("Cakeism Homemade")).toHaveCount(0);
  await expect(panel.getByText("Kavery Bakery")).toBeVisible();
  await expect(panel.getByText("Kaveri Provision Store")).toHaveCount(0);
  await page.getByLabel("Nearby category").selectOption("fruit-veg-flowers");
  await expect(panel.getByText("Daily Fresh Fruits & Vegetables")).toBeVisible();
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=bakeries&view=list&lang=en&q=Kaveri+Bakery");
  await expect(panel.locator("article")).toHaveCount(1);
  await expect(panel.getByText("Kavery Bakery")).toBeVisible();
  await page.getByRole("button",{name:"Open now",exact:true}).click();
  await expect(panel).toHaveCount(0);
  await page.goto("/bengaluru/shops?category=bakeries&lang=en");
  await page.locator("#area-pick").selectOption("kodigehalli-kr-puram");
  await expect(panel.getByText("Cake Lane")).toBeVisible();
  await page.locator("#area-pick").selectOption("whitefield"); // the city's own list there, not Kodigehalli's
  await expect(page.locator(".near-retail:not([data-source=city])")).toHaveCount(0);
  await expect(page.locator(".near-retail[data-source=city] [data-place]").first()).toBeVisible();
});

test("Kodigehalli service coverage stays separate from verified listings",async({page})=>{
  test.setTimeout(120000); // checks a walking link for every one of the ~3,200 places
  const {localRetail,walkingOrigins,walkingRoute,matchesLocalCategory}=await kodigehalliList();
  expect(new Set(localRetail.map(s=>s.id)).size).toBe(localRetail.length);
  const minimum={kirana:21,bakeries:16,"fruit-veg-flowers":5,pharmacies:6,salons:8,restaurants:11,"cafes-juice":6,"auto-repair":6};
  for(const [category,count] of Object.entries(minimum)){
    expect(localRetail.filter(s=>s.category===category).length).toBeGreaterThanOrEqual(count);
  }
  for(const s of localRetail){
    expect(["shops","services","education","movies","landmarks"].filter(group=>matchesLocalCategory(group,s.category))).toHaveLength(1);
    for(const [,id] of walkingOrigins){
      const link=new URL(walkingRoute(id,s.name,s.id));
      expect(link.searchParams.get("origin_place_id")).toBe(id);
      expect(link.searchParams.get("destination_place_id")).toBe(s.id.startsWith("ChIJ")?s.id:null);
    }
  }
  await page.route("**/api/places?**",r=>r.fulfill({json:{items:[],total:0}}));
  await page.goto("/bengaluru/neighbourhood?lang=en");
  const panel=page.locator(".near-retail");
  for(const [category,name] of [["pharmacies","Life Plus Pharma"],["salons","The Elegant Unisex Salon"],
    ["restaurants","Kaveri Vaibhav Pure Veg"],["auto-repair","DS Motors"],["cafes-juice","Super Chai Club"]]){
    await page.getByLabel("Nearby category").selectOption(category);
    await expect(panel.getByText(name,{exact:true})).toBeVisible();
    await expect(page.getByTestId("resident-shops")).toHaveCount(0);
  }
  await panel.getByRole("button",{name:"Juice & drinks"}).click();
  await expect(panel.getByText("Fresh Juice House")).toBeVisible();
  await page.getByRole("button",{name:"1 km",exact:true}).click();
  await expect(panel.getByText("Fresh Juice House")).toHaveCount(0);
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=auto-repair&q=DS+Motors&lang=en");
  await expect(panel.locator("article")).toHaveCount(1);
  await expect(panel.getByText("DS Motors")).toBeVisible();
  await page.getByRole("button",{name:"Open now",exact:true}).click();
  await expect(panel).toHaveCount(0);
  await page.goto("/bengaluru/neighbourhood?lang=kn");
  await page.locator("select").filter({has:page.locator('option[value="salons"]')}).first().selectOption("salons");
  await expect(panel.getByText("The Elegant Unisex Salon")).toBeVisible();
});

test("private apartment marketplace supports old posts, rentals, private photos and availability",async({page})=>{
  const photo=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64");
  const base={kind:"buy-sell",by:"Resident",created_at:"2026-12-13T10:00:00Z"};
  let listing: (typeof base & {id:number; body:string; mine:boolean; can_remove:boolean; market:{status:string; has_photo:boolean}}) | undefined;
  let encoded="";
  await page.route("**/api/society/space**",async route=>{
    const req=route.request();
    expect(req.headers()["x-member-key"]).toBe("local-test-only");
    expect(req.url()).not.toContain("local-test-only");
    if(req.url().endsWith("/photo"))return route.fulfill({body:photo,contentType:"image/png"});
    if(req.method()==="POST"){
      const data=req.postDataJSON();
      encoded=data.photo;
      listing={...base,id:2,body:data.body,mine:true,can_remove:true,market:{...data.market,status:"available",has_photo:!!encoded}};
      return route.fulfill({status:201,json:listing});
    }
    if(req.method()==="PATCH" && listing){
      listing.market.status=req.postDataJSON().status;
      return route.fulfill({json:listing});
    }
    return route.fulfill({json:{society:{name:"Example Apartments",area:null},me:"Resident",posts:[
      ...(listing?[listing]:[]),{...base,id:1,body:"[Exchange] Story books",mine:false,can_remove:false},
    ]}});
  });
  await page.goto("/bengaluru/society/space?market=1&lang=en#local-test-only");
  await expect(page.getByText("[Exchange] Story books")).toBeVisible();
  await page.getByRole("button",{name:"List an item"}).click();
  await page.locator('[name="trade"]').selectOption("rent");
  await page.locator('[name="title"]').fill("Folding table");
  await page.locator('[name="price"]').fill("200");
  await page.locator('[name="period"]').selectOption("month");
  await page.locator('[name="photo"]').setInputFiles({name:"sample.png",mimeType:"image/png",buffer:photo});
  await page.locator("#sp-body").fill("Available for pickup this weekend");
  await page.getByRole("button",{name:"Post",exact:true}).click();
  await expect(page.getByText("₹200 Per month")).toBeVisible();
  expect(encoded.startsWith("/9j/")).toBe(true);
  await page.getByRole("button",{name:"View photo"}).click();
  await expect(page.getByAltText("Folding table")).toHaveAttribute("src",/^blob:/);
  await page.getByRole("combobox",{name:"Availability",exact:true}).selectOption("reserved");
  await expect(page.getByText("Rent · Reserved")).toBeVisible();
  await page.getByLabel("Max ₹").fill("100");
  await expect(page.getByText("Folding table",{exact:true})).toHaveCount(0);
  await page.getByLabel("Max ₹").clear();
  await page.getByLabel("Filter type").selectOption("exchange");
  await expect(page.getByText("[Exchange] Story books")).toBeVisible();
  await expect(page.getByText("Rent · Reserved")).toHaveCount(0);
});

test("market enquiries support asking, withdrawing and answering privately",async({page})=>{
  const updated="2026-12-13T10:00:00Z";
  const item={id:5,kind:"buy-sell",body:"Wooden desk",by:"Example",created_at:updated,mine:false,can_remove:false,
    market:{title:"Study desk",trade:"sell",status:"available",price:900}};
  const question={id:10,post:5,title:"Study desk",status:"available",updated,sent:true,reply:null,question:"viewing"};
  let sent=false;
  let reply:string|null=null;
  await page.route("**/api/society/space**",async route=>{
    const req=route.request();
    expect(req.headers()["x-member-key"]).toBe("example-only");
    expect(req.url()).not.toContain("example-only");
    if(req.method()==="GET"){
      const received={...question,id:11,post:6,title:"Bicycle",question:"available",sent:false,reply};
      return route.fulfill({json:{society:{name:"Example Apartments"},me:"Demo",posts:[item,{...item,id:6,mine:true,can_remove:true,market:{...item.market,title:"Bicycle"}}],
        enquiries:sent?[question,received]:[received]}});
    }
    if(req.method()==="POST"){
      expect(req.url()).toMatch(/posts\/5\/enquiries$/);
      expect(req.postDataJSON()).toEqual({question:"viewing"});
      sent=true;
    }else if(req.method()==="DELETE"){
      expect(req.url()).toMatch(/enquiries\/10$/);
      sent=false;
    }else{
      expect(req.url()).toMatch(/enquiries\/11$/);
      expect(req.postDataJSON()).toEqual({reply:"yes"});
      reply="yes";
    }
    return route.fulfill({status:204});
  });
  await page.goto("/bengaluru/society/space?market=1&lang=en#example-only");
  const ask=page.locator(".market-ask");
  await expect(ask).toHaveCount(1);
  await ask.locator("summary").click();
  await ask.getByRole("combobox").selectOption("viewing");
  await ask.getByRole("button",{name:"Send question"}).click();
  await expect(page.locator(".market-note")).toContainText("Question sent");
  const inbox=page.locator(".market-inbox");
  await inbox.locator(":scope > summary").click();
  await inbox.getByRole("button",{name:"Sent",exact:true}).click();
  await expect(inbox.getByText("Can I see the item?")).toBeVisible();
  await inbox.getByRole("button",{name:"Withdraw question"}).click();
  await expect(ask).toHaveCount(1);
  await inbox.getByRole("button",{name:"Received",exact:true}).click();
  await inbox.getByRole("button",{name:"Yes",exact:true}).click();
  await expect(inbox.getByText("Reply · Yes")).toBeVisible();
  await expect(inbox.getByRole("button",{name:"No",exact:true})).toHaveCount(0);
  await page.goto("/bengaluru/society/space?market=1&lang=kn#example-only");
  await expect(inbox.locator(":scope > summary")).toContainText("ಖಾಸಗಿ ಪ್ರಶ್ನೆಗಳು");
});

test("private pickup requires a second resident and uses IST",async({page})=>{
  const next=new Date(Date.now()+86400000).toLocaleDateString("sv-SE",{timeZone:"Asia/Kolkata"});
  const proposal={start:next+"T09:00:00+05:30",area:"lobby",confirmed:false,version:"a".repeat(32)};
  let plan:typeof proposal|null=null;
  let sent=false;
  await page.route("**/api/society/space**",async route=>{
    const req=route.request();
    if(req.method()==="POST"){
      expect(req.url()).toMatch(/enquiries\/12\/pickup$/);
      const data=req.postDataJSON();
      if(data.action==="propose"){
        expect(data).toEqual({action:"propose",day:next,hour:9,area:"lobby"});
        plan=proposal;
      }else if(data.action==="confirm"){
        expect(data.version).toBe(proposal.version);
        plan={...proposal,confirmed:true,version:"b".repeat(32)};
      }else{
        expect(data).toEqual({action:"cancel",version:"b".repeat(32)});
        plan=null;
      }
      return route.fulfill({status:204});
    }
    return route.fulfill({json:{society:{name:"Demo Apartments"},me:"Demo",posts:[],enquiries:[
      {id:12,post:4,title:"Bookshelf",status:"available",updated:new Date().toISOString(),sent,reply:"yes",question:"viewing",pickup:plan},
    ]}});
  });
  const go=async()=>{
    await page.goto("/bengaluru/society/space?market=1&lang=en#demo-only");
    await page.locator(".market-inbox > summary").click();
  };
  await go();
  const box=page.locator(".pickup-box");
  await box.locator("summary").click();
  await expect(box.getByRole("combobox",{name:"Date"}).locator("option")).toHaveCount(7);
  await box.getByRole("combobox",{name:"Time"}).selectOption("9");
  await box.getByRole("combobox",{name:"Meeting point"}).selectOption("lobby");
  await box.getByRole("button",{name:"Propose pickup"}).click();
  await expect(box.getByText("Waiting for confirmation")).toBeVisible();
  await expect(box.getByText("Confirm pickup",{exact:true})).toHaveCount(0);
  sent=true;
  await page.goto("about:blank");
  await go();
  await expect(box).toContainText("09:00–10:00 IST");
  await expect(box.getByText("Lobby")).toBeVisible();
  const calendar=box.getByRole("button",{name:"Download calendar file"});
  await expect(calendar).toHaveCount(0);
  await box.getByRole("button",{name:"Confirm pickup"}).click();
  await expect(box.getByText("Pickup confirmed")).toBeVisible();
  const [file]=await Promise.all([page.waitForEvent("download"),calendar.click()]);
  expect(file.suggestedFilename()).toBe("apartment-pickup.ics");
  const contents=await (await import("node:fs/promises")).readFile(await file.path(),"utf8");
  const date=next.replaceAll("-","");
  expect(contents).toContain("DTSTART:"+date+"T033000Z\r\nDTEND:"+date+"T043000Z");
  expect(contents).toContain("LOCATION:Lobby\r\nCLASS:PRIVATE");
  expect(contents).not.toMatch(/demo-only|Bookshelf|Demo Apartments|https?:|ATTENDEE|ORGANIZER/);
  await box.getByRole("button",{name:"Cancel pickup"}).click();
  await expect(box).toHaveCount(0);
});

test("nearby Rust engine and offline fallback agree on shop order and ranges",async({page})=>{
  const url="/bengaluru/neighbourhood?lang=en";
  await page.route("**/api/places?**",route=>route.fulfill({json:{items:[],total:0}}));
  async function snapshot(engine:string){
    await page.goto(url);
    const panel=page.locator(".near-retail");
    const osm=page.locator(".map-shops");
    await expect(panel).toHaveAttribute("data-engine",engine);
    await expect(osm).toHaveAttribute("data-engine",engine);
    await panel.getByRole("button",{name:/See all/}).click();
    await osm.getByRole("button",{name:"Show more shops"}).click();
    const groceries=await page.locator(".near-retail article,.map-shops article").allTextContents();
    await page.getByLabel("Nearby category").selectOption("shops");
    await expect(osm.getByText("Nail Zone",{exact:true})).toBeVisible();
    await page.getByRole("button",{name:"1 km",exact:true}).click();
    await expect(osm.locator("article")).toHaveCount(1);
    return [groceries,await page.locator(".near-retail article,.map-shops article").allTextContents()];
  }
  const rust=await snapshot("rust");
  await page.route(/nearby[^/]*\.wasm$/,route=>route.fulfill({status:503,body:""}));
  expect(await snapshot("js")).toEqual(rust);
});

test("pickup dashboard sorts by time and records each participant separately",async({page})=>{
  const start=new Date(Date.now()-60000).toISOString();
  const base={status:"available",updated:start,sent:true,reply:"yes",question:"viewing"};
  const plan={version:"v".repeat(32),area:"gate",start,confirmed:true,started:true};
  let acknowledged=false;
  await page.route("**/api/society/space**",async route=>{
    const req=route.request();
    if(req.method()==="POST"){
      expect(req.url()).toMatch(/enquiries\/31\/pickup$/);
      expect(req.postDataJSON()).toEqual({action:"handover",version:plan.version});
      acknowledged=true;
      return route.fulfill({status:204});
    }
    return route.fulfill({json:{society:{name:"Demo"},me:"Member",posts:[],enquiries:[
      {...base,id:32,post:12,title:"Books",pickup:{...plan,start:new Date(Date.now()+86400000).toISOString(),started:false}},
      {...base,id:31,post:10,title:"Desk",pickup:{...plan,asker_done:acknowledged}},
      {...base,id:30,post:9,title:"Chair",completed_at:start},
    ]}});
  });
  await page.goto("/bengaluru/society/space?market=1&lang=en#test-only");
  const next=page.locator(".pickup-next");
  await expect(next).toContainText("Desk");
  await next.click();
  const cards=page.locator(".market-inbox article");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("Desk");
  await expect(cards.last().getByText("Confirm handover")).toHaveCount(0);
  await cards.first().getByRole("button",{name:"Confirm handover"}).click();
  await expect(cards.first()).toContainText("You confirmed");
  await page.getByRole("button",{name:"Completed",exact:true}).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Chair");
});

test("Kodigehalli illustrated cards route corrections and missing shops for review",async({page})=>{
  await page.goto("/bengaluru/neighbourhood?lang=en");
  const pills=page.getByTestId("resident-start");
  await expect(pills.locator(".start-pill svg").first()).toBeVisible();
  await pills.locator("[data-pill=pharmacies]").click();
  const first=page.locator(".near-retail-list article").first();
  await expect(first.getByText("Life Plus Pharma")).toBeVisible();
  await expect(first.locator(".shop-symbol svg")).toBeVisible();
  await first.getByRole("button",{name:"More options for Life Plus Pharma"}).click();
  await first.getByRole("link",{name:"Correct Life Plus Pharma"}).click();
  await expect(page.locator("#msg")).toHaveValue(/Life Plus Pharma.*Sadaramangala Road/);
  await page.goto("/bengaluru/neighbourhood?lang=en");
  const search=page.getByRole("searchbox",{name:"Search places, schools or services"});
  await search.fill("zzmissingbranchzz");
  await page.getByRole("link",{name:"Report a missing shop"}).click();
  await expect(page.locator("#ap-name")).toHaveValue("zzmissingbranchzz");
});

test("Kodigehalli multilingual Rust search and offline guide",async({page,context})=>{
  await page.goto("/bengaluru/neighbourhood?lang=en");
  const search=page.locator(".guide-search input");
  const results=page.locator(".guide-hits");
  await search.fill("Aspire Mini Mrt");
  await expect(results).toHaveAttribute("data-engine","rust");
  await expect(results.getByText("Aspire Mini Mart")).toBeVisible();
  for(const [term,name] of [["ಔಷಧಾಲಯ","Life Plus Pharma"],["బేకరీ","Arun Bakery"],["Q Mart","Q-Mart"]]){
    await search.fill(term);
    await expect(results.getByText(name,{exact:true})).toBeVisible();
  }
  await page.getByRole("button",{name:"Clear search"}).click();
  const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:/Offline copy/}).click()]);
  expect(download.suggestedFilename()).toBe("Kodigehalli-shops.html");
  const html=await (await import("node:fs/promises")).readFile(await download.path(),"utf8");
  expect(html).not.toMatch(/<script|https?:|X-Member-Key|X-Society-Key/);
  const copy=await context.newPage();
  await context.setOffline(true);
  try{
    await copy.setContent(html);
    await expect(copy.locator("article")).toHaveCount(2550);
    await expect(copy.getByText("Q-Mart",{exact:true})).toBeVisible();
    await expect(copy.getByText("Life Plus Pharma",{exact:true})).toBeVisible();
  }finally{await context.setOffline(false);await copy.close()}
});

test("Kodigehalli coverage compares seven landmarks without changing home",async({page})=>{
  await page.goto("/bengaluru/neighbourhood?lang=en");
  await page.getByRole("button",{name:"Apartment coverage"}).click();
  const panel=page.locator(".guide-coverage");
  await expect(panel.locator("option")).toHaveCount(7);
  await expect(panel.locator("details")).toHaveCount(24);
  await panel.getByRole("button",{name:"3 km"}).click();
  await expect(panel.getByRole("status")).toContainText("944 / 2550");
  await panel.getByRole("button",{name:"500 m"}).click();
  const initial=await panel.getByRole("status").innerText();
  await panel.locator("select").selectOption({label:"Green Avenue Layout"});
  await expect(panel.getByRole("status")).not.toHaveText(initial);
  await expect(page.getByTestId("start-change")).toContainText("Sowmya Sankalp");
  await panel.locator("summary").first().click();
  await panel.getByRole("link",{name:/Report a missing shop/}).first().click();
  await expect(page).toHaveURL(/help-check\?category=kirana#add-shop/); // added standing at it, then neighbours confirm
  await expect(page.getByTestId("add-shop").getByRole("radio",{name:"Grocery"})).toHaveAttribute("aria-checked","true");
});

test("Kodigehalli education works without verified pins and respects radius and town",async({page})=>{
  await page.route("**/api/places?**",r=>r.fulfill({json:{items:[],total:0}}));
  await page.goto("/bengaluru/neighbourhood?lang=en");
  const panel=page.locator(".near-retail");
  await page.getByTestId("resident-start").locator("[data-pill=schools]").click();
  await expect(panel.getByText("Sristi Global School")).toBeVisible();
  await expect(panel.getByText("St Thomas Public School")).toBeVisible();
  await page.getByLabel("Nearby category").selectOption("colleges");
  await expect(panel.getByText("Government Pre University College Hoodi")).toBeVisible();
  await page.getByRole("button",{name:"1 km",exact:true}).click();
  await expect(panel).toHaveCount(0);
  await page.getByRole("button",{name:/No matches here/}).click();
  await panel.getByRole("button",{name:"See all 12"}).click();
  await expect(panel.getByText(/Garden City/)).toHaveCount(0);
  await page.getByRole("button",{name:"5 km",exact:true}).click();
  await panel.getByRole("button",{name:"See all 17"}).click();
  await expect(panel.getByText(/Garden City/)).toBeVisible();
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=schools&lang=en");
  await expect(panel.getByText("Sristi Global School")).toBeVisible();
  await expect(page.getByText(/\d+ places on our list/)).toBeVisible();
  await expect(page.getByText(/Local listings may be unverified/)).toBeVisible();
  await page.getByRole("button",{name:"Open now"}).click();
  await expect(panel.getByText("Sristi Global School")).toHaveCount(0);
  await expect(panel.locator("article:not(:has(.shop-open.is-open))")).toHaveCount(0);
  await page.goto("/bengaluru/education?lang=en");
  await expect(page.getByText("Sristi Global School")).toBeVisible();
  await expect(page.getByText("SEA College",{exact:true})).toBeVisible();
  await expect(page.getByText("Mukunda International Preschool")).toBeVisible();
  await page.goto("/pattikonda/education?lang=en"); // another town: its own schools, none of Kodigehalli's
  await expect(page.getByTestId("town-places").locator("[data-place]").first()).toBeVisible();
  await expect(page.getByText("Sristi Global School")).toHaveCount(0);
});

test("Kodigehalli every neighbourhood category has local coverage at 3 km",async({page})=>{
  await page.route("**/api/places?**",r=>r.fulfill({json:{items:[],total:0}}));
  await page.goto("/bengaluru/neighbourhood?lang=en");
  const picker=page.getByLabel("Nearby category");
  await expect(picker).toBeVisible();
  const options=await picker.locator("option").evaluateAll(nodes=>nodes.map(node=>(node as HTMLOptionElement).value));
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&lang=en");
  await expect(page.getByTestId("category-picker")).toBeVisible();
  const mapOptions=await page.locator(".cat-grid button[data-cat]").evaluateAll(nodes=>nodes.map(node=>(node as HTMLElement).dataset.cat||"").filter(Boolean));
  expect(mapOptions.sort()).toEqual(options.filter(x=>x && x!=="shops").sort());
  await page.goto("/bengaluru/neighbourhood?lang=en");
  for(const category of options.filter(Boolean)){
    await picker.selectOption(category);
    const cards=page.locator(".near-retail-list article");
    await expect(cards.first(),category).toBeVisible();
    await expect(cards.first().locator("a.shop-map")).toHaveAttribute("href",/query_place_id=ChIJ|google\.com\/maps\/search|openstreetmap\.org/);
    await expect(page.getByText("No verified listings in this radius yet.")).toHaveCount(0);
  }
});

test("Kodigehalli apartment list includes the outer ring only at 5 km",async({page})=>{
  await page.route("**/api/places?**",route=>route.fulfill({json:{items:[],total:0}}));
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=apartments&view=list&lang=en");
  const panel=page.locator(".near-retail");
  const cards=panel.locator("article");
  for(const km of [3,5,3]){
    const count=km===3?84:93;
    await page.getByTestId("pilot-radius").getByRole("button",{name:km+" km",exact:true}).click();
    await expect(page.getByTestId("category-picker")).toHaveAttribute("data-value","apartments");
    await expect(page.getByText(count+" places on our list",{exact:false})).toBeVisible();
    await panel.getByRole("button",{name:"See all "+count,exact:true}).click();
    await expect(cards).toHaveCount(count);
    await expect(cards.getByText("Oceanus Classic",{exact:true})).toBeVisible();
    await expect(cards.getByText("Brigade Metropolis",{exact:true})).toHaveCount(km===5?1:0);
    if(km===5) await expect(panel.getByText("84 within 3 km · 9 between 3 and 5 km")).toBeVisible();
  }
});

test("Kodigehalli map filters every category at 1, 3 and 5 km",async({page})=>{
  test.setTimeout(180000);
  const {localRetail}=await kodigehalliList();
  await page.route("**/api/places?**",r=>r.fulfill({json:{items:[],total:0}}));
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&lang=en&category=colleges&radius=1");
  const panel=page.locator(".near-retail");
  const controls=page.getByTestId("pilot-radius");
  await expect(controls.getByRole("button",{name:"1 km",exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(panel).toHaveCount(0);
  await page.getByRole("button",{name:"Expand to 3 km",exact:true}).click();
  await expect(panel.getByText("Government Pre University College Hoodi")).toBeVisible();
  const keys=[...new Set(localRetail.map(row=>row.category))];
  expect(keys).toHaveLength(24);
  for(const km of [1,3,5]){
    const range=controls.getByRole("button",{name:km+" km",exact:true});
    await range.click();
    await expect(range).toHaveAttribute("aria-pressed","true");
    await expect(page).toHaveURL(url=>url.searchParams.get("radius")===String(km));
    for(const key of keys){
      await page.getByTestId("category-picker").click();
      await page.locator(`.cat-grid button[data-cat="${key}"]`).click();
      await expect(page).toHaveURL(url=>url.searchParams.get("radius")===String(km)
        && url.searchParams.get("category")===key);
      const expected=localRetail.filter(row=>row.category===key && row.band<=km*1000);
      await expect(page.getByText("Verified places within "+km+" km",{exact:false})).toBeVisible();
      if(!expected.length){
        await expect(panel).toHaveCount(0);
        continue;
      }
      if(expected.length>4) await panel.getByRole("button",{name:"See all "+expected.length,exact:true}).click();
      const names=panel.locator("article strong");
      await expect(names).toHaveCount(expected.length);
      // Poll: two categories in a row can hold the same number of places, so the count alone can match the old list.
      await expect.poll(async()=>(await names.allTextContents()).sort()).toEqual(expected.map(row=>row.name).sort());
    }
  }
});

test("Kodigehalli finds landmark apartments and the correct Kangaroo branch at 1 km",async({page})=>{
  await page.route("**/api/places?**",route=>route.fulfill({json:{items:[],total:0}}));
  const school="Kangaroo Kids International Preschool, Belathur Road";
  const cases=[
    ["apartments","United Sun City","United Suncity"],
    ["apartments","beside kangaroo school","United Sai Arcade"],
    ["apartments","Jeevika Medicals","Vaishno Serene"],
    ["apartments","Radiant Silverbell","Radiant Silver Bell"],
    ["apartments","Radiant Silver Bell 2","Radiant Silver Bell 2"],
    ["tuition-preschools","kangaroo pre school",school],
  ];
  for(const [category,q,name] of cases){
    const params=new URLSearchParams({category,q,lang:"en",pilot:"kodigehalli",radius:"1",view:"list"});
    await page.goto("/bengaluru/map?"+params);
    const cards=page.locator(".near-retail-list article");
    await expect(cards.getByText(name,{exact:true})).toBeVisible();
    await expect(cards.getByText(/Preschool, KR Puram/)).toHaveCount(0);
  }
  await page.getByRole("button",{name:"3 km",exact:true}).click();
  await expect(page.locator(".near-retail-list").getByText(/Preschool, KR Puram/)).toBeVisible();
  await page.goto("/bengaluru/neighbourhood?lang=en");
  for(const [,q,name] of cases){
    await page.locator(".guide-search input").fill(q);
    await expect(page.locator(".guide-hits .guide-result strong").and(page.getByText(name,{exact:true}))).toBeVisible();
  }
});

test("main search finds Kodigehalli places from the local lists",async({page})=>{
  for(const [q,name] of [["chaitra green","Chaitra Greenwoods"],["sowmya","Sowmya Sankalp Apartment"],["oceanus classic","Oceanus Classic"],["q mart","Q-Mart"]]){
    await page.goto(`/bengaluru/search?q=${encodeURIComponent(q)}&lang=en`);
    const hits=page.getByTestId("kodigehalli-hits");
    await expect(hits.getByText(name,{exact:true}),q).toBeVisible();
    await expect(page.locator(".panel-mist")).toHaveCount(0);
  }
  await page.getByTestId("kodigehalli-hits").getByRole("link").first().click();
  await expect(page).toHaveURL(/pilot=kodigehalli/);
  await page.goto("/search?q=sowmya");
  await expect(page.locator("main h1, main .panel-mist").first()).toBeVisible();
  await expect(page.getByTestId("kodigehalli-hits")).toHaveCount(0);
});

test("weddings page is in Kannada for Bengaluru, with no Telugu", async ({ page }) => {
  await page.goto("/bengaluru/weddings?lang=kn");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1 })).toContainText("ಮದುವೆಗಳು · ಬೆಂಗಳೂರು");
  await expect(main).toContainText("ಕಲ್ಯಾಣ ಮಂಟಪಗಳು");
  await expect(main).toContainText("ನಿಮ್ಮ ವ್ಯಾಪಾರ ಸೇರಿಸಿ");
  expect(await main.innerText()).not.toMatch(/[ఀ-౿]/);
});

test("Doctors page lists Kodigehalli clinics and pharmacies, not in Pattikonda", async ({ page }) => {
  await page.route("**/api/doctors**", r => r.fulfill({ json: [] }));
  await page.goto("/bengaluru/doctors?lang=en");
  const local = page.getByTestId("doctors-local");
  await expect(local).toContainText("Clinics and hospitals near Kodigehalli");
  await expect(local).toContainText("Vishalya Clinic");
  await expect(local).toContainText("Pharmacies");
  await page.goto("/bengaluru/doctors?lang=en&s=gynaecology");
  await expect(local).toContainText("Cloud Nine Hospital");
  await expect(local).not.toContainText("Pharmacies");
  await page.goto("/bengaluru/doctors?lang=en&s=eye");
  await expect(page.getByTestId("doctors-multi-note")).toBeVisible();
  await expect(local).toContainText("Manipal Hospital Whitefield");
  await page.goto("/bengaluru/doctors?lang=en&s=ayush");
  await expect(local).toContainText("Shree Srinivasa Homeo Clinic");
  await expect(local).not.toContainText("Manipal Hospital Whitefield");
  await page.goto("/bengaluru/doctors?lang=kn");
  await expect(local).toContainText("ಕೊಡಿಗೇಹಳ್ಳಿ ಬಳಿಯ ಕ್ಲಿನಿಕ್‌ಗಳು");
  await page.goto("/pattikonda/doctors?lang=en");
  await expect(page.locator("main h1")).toBeVisible();
  await expect(local).toHaveCount(0);
});

test("choosing my apartment re-measures Kodigehalli places from it and is remembered", async ({ page }) => {
  await page.route("**/api/doctors**", r => r.fulfill({ json: [] }));
  await page.goto("/bengaluru/doctors?lang=en");
  const local = page.getByTestId("doctors-local");
  const first = local.locator(".near-retail").first();
  await expect(first).toContainText("Around Sowmya Sankalp");
  await expect(first.locator("article").first()).toContainText("Vishalya Clinic");
  await pickApartment(first, "Vikyath Pride");
  await expect(first).toContainText("Around Vikyath Pride");
  await expect(first.locator("article").first()).not.toContainText("Vishalya Clinic");
  await page.reload();
  await expect(local.locator(".near-retail").first()).toContainText("Around Vikyath Pride");
  await pickApartment(local.locator(".near-retail").first(), "Sowmya Sankalp");
  await expect(first.locator("article").first()).toContainText("Vishalya Clinic");
  await page.goto("/bengaluru/doctors?lang=kn");
  await expect(local.locator(".near-retail").first()).toContainText("Sowmya Sankalp ಸುತ್ತಮುತ್ತ");
});

test("Kodigehalli lists fill Emergency, Banks, Temples and Buses; farm links and Telugu card stay out of Bengaluru", async ({ page }) => {
  for (const [path, cat, name] of [["emergency", "pharmacies", "Life Plus Pharma"], ["banks", "banks-atms", "Axis Bank ATM, Belathur"],
    ["temples", "places-of-worship", ""], ["buses", "transport-stops", "Kodigehalli Gate"]] as const) {
    await page.goto(`/bengaluru/${path}?lang=en`);
    const block = page.getByTestId(`kodigehalli-${cat}`);
    await expect(block).toBeVisible();
    if (name) await expect(block).toContainText(name);
  }
  await page.goto("/bengaluru/banks?lang=en");
  await expect(page.getByText(/bank branches in/)).toHaveCount(0);
  await page.goto("/bengaluru/today?lang=en");
  await expect(page.getByRole("button", { name: "English" })).toBeVisible();
  await expect(page.getByRole("button", { name: "తెలుగు" })).toHaveCount(0);
  await page.goto("/bengaluru/farmers?lang=en");
  await expect(page.locator("footer a[href$='/farmers'], footer a[href$='/agri'], footer a[href$='/farm-hire']")).toHaveCount(0);
  await page.goto("/pattikonda/emergency?lang=en");
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.locator("[data-testid^='kodigehalli-']")).toHaveCount(0);
  await expect(page.locator("footer a[href$='/farmers']")).toHaveCount(1);
});

test("I'm here saves a shop's position from the phone and re-measures it from my apartment", async ({ page, context }) => {
  const SHOP = "ChIJHzz7gF8RrjsRWqB2fPIMgJo"; // Kaveri Provision Store
  let saved: Record<string, [number, number]> = {};
  const sent: unknown[] = [];
  await page.addInitScript(() => sessionStorage.setItem("ptk-editor-token", "e2e-editor"));
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 13.0049, longitude: 77.7304, accuracy: 10 });
  await page.route("**/api/area-places**", r => r.fulfill({ json: { positions: saved } }));
  await page.route(`**/api/local-positions/${SHOP}`, r => {
    sent.push(r.request().postDataJSON());
    const second = sent.length > 1;
    if (second) saved = { [SHOP]: [13.0049, 77.7304] };
    return r.fulfill({ json: { saved: second, by: second ? "residents" : null, needed: second ? 0 : 1 } });
  });
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  const panel = page.locator(".near-retail");
  const card = panel.locator("article", { hasText: "Kaveri Provision Store" });
  await card.getByTestId("im-here").click();
  await expect(card).toContainText("Are you standing at Kaveri Provision Store now?");
  await card.getByTestId("im-here-yes").click();
  await expect(card.getByTestId("im-here-result")).toContainText("one more phone");
  expect(sent[0]).toMatchObject({ lat: 13.0049, lon: 77.7304, accuracy: 10 });
  await page.reload();
  await card.getByTestId("im-here").click();
  await card.getByTestId("im-here-yes").click();
  await expect(card.getByTestId("im-here-result")).toContainText("Saved");
  await pickApartment(panel, "Vikyath Pride");
  await expect(card).not.toContainText("from Sowmya Sankalp");
  await expect(card.getByTestId("im-here")).toHaveCount(0);
  await panel.getByRole("button", { name: /^See all/ }).click();
  await expect(panel.locator("article", { hasText: "Balaji Milk Parlour" })).toContainText("from Sowmya Sankalp");
});

test("apartments without a position can be chosen; visitors see no I'm here buttons", async ({ page }) => {
  await page.route("**/api/area-places**", r => r.fulfill({ json: { positions: {} } }));
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  const panel = page.locator(".near-retail");
  await pickApartment(panel, "Chaitra Greenwoods");
  await expect(panel).toContainText("Around Chaitra Greenwoods");
  await expect(panel.getByTestId("apartment-unplaced")).toContainText("Chaitra Greenwoods isn't placed on the map yet, so distances are from Sowmya Sankalp.");
  await expect(panel.getByTestId("im-here")).toHaveCount(0);
  await expect(panel.locator("article").first()).toBeVisible();
});

test("My apartment lists apartments nearest to Sowmya Sankalp first, in distance groups", async ({ page }) => {
  await page.route("**/api/area-places**", r => r.fulfill({ json: { positions: {} } }));
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  await page.getByTestId("pilot-radius").getByRole("button", { name: "5 km", exact: true }).click();
  await page.getByTestId("start-change").click();
  const sheet = page.getByRole("dialog", { name: "Measure distances from…" });
  await expect.poll(() => sheetGroups(page)).toEqual(["Within 500 m", "500 m – 1 km", "1 – 2 km", "2 – 3 km", "3 – 5 km"]);
  const first = sheet.getByRole("listbox").getByRole("group").first().getByRole("option");
  await expect(first.first()).toContainText("Midtown Raaga");
  await expect(first.filter({ hasText: "Oceanus Classic" })).toHaveCount(1);
  await expect(sheet.getByRole("listbox").getByRole("group").last().getByRole("option", { name: /Sattva East Crest/ })).toHaveCount(1);
  await expect(sheet.getByTestId("apartment-here")).toContainText("Use my location");
  await expect(sheet.getByRole("option").first()).toContainText("Sowmya Sankalp");
  await expect(sheet.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await sheet.getByTestId("apartment-search").fill("oceanus");
  await expect(sheet.getByRole("option")).toHaveCount(1);
  await expect(sheet.getByRole("option")).toContainText("Oceanus Classic");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
});

test("My apartment only lists apartments inside the chosen 1, 3 or 5 km", async ({ page }) => {
  await page.route("**/api/area-places**", r => r.fulfill({ json: { positions: {} } }));
  await page.route("**/api/places?**", r => r.fulfill({ json: { items: [], total: 0 } }));
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=apartments&view=list&lang=en");
  const trigger = page.getByTestId("start-change");
  const sheet = page.getByRole("dialog", { name: "Measure distances from…" });
  for (const [km, groups] of [[1, ["Within 500 m", "500 m – 1 km"]], [3, ["Within 500 m", "500 m – 1 km", "1 – 2 km", "2 – 3 km"]],
    [5, ["Within 500 m", "500 m – 1 km", "1 – 2 km", "2 – 3 km", "3 – 5 km"]]] as const) {
    await page.getByTestId("pilot-radius").getByRole("button", { name: km + " km", exact: true }).click();
    await trigger.click();
    await expect.poll(() => sheetGroups(page)).toEqual(groups);
    await expect(sheet.getByRole("option", { name: /Brigade Metropolis/ })).toHaveCount(km === 5 ? 1 : 0);
    await expect(sheet.getByRole("option", { name: /Oceanus Classic/ })).toHaveCount(1);
    await sheet.getByRole("button", { name: "Close" }).click();
  }
});

const CITY_ROW = (id: string, name: string, category: string, type: string, dist: number) => ({
  id, name, category, type, list: "retail", area: "Indiranagar", lat: 12.9784, lon: 77.6408, pos: "overture", acc: 50,
  dist, band: dist <= 100 ? 100 : Math.ceil(dist / 250) * 250, curated: false });
const CITY = [CITY_ROW("ovt-1", "Indiranagar Test Clinic", "hospitals", "clinic", 180), CITY_ROW("ovt-2", "Test Pharmacy 100 Feet Road", "pharmacies", "pharmacy", 420),
  CITY_ROW("ovt-3", "Test Darshini", "restaurants", "restaurant", 300)];
async function mockCity(page: import("@playwright/test").Page) {
  await page.route("**/api/nearby/summary**", r => r.fulfill({ json: { covered: true, total: 3, counts: { hospitals: 1, pharmacies: 1, restaurants: 1 },
    nearest: { hospitals: CITY[0], pharmacies: CITY[1], restaurants: CITY[2] } } }));
  await page.route(/\/api\/nearby\?/, r => {
    const cats = (new URL(r.request().url()).searchParams.get("category") ?? "").split(",");
    return r.fulfill({ json: { covered: true, places: CITY.filter(p => cats.includes(p.category)) } });
  });
  await page.route("**/api/localities", r => r.fulfill({ json: { localities: [
    { name: "Indiranagar", name_kn: "ಇಂದಿರಾನಗರ", lat: 12.9784, lon: 77.6408 }, { name: "Indiranagar 2nd Stage", name_kn: null, lat: 12.97, lon: 77.64 },
    { name: "Whitefield", name_kn: "ವೈಟ್‌ಫೀಲ್ಡ್", lat: 12.9698, lon: 77.7500 }, { name: "Hoodi", name_kn: "ಹೂಡಿ", lat: 12.9998, lon: 77.7142 }] } }));
}

test("choose your area: any Bengaluru neighbourhood by name fills the lists from the whole-city list", async ({ page }) => {
  await mockCity(page);
  await page.goto("/bengaluru/doctors?lang=en");
  const first = page.getByTestId("doctors-local").locator(".near-retail").first();
  await expect(first.locator("article").first()).toContainText("Vishalya Clinic");
  await page.getByTestId("start-change").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByTestId("area-chip")).toHaveText(["Whitefield", "Hoodi", "Indiranagar"]); // popular areas, in the list's order
  await sheet.getByTestId("apartment-search").fill("indira");
  await expect(sheet.getByTestId("area-option")).toHaveCount(2);
  await sheet.getByTestId("area-option").first().click();
  await expect(page.getByTestId("doctors-start")).toContainText("Indiranagar");
  await expect(page.getByTestId("doctors-start")).toContainText("Bengaluru-wide map data");
  await expect(first).toHaveAttribute("data-source", "city");
  await expect(first).toContainText("Around Indiranagar");
  await expect(first.locator("article").first()).toContainText("Indiranagar Test Clinic");
  await expect(first.getByTestId("city-note")).toContainText("OpenStreetMap and Overture");
  await page.reload(); // remembered on this phone
  await expect(page.getByTestId("doctors-local").locator(".near-retail").first()).toContainText("Around Indiranagar");
  await page.goto("/bengaluru/doctors?lang=kn");
  await expect(page.getByTestId("doctors-start")).toContainText("ಇಂದಿರಾನಗರ");
  // Back to the apartment: the hand-checked Kodigehalli list again.
  await page.getByTestId("start-change").click();
  await page.getByRole("dialog").getByRole("option").filter({ hasText: /^ಸೌಮ್ಯ|^Sowmya/ }).first().click();
  await expect(page.getByTestId("doctors-local").locator(".near-retail").first()).not.toHaveAttribute("data-source", "city");
});

test("area pages: Pharmacies near Indiranagar measures from Indiranagar and links to nearby areas", async ({ page }) => {
  await mockCity(page);
  await askForEverything(page); // the page carries the real area; this test gives its own
  await page.route("**/api/near/indiranagar", r => r.fulfill({ json: { slug: "indiranagar", name: "Indiranagar", name_local: "ಇಂದಿರಾನಗರ",
    lat: 12.9784, lon: 77.6408, radius: 3000, total: 900, counts: { pharmacies: 17, restaurants: 228 },
    neighbours: [{ slug: "domlur", name: "Domlur", name_local: "ದೊಮ್ಮಲೂರು" }] } }));
  await page.route("**/api/near/indiranagar/*", r => r.fulfill({ status: 500, json: {} })); // without it, the plain list
  await page.route("**/api/near/nowhere", r => r.fulfill({ status: 404, json: { detail: "No page for this area." } }));
  await page.goto("/bengaluru/near/indiranagar/pharmacies?lang=en");
  await expect(page.getByTestId("near-title")).toHaveText("Pharmacies near Indiranagar");
  const list = page.locator(".near-retail").first();
  await expect(list).toContainText("Around Indiranagar"); // distances now start from the area
  await expect(list).toHaveAttribute("data-source", "city");
  await expect(list.locator("article").first()).toContainText("Test Pharmacy 100 Feet Road");
  await expect(page.getByTestId("near-areas").getByRole("link", { name: "Domlur" })).toHaveAttribute("href", "/bengaluru/near/domlur/pharmacies");
  await page.goto("/bengaluru/near/indiranagar?lang=kn");
  await expect(page.getByTestId("near-title")).toHaveText("ಇಂದಿರಾನಗರ ಬಳಿ");
  await expect(page.getByTestId("near-cats").getByRole("link")).toHaveCount(2);
  await page.getByTestId("near-cats").getByRole("link").first().click(); // restaurants: the biggest first
  await expect(page).toHaveURL(/\/near\/indiranagar\/restaurants/);
  await page.goto("/bengaluru/near/indiranagar/parks?lang=en"); // no page for a category without enough places
  await expect(page.getByTestId("near-title")).toHaveCount(0);
});

test("all areas: A to Z with search and popular areas, linked from area pages", async ({ page }) => {
  await mockCity(page);
  await page.route("**/api/near", r => r.fulfill({ json: { groups: [
    { letter: "H", areas: [{ slug: "hoodi", name: "Hoodi", name_local: "ಹೂಡಿ" }, { slug: "hsr-layout", name: "HSR Layout", name_local: "ಎಚ್‌ಎಸ್‌ಆರ್ ಬಡಾವಣೆ" }] },
    { letter: "I", areas: [{ slug: "indiranagar", name: "Indiranagar", name_local: "ಇಂದಿರಾನಗರ" }] },
    { letter: "K", areas: [{ slug: "kodigehalli", name: "Kodigehalli", name_local: "ಕೊಡಿಗೇಹಳ್ಳಿ" }] }], popular: ["Whitefield", "Hoodi", "Indiranagar", "HSR Layout"] } }));
  await page.goto("/bengaluru/near?lang=en");
  await expect(page.getByTestId("near-all-title")).toHaveText("All areas of Bengaluru");
  await expect(page.locator(".near-popular a")).toHaveText(["Hoodi", "Indiranagar", "HSR Layout"]); // in the server's order
  await expect(page.locator(".near-letters a")).toHaveText(["H", "I", "K"]);
  const list = page.getByTestId("near-all-list");
  await expect(list.getByRole("link")).toHaveCount(4);
  await page.getByTestId("near-all-search").fill("ಇಂದಿ"); // Kannada works too
  await expect(list.getByRole("link")).toHaveCount(1);
  await page.getByTestId("near-all-search").fill("zzz");
  await expect(page.locator(".near-all-none")).toBeVisible();
  await page.getByTestId("near-all-search").fill("hood");
  await page.route("**/api/near/hoodi", r => r.fulfill({ json: { slug: "hoodi", name: "Hoodi", name_local: "ಹೂಡಿ", lat: 12.9919, lon: 77.7162,
    radius: 3000, counts: { pharmacies: 61 }, neighbours: [] } }));
  await list.getByRole("link", { name: /Hoodi/ }).click();
  await expect(page.getByTestId("near-title")).toHaveText("Near Hoodi");
  await page.getByTestId("near-all").click(); // back to the index from the area page
  await expect(page.getByTestId("near-all-title")).toBeVisible();
  await page.goto("/bengaluru/near?lang=kn");
  await expect(page.getByTestId("near-all-title")).toHaveText("ಬೆಂಗಳೂರಿನ ಎಲ್ಲ ಪ್ರದೇಶಗಳು");
  await expect(page.getByTestId("near-all-list").getByRole("link").first()).toContainText("ಹೂಡಿ");
});

test("Use my location sorts Kodigehalli places from the phone's position and refuses far away", async ({ page, context }) => {
  await page.route("**/api/area-places**", r => r.fulfill({ json: { positions: {} } }));
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.98886, longitude: 77.73029, accuracy: 15 }); // near Manipal Hospital Whitefield
  await page.goto("/bengaluru/doctors?lang=en");
  const first = page.getByTestId("doctors-local").locator(".near-retail").first();
  await expect(first.locator("article").first()).toContainText("Vishalya Clinic");
  await pickApartment(first, "📍 Use my location");
  await expect(first).toContainText("Around you");
  await expect(first.locator("article").first()).not.toContainText("Vishalya Clinic");
  await page.reload();
  await expect(page.getByTestId("doctors-local").locator(".near-retail").first()).toContainText("Around you");
  await mockCity(page);
  await context.setGeolocation({ latitude: 12.9784, longitude: 77.6408, accuracy: 15 }); // Indiranagar: the whole-city list
  await pickApartment(first, "📍 Use my location");
  await expect(first).toHaveAttribute("data-source", "city");
  await expect(first.locator("article").first()).toContainText("Indiranagar Test Clinic");
  // The same page again: a tap asks for a new position, not the one from a moment ago.
  await context.setGeolocation({ latitude: 12.2958, longitude: 76.6394, accuracy: 15 }); // Mysuru, outside Bengaluru
  await pickApartment(page.getByTestId("doctors-local").locator(".near-retail").first(), "📍 Use my location");
  await expect(page.getByTestId("start-msg")).toContainText("outside the city we cover");
});

test("distances from an estimated position say about (≈), exact ones give the walking time", async ({ page }) => {
  const SHOP = "ChIJHzz7gF8RrjsRWqB2fPIMgJo"; // Kaveri Provision Store
  await page.route("**/api/area-places**", r => r.fulfill({ json: { positions: { [SHOP]: [13.0049, 77.7304, "estimate", 210] } } }));
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  const panel = page.locator(".near-retail");
  const card = panel.locator("article", { hasText: "Kaveri Provision Store" });
  await expect(card.locator(".shop-band")).toHaveText(/^\d+ min walk/); // from Sowmya Sankalp the list's own band is shown
  await pickApartment(panel, "Vikyath Pride");
  await expect(card.locator(".shop-band")).toHaveText(/^≈ \d+ min/);
});

test("places not on the map show only a rough distance; Diya Academy sits in Short walk from its Overture position", async ({ page }) => {
  await page.route("**/api/area-places**", r => r.fulfill({ json: { positions: {} } }));
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=schools&view=list&radius=3&lang=en");
  const panel = page.locator(".near-retail");
  await panel.locator("footer").getByRole("button", { name: /See all/ }).click();
  const diya = panel.locator("article", { hasText: "Diya Academy of Learning" });
  await expect(diya.locator(".shop-band")).toHaveText("19 min walk"); // 1.29 km straight line, was "7 min by auto"
  await expect(diya.getByTestId("unplaced")).toHaveCount(0);
  const heads = page.getByTestId("near-section");
  const walkHead = heads.filter({ hasText: "Short walk" });
  const autoHead = heads.filter({ hasText: "Auto ride" });
  expect(await walkHead.evaluate((h, d) => !!(h.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING), await diya.elementHandle())).toBe(true);
  expect(await autoHead.evaluate((h, d) => !!(h.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_PRECEDING), await diya.elementHandle())).toBe(true);
  // Narayana Schools, KR Puram has no position yet: "≈ 2 km" and a note, never a confident "7 min by auto".
  const rough = panel.locator("article", { hasText: "Narayana Schools, KR Puram" });
  await expect(rough.locator(".shop-band")).toHaveText("≈ 2 km");
  await expect(rough.getByTestId("unplaced")).toHaveText("Not on the map yet · rough distance");
});

// A tiny JPEG holding only EXIF GPS (latitude/longitude as degrees, minutes, seconds), like a phone camera writes.
function jpegWithGps(lat: number, lon: number): Buffer {
  const dms = (d: number) => { const a = Math.abs(d), deg = Math.floor(a), m = Math.floor((a - deg) * 60); return [deg, m, Math.round(((a - deg) * 60 - m) * 60 * 1000)]; };
  const t = Buffer.alloc(8 + 2 + 12 + 4 + 2 + 4 * 12 + 4 + 48);
  t.write("II", 0); t.writeUInt16LE(42, 2); t.writeUInt32LE(8, 4);
  t.writeUInt16LE(1, 8); t.writeUInt16LE(0x8825, 10); t.writeUInt16LE(4, 12); t.writeUInt32LE(1, 14); t.writeUInt32LE(26, 18); t.writeUInt32LE(0, 22);
  const gps = 26, data = gps + 2 + 4 * 12 + 4;
  t.writeUInt16LE(4, gps);
  const entry = (i: number, tag: number, type: number, count: number, value: number | string) => {
    const e = gps + 2 + i * 12; t.writeUInt16LE(tag, e); t.writeUInt16LE(type, e + 2); t.writeUInt32LE(count, e + 4);
    if (typeof value === "string") t.write(value, e + 8); else t.writeUInt32LE(value, e + 8);
  };
  entry(0, 1, 2, 2, lat < 0 ? "S" : "N"); entry(1, 2, 5, 3, data);
  entry(2, 3, 2, 2, lon < 0 ? "W" : "E"); entry(3, 4, 5, 3, data + 24);
  [...dms(lat), ...dms(lon)].forEach((n, i) => { t.writeUInt32LE(n, data + i * 8); t.writeUInt32LE(i % 3 === 2 ? 1000 : 1, data + i * 8 + 4); });
  const app1 = Buffer.concat([Buffer.from("Exif\0\0", "binary"), t]);
  const head = Buffer.alloc(4); head.writeUInt16BE(0xffe1, 0); head.writeUInt16BE(app1.length + 2, 2);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), head, app1, Buffer.from([0xff, 0xd9])]);
}

test("editors see position coverage and save a place's position from a photo's GPS", async ({ page }) => {
  const sent: unknown[] = [];
  let saved = false;
  await page.route("**/api/admin/area-places/coverage**", r => r.fulfill({ json: {
    area: "kodigehalli", total: { exact: saved ? 170 : 169, estimate: 10, none: saved ? 199 : 200 },
    categories: { apartments: { exact: 60, estimate: 5, none: 25 }, kirana: { exact: 4, estimate: 1, none: 18 } },
    walk: saved ? [] : [{ id: "ChIJHzz7gF8RrjsRWqB2fPIMgJo", name: "Kaveri Provision Store", category: "kirana", band: 250, pos: null }],
  } }));
  await page.route("**/api/local-positions/ChIJHzz7gF8RrjsRWqB2fPIMgJo", r => {
    sent.push(r.request().postDataJSON()); saved = true;
    return r.fulfill({ json: { saved: true, by: "editor", needed: 0 } });
  });
  await page.goto("/bengaluru/admin?tab=Pilot&lang=en");
  await page.locator("#em").fill(EDITOR.email);
  await page.locator("#pw").fill(EDITOR.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.locator(".pilot-nav").getByRole("button", { name: "Positions" }).click();
  await expect(page.getByTestId("positions-total")).toContainText("169 exact");
  const row = page.getByTestId("walk-row").filter({ hasText: "Kaveri Provision Store" });
  await row.getByTestId("walk-photo").setInputFiles({ name: "board.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });
  await expect(row).toContainText("This photo has no location");
  await row.getByTestId("walk-photo").setInputFiles({ name: "board2.jpg", mimeType: "image/jpeg", buffer: jpegWithGps(13.0049, 77.7304) });
  await expect(row).toContainText("from Sowmya Sankalp");
  await expect(row).toContainText("accuracy not recorded");
  await row.getByRole("button", { name: "Save this position" }).click();
  await expect(page.getByTestId("positions-total")).toContainText("170 exact");
  expect(sent[0]).toMatchObject({ via: "photo", accuracy: 25 });
  const got = sent[0] as { lat: number; lon: number };
  expect(Math.abs(got.lat - 13.0049)).toBeLessThan(0.00001);
  expect(Math.abs(got.lon - 77.7304)).toBeLessThan(0.00001);
});

test("editors make a one-time owner pin link; the owner saves the shop's position from it", async ({ page, context }) => {
  const SHOP = "ChIJHzz7gF8RrjsRWqB2fPIMgJo";
  await page.route("**/api/admin/area-places/coverage**", r => r.fulfill({ json: {
    area: "kodigehalli", total: { exact: 169, estimate: 10, none: 200 }, categories: { kirana: { exact: 4, estimate: 1, none: 18 } },
    walk: [{ id: SHOP, name: "Kaveri Provision Store", category: "kirana", band: 250, pos: null }] } }));
  let made: unknown = null;
  await page.route("**/api/admin/pin-links", r => { made = r.request().postDataJSON();
    return r.fulfill({ json: { url: "https://mana-ooru.com/bengaluru/pin#k3y-For-Test", name: "Kaveri Provision Store", expires_on: "2026-12-29" } }); });
  await page.goto("/bengaluru/admin?tab=Pilot&lang=en");
  await page.locator("#em").fill(EDITOR.email);
  await page.locator("#pw").fill(EDITOR.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.locator(".pilot-nav").getByRole("button", { name: "Positions" }).click();
  const row = page.getByTestId("walk-row").filter({ hasText: "Kaveri Provision Store" });
  await row.getByRole("button", { name: "Owner link" }).click();
  await expect(row.getByTestId("owner-link")).toContainText("2026-12-29");
  expect(made).toEqual({ ref_id: SHOP });
  const href = await row.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href");
  expect(decodeURIComponent(href!.split("text=")[1])).toContain("https://mana-ooru.com/bengaluru/pin#k3y-For-Test");

  // The owner opens the link at the shop.
  const sent: { body: unknown; key: string | undefined }[] = [];
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 13.0049, longitude: 77.7304, accuracy: 8 });
  await page.route("**/api/pin-link", r => {
    const key = r.request().headers()["x-pin-key"];
    if (r.request().method() === "GET") return r.fulfill({ json: { name: "Kaveri Provision Store", locality: "Kodigehalli Main Rd" } });
    sent.push({ body: r.request().postDataJSON(), key });
    return r.fulfill({ json: { saved: true, name: "Kaveri Provision Store" } });
  });
  await page.goto("/bengaluru/pin?lang=en#k3y-For-Test");
  const pin = page.getByTestId("pin-place");
  await expect(pin).toContainText("Kaveri Provision Store");
  await pin.getByTestId("pin-save").click();
  await expect(pin).toContainText("Saved. Thank you!");
  expect(sent[0]).toEqual({ body: { lat: 13.0049, lon: 77.7304, accuracy: 8 }, key: "k3y-For-Test" });
});

test("an expired or incomplete owner pin link says so", async ({ page }) => {
  await page.route("**/api/pin-link", r => r.fulfill({ status: 404, json: { detail: "This link has expired or was already used. Ask the editor for a new one." } }));
  await page.goto("/bengaluru/pin?lang=en#old-key");
  await expect(page.getByTestId("pin-place")).toContainText("expired or was already used");
  await page.goto("/bengaluru/pin?lang=en");
  await expect(page.getByTestId("pin-place")).toContainText("This link is incomplete");
  await expect(page.getByTestId("pin-save")).toHaveCount(0);
});

test("apartments found only by name wait for a check; an editor's yes adds one to My apartment", async ({ page }) => {
  const checks = page.getByTestId("apartment-checks");
  // Shops wait for a check too; this test asks about the first apartment.
  const firstName = async () => (await checks.getByTestId("apartment-check")
    .filter({ has: page.getByRole("button", { name: "Yes, an apartment here" }) }).first().locator("strong").innerText()).trim();
  await page.goto("/bengaluru/help-check?lang=en");
  await expect(checks).toContainText(/Apartments (and shops )?waiting for a check/);
  const asked = await firstName();
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  const panel = page.locator(".near-retail");
  await page.getByTestId("start-change").click();
  const sheet = page.getByRole("dialog", { name: "Measure distances from…" });
  await sheet.getByTestId("apartment-search").fill(asked);
  await expect(sheet.getByRole("option")).toHaveCount(0); // not listed until it is checked
  await expect(sheet.getByTestId("apartment-missing")).toContainText("Can't find your apartment? Add it");
  await sheet.getByTestId("apartment-missing").click();
  await expect(page).toHaveURL(/help-check\?apartment=.+#add-apartment/);
  await expect(page.getByTestId("add-apartment-name")).toHaveValue(asked); // what they searched for, ready to add
  const card = checks.getByTestId("apartment-check").filter({ hasText: asked }).first();
  await expect(card).toContainText("from Sowmya Sankalp");
  await expect(card.getByRole("link", { name: "See it on the map" })).toHaveAttribute("href", /openstreetmap\.org/);
  await card.getByRole("button", { name: "Yes, an apartment here" }).click();
  await expect(checks.getByRole("status")).toContainText("Your answer is counted"); // one resident is not enough
  await expect(checks.getByTestId("apartment-check").first().locator("strong")).not.toHaveText(asked);

  await page.goto("/bengaluru/admin?lang=en");
  await page.locator("#em").fill(EDITOR.email);
  await page.locator("#pw").fill(EDITOR.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("tablist")).toBeVisible();
  // The editor's "yes" is answered here rather than saved, so other tests keep their apartment counts.
  let decidedId = "";
  await page.route("**/api/area-checks/*", r => {
    decidedId = decodeURIComponent(new URL(r.request().url()).pathname.split("/").pop() ?? "");
    expect(r.request().headers()["authorization"]).toMatch(/^Bearer /);
    return r.fulfill({ json: { result: "confirmed", by: "editor" } });
  });
  await page.route("**/api/area-places**", async r => {
    const body = await (await r.fetch()).json();
    return r.fulfill({ json: { ...body, confirmed: decidedId ? [decidedId] : [] } });
  });
  await page.goto("/bengaluru/help-check?lang=en");
  await expect(checks).toContainText("your answer decides at once");
  const decided = await firstName();
  await checks.getByTestId("apartment-check").filter({ hasText: decided }).first().getByRole("button", { name: "Yes, an apartment here" }).click();
  await expect(checks.getByRole("status")).toContainText(`${decided} is now in the apartment list`);

  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  await page.getByRole("button", { name: "5 km", exact: true }).click();
  await page.getByTestId("start-change").click();
  await sheet.getByTestId("apartment-search").fill(decided);
  await expect(sheet.getByRole("option").first()).toContainText(decided);
  await sheet.getByRole("option").first().click();
  await expect(panel).toContainText("Around " + decided);
});

test("the list measures from a confirmed apartment even when that news arrives just as the list is redrawn", async ({ page, request }) => {
  const id = "ovt-8d601b8e-7ba1-4397-a3e5-"; // Akshaya Gardens: found only by its name, so the site must hear that it is confirmed
  const answer = { ...await (await request.get("/api/area-places?area=kodigehalli", { headers: { "X-Location": "bengaluru" } })).json(), confirmed: [id] };
  await page.addInitScript(([apartment, data]) => {
    localStorage.setItem("mana-ooru-apartment:bengaluru", apartment as string);
    const w = window as unknown as { answerWhenRedrawn: () => void };
    let send = () => {};
    const redrawn = new Promise<void>((r) => { send = r; });
    const real = window.fetch;
    window.fetch = async (u, o) => {
      if (!String(u instanceof Request ? u.url : u).includes("/api/area-places")) return real(u, o);
      await redrawn;
      return Object.assign(new Response("{}", { headers: { "content-type": "application/json" } }), { json: () => Promise.resolve(data) });
    };
    w.answerWhenRedrawn = () => { // before the new list has started to listen for it
      const old = document.querySelector(".near-retail");
      new MutationObserver((_, o) => {
        const now = document.querySelector(".near-retail");
        if (now && now !== old) { o.disconnect(); send(); }
      }).observe(document, { childList: true, subtree: true });
    };
  }, [id, answer]);
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  await expect(page.locator(".near-retail")).toContainText("Around Sowmya Sankalp"); // not known yet
  await page.evaluate(() => (window as unknown as { answerWhenRedrawn: () => void }).answerWhenRedrawn());
  await page.getByRole("button", { name: "5 km", exact: true }).click();
  await expect(page.locator(".near-retail")).toContainText("Around Akshaya Gardens");
});

test("a resident adds a missing apartment standing at it, then asks neighbours on WhatsApp", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 13.0062, longitude: 77.7321, accuracy: 12 });
  // Answered here rather than saved, so other tests keep their apartment counts.
  let sent: Record<string, unknown> = {};
  await page.route("**/api/area-apartments", r => {
    sent = r.request().postDataJSON();
    return r.fulfill({ json: { result: "waiting", id: "added-lakeview-nest-abc123", name: "Lakeview Nest", yes: 1, needed: 3, existing: false } });
  });
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  const panel = page.locator(".near-retail");
  await page.getByTestId("start-change").click();
  const sheet = page.getByRole("dialog", { name: "Measure distances from…" });
  await sheet.getByTestId("apartment-search").fill("Lakeview Nest");
  await expect(sheet.getByRole("option")).toHaveCount(0);
  await sheet.getByTestId("apartment-missing").click();
  const add = page.getByTestId("add-apartment");
  await expect(add).toBeInViewport();
  await expect(add.getByTestId("add-apartment-name")).toHaveValue("Lakeview Nest");
  await add.getByTestId("add-apartment-send").click();
  const result = add.getByTestId("add-apartment-result");
  await expect(result).toContainText("Added Lakeview Nest.");
  await expect(result).toContainText("joins the list when 2 more neighbours confirm it");
  expect(sent).toMatchObject({ name: "Lakeview Nest", area: "kodigehalli", lat: 13.0062, lon: 77.7321 });
  const share = await add.getByTestId("add-apartment-share").getAttribute("href");
  expect(share).toMatch(/^https:\/\/wa\.me\/\?text=/);
  expect(decodeURIComponent(share ?? "")).toContain("Is Lakeview Nest an apartment near Kodigehalli?");
  expect(decodeURIComponent(share ?? "")).toContain("/help-check#apartments");

  // Once neighbours confirm it, the server sends it with the list and it can be picked like any other apartment.
  await page.route("**/api/area-places**", async r => {
    const body = await (await r.fetch()).json();
    return r.fulfill({ json: { ...body, added: [{ id: "added-lakeview-nest-abc123", name: "Lakeview Nest", category: "apartments",
      type: "apartment", list: "places", area: "", band: 250, lat: 13.0062, lon: 77.7321, pos: "residents", acc: 30 }] } });
  });
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  await page.getByTestId("start-change").click();
  await sheet.getByTestId("apartment-search").fill("Lakeview");
  await expect(sheet.getByRole("option").first()).toContainText("Lakeview Nest");
  await sheet.getByRole("option").first().click();
  await expect(panel).toContainText("Around Lakeview Nest");
});

test("each Kodigehalli list says how complete it is and links to help complete it", async ({ page }) => {
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  const strip = page.locator(".near-retail").getByTestId("coverage-strip");
  await expect(strip).toContainText(/\d+ listed · \d+ placed within 50 m/);
  await expect(strip).toContainText("This list isn't complete yet.");
  await expect(strip.getByTestId("coverage-help")).toHaveAttribute("href", "/bengaluru/help-check?category=kirana#add-shop");
  const bar = strip.getByRole("img");
  await expect(bar).toHaveAttribute("aria-label", /\d+ of \d+ placed within 50 m/);
  // Residents' confirmations this month show up too.
  await page.route("**/api/area-coverage**", async r => {
    const body = await (await r.fetch()).json();
    body.categories.kirana = { ...body.categories.kirana, waiting: 2, confirmed_30d: 3 };
    return r.fulfill({ json: body });
  });
  await page.reload();
  await expect(strip).toContainText("2 waiting for neighbours");
  await expect(strip).toContainText("+3 confirmed by residents this month");
});

test("a resident or owner adds a missing shop from the list; it waits as a shop card for neighbours", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 13.0051, longitude: 77.7312, accuracy: 10 });
  let sent: Record<string, unknown> = {};
  await page.route("**/api/area-shops", r => {
    sent = r.request().postDataJSON();
    return r.fulfill({ json: { result: "waiting", id: "added-sri-lakshmi-provisions-abc123", name: "Sri Lakshmi Provisions", yes: 1, needed: 3, existing: false } });
  });
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=kirana&view=list&lang=en");
  await page.locator(".near-retail").getByTestId("add-shop-link").click();
  const add = page.getByTestId("add-shop");
  await expect(add).toBeInViewport();
  await expect(add.getByRole("radio", { name: "Grocery" })).toHaveAttribute("aria-checked", "true");
  await add.getByRole("radio", { name: "Bakery" }).click();
  await add.getByRole("radio", { name: "Grocery" }).click();
  await add.getByTestId("add-shop-name").fill("Sri Lakshmi Provisions");
  await add.getByTestId("add-shop-send").click();
  await expect(add.getByTestId("add-shop-result")).toContainText("Added Sri Lakshmi Provisions.");
  expect(sent).toMatchObject({ name: "Sri Lakshmi Provisions", category: "kirana", area: "kodigehalli", lat: 13.0051 });
  const share = decodeURIComponent((await add.getByTestId("add-shop-share").getAttribute("href")) ?? "");
  expect(share).toContain("Do you know Sri Lakshmi Provisions near Kodigehalli?");

  // A waiting shop shows with its kind and a shop question.
  await page.route("**/api/area-checks?**", async r => {
    const body = await (await r.fetch()).json();
    return r.fulfill({ json: { ...body, waiting: body.waiting + 1, places: [{ id: "added-sri-lakshmi-provisions-abc123", name: "Sri Lakshmi Provisions",
      locality: "", band: 100, lat: 13.0051, lon: 77.7312, map_url: "https://www.openstreetmap.org/?mlat=13.0051&mlon=77.7312", yes: 1, no: 0,
      added: true, category: "kirana" }, ...body.places] } });
  });
  await page.goto("/bengaluru/help-check?lang=en");
  const checks = page.getByTestId("apartment-checks");
  await expect(checks).toContainText("Apartments and shops waiting for a check");
  // Apartments and shops are two tabs; the shop tab has kinds and puts the nearest first.
  await expect(checks.locator('[data-testid="checks-tab"][data-kind="apartments"]')).toHaveAttribute("aria-pressed", "true");
  await checks.locator('[data-testid="checks-tab"][data-kind="shops"]').click();
  await expect(checks).toContainText("Nearest to Sowmya Sankalp first.");
  await checks.locator('[data-testid="checks-cat"][data-cat="kirana"]').click();
  await expect(checks.getByTestId("apartment-check").locator(".aptc-added").filter({ hasText: "Groceries" }).first()).toBeVisible();
  const card = checks.getByTestId("apartment-check").first();
  await expect(card).toContainText("Sri Lakshmi Provisions");
  await expect(card).toContainText("Groceries");
  await expect(card.getByRole("button", { name: "Yes, it's here" })).toBeVisible();
  // Measured from the resident's own apartment once they choose one.
  await page.evaluate(() => {
    localStorage.setItem("mana-ooru-here:bengaluru", JSON.stringify({ lat: 13.0051, lon: 77.7312 }));
    localStorage.setItem("mana-ooru-apartment:bengaluru", "my-location");
  });
  await page.goto("/bengaluru/help-check?checks=shops&lang=en");
  await expect(checks.locator('[data-testid="checks-tab"][data-kind="shops"]')).toHaveAttribute("aria-pressed", "true");
  await expect(checks).toContainText("Nearest to My location first.");
  await expect(checks.getByTestId("apartment-check").first()).toContainText("Sri Lakshmi Provisions");
  await expect(checks.getByTestId("apartment-check").first()).toContainText("About 50 m from My location");

});

test("location first: inside Kodigehalli the lists measure from the phone; picking an apartment hides the question", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  // A phone that hasn't been asked yet: with a "yes" already given, the lists start from it without the card (my-location.spec.ts).
  await page.addInitScript(() => { navigator.permissions.query = () => Promise.resolve({ state: "prompt" } as PermissionStatus); });
  await context.setGeolocation({ latitude: 13.0062, longitude: 77.7321, accuracy: 20 }); // about 200 m from Sowmya Sankalp
  await page.goto("/bengaluru/neighbourhood?lang=en");
  const card = page.getByTestId("locate-first");
  await expect(card).toContainText("Find shops and services near you");
  await expect(card).toContainText("Used only to find places near you");
  await card.getByTestId("locate-use").click();
  await expect(page.getByTestId("locate-here")).toContainText("Distances start from your phone's location");
  await expect(page.locator(".near-retail").first()).toContainText("Around you");
  await page.reload(); // remembered on this phone
  await expect(page.getByTestId("locate-here")).toBeVisible();
  await page.getByTestId("locate-here").getByRole("button", { name: "Change" }).click();
  await expect(page.getByTestId("locate-first")).toBeVisible();
  await page.getByTestId("locate-apartment").click();
  await expect(page.getByTestId("locate-first")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Measure distances from…" })).toBeVisible(); // the green block's sheet opens
});

test("location first: outside the area it says how far, and the resident asks for their area", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.2958, longitude: 76.6394, accuracy: 30 }); // Mysuru, outside Bengaluru
  let asked = "";
  await page.route("**/api/area-requests", r => {
    if (r.request().method() === "POST") {
      asked = r.request().postDataJSON().name;
      return r.fulfill({ json: { name: asked, count: 3, areas: [{ name: "Whitefield", count: 3 }, { name: "HSR Layout", count: 2 }] } });
    }
    return r.fulfill({ json: { areas: [{ name: "Whitefield", count: 3 }, { name: "HSR Layout", count: 2 }], kept_days: 180 } });
  });
  await page.goto("/bengaluru/neighbourhood?lang=en");
  await page.getByTestId("locate-use").click();
  const card = page.getByTestId("locate-outside");
  await expect(card).toContainText(/You're about \d+ km from Bengaluru/);
  await card.getByRole("button", { name: "Whitefield" }).click(); // the most asked areas are quick picks
  await expect(card.getByTestId("locate-area")).toHaveValue("Whitefield");
  await card.getByTestId("locate-ask").click();
  expect(asked).toBe("Whitefield");
  await expect(card).toContainText("Whitefield is asked for");
  await expect(card.getByTestId("locate-top")).toContainText("Whitefield · 3");
  const share = decodeURIComponent((await card.getByTestId("locate-share").getAttribute("href")) ?? "");
  expect(share).toContain("I asked Mana Ooru to cover Whitefield");
  await card.getByTestId("locate-browse").click();
  await expect(page.getByTestId("locate-browsing")).toContainText("You're outside Bengaluru for now.");
});

test("all Kodigehalli categories have distinct bilingual banners at both sizes", async ({ request }) => {
  const photos = Object.values(CATEGORY_PHOTOS);
  expect(photos).toHaveLength(24);
  expect(new Set(photos.map(photo => photo.file)).size).toBe(photos.length);
  for (const { file, alt, altKn } of photos) {
    expect(alt).toMatch(/[a-z]/i);
    expect(altKn).toMatch(/[ಅ-ಹ]/);
    for (const width of [480, 960]) {
      const image = await request.get(`/assets/photos/categories/${file}-${width}.webp`);
      expect(image.ok(), image.url()).toBeTruthy();
      expect(image.headers()["content-type"]).toContain("image/webp");
      await image.dispose();
    }
  }
});

test("each Kodigehalli list opens with a labelled sample banner, closest picks and, where enough are placed, a mini-map", async ({ page }) => {
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=home-hardware&lang=en");
  const hero = page.getByTestId("category-hero");
  await expect(hero.getByRole("heading", { name: "Hardware and home shops nearby" })).toBeVisible();
  const photo = hero.getByTestId("hero-photo");
  await expect(photo.locator("img")).toHaveJSProperty("complete", true);
  expect(await photo.locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(photo).toContainText("AI-generated sample");
  await expect(hero.getByTestId("hero-photo-credit")).toHaveCount(0);
  await expect(hero.getByText(/\d+ places/)).toBeVisible();
  await expect(page.getByTestId("hero-pick")).toHaveCount(3);
  // A pick brings its card into view and lights it up.
  const name = (await page.getByTestId("hero-pick").nth(2).locator("b").textContent())!;
  await page.getByTestId("hero-pick").nth(2).click();
  await expect(page.locator(".near-retail article.is-flash strong")).toHaveText(name);
  // The mini-map draws only places with an exact position; a dot jumps to its card too.
  await page.getByTestId("hero-map-toggle").click();
  await expect(page.getByTestId("hero-map")).toBeVisible();
  const dot = page.locator(".cat-hero-dot").first();
  const label = (await dot.getAttribute("aria-label"))!.split(" · ")[0];
  await dot.focus(); await page.keyboard.press("Enter");
  await expect(page.locator(".near-retail article.is-flash strong")).toHaveText(label);
  // Places of worship have too few exact positions for a map, so no map button.
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=places-of-worship&lang=en");
  await expect(page.getByTestId("category-hero").getByRole("heading", { name: "Places of worship nearby" })).toBeVisible();
  await expect(photo).toContainText("AI-generated sample");
  await expect(photo.locator("img")).toHaveAttribute("src", "/assets/photos/categories/places-of-worship-sample-960.webp");
  await expect(page.getByTestId("hero-map-toggle")).toHaveCount(0);
});

test("the Kodigehalli page opens with where distances start, category pills and popular places", async ({ page }) => {
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&radius=1&lang=en");
  const head = page.getByTestId("pilot-radius");
  await expect(head.getByTestId("start-change")).toContainText("Sowmya Sankalp");
  await expect(page.getByText(/No verified pins/)).toHaveCount(0);
  const popular = page.getByTestId("popular-near");
  await expect(popular.getByTestId("popular-pick")).toHaveCount(4);
  await expect(head.locator("[data-pill=kirana]")).toContainText(/\d+ places?/);
  // Change: pick an apartment; the line says where distances now start.
  await head.getByTestId("start-change").click();
  const sheet = page.getByRole("dialog", { name: "Measure distances from…" });
  await sheet.getByRole("option").filter({ hasText: /^Chaitra Greenwoods/ }).first().click();
  await expect(head.getByTestId("start-change")).toContainText("Chaitra Greenwoods");
  await expect(head.getByTestId("start-change")).toContainText("Not on the map yet");
  // A popular pick opens that category's list.
  await popular.getByTestId("popular-pick").first().click();
  await expect(page).toHaveURL(/category=restaurants/);
  await expect(page.getByTestId("popular-near")).toHaveCount(0);
  await expect(page.getByTestId("category-hero")).toBeVisible();
  await expect(head.locator("[data-pill=restaurants]")).toHaveAttribute("aria-pressed", "true");
});

test("a thin list near home asks residents to add the shops they walk past", async ({ page }) => {
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=cafes-juice&lang=en");
  const ask = page.getByTestId("near-ask");
  await expect(ask).toContainText(/Cafés: only \d+ within 1 km of Sowmya Sankalp on our list\./);
  await expect(ask.getByTestId("near-ask-add")).toHaveAttribute("href", /help-check\?category=cafes-juice#add-shop/);
  const wa = decodeURIComponent((await ask.getByTestId("near-ask-share").getAttribute("href")) ?? "");
  expect(wa).toContain("Help list the shops near Sowmya Sankalp on Namma Ooru");
  expect(wa).toContain("/bengaluru/help-check?checks=shops");
  // Groceries have enough near home: no ask.
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=kirana&lang=en");
  await expect(page.locator(".near-retail article").first()).toBeVisible();
  await expect(page.getByTestId("near-ask")).toHaveCount(0);
  // In Kannada too.
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=cafes-juice&lang=kn");
  await expect(page.getByTestId("near-ask-add")).toHaveText("ಹತ್ತಿರದ ಅಂಗಡಿ ಸೇರಿಸಿ");
});

test("tailors, laundry and repairs have their own list, pill and add form", async ({ page }) => {
  await page.goto("/bengaluru/map?pilot=kodigehalli&lang=en");
  await page.locator('[data-pill="repairs-services"]').click();
  await expect(page.getByTestId("category-hero").getByRole("heading", { name: "Tailors, laundry and repairs nearby" })).toBeVisible();
  const banner = page.getByTestId("hero-photo");
  await expect(banner).toContainText("AI-generated sample");
  await expect(banner.getByTestId("hero-photo-credit")).toHaveCount(0);
  await expect.poll(() => banner.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "5 km", exact: true }).click();
  const list = page.locator(".near-retail");
  await expect(list.getByRole("button", { name: "Laundry & ironing" })).toBeVisible();
  await list.getByRole("button", { name: "Laundry & ironing" }).click();
  await expect(list.locator("article").first()).toContainText("Laundry & ironing");
  // Only one within 1 km so far: the list asks neighbours to add theirs.
  await expect(page.getByTestId("near-ask")).toContainText("within 1 km of Sowmya Sankalp");
  await page.getByTestId("near-ask-add").click();
  await expect(page.getByTestId("add-shop").getByRole("radio", { name: "Tailor, laundry or repair" })).toHaveAttribute("aria-checked", "true");
});

test("places beyond 3 km load only when a list can reach them, and other towns load no Kodigehalli list", async ({ page }) => {
  const got: string[] = [];
  page.on("request", r => { const m = /\/assets\/area-(near|far)-[\w-]+\.js$/.exec(r.url()); if (m) got.push(m[1]); });
  await page.goto("/pattikonda?lang=en");
  await expect(page.locator("main h1").first()).toBeVisible();
  expect(got).toEqual([]); // the home page of another town carries none of it
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=pharmacies&radius=3&lang=en");
  await expect(page.locator(".near-retail article").first()).toBeVisible();
  expect(got).toEqual(["near"]); // within 3 km: only the near half
  await page.getByTestId("pilot-radius").getByRole("button", { name: "5 km", exact: true }).click();
  await expect.poll(() => got).toContain("far");
  await expect(page.getByText(/\d+ places on our list/)).toBeVisible();
});

test("the Map button opens the exact spot, and a card can be reported closed or not there, then taken back", async ({ page }) => {
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=schools&lang=en");
  const card = page.locator(".near-retail-list article").first();
  await expect(card).toBeVisible();
  // A place with a known position opens at its coordinates, not a name search (those without one still search by name).
  await page.locator(".near-retail footer").getByRole("button", { name: /See all/ }).click();
  const exact = page.locator(".near-retail-list .shop-map[data-exact]").first();
  expect(await exact.getAttribute("href")).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=1[23]\.\d+%2C77\.\d+$/);
  // Edit info and Not here sit behind the card's ⋯ button.
  await expect(card.getByRole("link", { name: /^Correct / })).toHaveCount(0);
  await card.getByRole("button", { name: /^More options for / }).click();
  await expect(card.getByRole("link", { name: /^Correct / })).toBeVisible();
  await card.getByRole("button", { name: /Not here or closed/ }).click();
  const report = card.getByTestId("not-here");
  await report.getByRole("button", { name: "Closed for good" }).click();
  await expect(report).toContainText("hidden once 3 neighbours say the same (1/3 so far)");
  await report.getByRole("button", { name: "Undo" }).click();
  await expect(card.getByTestId("not-here")).toHaveCount(0);
});

test("cards show walking time under distance headings, and starred places collect in My places", async ({ page }) => {
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=restaurants&lang=en");
  const list = page.locator(".near-retail-list");
  await expect(list.locator("article").first()).toBeVisible();
  await page.locator(".near-retail footer").getByRole("button", { name: /See all/ }).click();
  // Walking time replaces "Within …" (the band stays as the tooltip); farther places say "by auto".
  await expect(list.locator("article:not(:has([data-testid=unplaced])) .shop-band").first()).toHaveText(/^(≈ )?\d+ min walk/); // places on the map
  await expect(list.locator("article:not(:has([data-testid=unplaced])) .shop-band").first()).toHaveAttribute("title", /^Within \d/);
  // Headings run nearest first, once each.
  const heads = await page.getByTestId("near-section").allTextContents();
  expect(heads[0]).toMatch(/^Next door/);
  expect(new Set(heads).size).toBe(heads.length);
  // Star the second card: it appears in My places; tapping it brings the card back into view; unstar removes it.
  await expect(page.getByTestId("my-places")).toHaveCount(0);
  const second = list.locator("article:not(:has([data-testid=unplaced]))").nth(1);
  const name = (await second.locator(".shop-info strong").textContent())!;
  await second.getByRole("button", { name: `Save to My places: ${name}` }).click();
  await expect(second.getByRole("button", { name: `Save to My places: ${name}` })).toHaveAttribute("aria-pressed", "true");
  const mine = page.getByTestId("my-places");
  await expect(mine).toContainText(name);
  await expect(mine).toContainText(/min walk/);
  await page.reload();
  await expect(page.getByTestId("my-places")).toContainText(name); // kept on this phone
  await page.getByTestId("my-places").getByRole("button", { name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).click();
  const card = page.locator(".near-retail-list article", { hasText: name }).first();
  await expect(card).toBeInViewport();
  await card.getByRole("button", { name: `Save to My places: ${name}` }).click();
  await expect(page.getByTestId("my-places")).toHaveCount(0);
});

test("Kannada cards say walking time and headings in Kannada", async ({ page }) => {
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=restaurants&lang=kn");
  const list = page.locator(".near-retail-list");
  await page.locator(".near-retail footer").getByRole("button").first().click();
  await expect(list.locator("article:not(:has([data-testid=unplaced])) .shop-band").first()).toHaveText(/ನಿಮಿಷ ನಡಿಗೆ/);
  await expect(page.getByTestId("near-section").first()).toContainText("ಪಕ್ಕದಲ್ಲೇ");
});

test("cards with posted hours say Open now or when they open, and places with a phone get a Call button", async ({ page }) => {
  // Monday 12:00 noon in India. Khaaja Chowk's OpenStreetMap hours: 07:00-23:00; its phone is in the same OSM entry.
  await page.clock.setFixedTime(new Date("2026-12-21T06:30:00Z"));
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=restaurants&lang=en");
  await page.locator(".near-retail footer").getByRole("button", { name: /See all/ }).click();
  const card = page.locator(".near-retail-list article", { hasText: "Khaaja Chowk" });
  await expect(card.getByTestId("open-now")).toHaveText("Open · till 11 pm");
  await expect(card.getByTestId("open-now")).toHaveClass(/is-open/);
  const call = card.getByRole("link", { name: /^Call Khaaja Chowk/ });
  await expect(call).toHaveAttribute("href", "tel:+917846094310");
  await expect(page.getByTestId("near-credits")).toContainText("Hours and phone numbers come from OpenStreetMap and Overture");
  // Entries we can't read for certain (here a typo in the OSM hours) show no badge.
  await expect(page.locator(".near-retail-list article", { hasText: "Dot Yum" }).getByTestId("open-now")).toHaveCount(0);
  // Apartments never get a Call button.
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=apartments&lang=en");
  await expect(page.locator(".near-retail-list article").first()).toBeVisible();
  await expect(page.locator(".near-retail-list").getByTestId("call")).toHaveCount(0);
});

test("food cards show veg / non-veg and the type of food, and the food chips filter the list", async ({ page }) => {
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=restaurants&lang=en");
  const list = page.locator(".near-retail-list");
  // Only what the sources or the place's own name say: "Kaveri Vaibhav Pure Veg", "Rahman Bhai Biryani House".
  const kaveri = list.locator("article", { hasText: "Kaveri Vaibhav Pure Veg" });
  await expect(kaveri.getByTestId("diet")).toHaveText("Pure veg");
  await expect(kaveri.getByTestId("diet")).toHaveClass(/is-veg/);
  await expect(list.locator("article", { hasText: "Steamy Delights Momo Corner" }).locator(".shop-info small")).toHaveText("Snacks · Momos");
  await expect(list.locator("article", { hasText: "Rahman Bhai Biryani House" }).getByTestId("diet")).toHaveCount(0);
  await expect(page.getByTestId("food-credits")).toContainText("the place's own name");
  const chips = page.getByTestId("food-chips");
  await chips.getByRole("button", { name: "Pure veg" }).click();
  await expect(chips.getByRole("button", { name: "Pure veg" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("food-note")).toBeVisible();
  await expect(list.locator("article").first()).toContainText("Kaveri Vaibhav Pure Veg");
  await expect(list.getByTestId("diet")).toHaveText(Array(await list.locator("article").count()).fill("Pure veg"));
  await chips.getByRole("button", { name: "Biryani" }).click();
  await expect(list.locator("article").first()).toContainText("Biryani");
  await expect(list.locator("article", { hasText: "Kaveri Vaibhav" })).toHaveCount(0);
  await chips.getByRole("button", { name: "All", exact: true }).click();
  await expect(list.locator("article", { hasText: "Kaveri Vaibhav" })).toHaveCount(1);
  // Typing a kind of food finds places that serve it.
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&q=momos&lang=en");
  await expect(page.locator(".near-retail-list article", { hasText: "Steamy Delights" })).toBeVisible();
});

test("Kannada food cards say veg and the type of food in Kannada", async ({ page }) => {
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=restaurants&lang=kn");
  const list = page.locator(".near-retail-list");
  await expect(list.locator("article", { hasText: "Kaveri Vaibhav Pure Veg" }).getByTestId("diet")).toHaveText("ಶುದ್ಧ ಸಸ್ಯಾಹಾರ");
  await expect(list.locator("article", { hasText: "Rahman Bhai Biryani House" }).locator(".shop-info small")).toContainText("ಬಿರಿಯಾನಿ");
  await expect(page.getByTestId("food-chips").getByRole("button", { name: "ಮಾಂಸಾಹಾರ" })).toBeVisible();
});

test("late at night the badge says when the place opens, in Kannada too", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T18:00:00Z")); // Monday 11:30 pm in India
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=restaurants&lang=kn");
  await page.locator(".near-retail footer").getByRole("button").first().click();
  const card = page.locator(".near-retail-list article", { hasText: "Khaaja Chowk" });
  await expect(card.getByTestId("open-now")).toHaveText("ಮುಚ್ಚಿದೆ · ನಾಳೆ ಬೆಳಿಗ್ಗೆ 7ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ");
  await expect(card.getByRole("link", { name: /^ಕರೆ ಮಾಡಿ: Khaaja Chowk/ })).toBeVisible();
});

test("Open now keeps local shops within the selected radius and excludes closed or unknown hours", async ({page}) => {
  await page.clock.setFixedTime(new Date("2026-12-21T06:30:00Z"));
  const url = "/bengaluru/map?pilot=kodigehalli&view=list&category=restaurants&lang=en&radius=3&open=1&q=";
  const panel = page.locator(".near-retail-list");
  await page.goto(url + "Khaaja+Chowk");
  await expect(panel.getByText("Khaaja Chowk", {exact:true})).toBeVisible();
  await expect(panel.locator(".shop-open.is-open")).toHaveCount(1);
  await page.getByRole("button", {name:"1 km", exact:true}).click();
  await expect(panel).toHaveCount(0);
  await page.getByRole("button", {name:"5 km", exact:true}).click();
  await expect(panel.getByText("Khaaja Chowk", {exact:true})).toBeVisible();
  await page.goto(url + "Dot+Yum");
  await expect(page.getByText(/Only places with known hours/)).toBeVisible();
  await expect(panel).toHaveCount(0);
  await page.getByRole("button", {name:"Open now", exact:true}).click();
  await expect(panel.getByText("Dot Yum", {exact:true})).toBeVisible();
  await page.clock.setFixedTime(new Date("2026-12-21T19:30:00Z"));
  await page.goto(url + "Khaaja+Chowk");
  await expect(page.getByText(/Only places with known hours/)).toBeVisible();
  await expect(panel).toHaveCount(0);
});

test("Bengaluru launch shows pilot limits, separates sources and only replays the map tour on demand", async ({ page }) => {
  await page.goto("/bengaluru/?lang=en");
  await expect(page.getByTestId("near-you")).toContainText("Find places near you");
  await expect(page.locator("main")).not.toContainText("(KR Puram) only");
  await expect(page.locator(".lake-guide")).not.toContainText("Find checked places");
  await page.route("**/api/places?**", r => r.fulfill({json: {total: 1, items: [{
    name_en: "Verified Court", slug: "verified-court", verified: true, is_fictional: false,
    category: {slug: "apartments", group: "shops", name_en: "Apartment"}, distance_km: 0.3,
  }]}}));
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=apartments&lang=en");
  await expect(page.locator(".pilot-counts")).toContainText("Verified places within 3 km · 1");
  await expect(page.locator(".pilot-counts")).toContainText("places on our list");
  await expect(page.locator(".map-list .pilot-verified")).toContainText("✓ Verified");
  const card = page.locator(".near-retail article").first();
  await expect(card.locator(".pilot-local")).toHaveText("Local list");
  const share = new URL((await card.getByTestId("listing-share").getAttribute("href"))!);
  expect(share.hostname).toBe("wa.me");
  const destination = new URL(share.searchParams.get("text")!.split("\n").at(-1)!);
  expect(destination.pathname).toBe("/bengaluru/map");
  expect(destination.searchParams.get("q")).toBe(await card.locator("strong").innerText());
  expect([...destination.searchParams.keys()]).toEqual(["pilot","view","radius","q","lang"]);
  await expect(page.locator("#tour-title")).toHaveCount(0);
  await page.getByLabel("More options", {exact:true}).click();
  await page.getByRole("button",{name:/Take a tour/}).click();
  await expect(page.locator("#tour-title")).toContainText("Around your apartment");
  await page.getByRole("button",{name:"No thanks"}).click();
  await expect(page.locator("#tour-title")).toHaveCount(0);
});

test("directory counts submitted searches without logging search text or filter changes", async ({ page }) => {
  const events: unknown[] = [];
  await page.route("**/api/guide-search", r => {
    events.push(r.request().postDataJSON());
    return r.fulfill({json:{ok:true}});
  });
  await page.route("**/api/places?**", r => r.fulfill({json:{items:[],total:0}}));
  await page.goto("/bengaluru/map?pilot=kodigehalli&view=list&category=schools&lang=en");
  const search = page.getByRole("searchbox",{name:"Place name"});
  await search.fill("Sristi Global School");
  await search.press("Enter");
  await expect.poll(()=>events).toEqual([{category:"schools",radius:3,found:true}]);
  const oneKm = page.getByRole("button",{name:"1 km",exact:true});
  await oneKm.click();
  await expect(oneKm).toHaveAttribute("aria-pressed","true"); // the new radius is in place before the next search
  await search.fill("examplemissingxyz");
  await search.press("Enter");
  await expect.poll(()=>events).toEqual([{category:"schools",radius:3,found:true},{category:"schools",radius:1,found:false}]);
});

test("the home page names the area the phone is in, and follows it", async ({ page, context }) => {
  await page.route("**/api/localities", r => r.fulfill({ json: { localities: [
    { name: "Doddanekundi", lat: 12.9758, lon: 77.6954, name_local: "ದೊಡ್ಡನೆಕ್ಕುಂದಿ" }, { name: "Indiranagar", lat: 12.9784, lon: 77.6408, name_local: null }] } }));
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.9785, longitude: 77.6965, accuracy: 20 }); // Ferns City
  await page.goto("/bengaluru/?lang=en");
  const near = page.getByTestId("near-you");
  await expect(near).toContainText("Near Doddanekundi"); // location is already allowed: no tap needed
  await context.setGeolocation({ latitude: 12.979, longitude: 77.641, accuracy: 20 });
  await page.reload();
  await expect(near).toContainText("Near Indiranagar");
  await near.click();
  await expect(page.locator(".resident-kicker")).toContainText("INDIRANAGAR");
  await expect(page.locator(".resident-kicker")).not.toContainText("KODIGEHALLI");
  await expect(page.getByTestId("locate-here")).toBeVisible(); // not asked again
});

test("the home page offers the list of areas when the phone won't say where it is", async ({ page, context }) => {
  await context.clearPermissions();
  await page.goto("/bengaluru/?lang=en");
  const near = page.getByTestId("near-you");
  await near.getByRole("button").click();
  await expect(near).toContainText("Couldn't get your location");
  await expect(near.getByRole("link", { name: "Choose your area" })).toHaveAttribute("href", /\/near$/);
});
