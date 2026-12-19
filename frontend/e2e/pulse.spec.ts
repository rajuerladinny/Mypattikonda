import { test, expect } from "@playwright/test";
test("pulse compares consecutive published weeks only and never submits a request automatically", async ({
  page,
}) => {
  const writes: string[] = [];
  await page.route("**/api/neighbour-needs**", (r) => {
    const url = new URL(r.request().url());
    if (r.request().method() !== "GET") writes.push(r.request().method());
    const radius = url.searchParams.get("radius");
    const weeks = [
      "2026-10-19",
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
      "2026-12-07",
    ];
    const history = [4, 6, 7, 5, 8, 9, 8, 12].map((count, i) => ({
      week: weeks[i],
      category: "pharmacies",
      count,
    }));
    const needs = [
      { category: "pharmacies", count: 14 },
      { category: "schools", count: 9 },
      { category: "kirana", count: 6 },
      { category: "colleges", count: 2 },
    ];
    const updates = [
      { name: "Demo Pharmacy", kind: "confirmed" },
      { name: "Demo School", kind: "pin" },
    ].map((u, i) => ({
      ...u,
      id: "demo-" + i,
      lat: 13.005,
      lon: 77.73,
      day: "2026-12-18",
      area: "Kodigehalli",
    }));
    return r.fulfill({
      json: {
        week: "2026-12-14",
        through: "2026-12-20",
        as_of: "2026-12-19T15:00:00Z",
        needs: radius === "3" ? needs : [],
        history: radius === "1" ? [] : radius === "5" ? history.filter((_, i) => i !== 6) : history,
        updates: radius === "3" ? updates : [],
      },
    });
  });
  await page.goto("/bengaluru/neighbourhood?tab=home&lang=en");
  await page.getByRole("button", { name: /Neighbourhood Pulse/ }).click();
  const pulse = page.locator(".pulse");
  await expect(pulse.locator(".pu-delta")).toContainText("+4");
  await expect(pulse.locator(".pu-row")).toHaveCount(3);
  await expect(pulse.locator(".pu-bars li")).toHaveCount(8);
  await expect(pulse.getByRole("link", { name: /Demo Pharmacy/ })).toHaveAttribute(
    "href",
    /google.com\/maps/,
  );
  await expect(pulse).toContainText("Pin updated");
  await pulse.getByText("1 km", { exact: true }).click();
  await expect(pulse).toContainText("Your first chart");
  await expect(pulse.locator("[aria-current=date]")).toContainText("19");
  await expect(pulse).not.toContainText("Demo Pharmacy");
  await pulse.getByText("5 km", { exact: true }).click();
  await expect(pulse).toContainText("Two consecutive");
  await expect(pulse).not.toContainText("+4");
  await pulse.locator(".pu-ask .pu-change").first().click();
  await expect(page.locator(".radar select")).toHaveValue("pharmacies");
  expect(writes).toHaveLength(0);
});
