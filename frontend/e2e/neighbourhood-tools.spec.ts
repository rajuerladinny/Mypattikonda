import {test,expect} from "@playwright/test";

test("local spelling, landmarks and radius retain the right branches",async({page})=>{
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en");
  const g=page.locator(".hg");
  const click=(name:string)=>g.getByRole("button",{name,exact:true}).click();
  await click("Ask local");
  const input=g.getByLabel("Question");
  await input.fill("Kangaro skool");
  await input.press("Enter");
  await expect(g.locator("article").filter({hasText:"Kangaroo Kids"})).toHaveCount(2);
  await click("1 km");
  await expect(g.locator("article")).toHaveCount(1);
  await expect(g.getByText(/Belathur Road/).first()).toBeVisible();
  await input.fill("schools beside Rose Woods");
  await input.press("Enter");
  await expect(g.getByText("Hello Kids Preschool")).toBeVisible();
  await expect(g.getByText("Nrutya Dance School")).toBeVisible();
  await expect(g.getByText("Ramdev Pharmacy")).toHaveCount(0);
});

test("comparison preserves private notes per campus and handles a narrow radius",async({page})=>{
  await page.goto("/bengaluru/neighbourhood?tab=home&show=compare&lang=en");
  const g=page.locator(".edu-pair");
  await g.getByLabel("Choose institution 2").selectOption("ChIJjRqiiM0RrjsRORGlejLfBNg");
  await expect(g.getByText("CBSE · 830127")).toBeVisible();
  await g.locator("summary").click();
  await g.getByLabel("Annual fees").last().fill("Ask about Grade 5");
  await page.reload();
  await g.getByLabel("Choose institution 2").selectOption("ChIJjRqiiM0RrjsRORGlejLfBNg");
  await expect(g.getByText("Ask about Grade 5")).toBeVisible();
  await g.getByRole("button",{name:"Colleges",exact:true}).click();
  await expect(g.getByText("Ask about Grade 5")).toHaveCount(0);
  await page.locator(".hg-range").getByText("1 km").click();
  await expect(g.getByText(/Fewer than two/)).toBeVisible();
  await page.locator(".hg-range").getByText("5 km").click();
  await expect(g.locator("select")).toHaveCount(2);
});

test("branch review preserves both entries and identifies both in a correction",async({page})=>{
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en");
  const g=page.locator(".hg");
  await g.getByText("Gaps",{exact:true}).click();
  await g.getByText(/Check businesses/).click();
  await g.getByLabel("Find a business").fill("Ramdev Pharmacy");
  await expect(g.getByText("Ramdev Pharmacy",{exact:true})).toBeVisible();
  const pair=g.locator(".hg-box").filter({hasText:"Nandini Milk Parlour"}).first();
  await expect(pair.locator(".hg-branch")).toHaveCount(2);
  await pair.getByText(/Report as duplicate/).click();
  await expect(page.locator("#msg")).toHaveValue(/ChIJFzvoIwARrjsRTxIdGhQ5s9o/);
  await expect(page.locator("#msg")).toHaveValue(/ChIJcczdVRkRrjsRW21azWXPbYk/);
});
