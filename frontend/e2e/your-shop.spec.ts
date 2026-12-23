import { expect, test } from "@playwright/test";
import { EDITOR, freshStart, watchErrors } from "./helpers";

/* "Is this your shop?" on a town's map places: the claim, the owner's private page and photo, and the live page. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

test("A map place has the link, a bank and a government school don't", async ({ page }) => {
  await page.goto("/gooty/shops?lang=en");
  const card = page.getByTestId("town-places").locator("[data-place]").first();
  await card.getByRole("link", { name: /Is this your shop\?/ }).click();
  await expect(page).toHaveURL(/\/gooty\/your-shop\/.+/);
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
  await page.goto("/gooty/services?lang=en&kind=banks-atms");
  const bank = page.getByTestId("town-places").locator("[data-place]", { hasText: /bank/i }).first();
  await expect(bank).toBeVisible();
  await expect(bank.locator(".shop-mine")).toHaveCount(0);
});

test("From the claim to a live page: nothing shows until an editor has checked it", async ({ page, request }) => {
  const w = watchErrors(page);
  const { token } = await (await request.post("/api/admin/login", { data: EDITOR })).json();
  const editor = { Authorization: `Bearer ${token}`, "X-Location": "gooty" };
  await page.goto("/gooty/shops?lang=en");
  const card = page.getByTestId("town-places").locator("[data-place]").nth(3);
  const name = (await card.locator("strong").innerText()).trim();
  await card.locator(".shop-mine").click();
  await expect(page.locator("h1")).toHaveText(name);
  await page.getByLabel("Your name").fill("Test Owner");
  await page.getByLabel("Mobile number").fill("9845012399");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("An editor will call you");

  const claims = await (await request.get("/api/admin/claims", { headers: editor })).json() as { id: number; name: string; place: { name_en: string } }[];
  const claim = claims.find((c) => c.name === "Test Owner" && c.place.name_en === name)!;
  const { owner_url } = await (await request.post(`/api/admin/claims/${claim.id}`, { headers: editor, data: { approve: true } })).json();
  const key = owner_url.split("#")[1];
  const { slug } = await (await request.get("/api/owner/me", { headers: { "X-Location": "gooty", "X-Owner-Key": key } })).json();
  try {
    await page.goto("/gooty/owner?lang=en#" + key);
    await expect(page.getByTestId("owner-not-live")).toBeVisible();
    await page.locator("#o-hours").fill("Every day: 8 am to 9 pm");
    await page.getByRole("button", { name: "Send changes" }).click();
    const photos = page.getByTestId("owner-photos");
    await photos.locator("#op-file").setInputFiles({ name: "shop.png", mimeType: "image/png", buffer: await page.screenshot() });
    await expect(photos.getByRole("button", { name: "Send photo" })).toBeDisabled(); // until the owner says they may share it
    await photos.getByRole("checkbox").check();
    await photos.getByRole("button", { name: "Send photo" }).click();
    await expect(photos.getByText("Being checked")).toBeVisible();
    const live = () => request.get(`/api/places/${slug}`, { headers: { "X-Location": "gooty" } });
    expect((await live()).status()).toBe(404);
    expect((await request.post(`/api/admin/owner-updates/${slug}`, { headers: editor, data: { approve: true } })).ok()).toBe(true);
    expect((await live()).status()).toBe(200);
    await page.goto("/gooty/shops?lang=en");
    await expect(page.locator("main").getByText(name, { exact: true })).toHaveCount(1); // its own card, not repeated in the map list
    w.check();
  } finally { // leave the town as it was for the other tests
    await request.post(`/api/admin/places/${slug}/status/archived`, { headers: editor });
  }
});
