import { expect, type Page, test } from "@playwright/test";
import { freshStart, watchErrors } from "./helpers";

/* The photo contest on real networks: the signal drops, the site is full, a phone sends too much. */
const theme = { emoji: "🌸", en: "Sankranti muggulu", te: "సంక్రాంతి ముగ్గులు", kn: "ಸಂಕ್ರಾಂತಿ ರಂಗೋಲಿ", tip_en: "Tip", tip_te: "చిట్కా", tip_kn: "ಸಲಹೆ" };
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function open(page: Page, path: string) {
  await freshStart(page);
  await page.route(/\/api\/contest(\?|$)/, (r) => r.fulfill({ json: { enabled: true, week: "2027-01-11", number: 7, ends_at: "2027-01-18T00:00:00+05:30", theme, next_theme: theme,
    entries: [{ id: 1, name: "SAMPLE Sita", caption: null, src: "/favicon.svg", width: 8, height: 6, variants: [], votes: 3 }], my_vote: null, voters: 3, winners: [] } }));
  await page.goto(path);
}
async function fill(page: Page) {
  await page.locator("#pc-file").setInputFiles({ name: "muggu.png", mimeType: "image/png", buffer: png });
  await page.locator("#pc-name").fill("SAMPLE Lakshmi");
  await page.locator('#send input[name="consent"]').check();
  await page.locator("#send button.btn").click();
}
const signalBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("online")));

test("a photo goes through by itself after the signal drops, and is the same photo to the server", async ({ page }) => {
  const ids: string[] = [];
  await page.route("**/api/contest/entries", (r) => {
    ids.push(/name="send_id"\r\n\r\n([^\r]+)/.exec(r.request().postDataBuffer()?.toString("latin1") ?? "")?.[1] ?? "none");
    return ids.length === 1 ? r.abort("internetdisconnected") : ids.length === 2 ? r.fulfill({ status: 503, json: { detail: "busy" } }) : r.fulfill({ status: 201, json: { ok: true } });
  });
  await open(page, "/photo-contest?lang=en");
  await fill(page);
  await expect(page.getByText("We keep trying: please leave this page open.")).toBeVisible();
  await signalBack(page);
  await expect.poll(() => ids.length).toBe(2);
  await page.waitForTimeout(200);
  await signalBack(page);
  await expect(page.getByText("Got it!")).toBeVisible();
  expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
  expect(new Set(ids).size).toBe(1);
});

for (const [lang, path, sent, notPhoto, vote] of [
  ["te", "/photo-contest?lang=te", "ఇప్పటికే రెండు ఫోటోలు పంపారు", "ఈ ఫైల్ పనికిరాదు", "చాలా ఎక్కువగా వచ్చాయి"],
  ["kn", "/bengaluru/photo-contest?lang=kn", "ಈಗಾಗಲೇ ಎರಡು ಫೋಟೋ ಕಳುಹಿಸಿದ್ದೀರಿ", "ಈ ಫೈಲ್ ಬಳಸಲು ಆಗುವುದಿಲ್ಲ", "ತುಂಬಾ ಹೆಚ್ಚು ಬಂದಿವೆ"],
] as const) test(`refusals are explained in ${lang} on a small phone`, async ({ page }) => {
  const log = watchErrors(page);
  await page.setViewportSize({ width: 320, height: 568 });
  let n = 0;
  await page.route("**/api/contest/entries", (r) => (n++ ? r.fulfill({ status: 422, json: { detail: "File is not a readable image" } })
    : r.fulfill({ status: 429, json: { detail: "You have sent 2 photos this week. Next week has a new theme!" } })));
  await page.route("**/api/contest/vote", (r) => r.fulfill({ status: 429, json: { detail: "Too many votes from this connection this week." } }));
  await open(page, path);
  await fill(page);
  await expect(page.locator("#send [role=alert]")).toContainText(sent);
  await page.locator("#send button.btn").click(); // everything typed is still there
  await expect(page.locator("#send [role=alert]")).toContainText(notPhoto);
  await page.locator(".pc-vote").click();
  await expect(page.locator("#photo-1 [role=alert]")).toContainText(vote); // beside the photo that was tapped
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  log.check();
});

test("\"Not now\" to the posting rules sends nothing and does not ask again by itself", async ({ page }) => {
  let sent = 0;
  await page.route("**/api/contest/entries", (r) => { sent++; return r.fulfill({ status: 201, json: { ok: true } }); });
  await open(page, "/photo-contest?lang=en");
  await page.evaluate(() => localStorage.removeItem("mana-posting-rules"));
  await fill(page);
  await page.getByTestId("posting-rules").getByRole("button", { name: "Not now" }).click();
  await expect(page.locator("#send [role=alert]")).toBeVisible();
  await expect(page.getByTestId("posting-rules")).toBeHidden();
  await expect(page.getByText("We keep trying")).toHaveCount(0);
  expect(sent).toBe(0);
});
