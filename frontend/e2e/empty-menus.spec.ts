import { expect, test, type Page } from "@playwright/test";
import { askForEverything, freshStart, watchErrors } from "./helpers";

/* A menu link never leads to a page with nothing on it. Empty pages people can post on are listed apart. */
test.beforeEach(async ({ page }) => { await freshStart(page); });

type Counts = Record<string, number>;
/** Opens a page with changed section counts. The real ones are read first, so no request is left half-way when a test ends. */
const open = async (page: Page, path: string, change: (s: Counts) => Counts) => {
  const json = change(await (await page.request.get("/api/sections")).json());
  await askForEverything(page);
  await page.route("**/api/sections*", (r) => r.fulfill({ json }));
  await page.route("**/api/site/popular-pages*", (r) => r.fulfill({ json: { total: 0, pages: [] } })); // a new town: no visits counted yet
  const loaded = page.waitForResponse("**/api/sections*");
  await page.goto(path);
  await loaded;
};
const inFooter = (page: Page, path: string, group?: string) =>
  page.locator(`${group ? `#footer-${group}` : ".site-footer"} a[href$="${path}"]`);
const all = (n: number) => (s: Counts) => Object.fromEntries(Object.keys(s).map((k) => [k, n]));

const EMPTY = ["/trains", "/deadlines", "/holidays", "/polls", "/notices", "/updates", "/this-week", "/doctors", "/local-news",
  "/sports", "/offers", "/exams", "/market-prices", "/learn", "/education", "/rentals"];
const FIRST = ["/ask", "/board", "/property", "/jobs", "/events", "/buses", "/issues", "/wishes"];

test("empty pages leave the footer, and the ones open for a first post are listed apart", async ({ page }) => {
  const w = watchErrors(page);
  await open(page, "/?lang=en", all(0));
  for (const p of EMPTY) await expect(inFooter(page, p), p).toHaveCount(0);
  for (const p of FIRST) {
    await expect(inFooter(page, p), p).toHaveCount(1);
    await expect(inFooter(page, p, "first"), p).toHaveCount(1);
  }
  // Asking for help never depends on what others posted.
  for (const p of ["/missing", "/blood", "/emergency"]) expect(await inFooter(page, p).count(), p).toBeGreaterThan(0);
  await expect(page.locator(".mana-tile")).toHaveCount(8);
  await expect(page.locator("header nav a[href$='/shops'], main a[href$='/updates']")).toHaveCount(0);
  // My Ooru still has four shortcuts, and others to choose from.
  const mine = page.getByTestId("my-ooru");
  await expect(mine.locator(".mo-tiles a")).toHaveCount(4);
  await mine.getByRole("button", { name: "Customise" }).click();
  await expect(mine.locator(".mo-choices button[aria-pressed=false]").first()).toBeDisabled();
  const button = page.getByRole("button", { name: /Be the first to post/ });
  await button.click();
  await expect(inFooter(page, "/ask", "first")).toBeVisible();
  w.check();
});

test("with something on every page, every link is back in its own group", async ({ page }) => {
  const w = watchErrors(page);
  await open(page, "/?lang=en", all(3));
  for (const p of [...EMPTY, ...FIRST]) await expect(inFooter(page, p, "first"), p).toHaveCount(0);
  for (const p of [...EMPTY, ...FIRST]) expect(await inFooter(page, p).count(), p).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: /Be the first to post/ })).toHaveCount(0);
  w.check();
});

test("an empty page still opens, and Bengaluru keeps its trip planner", async ({ page }) => {
  const w = watchErrors(page);
  await open(page, "/trains?lang=en", all(0));
  await expect(page.locator("h1")).toContainText("Trains");
  await page.goto("/bengaluru?lang=en");
  await expect(inFooter(page, "/near")).toHaveCount(1);
  expect(await inFooter(page, "/buses").count()).toBeGreaterThan(0);
  await expect(inFooter(page, "/buses", "first")).toHaveCount(0);
  w.check();
});
