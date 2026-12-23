import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { freshStart, signIn, watchErrors } from "./helpers";

/* "Do people come back?" in Stats, with sample numbers, and the tap on an alert being counted. */
const week = (start: string, visits: number, came_back: number, more = {}) => ({ start, visits, came_back, page: 0, sent_on: 0, message_taps: 0, alert_taps: 0, ...more });
const report = { weeks: [week("2027-01-11", 80, 40, { page: 31, sent_on: 6, message_taps: 9, alert_taps: 14 }), week("2027-01-04", 200, 90), week("2026-12-28", 200, 80), week("2026-12-14", 200, 42)],
  phones: 12, answer_from: "2027-01-11", answer: "more", before_pct: 21, after_pct: 43, before_weeks: 4, after_weeks: 2 };

test("an editor sees whether people come back", async ({ page }) => {
  const log = watchErrors(page);
  await freshStart(page);
  await signIn(page);
  const real = page.waitForResponse(r => r.url().includes("/api/admin/come-back"));
  await page.goto("/admin?tab=Stats&lang=en");
  expect((await real).status()).toBe(200);
  const box = page.getByTestId("come-back");
  await expect(box.getByRole("heading", { name: "Do people come back?" })).toBeVisible();

  await page.route("**/api/admin/come-back", r => r.fulfill({ json: report }));
  await page.reload();
  await expect(box.getByTestId("come-back-answer")).toHaveText("Yes, more people come back than before. Before: 21%. Since then: 43%.");
  await expect(box.getByRole("row", { name: /so far/ })).toContainText("50%");
  await expect(box.getByRole("row", { name: /14 Dec/ })).toHaveText(/21%0–––$/); // not counted yet, so not "0"
  await expect(box).toContainText("phones get the Sunday message");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.unroute("**/api/admin/come-back");
  await page.route("**/api/admin/come-back", r => r.fulfill({ json: { ...report, answer: "wait", after_pct: null } }));
  await page.reload();
  await expect(box.getByTestId("come-back-answer")).toHaveText("Too early to say. First answer on 11 Jan.");
  log.check();
});

test("a tap on an alert is counted by its page only, and opens it even when counting fails", async () => {
  const on: Record<string, (e: unknown) => void> = {};
  const sent: [string, string][] = [], opened: string[] = [];
  const self = { addEventListener: (name: string, f: (e: unknown) => void) => { on[name] = f; }, location: { origin: "https://site.test" },
    clients: { matchAll: async () => [], openWindow: async (u: string) => { opened.push(u); } } };
  new Function("self", "fetch", readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"))(self,
    (u: string, o: { body: string }) => { sent.push([u, o.body]); return Promise.reject(new Error("no signal")); });
  const waits: Promise<unknown>[] = [];
  on.notificationclick({ notification: { close() {}, data: { url: "/bengaluru/this-week" } }, waitUntil: (p: Promise<unknown>) => { waits.push(p); } });
  await Promise.all(waits);
  expect(sent).toEqual([["/api/stats/alert", '{"url":"/bengaluru/this-week"}']]);
  expect(opened).toEqual(["/bengaluru/this-week"]);
});
