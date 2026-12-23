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
  await expect(box.getByRole("status")).toContainText("selected");
  await expect(box.getByTestId("invite-preview")).toContainText(name);
  const picked = parseInt(await box.getByRole("status").innerText());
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
