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
const slimAreaLists: Plugin = {
  name: "slim-area-lists",
  enforce: "pre",
  transform(code, id) {
    if (!/[\\/]data[\\/]places[\\/][^\\/]+\.json$/.test(id)) return null;
    const data = JSON.parse(code);
    data.notes = [];
    data.places = data.places.map((p: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(p).filter(([k]) => !SITE_UNUSED.has(k))));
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
