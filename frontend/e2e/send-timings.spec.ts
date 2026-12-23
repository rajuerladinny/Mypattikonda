import { expect, test } from "@playwright/test";
import { EDITOR } from "./helpers";

/* A temple and a clinic send their own timings; the editor calls, approves, and they show on the site. */

const TOWN = "guntakal", headers = { "X-Location": TOWN };

test("a temple sends its timings, the editor approves, and its page shows them", async ({ page, request }) => {
  const { token } = await (await request.post("/api/admin/login", { data: EDITOR })).json();
  const auth = { ...headers, Authorization: `Bearer ${token}` };
  const { ask } = await (await request.get("/api/admin/timing-reports", { headers: auth })).json();
  const spot = ask.find((a: { kind: string; has: boolean; id: string }) => a.kind === "worship" && !a.has && /^(osm|ovt)-/.test(a.id));

  await page.goto(`/${TOWN}/temples?lang=en`);
  await page.getByRole("link", { name: "Do you run a temple, church or mosque here?" }).click();
  await page.getByLabel("Name").fill(spot.name_en);
  await page.locator(`a[href$="/send-timings/${spot.id}"]`).click();
  await expect(page.locator("h1")).toHaveText(spot.name_en);
  await page.getByLabel("Opens", { exact: true }).fill("06:00");
  await page.getByLabel("Closes", { exact: true }).fill("05:00");
  await page.getByLabel("You are").selectOption("priest");
  await page.getByLabel("Your mobile number").fill("9000000001");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Check am and pm");
  await page.getByLabel("Closes", { exact: true }).fill("12:00");
  await page.getByRole("button", { name: "Sun", exact: true }).click(); // Sunday is different
  await page.getByRole("button", { name: "Different times on some days" }).click();
  const sunday = page.getByRole("group", { name: "Other days" });
  await expect(sunday.getByRole("button", { name: "Sun", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sunday.getByRole("button", { name: "Mon", exact: true })).toHaveAttribute("aria-pressed", "false");
  await sunday.getByLabel("Opens", { exact: true }).fill("05:30");
  await sunday.getByLabel("Closes", { exact: true }).fill("13:00");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("We will call you to check");

  await page.addInitScript((t) => sessionStorage.setItem("ptk-editor-token", t), token);
  await page.goto(`/${TOWN}/admin?tab=Timings&lang=en`);
  const report = page.getByTestId("timing-report").filter({ hasText: spot.name_en }).first();
  await expect(report.getByRole("link", { name: "9000000001" })).toHaveAttribute("href", /^tel:/);
  await expect(report.getByLabel("Timings (correct them")).toHaveValue("Mon-Sat 06:00-12:00; Sun 05:30-13:00");
  await report.getByRole("button", { name: /^I called: show it on the site/ }).click();
  await page.getByRole("status").getByRole("link", { name: "See the page" }).click();
  await expect(page.locator("h1").first()).toContainText(spot.name_en);
  await expect(page.getByText("Told to us by the people who run it")).toBeVisible();
  await expect(page.getByRole("link", { name: "Send its timings" })).toBeVisible();
  await expect(page.getByText("Claim it for free")).toHaveCount(0);

  // Off the site again, as other tests expect.
  const slug = new URL(page.url()).pathname.split("/").pop();
  expect((await request.post(`/api/admin/places/${slug}/status/archived`, { headers: auth })).ok()).toBe(true);
});

test("a clinic sends a doctor's timings, and the editor can refuse them", async ({ page, request }) => {
  const { token } = await (await request.post("/api/admin/login", { data: EDITOR })).json();
  await page.goto(`/${TOWN}/send-timings?kind=clinic&lang=en`);
  await page.getByTestId("send-timings").locator('li a[href*="/send-timings/"]').first().click();
  const doctor = `Dr. Sample ${Date.now()}`;
  await page.getByLabel("Doctor's name").fill(doctor);
  await page.getByLabel("Opens", { exact: true }).fill("10:00");
  await page.getByLabel("Closes", { exact: true }).fill("13:00");
  await page.getByLabel("You are").selectOption("doctor");
  await page.getByLabel("Your mobile number").fill("9000000002");
  await page.getByLabel("The doctor agrees").check();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("button", { name: "Add another doctor" })).toBeVisible();

  await page.addInitScript((t) => sessionStorage.setItem("ptk-editor-token", t), token);
  await page.goto(`/${TOWN}/admin?tab=Timings&lang=en`);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: new RegExp(`^Not right, remove: ${doctor}`) }).click();
  await expect(page.getByRole("status")).toContainText("removed");
  expect(JSON.stringify(await (await request.get("/api/doctors", { headers })).json())).not.toContain(doctor);

  await page.getByRole("button", { name: "Clinics and hospitals" }).click();
  await expect(page.getByTestId("timings-ask").getByRole("link", { name: /^WhatsApp message/ }).first()).toHaveAttribute("href", /wa\.me.*send-timings/);
});
