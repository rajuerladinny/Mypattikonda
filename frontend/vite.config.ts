import { defineConfig } from "vite";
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

export default defineConfig({
  plugins: [tailwindcss(), react()],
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
