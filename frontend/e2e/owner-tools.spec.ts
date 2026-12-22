import { expect, test } from "@playwright/test";
import { EDITOR, freshStart, watchErrors } from "./helpers";

/* The shop owner's private page: the enquiries switch, answering, messages to share, cards to print, and the numbers. */
const fits = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const sheets = async (page: import("@playwright/test").Page) => ((await page.pdf({ preferCSSPageSize: true })).toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;

test("an owner takes an enquiry, shares a message and prints a card", async ({ page, request, browser }) => {
  test.setTimeout(90_000);
  const log = watchErrors(page);
  const login = await (await request.post("/api/admin/login", { data: EDITOR })).json();
  const auth = { Authorization: `Bearer ${login.token}` };
  const slug = "demo-kirana", who = `Test ${Date.now()}`;
  const link = (await (await request.post(`/api/admin/places/${slug}/owner-link`, { headers: auth })).json()).url as string;
  const key = link.split("#")[1];
  const owner = { "X-Owner-Key": key };
  await request.put("/api/owner/enquiries", { headers: owner, data: { on: false } });
  // Leave nothing behind from an earlier run.
  for (const e of (await (await request.get("/api/owner/enquiries", { headers: owner })).json()).enquiries) await request.delete(`/api/owner/enquiries/${e.id}`, { headers: owner });

  const other = await browser.newContext(), customer = await other.newPage();
  await freshStart(customer);
  await customer.goto(`/shops/${slug}?lang=en`);
  await expect(customer.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(customer.getByRole("button", { name: /Send enquiry/ })).toHaveCount(0);

  await freshStart(page);
  await page.goto(`/owner?lang=en#${key}`);
  const inbox = page.getByTestId("owner-enquiries");
  await inbox.getByRole("checkbox", { name: /Let customers send us enquiries/ }).check();
  await expect(inbox).toContainText("No enquiries yet");
  await expect(inbox.getByTestId("owner-alerts")).toBeVisible();

  // The customer comes by the printed QR code: one visit is counted, and the address is cleaned.
  const visits = async () => (await (await request.get("/api/owner/report", { headers: { "X-Owner-Key": key } })).json()).card_visits as number;
  const before = await visits();
  await customer.goto(`/shops/${slug}?lang=en&from=card`);
  await expect(customer).not.toHaveURL(/from=/);
  await expect.poll(visits).toBe(before + 1);
  await customer.getByRole("button", { name: /Send enquiry/ }).click();
  await expect(customer.getByLabel("Function date")).toHaveCount(0); // that's for weddings
  await customer.getByLabel("Your name").fill(who);
  await customer.getByLabel("Mobile number").fill("9876500000");
  await customer.getByLabel("What do you need?").fill("TEST: do you have 5 kg rice bags?");
  expect(await fits(customer)).toBe(true);
  await customer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(customer.getByText(/They will call you back/)).toBeVisible();

  await page.reload();
  const row = inbox.getByRole("listitem").filter({ hasText: who });
  await expect(row).toContainText("5 kg rice bags");
  await expect(row.getByRole("link", { name: /9876500000/ })).toHaveAttribute("href", "tel:9876500000");
  await row.getByRole("button", { name: "Mark answered" }).click();
  await expect(row).toContainText("Answered");
  await row.getByRole("button", { name: "Delete" }).click();
  await row.getByRole("button", { name: "Delete for good?" }).click();
  await expect(row).toHaveCount(0);
  await expect(page.getByText("visits from your card or sign")).toBeVisible();

  const share = page.getByTestId("owner-share");
  const text = share.getByLabel("Your message");
  await expect(text).toHaveValue(/from=message/);
  await text.fill("Edited by the owner");
  await expect(share.getByRole("link", { name: /Share on WhatsApp/ })).toHaveAttribute("href", /Edited%20by%20the%20owner/);
  await share.getByRole("button", { name: "తెలుగు" }).click();
  await expect(text).toHaveValue(/మన ఊరులో ఉంది/);
  expect(await fits(page)).toBe(true);

  await share.getByRole("link", { name: "Make cards or a sign" }).click();
  await expect(page.locator(".biz-card").first()).toBeVisible();
  const qr = page.locator(".biz-qr img").first();
  await expect.poll(() => qr.evaluate((x: HTMLImageElement) => x.naturalWidth)).toBeGreaterThan(0);
  expect(await fits(page)).toBe(true);
  // On paper: ten whole cards, inside one A4 page.
  await page.emulateMedia({ media: "print" });
  await page.setViewportSize({ width: 794, height: 1123 });
  const boxes = await page.locator(".biz-card").evaluateAll((all) => all.map((x) => { const b = x.getBoundingClientRect(); return [b.right, b.bottom, b.width, b.height].map(Math.round); }));
  expect(boxes).toHaveLength(10);
  for (const [right, bottom, width, height] of boxes) { expect(width).toBe(340); expect(height).toBe(204); expect(right).toBeLessThan(794); expect(bottom).toBeLessThan(1123); }
  expect(await sheets(page)).toBe(1);
  await page.goto("/posters?lang=en"); // the town's posters use the same print rules
  await expect(page.locator(".poster-sheet")).toBeVisible();
  expect(await sheets(page)).toBe(1);
  await other.close();
  log.check();
});
