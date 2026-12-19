import {test,expect} from "@playwright/test";
test("weekly needs are opt-in and replaceable across all radii",async({page})=>{
  const writes:Record<string,unknown>[]=[];
  await page.route("**/api/neighbour-needs*",r=>{
    const req=r.request();
    if(req.method()==="POST"){
      writes.push(req.postDataJSON());
      return r.fulfill({json:{ok:true}});
    }
    const radius=new URL(req.url()).searchParams.get("radius");
    return r.fulfill({json:{week:"2026-12-14",through:"2026-12-20",needs:radius==="3"?[
      {category:"pharmacies",count:14},{category:"kirana",count:9},{category:"bakeries",count:5}
    ]:[]}});
  });
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en");
  const g=page.locator(".hg");
  await g.getByRole("button",{name:/Neighbourhood demand radar/}).click();
  const radar=g.locator(".radar");
  await expect(radar).toContainText("14");
  expect(writes).toHaveLength(0);
  await radar.getByRole("combobox").selectOption("kirana");
  await radar.getByText(/Add my request/).click();
  await expect(radar.getByRole("status")).toContainText("3 km");
  await g.getByRole("button",{name:"1 km",exact:true}).click();
  await expect(radar).toContainText("No category has reached");
  await radar.getByRole("combobox").selectOption("pharmacies");
  await radar.getByText(/Replace request/).click();
  await expect(radar.getByRole("status")).toContainText("1 km");
  await radar.getByText("Withdraw request").click();
  await expect(radar.getByRole("status")).toHaveCount(0);
  expect(writes.map(x=>x.category)).toEqual(["kirana","pharmacies",null]);
  expect(new Set(writes.map(x=>x.token)).size).toBe(1);
  expect(Object.keys(writes[0]).sort()).toEqual(["category","radius","token","week"]);
});
