import {test,expect} from "@playwright/test";

test("members can join, update and leave a pool without ordering",async({page})=>{
  let mine=0;
  const writes:number[]=[];
  await page.route("**/api/society/space?market=true",r=>r.fulfill({json:{society:{name:"Demo Apartments"},me:"Demo member",posts:[]}}));
  await page.route("**/api/society/space/pool**",r=>{
    const req=r.request();
    if(req.method()==="POST"){
      expect(req.url()).toMatch(/pool\/interest$/);
      mine=req.postDataJSON().kg;
      writes.push(mine);
      return r.fulfill({json:{ok:true}});
    }
    return r.fulfill({json:{week:"2026-12-14",through:"2026-12-20",mine:{tomato:mine},totals:{tomato:{kg:18+mine,members:mine?7:6}},quotes:{tomato:{minimum_kg:25,paise_per_kg:3200}}}});
  });
  await page.goto("/bengaluru/society/space?market=1&lang=en#demo");
  const panel=page.getByRole("region",{name:"Collective buying"});
  await panel.getByText(/Buy together/).click();
  await expect(panel).toContainText("7 kg more needed");
  await panel.getByRole("spinbutton").fill("26");
  await expect(panel.getByText("Join pool")).toBeDisabled();
  await panel.getByRole("spinbutton").fill("4");
  await panel.getByText("Join pool").click();
  await expect(panel).toContainText("₹128");
  await expect(panel).toContainText("3 kg more needed");
  await panel.getByRole("spinbutton").fill("7");
  await panel.getByText("Update interest").click();
  await expect(panel).toContainText("Minimum reached");
  await panel.getByText("Withdraw",{exact:false}).click();
  await expect(panel).toContainText("7 kg more needed");
  expect(writes).toEqual([4,7,0]);
});

test("association quote uses exact paise and no participant data",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("mana-ooru-society-key","demo-admin"));
  await page.route("**/api/society/space?market=true",r=>r.fulfill({json:{society:{name:"Demo Apartments"},me:null,posts:[]}}));
  await page.route("**/api/society/space/pool",r=>r.fulfill({json:{week:"2026-12-14",through:"2026-12-20",mine:{},totals:{tomato:{kg:18,members:6}},quotes:{}}}));
  await page.route("**/api/society/space/pool/quote",r=>r.fulfill({json:{ok:true}}));
  await page.goto("/bengaluru/society/space?market=1&lang=en");
  const panel=page.getByRole("region",{name:"Collective buying"});
  await panel.getByText(/Buy together/).click();
  await expect(panel).toContainText("18 kg of Tomatoes");
  await expect(panel.getByText("Join pool")).toHaveCount(0);
  await panel.getByLabel("Minimum kg").fill("25");
  await panel.getByLabel("₹ / kg").fill("31.50");
  const sent=page.waitForRequest("**/api/society/space/pool/quote");
  await panel.getByText("Publish quote").click();
  expect((await sent).postDataJSON()).toEqual({product:"tomato",week:"2026-12-14",terms:{minimum_kg:25,paise_per_kg:3150}});
});
