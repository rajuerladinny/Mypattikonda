import { expect, test } from "@playwright/test";
import { EDITOR } from "./helpers";

/* The notice at the bus stand opens the form first; an editor can add or remove a time that waits for more phones. */

test("a time sent from the notice waits, and the editor adds or removes it", async ({ page, request }) => {
  const slot = Math.floor(Date.now() / 1000) % 100; // new times in every run: a time already decided is not asked again
  const at = (h: number) => `${String(h + Math.floor(slot / 12)).padStart(2, "0")}:${String((slot % 12) * 5).padStart(2, "0")}`;
  const [good, wrong] = [at(1), at(12)];
  await page.goto("/kurnool/buses?tell=1&lang=en");
  const form = page.locator("section", { has: page.getByRole("heading", { name: "Know a bus time? Add it" }) });
  await expect(form).toHaveCount(1);
  await expect(form).toBeInViewport(); // no scrolling past the stands and stations
  for (const t of [good, wrong]) {
    await form.getByLabel("Bus to").selectOption({ label: "Adoni" });
    await form.getByLabel("Leaves at").fill(t);
    await form.getByRole("button", { name: "Send" }).click();
    await expect(form.getByRole("status")).toContainText("Thank you");
    await expect(form.getByLabel("Leaves at")).toHaveValue(""); // ready for the next bus
  }

  const { token } = await (await request.post("/api/admin/login", { data: EDITOR })).json();
  await page.addInitScript((t) => sessionStorage.setItem("ptk-editor-token", t), token);
  await page.addInitScript(() => { window.print = () => { document.body.dataset.printed = "yes"; }; });
  await page.goto("/kurnool/admin?tab=Bus+routes&lang=en");
  const box = page.getByTestId("bus-tips");
  await box.getByRole("button", { name: `Add to the timetable: Adoni ${good}` }).click();
  await expect(box.getByRole("status")).toContainText(`Adoni ${good}: added`);
  page.once("dialog", (d) => d.accept());
  await box.getByRole("button", { name: `Wrong, remove: Adoni ${wrong}` }).click();
  await expect(box.getByRole("status")).toContainText(`Adoni ${wrong}: removed`);

  await page.getByRole("button", { name: "Notice for the bus stand" }).click();
  await page.getByRole("button", { name: "Print the notice" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  await expect(page.locator(".bus-notice-sheet .bus-notice")).toHaveCount(2);
  await expect(page.locator(".bus-notice-sheet img").first()).toHaveAttribute("src", /tell%3D1/);

  const headers = { Authorization: `Bearer ${token}`, "X-Location": "kurnool" };
  for (const r of await (await request.get("/api/admin/bus-routes", { headers })).json())
    if (r.status === "published") expect((await request.post(`/api/admin/bus-routes/${r.slug}/status/draft`, { headers })).ok()).toBe(true);
  // Kurnool has no bus times again, as other tests expect.
});
