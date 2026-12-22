import { expect, test } from "@playwright/test";
import { freshStart, signIn, watchErrors } from "./helpers";

// A 1×1 picture is too small to matter here; the browser makes a real one.
const picture = async (page: import("@playwright/test").Page) => Buffer.from(await page.evaluate(() => {
  const c = document.createElement("canvas"); c.width = 640; c.height = 420;
  const x = c.getContext("2d")!; x.fillStyle = "#4a7"; x.fillRect(0, 0, 640, 420); x.fillStyle = "#fff"; x.font = "60px sans-serif"; x.fillText("TEST PHOTO", 120, 220);
  return c.toDataURL("image/jpeg").split(",")[1];
}), "base64");
const fits = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("a local issue: reported, checked, answered by a neighbour, corrected and withdrawn", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const log = watchErrors(page);
  const place = `Test corner ${Date.now()}`;
  await freshStart(page);
  await page.goto("/issues?lang=en");
  await expect(page.getByText("Mana Ooru is not a government office", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: /Report an issue/ }).click();
  await page.getByRole("button", { name: "Send for checking" }).click(); // empty: says what is missing
  await expect(page.getByText("Please say where.")).toBeVisible();
  await page.getByLabel(/Streetlight not working/).check();
  await page.getByLabel("Where?").fill(place);
  await page.getByLabel("What do you see, and since when?").fill("The light by the bus stop has been off for a week.");
  await page.getByLabel("Photo (optional)").setInputFiles({ name: "light.jpg", mimeType: "image/jpeg", buffer: await picture(page) });
  await page.getByLabel("Your phone (optional)").fill("9876500000");
  await page.getByLabel(/I saw this myself/).check();
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "Send for checking" }).click();
  await expect(page.getByText(/^CIV-/)).toBeVisible();
  await page.goto("/issues");
  await expect(page.getByText(place)).toHaveCount(0); // not until it's checked

  const other = await browser.newContext(), editor = await other.newPage();
  await signIn(editor);
  await editor.goto("/admin?tab=Local%20issues");
  const row = editor.getByTestId("admin-issue").filter({ hasText: place });
  await expect(row).toContainText("9876500000");
  await row.getByRole("button", { name: "Publish" }).click();
  await row.getByText("Add an update").click();
  await row.getByLabel("What was said").fill("TEST: the lamp will be changed this week.");
  await row.getByLabel(/^Source/).fill("TEST office, by phone");
  await row.getByRole("button", { name: "Add", exact: true }).click();

  // the same other phone, as a neighbour
  await editor.goto("/issues");
  await editor.getByTestId("issue").filter({ hasText: place }).click();
  await expect(editor.getByTestId("update").first()).toContainText("Office");
  await expect(editor.getByTestId("update").first()).toContainText("TEST office, by phone");
  await expect(editor.getByText("9876500000")).toHaveCount(0);
  await editor.getByRole("button", { name: /I see it too/ }).click();
  await expect(editor.getByText("1 see it too · 0 say it's fixed")).toBeVisible();

  await page.goto("/issues/mine");
  const mine = page.getByTestId("mine");
  await expect(mine).toContainText("1 more see it too");
  await mine.getByRole("button", { name: /It's fixed/ }).click();
  await expect(mine).toContainText("Marked fixed");
  await mine.getByRole("button", { name: "It's still broken" }).click();
  await mine.getByRole("button", { name: /Correct it/ }).click();
  await mine.getByLabel("What do you see, and since when?").fill("Two lights by the bus stop have been off for a week.");
  await mine.getByLabel("Delete the photo").check();
  await mine.getByRole("button", { name: "Send for checking" }).click();
  await expect(mine).toContainText("Waiting for an editor's check");
  await expect(mine.locator("img")).toHaveCount(0);
  await editor.reload();
  await expect(editor.getByRole("heading", { name: "This issue isn't here" })).toBeVisible();

  page.once("dialog", (d) => void d.accept());
  await mine.getByRole("button", { name: /Withdraw it/ }).click();
  await expect(page.getByText("No report has been sent from this phone.")).toBeVisible();
  await editor.goto("/admin?tab=Local%20issues");
  await expect(editor.getByText(place)).toHaveCount(0);
  await other.close();
  log.check();
});

test("local issue pages fit the phone in Kannada and Telugu", async ({ page }) => {
  const log = watchErrors(page);
  for (const [town, lang, name] of [["bengaluru", "kn", "ಸ್ಥಳೀಯ ಸಮಸ್ಯೆಗಳು"], ["pattikonda", "te", "స్థానిక సమస్యలు"]]) {
    for (const path of ["", "/report", "/mine"]) {
      await page.goto(`/${town}/issues${path}?lang=${lang}`);
      await expect(page.locator("main h1")).toBeVisible();
      await expect(page.locator(".crumbs")).toContainText(name);
      expect(await fits(page), `${town} ${path}`).toBe(true);
    }
  }
  log.check();
});

/** The phone's push service, played by the test. */
async function fakePush(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const made = { endpoint: "https://fcm.googleapis.com/fcm/send/sample", toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/sample", keys: { p256dh: "B" + "x".repeat(86), auth: "authsecret123" } }) };
    const reg = { pushManager: { getSubscription: async () => null, subscribe: async () => made } };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: async () => reg, register: async () => reg, ready: Promise.resolve(reg), addEventListener() {}, controller: null } });
    Object.assign(window, { PushManager: class {}, Notification: { permission: "granted", requestPermission: async () => "granted" } });
  });
}

test("taking part: an alert, a help day, a poll on issues, and badges", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const log = watchErrors(page), stamp = Date.now();
  await fakePush(page);
  await freshStart(page);
  const send = (kind: string, place: string) => page.evaluate(async ([kind, place]) => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ kind, place, details: "SAMPLE: this has been here for a week.", device: "e2e-participation", confirm: "true" })) f.append(k, v);
    return (await fetch("/api/issues", { method: "POST", body: f, headers: { "X-Location": "pattikonda" } })).json();
  }, [kind, place]);
  const litter = `Sample park ${stamp}`, lamp = `Sample lane ${stamp}`;
  const keys = [await send("garbage", litter), await send("streetlight", lamp)];
  await page.evaluate((k) => localStorage.setItem("mana-ooru-my-issues:pattikonda", JSON.stringify(k)), keys);

  await page.goto("/issues/mine?lang=en");
  const mine = page.getByTestId("mine").filter({ hasText: litter });
  await mine.getByRole("button", { name: /Tell this phone when something changes/ }).click();
  await expect(mine).toContainText("Your phone is told when");
  await mine.getByRole("button", { name: "Turn off" }).click();
  await expect(mine.getByRole("button", { name: /Tell this phone/ })).toBeVisible();

  const other = await browser.newContext(), editor = await other.newPage();
  await signIn(editor);
  await editor.goto("/admin?tab=Local%20issues");
  const row = (t: string) => editor.getByTestId("admin-issue").filter({ hasText: t });
  for (const t of [litter, lamp]) {
    await row(t).getByRole("button", { name: "Publish" }).click();
    await expect(row(t)).toContainText("On the site");
  }
  await expect(row(lamp).getByText("Set a help day")).toHaveCount(0); // a streetlight isn't a volunteer's job
  const soon = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
  await row(litter).getByText("Set a help day").click();
  await row(litter).getByLabel("Day", { exact: true }).fill(soon);
  await row(litter).getByLabel("Where to meet").fill("SAMPLE: park gate");
  await row(litter).getByRole("button", { name: "Set the day" }).click();
  await expect(row(litter)).toContainText("SAMPLE: park gate");
  await editor.getByText("Ask the town which to fix first").click();
  for (const t of [litter, lamp]) await editor.getByLabel(new RegExp(t)).check();
  await editor.getByLabel("Closes on").fill(soon);
  await editor.getByRole("button", { name: "Start the poll" }).click();
  await expect(editor.getByText("The poll is open.")).toBeVisible();

  await page.goto("/issues");
  const poll = page.getByTestId("poll").filter({ hasText: litter });
  await expect(poll).toContainText("not a decision by any office");
  await poll.getByRole("button", { name: new RegExp(lamp) }).click();
  await expect(poll).toContainText("100%");
  expect(await fits(page)).toBe(true);
  await page.getByTestId("issue").filter({ hasText: litter }).click();
  await page.getByRole("button", { name: /I'll come/ }).click();
  await expect(page.getByText("1 said they'll come")).toBeVisible();
  await page.goto("/issues/mine"); // the page notices the report was shown
  await expect(mine).toContainText("Not fixed yet");
  await page.goto("/me");
  for (const b of ["Helping hand", "Spoke up"]) await expect(page.locator(".me-badges li.on", { hasText: b })).toBeVisible();

  editor.on("dialog", (d) => void d.accept());
  await row(litter).getByRole("button", { name: "Call it off" }).click();
  await expect(row(litter)).toContainText("Called off");
  await page.goto("/issues");
  await page.getByTestId("issue").filter({ hasText: litter }).click();
  await expect(page.getByText("This help day is off.", { exact: false })).toBeVisible();
  for (const t of [litter, lamp]) {
    await row(t).getByRole("button", { name: "Delete", exact: true }).click();
    await expect(row(t)).toHaveCount(0);
  }
  await page.goto("/polls");
  await expect(page.getByText(litter)).toHaveCount(0); // gone from the poll too
  await other.close();
  log.check();
});
