import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const api = process.env.API_URL ?? "http://localhost:8000";

/** Libraries change far less often than the app, so they get their own long-cached files: after a
 *  deploy, returning visitors re-download only the app code. Leaflet is not listed: only the map page
 *  imports it, so it stays in that page's chunk. */
const VENDOR: [string, RegExp][] = [
  ["react", /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/],
  ["router", /[\\/]node_modules[\\/](react-router|react-router-dom|@remix-run)[\\/]/],
  ["query", /[\\/]node_modules[\\/]@tanstack[\\/]/],
];

/** The area lists in data/places are shared with the server, which needs the source notes and import batches; the
 *  site doesn't, so they are left out of the bundle (the lists grow with each map-data import). */
const SITE_UNUSED = new Set(["sources", "batch", "acc"]);
/** `?near` keeps the places within NEAR_M of the anchor (and every apartment, so the "Measure distances from"
 *  sheet is complete); `?far` holds the rest, loaded only when a page needs it (5 km, a moved start, search). */
const NEAR_M = 3000;
const isNear = (p: { band: number; category: string }) => p.band <= NEAR_M || p.category === "apartments";

const slimAreaLists: Plugin = {
  name: "slim-area-lists",
  enforce: "pre",
  async resolveId(source, importer, options) {
    // areaData.ts imports the plain file (so Node and the tests read every place); the site gets the near half.
    if (!importer || !/[\\/]areaData\.ts$/.test(importer) || !/[\\/]data[\\/]places[\\/][^\\/?]+\.json$/.test(source)) return null;
    const found = await this.resolve(source, importer, { ...options, skipSelf: true });
    return found && { ...found, id: found.id + "?near" };
  },
  transform(code, id) {
    const m = /[\\/]data[\\/]places[\\/][^\\/?]+\.json(?:\?(near|far))?$/.exec(id);
    if (!m) return null;
    const data = JSON.parse(code);
    if (!Array.isArray(data.places)) return null; // not a place list
    data.notes = [];
    data.places = data.places
      .filter((p: { band: number; category: string }) => !m[1] || (m[1] === "near") === isNear(p))
      .map((p: Record<string, unknown>) => Object.fromEntries(Object.entries(p).filter(([k]) => !SITE_UNUSED.has(k))));
    // With a query Vite no longer treats the file as JSON, so it becomes a module here (JSON.parse is the fastest way
    // for a browser to read a big literal).
    if (m[1]) return { code: `export default JSON.parse(${JSON.stringify(JSON.stringify(data))});`, map: null };
    return { code: JSON.stringify(data), map: null };
  },
};

export default defineConfig({
  plugins: [slimAreaLists, tailwindcss(), react()],
  build: {
    target: "es2020",
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          for (const [name, test] of VENDOR) if (test.test(id)) return name;
          return undefined;
        },
      },
    },
  },
  server: {
    proxy: { "/api": api, "/media": api },
  },
});
