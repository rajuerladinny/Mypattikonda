import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/* The Android app is this site without its health parts (src/inApp.ts). Every page is opened as the app, and nothing
   about doctors, hospitals, pharmacies, clinic tokens or blood donors may show: no words, no links. The website
   itself must keep all of it, also in another tab of the same browser. */

const HEALTH = /doctor|hospital|clinic|pharmac|blood|nipah|medical|medicine|\bhealth|diagnostic|వైద్య|ఆసుపత్రి|మందుల|డాక్టర్|రక్త|ఆరోగ్య|క్లినిక్|మెడికల్|ఫార్మసీ|ಆಸ್ಪತ್ರೆ|ವೈದ್ಯ|ಔಷಧ|ರಕ್ತ|ಆರೋಗ್ಯ|ಕ್ಲಿನಿಕ್|ಮೆಡಿಕಲ್|ಚಿಕಿತ್ಸಾ/i;
/** Not health services: animals, farming, a college's name, what may not be sold, where a birth is registered,
    two metro stations' names. */
const FINE = /veterinary hospitals?|పశు వైద్యశాలలు|agri-clinics|soil health card|healthy food|ఆరోగ్య ఆహారం\S*|పురుగు\s?మందులు?|allied healthcare|animals or medicines|జంతువులు\/మందుల|births in hospitals|reported by the hospital|ఆసుపత్రిలో జన్మిస్తే|సాధారణంగా ఆసుపత్రి|doctors layout|(jayadeva|sri sathya sai) hospital|(ಜಯದೇವ|ಸಾಯಿ) ಆಸ್ಪತ್ರೆ/gi;
/** The policy and the terms cover the website too, so they name its blood donor list. Their links are still checked. */
const LEGAL = ["/privacy", "/terms"];

// Every address in App.tsx, so a new page is tested without anyone remembering it.
const ROUTES = [...readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8").matchAll(/<Route path="(\/[^":*]*)"/g)]
  .map((m) => m[1]);
const MORE = ["/?tour=1", "/search?q=grocery", "/search?q=zzqqxx", "/search?mode=mana", "/news/cinema", "/news/health", "/near/hoodi", "/metro/indiranagar", "/metro/jayadeva-hospital",
  "/shops?category=pharmacies", "/map?pilot=kodigehalli&view=list", "/map?category=hospitals", "/send-timings?kind=clinic",
  "/neighbourhood?tab=ask", "/neighbourhood?tab=board", "/ask/new", "/add-place", "/schemes"];
const PAGES = [...new Set([...ROUTES, ...MORE])];
const TOWNS: [string, string][] = [["", "en"], ["", "te"], ["/bengaluru", "en"], ["/bengaluru", "kn"]];
const PARTS = 4;

const asApp = (path: string) => `${path}${path.includes("?") ? "&" : "?"}source=android-app`;

/** All the words of the page, also in folded parts and in labels, and the links to health pages. */
const read = (page: Page) => page.evaluate(() => {
  const copy = document.body.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("script, style, noscript, input[type=search]").forEach((x) => x.remove());
  copy.querySelectorAll("*").forEach((x) => x.append(" "));
  const labels = [...document.querySelectorAll("[placeholder], [aria-label], [alt], [title]")]
    .flatMap((x) => ["placeholder", "aria-label", "alt", "title"].map((a) => x.getAttribute(a) ?? ""));
  return {
    text: [document.title, copy.textContent, ...labels].join(" | ").replace(/\s+/g, " "),
    links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")!)
      .filter((h) => /\/(doctors|blood|nipah|clinic-token|news\/health)\b|(hospitals|pharmacies|diagnostic-labs)\b/.test(h)),
    inApp: document.documentElement.classList.contains("in-app"),
  };
});

test.describe("every page, as the app", () => {
  test.skip(({ isMobile }) => !isMobile, "the app is on phones");
  for (const [town, lang] of TOWNS) for (let part = 0; part < PARTS; part++)
    test(`${town || "/pattikonda"} in ${lang}, part ${part + 1}`, async ({ context }) => {
      test.setTimeout(90_000);
      const mine = PAGES.filter((_, i) => i % PARTS === part);
      const wrong: string[] = [];
      let opened = 0;
      await Promise.all([0, 1, 2, 3, 4, 5].map(async () => {
        const page = await context.newPage();
        for (let path = mine.shift(); path; path = mine.shift()) {
          const address = town + asApp(path) + `&lang=${lang}`;
          await page.goto(address);
          await expect(page.locator("main")).toContainText(/\S{2,}/);
          await page.waitForLoadState("networkidle");
          const { text, links, inApp } = await read(page);
          opened++;
          if (!inApp) wrong.push(`${address}: not opened as the app`);
          for (const link of links) wrong.push(`${address}: link to ${link}`);
          const left = text.replace(FINE, "");
          const at = LEGAL.includes(path) ? -1 : left.search(HEALTH);
          if (at >= 0) wrong.push(`${address}: "${left.slice(Math.max(0, at - 50), at + 40)}"`);
        }
      }));
      expect(opened).toBeGreaterThan(20);
      expect(wrong, wrong.join("\n")).toEqual([]);
    });
});

test("a health page opened from an old link says it isn't in the app, and the rest of the visit stays in the app", async ({ page }) => {
  await page.goto("/bengaluru/doctors?source=android-link&lang=en");
  await expect(page.getByTestId("not-in-app")).toContainText("This page isn't part of the app");
  await expect(page.getByTestId("not-in-app")).toContainText("112 or 108");
  await expect(page).toHaveURL(/\/bengaluru\/doctors\?lang=en$/); // a link shared from the app opens the whole website for others
  await page.getByTestId("not-in-app").getByRole("link", { name: "Emergency numbers" }).click();
  await expect(page.getByRole("link", { name: /108/ }).first()).toBeVisible();
  await expect(page.getByText(/pharmac|hospital/i)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("link", { name: /108/ }).first()).toBeVisible();
  for (const path of ["/bengaluru/blood", "/admin", "/admin?tab=Doctors"]) {
    await page.goto(path);
    await expect(page.getByTestId("not-in-app")).toBeVisible();
  }
});

test("a hospital can't be found or opened in the app", async ({ page }) => {
  await page.goto("/kurnool/places/government-general-hospital-kurnool?source=android-link&lang=en");
  await expect(page.getByTestId("not-in-app")).toBeVisible();
  const answered = page.waitForResponse((r) => r.url().includes("/api/city-search"));
  await page.goto("/kurnool/search?q=government%20general%20hospital");
  await answered;
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main").getByRole("link", { name: /general hospital/i })).toHaveCount(0);
  await expect(page.locator("main article, main li").filter({ hasText: /Hospitals and clinics/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /^0 places/ })).toBeVisible(); // and the count doesn't include it
});

test("the website keeps its health pages, also beside the app on the same phone", async ({ context }) => {
  const app = await context.newPage();
  await app.goto("/?source=android-app&lang=en");
  await expect(app.locator("html")).toHaveClass(/in-app/);
  await expect(app.locator('a[href="/doctors"]')).toHaveCount(0);

  const web = await context.newPage();
  await web.goto("/?lang=en");
  await expect(web.locator("html")).not.toHaveClass(/in-app/);
  await expect(web.locator('main a[href="/doctors"]:visible').first()).toBeVisible();
  await web.goto("/emergency");
  await expect(web.getByRole("heading", { name: "Pharmacies open now" })).toBeVisible();
  await web.goto("/kurnool/places/government-general-hospital-kurnool");
  await expect(web.getByRole("heading", { level: 1 })).toContainText("Hospital");
  for (const [path, title] of [["/doctors", /doctors|hospitals/i], ["/blood", /blood/i], ["/nipah", /nipah/i], ["/clinic-token", /token/i], ["/admin", /./]] as const) {
    await web.goto(path);
    await expect(web.getByRole("heading", { level: 1 })).toContainText(title);
  }
});

test("scheme pages identify the independent guide and link directly to public sources in the app", async ({ page }) => {
  await page.goto(asApp("/schemes?lang=en"));
  await expect(page.getByRole("note").filter({ hasText: "does not represent any government body" })).toBeVisible();
  for (const [path, label, url] of [
    ["/schemes/ntr-bharosa-pensions?lang=en", "Official source", "https://eluru.ap.gov.in/scheme/ntr-bharosa-pension-scheme/"],
    ["/schemes/national-scholarships?lang=te", "అధికారిక మూలం", "https://scholarships.gov.in/Students"],
    ["/bengaluru/schemes/national-scholarships?lang=kn", "ಅಧಿಕೃತ ಮೂಲ", "https://scholarships.gov.in/Students"],
  ]) {
    await page.goto(asApp(path));
    const source = page.getByRole("note").getByRole("link", { name: label });
    await expect(source).toBeVisible();
    await expect(source).toHaveAttribute("href", url);
    await expect(source).toContainText(new URL(url).hostname);
    expect((await read(page)).inApp).toBe(true);
  }
});
