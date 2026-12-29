import { expect, test } from "@playwright/test";
import { EDITOR, freshStart, watchErrors } from "./helpers";

/* "Is this your shop?" on a town's map places: the claim, the owner's private page and photo, and the live page. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

test("A map place has the link, a bank and a government school don't", async ({ page }) => {
  await page.goto("/gooty/shops?list=all&lang=en");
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
  await page.goto("/gooty/shops?list=all&lang=en");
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
    const steps = page.getByTestId("owner-not-live");
    await expect(steps).toContainText("Your page isn't on the site yet");
    for (const later of ["owner-plan", "owner-enquiries"]) await expect(page.getByTestId(later)).toHaveCount(0); // these open once the page is live
    await expect(page.getByText("Published profile")).toHaveCount(0);
    await steps.getByRole("link", { name: "Opening hours" }).click();
    await expect(page.locator("#o-hours")).toBeFocused();
    const typed = page.getByRole("button", { name: "Change the hours" }); // hours in plain words, left by an earlier run on this database
    if (await typed.isVisible()) await typed.click();
    await page.locator("#o-opens-0").fill("08:00");
    await page.locator("#o-closes-0").fill("07:00");
    await expect(page.getByText("so this means after midnight")).toBeVisible();
    await page.locator("#o-closes-0").fill("21:00");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(steps).toContainText("We are checking your details");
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
    await page.goto("/gooty/shops?list=all&lang=en");
    await expect(page.locator("main").getByText(name, { exact: true })).toHaveCount(1); // its own card, not repeated in the map list
    w.check();
  } finally { // leave the town as it was for the other tests
    await request.post(`/api/admin/places/${slug}/status/archived`, { headers: editor });
  }
});

test("The editor writes down the owner's answers on the call: the page is live and the link goes out by WhatsApp", async ({ page, request }) => {
  const w = watchErrors(page);
  const TOWN = { "X-Location": "guntakal" };
  const { token } = await (await request.post("/api/admin/login", { data: EDITOR })).json();
  const editor = { Authorization: `Bearer ${token}`, ...TOWN };
  const { items } = await (await request.get("/api/admin/owner-invites?category=kirana", { headers: editor })).json() as { items: { id: string; name: string }[] };
  const shop = items[0];
  expect((await request.post(`/api/map-places/${shop.id}/claim`, { headers: TOWN, data: { name: "Call Owner", role: "owner", phone: "9845012388" } })).status()).toBe(201);
  await page.addInitScript((t) => sessionStorage.setItem("ptk-editor-token", t), token);
  await page.goto("/guntakal/admin?tab=Pilot&lang=en");
  const claim = page.getByTestId("claim").filter({ hasText: "Call Owner" }).first();
  await claim.getByRole("button", { name: "I called: approve" }).click();
  await expect(claim.getByRole("button", { name: "Approve and make the link" })).toBeVisible(); // nothing written yet
  await claim.getByRole("button", { name: /They agree to show this number/ }).click();
  await claim.getByLabel("Opens at").fill("09:00");
  await claim.getByLabel("Closes at").fill("21:00");
  await claim.getByLabel("Weekly holiday").selectOption({ label: "Sun" });
  await claim.getByRole("button", { name: "Approve and put it on the site" }).click();

  const box = page.getByTestId("owner-link");
  await expect(box).toContainText("now on the site");
  const wa = new URL((await box.getByRole("link", { name: /Send the link by WhatsApp/ }).getAttribute("href"))!);
  expect(wa.pathname).toBe("/919845012388");
  const text = wa.searchParams.get("text")!;
  expect(text).toContain("మీ పేజీ ఇప్పుడు సైట్‌లో ఉంది");
  const link = new URL(text.match(/https?:\/\/\S+$/)![0]);
  const { slug } = await (await request.get("/api/owner/me", { headers: { ...TOWN, "X-Owner-Key": link.hash.slice(1) } })).json();
  try {
    await page.goto(link.pathname + "?lang=en" + link.hash);
    await expect(page.getByText("Published profile")).toBeVisible();
    await expect(page.getByTestId("owner-not-live")).toHaveCount(0);
    await expect(page.locator("#o-opens-0")).toHaveValue("09:00");
    await expect(page.locator("#o-hours").getByRole("button", { name: "Sun" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("owner-plan")).toBeVisible();
    // Asked once whether they want enquiries; a yes works at once and leads to the phone alert.
    const ask = page.getByTestId("enquiry-ask");
    await ask.getByRole("button", { name: "Yes, take enquiries" }).click();
    await expect(ask).toContainText("Customers can now send enquiries");
    await expect(ask.getByRole("button", { name: /Tell this phone/ })).toBeVisible();
    // A lunch break and a different Sunday, by buttons.
    await page.locator("#o-closes-0").fill("13:00");
    await page.locator("#o-opens2-0").fill("16:00");
    await page.locator("#o-closes2-0").fill("20:30");
    await page.getByRole("button", { name: /Different times on some days/ }).click();
    await page.locator("#o-opens-1").fill("10:00");
    await page.locator("#o-closes-1").fill("14:00");
    await page.getByRole("button", { name: "Send changes" }).click();
    await expect(page.getByText("Sent! An editor will check")).toBeVisible();
    await page.reload(); // what was sent is still in the form, and the question is not asked again
    await expect(page.locator("#o-opens-1")).toHaveValue("10:00");
    await expect(page.getByTestId("owner-enquiries")).toBeVisible();
    await expect(page.getByTestId("enquiry-ask")).toHaveCount(0);
    await page.goto("/guntakal/admin?tab=Pilot&lang=en");
    const row = page.getByTestId("owner-progress").getByRole("listitem").filter({ hasText: shop.name });
    await expect(row).toContainText("Look at what they sent");
    await expect(row).toContainText("takes enquiries");
    expect((await request.post(`/api/admin/owner-updates/${slug}`, { headers: editor, data: { approve: true } })).ok()).toBeTruthy();
    await page.goto(`/guntakal/places/${slug}?lang=en`);
    await expect(page.locator("main").getByText(/Mon.Sat/)).toBeVisible();
    w.check();
  } finally {
    await request.post(`/api/admin/places/${slug}/status/archived`, { headers: editor });
  }
});
