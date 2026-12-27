import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

/* What search engines read about a trip (data/trips.json) must be what the page shows. */
test("the trips written for search engines match the trips on the page", () => {
  expect(() => execFileSync(process.execPath, ["../scripts/export_trips.mjs", "--check"], { stdio: "pipe" })).not.toThrow();
});
