import {test,expect} from "@playwright/test";

const guide="/bengaluru/neighbourhood?tab=home&lang=en&show=";
test("emergency number links and posted hours",async({page})=>{
  await page.goto(guide+"urgent");
  const panel=page.locator(".nt");
  await expect(panel.locator('a[href="tel:112"]')).toBeVisible();
  await expect(panel.locator('a[href="tel:108"]')).toBeVisible();
  await panel.getByText("Pharmacies",{exact:true}).click();
  await panel.getByText("Open now",{exact:true}).click();
  await expect(panel.getByText(/Based on posted hours/)).toBeVisible();
  await expect(panel.locator("article").filter({hasNotText:/Open ·|Open 24 hours/})).toHaveCount(0);
});

test("public community filters and private member links stay separate",async({page})=>{
  await page.route("**/api/board?area=kodigehalli-kr-puram",r=>r.fulfill({json:[
    {id:1,title:"Lost notebook",kind:"lost",description:"Near the park",expires_on:"2099-05-01"},
    {id:2,title:"Reading club",kind:"notice",description:"Saturday",expires_on:"2099-05-01"},
    {id:3,title:"Resolved post",kind:"notice",resolved_at:"2026-01-01",expires_on:"2099-05-01"}
  ]}));
  await page.goto(guide+"people");
  const panel=page.locator(".nt");
  await expect(panel.getByText("Reading club")).toBeVisible();
  await expect(panel.getByText("Resolved post")).toHaveCount(0);
  await panel.getByText("Lost & found").click();
  await expect(panel.getByText("Reading club")).toHaveCount(0);
  await expect(panel.getByText("Lost notebook")).toBeVisible();
  await expect(panel.getByText("Members space")).toHaveAttribute("href",/society\/space$/);
});

test("nearby offers exclude expired or unmapped shops and saved coupons persist",async({page})=>{
  const offer=(id:number,latitude:number|null,ends_on="2099-04-01")=>({
    id,title:"Sample "+id,starts_on:"2020-01-01",ends_on,details:"Coupon: TEST20",
    place:{name_en:"Example",slug:"example",latitude,longitude:77.730565,group:"shops"}
  });
  await page.route("**/api/offers",r=>r.fulfill({json:[offer(1,13.005),offer(2,13.022),offer(3,null),offer(4,13.005,"2020-01-02")]}));
  await page.goto(guide+"deals");
  const panel=page.locator(".nt");
  await expect(panel.locator("article")).toHaveCount(2);
  await page.locator(".hg-range").getByText("1 km").click();
  await expect(panel.locator("article")).toHaveCount(1);
  await panel.getByText(/Save offer/).click();
  await page.reload();
  await panel.getByRole("button",{name:"Saved",exact:true}).click();
  await expect(panel.getByText("Sample 1")).toBeVisible();
  await panel.getByText("All Bengaluru").click();
  await expect(panel.getByText("Sample 3")).toBeVisible();
  await expect(panel.getByText("Sample 4")).toHaveCount(0);
});

test("daily checklist persists and requests open as unsent drafts",async({page})=>{
  await page.goto(guide+"daily");
  const panel=page.locator(".nt");
  await panel.getByText("Mark done").click();
  await page.reload();
  await expect(panel.getByText(/Done · Undo/)).toBeVisible();
  await panel.getByRole("button",{name:"Water cans"}).click();
  await panel.getByText(/Draft a public request/).click();
  await expect(page.locator("#b-title")).toHaveValue(/Drinking water can delivery/);
  await expect(page.locator("#b-area")).toHaveValue("Kodigehalli");
});

test("an address word cannot turn other bakeries into Kaveri Bakery",async({page})=>{
  await page.route("**/api/places?**",r=>r.fulfill({json:{items:[],total:0}}));
  await page.goto("/bengaluru/map?pilot=kodigehalli&category=bakeries&view=list&lang=en&q=Kaveri+Bakery");
  await expect(page.locator(".near-retail article")).toHaveCount(1);
  await expect(page.locator(".near-retail").getByText("Kavery Bakery")).toBeVisible();
});
