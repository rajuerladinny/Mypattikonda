import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";

/** Collects crashes and console errors while a test runs. Network failures of outside services
 *  (weather, map tiles, fonts) are left out: they depend on the internet, not on our code. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`${page.url()} crash: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    if (/Failed to load resource|net::ERR_|ERR_INTERNET|ERR_NAME_NOT_RESOLVED/.test(t)) return;
    errors.push(`${page.url()} console: ${t.slice(0, 300)}`);
  });
  return {
    errors,
    check: () => expect(errors, errors.join("\n")).toEqual([]),
  };
}

/** A fresh visitor: no remembered town, language or quiz answers. The posting rules count as agreed (posting-rules.spec.ts tests them). */
export async function freshStart(page: Page) {
  await page.goto("/");
  await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); localStorage.setItem("mana-posting-rules", "1"); } catch { /* private mode */ } });
  await page.context().clearCookies();
  // Leaves the app: the plain address opens the nearest town as soon as a test lets the phone say where it is.
  await page.goto("/robots.txt");
}

export const EDITOR = {
  email: process.env.E2E_ADMIN_EMAIL ?? "e2e@example.com",
  password: process.env.E2E_ADMIN_PASSWORD ?? "e2e-test-password-123",
};

export async function signIn(page: Page) {
  await page.goto("/admin");
  await page.getByLabel("Email").fill(EDITOR.email);
  await page.getByLabel("Password").fill(EDITOR.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("tablist")).toBeVisible();
}

/** The site's own list code, with the whole Kodigehalli list in it (the site fetches it only in Bengaluru). */
export async function kodigehalliList() {
  const read = (file: string) => JSON.parse(readFileSync(new URL(`../../data/places/${file}`, import.meta.url), "utf8"));
  const { fillArea } = await import("../src/components/areaStore");
  fillArea(read("kodigehalli.json"), read("details/kodigehalli.json"));
  return import("../src/components/localRetail");
}

/** The server writes its small answers into the page, so the app doesn't ask for them (src/pageData.ts). A test that
 *  gives its own answer for one of them calls this first: the app then asks for everything, as with a page without them. */
export async function askForEverything(page: Page) {
  await page.addInitScript(() => {
    new MutationObserver(() => document.getElementById("page-data")?.remove()).observe(document, { childList: true, subtree: true });
  });
}
