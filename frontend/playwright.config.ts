import { defineConfig, devices } from "@playwright/test";

const site = process.env.E2E_BASE_URL ?? "http://localhost:8001";

/* Browser tests: the built site, served by the real server, on a fresh database filled with the
   built-in content and the labelled sample data (SEED_DEV_SAMPLE=true). See e2e/README.md. */
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false, // one server, one database: tests that write go one after another
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: site,
    // A phone that already agreed to the posting rules, as after the first post. posting-rules.spec.ts tests one that hasn't.
    storageState: { cookies: [], origins: [{ origin: new URL(site).origin, localStorage: [{ name: "mana-posting-rules", value: "1" }] }] },
    // The offline helper (service worker) would answer some requests itself and hide what the page does.
    serviceWorkers: "block",
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { viewport: { width: 1280, height: 900 } }, testMatch: /(navigation|bengaluru)\.spec/ },
  ],
});
