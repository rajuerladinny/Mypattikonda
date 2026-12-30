import { readFileSync } from "node:fs";
import { createServer, request as ask } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";

/* The offline helper itself (public/sw.js as built), so these tests let it run. Requests it makes are answered by
   context.route, which is also how the tests play a dead or very slow signal. */
test.use({ serviceWorkers: "allow" });

/** The site behind a small server of our own, so a test can put out a new sw.js: the browser fetches that file
 *  itself and page routes never see it. */
async function siteWithReleases(target: string) {
  let next: ((sw: string) => string) | null = null;
  const server = createServer((req, res) => {
    const up = ask(new URL(req.url!, target), { method: req.method, headers: { ...req.headers, "accept-encoding": "identity" } }, (r) => {
      if (req.url !== "/sw.js" || !next) { res.writeHead(r.statusCode!, r.headers); r.pipe(res); return; }
      let body = "";
      r.setEncoding("utf8").on("data", (d) => { body += d; }).on("end", () => { res.writeHead(200, { "Content-Type": "text/javascript", "Cache-Control": "no-cache" }); res.end(next!(body)); });
    });
    up.on("error", () => res.destroy());
    req.pipe(up);
  });
  await new Promise<void>((done) => server.listen(0, "localhost", done));
  return { url: `http://localhost:${(server.address() as AddressInfo).port}`, release: (f: (sw: string) => string) => { next = f; },
    close: () => { server.closeAllConnections(); server.close(); } };
}

const ready = async (page: Page, site = "") => {
  await page.goto(`${site}/emergency?lang=en`);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.reload(); // now everything goes through the helper, which saves it
  await expect(page.locator("main a[href^='tel:']").first()).toBeVisible();
  await page.waitForLoadState("networkidle");
};

test("with no signal a page opens from the saved copy and says how old it is", async ({ page, context }) => {
  await ready(page);
  const numbers = await page.locator("main a[href^='tel:']").count();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("main a[href^='tel:']")).toHaveCount(numbers);
  await expect(page.getByTestId("saved-copy")).toContainText(/Some of this page was saved on \d+ \w+/);
  await context.setOffline(false);
  await page.reload();
  await expect(page.locator("main a[href^='tel:']").first()).toBeVisible();
  await expect(page.getByTestId("saved-copy")).toHaveCount(0);
});

test("a signal too weak to answer shows the saved copy instead of hanging", async ({ page, context }) => {
  await ready(page);
  await context.route(/\/api\/essential-numbers|\/emergency/, () => { /* never answered */ });
  await page.reload({ waitUntil: "commit", timeout: 20_000 });
  await expect(page.getByTestId("saved-copy")).toContainText("Weak signal.", { timeout: 20_000 });
  await expect(page.locator("main a[href^='tel:']").first()).toBeVisible();
});

test("a new release keeps saved answers, drops old files and loads on the next page, not before", async ({ page, baseURL }) => {
  const site = await siteWithReleases(baseURL!);
  try {
    await ready(page, site.url);
    const built = await (await page.request.get("/sw.js")).text();
    expect(built, "the build fills in the release").not.toContain('BUILD = "dev"');
    const shell = `ptk-shell-${/BUILD = "(\w+)"/.exec(built)![1]}`;
    await page.evaluate(() => caches.open("ptk-shell-v7").then((c) => c.put("/old", new Response("old"))));
    const saved = () => page.evaluate(async () => (await (await caches.open("ptk-data-v7")).keys()).length);
    const before = await saved();
    expect(before).toBeGreaterThan(0);
    // The same release never reloads a page by itself.
    await page.evaluate(() => { (window as unknown as { same: boolean }).same = true; });
    await page.locator("header").getByRole("link", { name: /Mana Ooru home/ }).click();
    await expect(page.getByTestId("my-ooru")).toBeVisible();
    await page.goBack();
    expect(await page.evaluate(() => (window as unknown as { same?: boolean }).same)).toBe(true);
    site.release((sw) => sw.replace(/BUILD = "\w+"/, 'BUILD = "next"').replace(/ENTRY = "[^"]+"/, 'ENTRY = "/assets/index-next.js"'));
    await page.evaluate(() => { (window as unknown as { same: boolean }).same = true; return navigator.serviceWorker.getRegistration().then((r) => r!.update()); });
    await expect.poll(() => page.evaluate(() => caches.keys())).toContain("ptk-shell-next");
    // The browser lets the release before finish what it is doing first, such as saving pages for later, however slow the server is.
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("ptk-shell")).length), { timeout: 30_000 }).toBe(2);
    expect(await page.evaluate(() => caches.keys())).toEqual(expect.arrayContaining(["ptk-data-v7", "ptk-shell-next"]));
    expect(await saved()).toBeGreaterThanOrEqual(before);
    expect(shell).toMatch(/^ptk-shell-[0-9a-f]{10}$/);
    const same = () => page.evaluate(() => (window as unknown as { same?: boolean }).same ?? false).catch(() => null); // null: the page is just being loaded again
    expect(await same()).toBe(true); // the page being read stays as it is
    await page.locator("header").getByRole("link", { name: /Mana Ooru home/ }).click();
    await expect.poll(same).toBe(false);
    await expect(page.getByTestId("my-ooru")).toBeVisible();
  } finally { site.close(); }
});

test("the offline helper parses and names no release until it is built", () => {
  const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  expect(source).toContain('BUILD = "dev"');
  expect(() => new Function(source)).not.toThrow();
});
