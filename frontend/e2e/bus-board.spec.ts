import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { EDITOR } from "./helpers";

/* Admin → Bus routes → "Type a whole board": the times of a bus stand typed in one go, checked, then published. */

async function open(page: Page, request: APIRequestContext, town: string) {
  const { token } = await (await request.post("/api/admin/login", { data: EDITOR })).json();
  await page.addInitScript((t) => sessionStorage.setItem("ptk-editor-token", t), token);
  await page.goto(`${town}/admin?tab=Bus+routes&lang=en`);
  await page.getByRole("button", { name: "Type a whole board" }).click();
  return page.getByTestId("bus-board-admin");
}

test("a whole board is checked, published and shown with its source", async ({ page, request }) => {
  const box = await open(page, request, "/guntakal");
  await expect(box.getByRole("heading", { name: /Guntakal/ }).first()).toBeVisible();
  await box.getByLabel("Places and times").fill("Anantapur\n05:30 PV\n11:30 Express\n1:15 Express\n\nKosigi | కోసిగి\n07:00, 09:30");
  await box.getByLabel("Operator").fill("APSRTC");
  await box.getByRole("button", { name: "Check" }).click();
  await expect(box.getByText("2 places, 5 buses")).toBeVisible();
  await expect(box.getByText(/01:15 comes after 11:30/)).toBeVisible();
  // Changing the text takes the old check away, so what is published was always checked.
  await box.getByLabel("Places and times").fill("Anantapur\n05:30 PV\n11:30 Express\n1:15 pm Express\n\nKosigi | కోసిగి\n07:00, 09:30");
  await expect(box.getByRole("button", { name: "Publish these times" })).toHaveCount(0);
  await box.getByRole("button", { name: "Check" }).click();
  await expect(box.getByText(/comes after/)).toHaveCount(0);
  await box.getByRole("button", { name: "Publish these times" }).click();
  await expect(box.getByRole("status")).toContainText("on the site now");

  await page.goto("/guntakal/buses/guntakal-to-anantapur?lang=en");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Guntakal");
  await expect(page.getByTestId("times-from")).toHaveText("From the timetable board at the bus stand");
  await expect(page.getByText("13:15").first()).toBeVisible();

  // Take the test's times off again: other tests look at this town's empty Buses page.
  const { token } = await (await request.post("/api/admin/login", { data: EDITOR })).json();
  for (const slug of ["guntakal-to-anantapur", "guntakal-to-kosigi"]) {
    const off = await request.post(`/api/admin/bus-routes/${slug}/status/draft`, { headers: { Authorization: `Bearer ${token}`, "X-Location": "guntakal" } });
    expect(off.ok()).toBe(true);
  }
});

test("the photo is only shown to read from, and a mistake names its line", async ({ page, request }) => {
  const box = await open(page, request, "/gooty");
  const sent: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET") sent.push(r.url()); });
  await box.getByLabel(/Photo of the board/).setInputFiles({ name: "board.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await expect(box.getByAltText("Photo of the board")).toBeVisible();
  expect(sent).toEqual([]);
  await box.getByLabel("Places and times").fill("Gooty\n25:10 PV");
  await box.getByLabel("Operator").fill("APSRTC");
  await box.getByRole("button", { name: "Check" }).click();
  await expect(box.getByText(/Line 2/)).toBeVisible();
});

test("a new route added in another town starts from that town", async ({ page, request }) => {
  await open(page, request, "/adoni");
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Add route" }).click();
  await expect(page.getByLabel("Address (slug)")).toHaveValue("adoni-to-");
  await expect(page.getByLabel("Where to board")).toHaveValue("Adoni bus station");
});
