import {test,expect} from "@playwright/test";

test("community alerts respect locality, expiry and manual refresh",async({page})=>{
  const time=(h:number)=>new Date(Date.now()+3600000*h).toISOString();
  const notice={id:1,title_en:"Sample water supply update",kind:"water",starts_at:time(-1),ends_at:time(2),body_en:"Maintenance in the east block.",town:{slug:"kodigehalli-kr-puram",name_en:"Kodigehalli"}};
  const current=[notice,{...notice,id:2,title_en:"Expired update",ends_at:time(-0.5)},
    {...notice,id:3,title_en:"Other area",town:{slug:"other",name_en:"Other"}}];
  await page.route("**/api/notices",r=>r.fulfill({json:{current,upcoming:[{...notice,id:4,starts_at:time(1),title_en:"Sample road closure"}]}}));
  await page.goto("/bengaluru/neighbourhood?tab=home&show=people&lang=en");
  const g=page.locator(".hg");
  await g.getByText(notice.title_en).click();
  await expect(g.getByText(notice.body_en)).toBeVisible();
  await expect(g).not.toContainText(/Expired update|Other area/);
  await g.getByText("Upcoming · 1").click();
  await expect(g.getByText("Sample road closure")).toBeVisible();
  current.length=0;
  await g.getByText(/Refresh ↻/).click();
  await expect(g.getByText("Now · 0")).toBeVisible();
});
