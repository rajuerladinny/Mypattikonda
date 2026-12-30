import { expect, test } from "@playwright/test";

const item = (id: number, title: string) => ({ id, title, summary: null, url: `https://example.org/${id}`, source_name: "Example Daily", language: "en", published_at: new Date().toISOString() });
const answer = { updated_at: new Date().toISOString(), big_story: null, items: [item(1, "A headline of the section")], town_items: [item(2, "Kurnool gets rain")] };

/* The town's own headlines: on top in Trending, below the others elsewhere. */
test("headlines that name the town come first in Trending and last in cinema", async ({ page }) => {
  await page.route("**/api/news?**", (r) => r.fulfill({ json: { ...answer, section: "trending" } }));
  await page.goto("/news/trending");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("News: Trending");
  await expect(page.getByRole("heading", { name: /Pattikonda and Kurnool district in the news/ })).toBeVisible();
  await expect(page.locator(".headlines li").first()).toContainText("Kurnool gets rain");
  // Above the big story too, on days that have one.
  await page.unrouteAll();
  const big = { label: "Cyclone Test", sources: 7, items: [item(3, "Cyclone Test nears the coast")] };
  await page.route("**/api/news?**", (r) => r.fulfill({ json: { ...answer, big_story: r.request().url().includes("section=trending") ? big : null } }));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Cyclone Test", exact: true })).toBeVisible();
  await expect(page.locator(".headlines li").first()).toContainText("Kurnool gets rain");
  await page.goto("/news/cinema");
  await expect(page.locator(".headlines li").first()).toContainText("A headline of the section");
  await expect(page.locator(".headlines li").last()).toContainText("Kurnool gets rain");
});

test("Bengaluru's cinema tab says Kannada cinema", async ({ page }) => {
  await page.route("**/api/news?**", (r) => r.fulfill({ json: { ...answer, section: "cinema", town_items: [] } }));
  await page.goto("/bengaluru/news/cinema");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("News: Kannada cinema");
  await expect(page.locator(".tabs")).not.toContainText("Telugu cinema");
  await expect(page.getByTestId("town-news")).toHaveCount(0);
});

test("the home page opens when its live feed carries a story from another site", async ({ page }) => {
  await page.route("**/api/live*", async (r) => {
    const real = await (await r.fetch()).json();
    const story = { ...real.items[0], id: "news-1", kind: "cinema", title_en: "A story from elsewhere", title_te: null, url: "https://example.org/story", external: true, source: "Example Daily", lang: "en" };
    await r.fulfill({ json: { ...real, items: [story, ...real.items] } });
  });
  await page.goto("/hyderabad?lang=en");
  await expect(page.getByText("A story from elsewhere").first()).toBeAttached();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
});
