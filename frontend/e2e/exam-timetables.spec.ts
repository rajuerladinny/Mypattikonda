import { expect, type Page, test } from "@playwright/test";

/* Board exam timetables. All dates here are made up; the page shows only what the boards' own timetables say. */
const paper = (id: string, day: string, en: string, te: string, kn: string) => ({ id, day, from: "09:30", to: "12:45", name: [en, te, kn] });
const board = (id: string, name: string, papers: object[], tentative = false) => ({ id, short: [name, name, name], name: [name, name, name], site: "https://bse.ap.gov.in", issued: papers.length ? "2033-11-30" : null, tentative, papers });
const BOARDS = [board("exam_ap_ssc", "10th class", [paper("a", "2034-03-15", "English", "ఇంగ్లిష్", "ಇಂಗ್ಲಿಷ್"), paper("b", "2034-03-17", "Mathematics", "గణితం", "ಗಣಿತ"), paper("c", "2034-03-20", "Social studies", "సాంఘిక శాస్త్రం", "ಸಮಾಜ ವಿಜ್ಞಾನ")], true),
  board("exam_ap_inter1", "Inter 1st year", [])];
const open = async (page: Page, path: string, day: string, boards: object[] = BOARDS) => {
  await page.clock.setFixedTime(new Date(`${day}T10:00:00+05:30`));
  await page.route("**/api/exam-timetables*", (r) => r.fulfill({ json: boards }));
  await page.goto(path);
};

test("a student sees only the chosen papers, and the choice stays on the phone", async ({ page }) => {
  await open(page, "/exams?lang=en", "2034-03-14");
  await expect(page.locator(".ex-next")).toContainText("English");
  await expect(page.locator(".ex-next")).toContainText("Tomorrow");
  await expect(page.locator(".ex-tentative")).toBeVisible();
  await page.getByText("Choose my papers").click();
  await page.getByLabel("Mathematics").check();
  await expect(page.locator(".ex-list li")).toHaveCount(1);
  await expect(page.locator(".ex-next")).toContainText("3 days left");
  await page.reload();
  await expect(page.locator(".ex-list li")).toHaveText(/Mathematics/);
  await expect(page.getByRole("link", { name: /Remind me the evening before/ })).toHaveAttribute("href", "/alerts?topic=exam_ap_ssc");
  await page.getByLabel(/Student's name/).fill("Ravi");
  await page.evaluate(() => Object.defineProperty(navigator, "canShare", { value: undefined }));
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Share the timetable" }).click();
  expect((await saved).suggestedFilename()).toBe("exams.png");
});

test("a timetable we don't have is never guessed: only the board's website", async ({ page }) => {
  await open(page, "/exams?lang=en", "2034-03-14");
  await page.getByRole("button", { name: "Inter 1st year" }).click();
  await expect(page.getByText("We haven't added this timetable yet.")).toBeVisible();
  await expect(page.locator(".ex-list, .ex-next, .ex-share")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Remind me/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /official site/ })).toHaveAttribute("href", "https://bse.ap.gov.in");
});

test("after the last paper the list stays, without a next exam or reminder", async ({ page }) => {
  await open(page, "/exams?lang=en", "2034-03-21");
  await expect(page.locator(".ex-list li.done")).toHaveCount(3);
  await expect(page.locator(".ex-next")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Remind me/ })).toHaveCount(0);
});

test("fits small phones in Telugu and Kannada", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [path, word] of [["/exams?lang=te", "గణితం"], ["/bengaluru/exams?lang=kn", "ಗಣಿತ"]]) {
    await open(page, path, "2034-03-14");
    await expect(page.locator(".ex-list")).toContainText(word);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});
