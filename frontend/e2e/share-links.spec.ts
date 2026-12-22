import { expect, test, type Page } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* A shared link opens the same page, in the sender's language and town, and for one area only when the sender shared
   that area. (M15) */

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mana-ooru-tour-done", "1"));
});

/** The address inside a WhatsApp link. */
async function sent(page: Page, within = "main") {
  const href = await page.locator(`${within} .share a.btn-whatsapp`).first().getAttribute("href", { timeout: 15_000 });
  const text = new URL(href!).searchParams.get("text")!;
  return new URL(text.slice(text.lastIndexOf("http")));
}

test("a Telugu page is shared in Telugu; an English one leaves the reader's own choice", async ({ page, browser }) => {
  const errors = watchErrors(page);
  await freshStart(page);
  await page.goto("/timings?lang=te");
  const te = await sent(page);
  expect(te.pathname + te.search).toBe("/timings?lang=te");
  await page.goto("/timings?lang=en");
  expect((await sent(page)).search).toBe("");
  // Someone whose phone is in English opens the Telugu link: Telugu, and their own choice is not changed.
  const other = await (await browser.newContext()).newPage();
  await other.addInitScript(() => localStorage.setItem("ptk-lang", "en"));
  await other.goto(te.href);
  await expect(other.locator("html")).toHaveAttribute("lang", "te");
  expect(await other.evaluate(() => localStorage.getItem("ptk-lang"))).toBe("en");
  await other.context().close();
  errors.check();
});

test("a link for one area shows that area and leaves the reader's own area alone", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/bengaluru/?lang=en");
  await page.evaluate(() => localStorage.setItem("mana-ooru-area:bengaluru", "koramangala"));
  const asked: string[] = [];
  page.on("request", (r) => { if (/\/api\/places\?/.test(r.url())) asked.push(new URL(r.url()).searchParams.get("area") ?? ""); });
  await page.goto("/bengaluru/shops?area=whitefield");
  await expect(page.locator("#area-pick")).toHaveValue("whitefield");
  await expect.poll(() => asked.includes("whitefield")).toBe(true);
  expect(asked).not.toContain("koramangala");
  expect(await page.evaluate(() => localStorage.getItem("mana-ooru-area:bengaluru"))).toBe("koramangala");
  const link = await sent(page, "[data-testid=area-share]");
  expect(link.pathname + link.search).toBe("/bengaluru/shops?area=whitefield");
  // Choosing an area here is the reader's own choice: saved, and the link's area goes.
  await page.locator("#area-pick").selectOption("indiranagar");
  await expect(page).not.toHaveURL(/area=/);
  await expect(page.locator("#area-pick")).toHaveValue("indiranagar");
  expect(await page.evaluate(() => localStorage.getItem("mana-ooru-area:bengaluru"))).toBe("indiranagar");
  // The whole city: nothing to share for an area. An area that doesn't exist is ignored.
  await page.locator("#area-pick").selectOption("");
  await expect(page.getByTestId("area-share")).toHaveCount(0);
  await page.goto("/bengaluru/shops?area=no-such-area");
  await expect(page.locator("#area-pick")).toHaveValue("");
  errors.check();
});

test("other share buttons never tell which area the sender chose", async ({ page }) => {
  await page.goto("/bengaluru/?lang=en");
  await page.evaluate(() => localStorage.setItem("mana-ooru-area:bengaluru", "whitefield"));
  await page.goto("/bengaluru/timings");
  expect((await sent(page)).search).toBe("");
});

test("the browser's own Share gets the page on screen after moving inside the site", async ({ page }) => {
  await page.goto("/timings?lang=en");
  const canonical = page.locator('link[rel="canonical"]');
  const first = await canonical.getAttribute("href");
  expect(new URL(first!).pathname).toBe("/timings"); // as the server wrote it
  await page.evaluate(() => { history.pushState({}, "", "/buses"); dispatchEvent(new PopStateEvent("popstate", { state: {} })); });
  await expect(canonical).toHaveAttribute("href", /\/buses$/);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", /\/buses$/);
});

test("badges and quiz links keep the sender's town", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: (d: { text: string }) => { (window as unknown as { sent: string }).sent = d.text; return Promise.resolve(); } });
  });
  await page.goto("/bengaluru/me?lang=kn");
  await page.locator(".me-share").click();
  expect(await page.evaluate(() => (window as unknown as { sent: string }).sent)).toMatch(/\/bengaluru\/play\?lang=kn$/);
});
