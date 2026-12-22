import { test, expect } from "@playwright/test";

/* "Use my location": the server is only ever sent the phone's position rounded to about 100 m (3 decimals), and the
   distances shown are still measured from the exact position. */
const row = (id: string, name: string, lat: number, dist: number) => ({ id, name, category: "pharmacies", type: "pharmacy", list: "retail", area: "Sample Road",
  lat, lon: 77.600449, pos: "osm", acc: null, dist, band: 250, curated: false });

for (const at of ["/bengaluru/map?pilot=kodigehalli&lang=en&radius=3&category=pharmacies", "/bengaluru/neighbourhood?lang=en", "/pattikonda/map?lang=en"]) {
  test("only a rounded position is sent from " + at.split("?")[0], async ({ page, context }) => {
    const here = at.startsWith("/pattikonda") ? { latitude: 15.402449, longitude: 77.521449 } : { latitude: 12.970449, longitude: 77.600449 };
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ ...here, accuracy: 10 });
    await page.route("https://tile.openstreetmap.org/**", r => r.abort());
    const near = row("near", "Sample near", 12.970899, 120), next = row("next", "Sample next", 12.9695, 60); // from the rounded point "next" looks nearer
    await page.route("**/api/nearby/summary?*", r => r.fulfill({ json: { counts: { pharmacies: 2 }, nearest: { pharmacies: next }, total: 2, covered: true } }));
    await page.route(/\/api\/nearby\?/, r => r.fulfill({ json: { places: [next, near] } }));
    if (at.startsWith("/bengaluru")) await page.addInitScript(p => {
      localStorage.setItem("mana-ooru-apartment:bengaluru", "my-location");
      localStorage.setItem("mana-ooru-here:bengaluru", JSON.stringify({ lat: p.latitude, lon: p.longitude }));
    }, here);
    const sent: string[] = [];
    page.on("request", r => { if (r.url().includes("/api/")) sent.push(r.url() + " " + (r.postData() ?? "")); });
    await page.goto(at);
    if (at.startsWith("/pattikonda")) await page.getByRole("button", { name: /Near me/ }).click();
    else if (at.includes("/map")) await expect(page.locator(".near-retail article").first()).toContainText("Sample near");
    const rounded = String(+here.latitude.toFixed(3));
    await expect.poll(() => sent.filter(u => new RegExp(`lat=${rounded}(&|$|\\s)`).test(u)).length).toBeGreaterThan(0);
    await page.waitForLoadState("networkidle");
    expect(sent.filter(u => u.includes(rounded + "4") || u.includes(here.longitude.toFixed(4)))).toEqual([]);
  });
}
