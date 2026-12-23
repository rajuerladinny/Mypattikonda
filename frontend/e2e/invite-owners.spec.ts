import { expect, test } from "@playwright/test";
import { EDITOR, watchErrors } from "./helpers";

test.beforeEach(async ({ page, request }) => {
  const { token } = await (await request.post("/api/admin/login", { data: EDITOR })).json();
  await page.addInitScript((t) => sessionStorage.setItem("ptk-editor-token", t), token);
});

test("The editor picks shops and gets a message and cards that open each shop's own page", async ({ page }) => {
  const w = watchErrors(page);
  await page.addInitScript(() => { window.print = () => { document.body.dataset.printed = "yes"; }; });
  await page.goto("/gooty/admin?tab=Invite+owners&lang=en");
  const box = page.getByTestId("invite-owners");
  await expect(box.getByRole("button", { name: "Print cards" })).toBeDisabled();
  await box.getByLabel("Kind of place").selectOption({ index: 1 });
  await expect(box.getByRole("button", { name: "Select the first 8" })).toBeEnabled(); // the new list is in
  const first = box.locator(".invite-list li").first();
  const name = (await first.locator("strong").innerText()).trim();

  const wa = new URL((await first.getByRole("link", { name: "WhatsApp message" }).getAttribute("href"))!);
  expect(wa.origin + wa.pathname).toBe("https://wa.me/"); // no number: the editor chooses who gets it
  const text = wa.searchParams.get("text")!;
  expect(text).toContain(name);
  expect(text).toContain("ఉచితంగా");
  const link = text.match(/https?:\/\/\S+$/)![0];
  expect(link).toContain("/gooty/your-shop/");

  await box.getByRole("button", { name: "Select the first 8" }).click();
  await expect(box.getByTestId("invite-selected")).toContainText("selected");
  await expect(box.getByTestId("invite-preview")).toContainText(name);
  const picked = parseInt(await box.getByTestId("invite-selected").innerText());
  await box.getByRole("button", { name: "Print cards" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".invite-print .invite-card")).toHaveCount(picked);
  await expect(page.locator(".invite-print .invite-card").first()).toBeVisible();
  await expect(box).toBeHidden(); // the editor's screen is not on the paper
  const cut = await page.locator(".invite-print .invite-card").evaluateAll((all) => all.filter((c) => c.scrollHeight > c.clientHeight + 1).length);
  expect(cut).toBe(0); // no card's text runs over its edge

  await page.emulateMedia({ media: "screen" });
  await page.goto(new URL(link).pathname + "?from=whatsapp&lang=en");
  await expect(page.locator("h1")).toHaveText(name);
  w.check();
});

test("Bengaluru, with its hand-checked lists, has no invite screen", async ({ page }) => {
  await page.goto("/bengaluru/admin?lang=en");
  await expect(page.getByRole("tab", { name: "Shop owners", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Invite owners" })).toHaveCount(0);
});

test("Marking shops: invited ones leave the list, a closed one leaves the site, and both can be undone", async ({ page, request }) => {
  const w = watchErrors(page);
  page.on("dialog", (d) => void d.accept());
  await page.goto("/guntakal/admin?tab=Invite+owners&lang=en");
  const box = page.getByTestId("invite-owners"), items = box.locator(".invite-list li"), undo = box.getByTestId("invite-undo");
  const name = (await items.first().locator("strong").innerText()).trim();
  await items.first().getByRole("button", { name: /^Invited/ }).click();
  await expect(undo).toContainText(name);
  await expect(box.getByRole("button", { name: "Invited: " + name, exact: true })).toHaveCount(0);
  await box.getByRole("button", { name: /^Invited \(1\)/ }).click();
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText(name);

  const url = new URL((await items.first().getByRole("link", { name: "WhatsApp message" }).getAttribute("href"))!).searchParams.get("text")!.match(/https?:\/\/\S+$/)![0];
  const ref = new URL(url).pathname.split("/").pop()!;
  const place = () => request.get("/api/map-places/" + ref, { headers: { "X-Location": "guntakal" } });
  await items.first().getByRole("button", { name: /^Closed/ }).click();
  await expect(undo).toContainText("no longer shows");
  expect((await place()).status()).toBe(404);
  await undo.getByRole("button", { name: "Undo" }).click();
  await expect(items).toHaveCount(1);
  expect((await place()).status()).toBe(200);
  await items.first().getByRole("button", { name: /^Back to the list/ }).click();
  await expect(items).toHaveCount(0);
  w.check();
});

test("A visit from a card is counted once, and never the editor's own", async ({ page, browser, baseURL }) => {
  await page.goto("/adoni/admin?tab=Invite+owners&lang=en");
  const box = page.getByTestId("invite-owners"), count = box.getByTestId("invite-count");
  const cards = async () => Number((await count.innerText()).match(/(\d+) visits from cards/)![1]);
  const before = await cards();
  const text = new URL((await box.getByRole("link", { name: "WhatsApp message" }).first().getAttribute("href"))!).searchParams.get("text")!;
  const path = new URL(text.match(/https?:\/\/\S+$/)![0]).pathname + "?from=card&lang=en";
  const visitor = await (await browser.newContext({ baseURL })).newPage();
  const sent = visitor.waitForResponse((r) => r.url().endsWith("/invited"));
  await visitor.goto(path);
  expect((await sent).status()).toBe(204);
  await visitor.reload();
  await expect(visitor.getByTestId("your-shop").locator("h1")).toBeVisible();
  await visitor.context().close();
  await page.goto(path); // signed in as the editor
  await expect(page.getByTestId("your-shop").getByLabel("Your name")).toBeVisible();
  await page.goto("/adoni/admin?tab=Invite+owners&lang=en");
  await expect.poll(cards).toBe(before + 1);
});
