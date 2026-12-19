import {test,expect} from "@playwright/test";

test("radius requires a known workplace and saved matches survive reload",async({page})=>{
  const sample={job_type:"part-time",employer:"Sample Services",description:"Example vacancy for a morning shift.",expires_on:"2099-01-01",contact_phone:"0000000000",location:"Sowmya Sankalp Apartment"};
  const jobs=[{...sample,title:"Reception assistant",id:1},{...sample,id:2,title:"Shop assistant",location:"Bengaluru"},{...sample,id:3,title:"Store helper",location:"Ideal Super Market"}];
  await page.route("**/api/jobs",route=>route.fulfill({json:jobs}));
  await page.goto("/bengaluru/jobs?lang=en");
  const click=(name:string)=>page.getByRole("button",{name,exact:true}).click();
  const cards=page.locator(".job-list li");
  await expect(cards).toHaveCount(3);
  await click("5 km");
  await expect(cards).toHaveCount(2);
  await click("3 km");
  await expect(cards).toHaveCount(1);
  await click("1 km");
  await page.getByLabel("Job type",{exact:true}).selectOption("part-time");
  await click("Save search");
  jobs.push({...sample,title:"Morning cook",id:4});
  await page.reload();
  await expect(cards).toHaveCount(2);
  await expect(page.getByText("New match",{exact:true})).toHaveCount(1);
  await click("Mark seen");
  await expect(page.getByText("New match",{exact:true})).toHaveCount(0);
  await click("Remove saved search");
  await page.reload();
  await expect(cards).toHaveCount(4);
});
