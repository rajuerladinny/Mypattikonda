import {test,expect} from "@playwright/test";

test("voice fills a draft and grocery questions respect the selected radius",async({page})=>{
  await page.addInitScript(()=>{
    class Voice {
      onresult!:(e:unknown)=>void;
      onend!:()=>void;
      start(){this.onresult({results:[[{transcript:"Cheapest onions within 1 km?"}]]});this.onend();}
      abort(){}
    }
    Object.defineProperty(window,"SpeechRecognition",{value:Voice});
  });
  await page.route("**/api/retail-prices",route=>route.fulfill({json:{day:"2000-01-01",quotes:[]}}));
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en");
  const g=page.locator(".hg");
  await g.getByRole("button",{name:"Ask local",exact:true}).click();
  const input=g.getByLabel("Question");
  await input.fill("cheapest onions under ₹20");
  await input.press("Enter");
  await expect(g.locator(".retail")).toHaveCount(0);
  await g.getByText("Voice search").click();
  await g.getByText("Start speaking").click();
  await expect(input).toHaveValue(/cheapest onions/i);
  await expect(g.locator(".retail")).toHaveCount(0);
  await input.press("Enter");
  await expect(g.getByText("Onion",{exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(g.getByText("1 km",{exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(g.locator(".retail")).toContainText("No prices here today");
});
