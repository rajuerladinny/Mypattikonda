import { expect, test, type APIRequestContext } from "@playwright/test";
import { EDITOR, freshStart, watchErrors } from "./helpers";

/* A pilot shop from the editor's switch to a kept item, against the real server. */
const TOWN = { "X-Location": "pattikonda" };

async function openShop(request: APIRequestContext, index: number) {
  const login = await request.post("/api/admin/login", { data: EDITOR });
  const auth = { ...TOWN, Authorization: `Bearer ${(await login.json()).token}` };
  const list = await (await request.get("/api/places?group=shops", { headers: TOWN })).json();
  const shop = (list.items ?? list)[index] as { slug: string; name_en: string };
  const link = await (await request.post(`/api/admin/places/${shop.slug}/owner-link`, { headers: auth })).json();
  expect((await request.post(`/api/admin/places/${shop.slug}/stock-pilot/true`, { headers: auth })).ok()).toBe(true);
  const key = (link.url as string).split("#")[1], owner = { ...TOWN, "X-Owner-Key": key };
  // Leave nothing behind from an earlier run.
  const now = await (await request.get("/api/owner/stock", { headers: owner })).json();
  for (const i of now.items) await request.delete(`/api/owner/stock/items/${i.id}`, { headers: owner });
  return { ...shop, key, owner, off: () => request.post(`/api/admin/places/${shop.slug}/stock-pilot/false`, { headers: auth }) };
}

test("an item is only kept once the shop accepts", async ({ page, request }, info) => {
  const shop = await openShop(request, info.project.name === "phone" ? 0 : 1);
  await freshStart(page);
  const watch = watchErrors(page);
  // The owner lists an item.
  await page.goto(`/owner?lang=en#${shop.key}`);
  const mine = page.getByTestId("owner-stock");
  await mine.getByRole("button", { name: /Add an item/ }).click();
  await mine.getByLabel("Item").fill("Sample toor dal");
  await mine.getByLabel("Pack size").fill("500");
  await mine.getByLabel("Price (₹)").fill("90");
  await mine.getByRole("button", { name: "Save" }).click();
  await expect(mine.locator("li")).toContainText("₹180 / kg");

  // Simulate one new local day, keeping confirmation on the normal owner endpoint.
  await page.route("**/api/owner/stock",async route=>{
    const response=await route.fetch();
    const data=await response.json();
    data.items[0].review_today=true;
    await route.fulfill({response,json:data});
  });
  await page.reload();
  const daily=mine.getByTestId("daily-stock");
  await expect(daily).toContainText("Sample toor dal");
  await daily.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await daily.screenshot({path:"search-previews/Daily-stock.png",scale:"css",animations:"disabled"});
  await daily.getByRole("button",{name:/Still correct/}).click();
  await expect(daily).toHaveCount(0);
  await page.unroute("**/api/owner/stock");

  // A resident asks for two.
  await page.goto(`/shops/${shop.slug}?lang=en`);
  const stock = page.getByTestId("shop-stock");
  await expect(stock).toContainText("In stock");
  await stock.getByRole("button", { name: "Ask to keep one" }).click();
  await stock.getByLabel("How many").selectOption("2");
  await stock.getByLabel("Your name").fill("Sample Resident");
  await stock.getByLabel("Mobile number").fill("98" + String(Date.now()).slice(-8));
  await stock.getByRole("button", { name: "Send request" }).click();
  const asked = page.getByTestId("my-reservation");
  await expect(asked).toContainText("2 × Sample toor dal, 500 g · ₹180");
  await expect(asked).toContainText("Not confirmed yet");

  // Only the shop's answer confirms it.
  await page.goto("/owner?lang=en");
  const row = page.getByTestId("owner-reservation").first();
  await expect(row).toContainText("Sample Resident");
  await row.getByRole("button", { name: "Accept" }).click();
  await expect(row).toContainText("Confirmed by the shop");
  await page.goto(`/shops/${shop.slug}?lang=en`);
  await expect(asked).toContainText("Confirmed by the shop. Kept until");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await asked.getByRole("button", { name: "Cancel" }).click();
  await expect(asked).toContainText("Cancelled");
  await shop.off();
  await page.reload();
  await expect(asked).toContainText("Cancelled");  // the resident's own request stays; the items go
  await expect(stock.locator("li")).toHaveCount(0);
  watch.check();
});

const now = new Date().toISOString();
const shop = (slug: string, whatsapp: string | null) => ({ slug, name_en: "Sample shop " + slug, name_te: null, whatsapp, phone: null });
const item = (id: number, name: string, qty: number, unit: string, paise: number, per: string, per_paise: number, s = "a", state = "in") => ({ id, name, qty, unit, paise,
  was_paise: null, offer_until: null, per, per_paise, state, confirmed_at: now, shop: shop(s, s === "a" ? "9000000000" : null) });

test("the shopping list compares per kg, flags sizes and units, and asks on WhatsApp", async ({ page }) => {
  await page.route("**/api/shop-items*", (r) => r.fulfill({ json: { items: [
    item(1, "Toor dal", 500, "g", 9000, "kg", 18000), item(2, "Toor dal", 1, "kg", 17000, "kg", 17000, "b"), item(3, "Toor dal old", 1, "kg", 15000, "kg", 15000, "b", "ask"),
    item(4, "Coconut", 1, "pc", 4000, "pc", 4000), item(5, "Coconut dry", 250, "g", 8000, "kg", 32000)] } }));
  await freshStart(page);
  await page.goto("/shopping-list?lang=en");
  const add = async (t: string) => { await page.getByLabel("Add to the list").fill(t); await page.getByRole("button", { name: "Add", exact: true }).click(); };
  await add("toor dal"); await add("coconut"); await add("soap");
  const dal = page.locator('[data-want="toor dal"]'), coconut = page.locator('[data-want="coconut"]');
  await expect(dal.getByTestId("size-flag")).toBeVisible();
  await expect(dal.locator("label", { hasText: "Lowest per kg" })).toContainText("₹170");  // never the stale one
  await expect(dal.locator("em")).toHaveCount(1);
  await expect(coconut.getByTestId("unit-flag")).toBeVisible();
  await expect(coconut.locator("em")).toHaveCount(0);
  await expect(page.locator('[data-want="soap"]')).toContainText("No shop here lists this");
  await dal.getByRole("radio").first().check();
  await dal.getByLabel("Packs").selectOption("3");
  const a = page.locator('[data-shop="a"]');
  await expect(a).toContainText("₹270");
  expect(decodeURIComponent((await a.getByRole("link", { name: /WhatsApp/ }).getAttribute("href"))!)).toContain("3 × Toor dal (500 g)");
  await dal.getByRole("radio").nth(2).check();
  await expect(page.locator('[data-shop="b"]')).toContainText("Ask before you go");
  await page.reload();
  await expect(dal.getByRole("radio").nth(2)).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
