import { expect, test } from "@playwright/test";

/* Road distances: the answer first, the other way round, and links from trips and places. */
test("a distance page answers at the top and leads to the route, buses and other distances", async ({ page }) => {
  await page.goto("/distance/mantralayam-to-jogulamba?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mantralayam to Alampur Jogulamba distance");
  await expect(page.locator(".dist-km")).toHaveText("About 87 km by road");
  await expect(page.locator(".dist-facts")).toContainText("about 174 km");
  await expect(page.locator(".dist-facts")).toContainText("about 110 km");
  await expect(page.getByRole("link", { name: "Open the route" })).toHaveAttribute("href", /origin=15\.94268%2C77\.42213.*travelmode=driving/);
  await page.getByRole("link", { name: /Pattikonda – Mantralayam/ }).click();
  await expect(page.locator(".dist-km strong")).toHaveText("70");
  await expect(page).toHaveTitle(/Pattikonda to Mantralayam distance: about 70 km by road/);
});

test("the other way round opens the same page; an unknown one is not found", async ({ page }) => {
  await page.goto("/distance/srisailam-to-pattikonda?lang=en");
  await expect(page).toHaveURL(/\/distance\/pattikonda-to-srisailam/);
  await expect(page.locator(".dist")).toContainText("through Dornala");
  expect((await page.goto("/distance/nowhere-to-gooty"))?.status()).toBe(404);
});

test("places to visit and trips list road distances", async ({ page }) => {
  await page.goto("/visit/trips/kasapuram-day-trip?lang=en");
  await page.getByRole("link", { name: /Gooty – Kasapuram/ }).click();
  await expect(page.locator(".dist-km strong")).toHaveText("34");
  await page.goto("/visit?lang=en");
  await page.getByRole("link", { name: "All distances" }).click();
  await expect(page).toHaveURL(/\/distance/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Road distances from Pattikonda");
  await expect(page.locator(".road-cards li").first()).toContainText("Kasapuram");
});

test("fits small phones in Telugu and Kannada", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, word] of [["/distance/mantralayam-to-jogulamba?lang=te", "సుమారు"], ["/bengaluru/distance/ghati-subramanya-to-bhoga-nandeeshwara?lang=kn", "ಘಾಟಿ ಸುಬ್ರಹ್ಮಣ್ಯ"], ["/distance?lang=te", "రోడ్డు దూరాలు"]]) {
    await page.goto(path);
    await expect(page.locator("main")).toContainText(word);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test("a railway station page: by road and on foot, reached from the buses page", async ({ page }) => {
  await page.goto("/adoni/buses?lang=en");
  await page.getByTestId("station-to-bus-stand").getByRole("link", { name: /Adoni railway station/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Adoni railway station to bus stand");
  await expect(page.locator(".dist-ways")).toContainText("2.1 km");
  await expect(page.locator(".dist-ways")).toContainText("1.8 km about 25 minutes");
  await expect(page).toHaveTitle(/Adoni railway station to bus stand distance: 2\.1 km/);
  await expect(page.getByRole("link", { name: "Open the route in maps" })).toHaveAttribute("href", /origin=15\.61761%2C77\.27469.*travelmode=driving/);
  await expect(page.getByRole("link", { name: "Trains at Adoni" })).toHaveCount(0); // no train times there yet
  await page.goto("/adoni/distance/adoni-bus-stand-to-railway-station?lang=te"); // the other way round
  await expect(page).toHaveURL(/adoni-railway-station-to-bus-stand/);
});

test("where the planners differ on the road, the page gives the walk and a range; small phones fit", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const lang of ["en", "te"]) {
    await page.goto(`/vijayawada/distance/vijayawada-railway-station-to-bus-stand?lang=${lang}`);
    await expect(page.locator(".dist-ways div").first()).toContainText("1.3");
    await expect(page.locator(".dist-ways div").last()).toContainText("2–3");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  await page.goto("/gooty/distance/gooty-junction-railway-station-to-bus-stand?lang=en");
  await expect(page.locator(".dist")).toContainText("two railway stations");
  await page.getByRole("link", { name: /Gooty Fort railway station/ }).click();
  await expect(page.locator(".dist-ways")).toContainText("4.3 km");
});

test("a town's list: nearest first, and a box that finds any measured pair", async ({ page }) => {
  await page.goto("/distance?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Road distances from Pattikonda");
  const km = (await page.locator(".road-cards strong").allInnerTexts()).map((x) => parseInt(x, 10));
  expect(km.length).toBeGreaterThan(8);
  expect(km).toEqual([...km].sort((a, b) => a - b));
  await page.getByLabel("How far is it to…").fill("anantapur to kurnool distance"); // the other way round, and not from here
  await page.getByRole("status").getByRole("link", { name: /Kurnool – Anantapur/ }).click();
  await expect(page).toHaveTitle(/Kurnool to Anantapur distance: about \d+ km by road/);
  await page.goto("/distance?lang=en");
  await page.getByLabel("How far is it to…").fill("zzz");
  await expect(page.getByRole("status").filter({ hasText: "haven't measured" })).toBeVisible();
});

test("the list fits small phones in Telugu and Kannada", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, word] of [["/vijayawada/distance?lang=te", "గుంటూరు"], ["/bengaluru/distance?lang=kn", "ಮೈಸೂರು"], ["/visakhapatnam/distance?lang=te", "అరకు"]]) {
    await page.goto(path);
    await expect(page.locator(".road-cards")).toContainText(word);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test("a city with several main stations names the nearest one", async ({ page }) => {
  await page.goto("/hyderabad/near/kukatpally?lang=en");
  await expect(page.getByTestId("area-answers")).toContainText("Lingampally railway station");
  await page.goto("/hyderabad/distance/hyderabad-to-warangal?lang=en");
  await expect(page.locator(".dist-card")).toContainText("150");
});
