import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { brotliCompress } from "node:zlib";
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

/** Each script and style is compressed once, at the strongest setting, and served as it is (backend/app/main.py).
 *  Smaller than compressing on every request, and no work for the server. */
const compressed: Plugin = {
  name: "compressed-assets",
  apply: "build",
  async writeBundle({ dir }) {
    const assets = join(dir!, "assets"), pack = promisify(brotliCompress);
    const files = (await readdir(assets)).filter((f) => /\.(js|css|wasm)$/.test(f));
    await Promise.all(files.map(async (f) => writeFile(join(assets, f + ".br"), await pack(await readFile(join(assets, f))))));
  },
};

/** Tells the offline helper (public/sw.js) which release it belongs to. */
const release: Plugin = {
  name: "release-in-service-worker",
  apply: "build",
  async writeBundle({ dir }) {
    const page = await readFile(join(dir!, "index.html"), "utf8"), file = join(dir!, "sw.js"), sw = await readFile(file, "utf8");
    const entry = /<script type="module"[^>]* src="([^"]+)"/.exec(page)?.[1];
    if (!entry || !sw.includes('BUILD = "dev"') || !sw.includes('ENTRY = ""')) throw new Error("sw.js can't be told its release");
    const id = createHash("sha256").update(page).digest("hex").slice(0, 10);
    await writeFile(file, sw.replace('BUILD = "dev"', `BUILD = "${id}"`).replace('ENTRY = ""', `ENTRY = "${entry}"`));
  },
};

export default defineConfig({
  plugins: [slimAreaLists, tailwindcss(), react(), compressed, release],
  build: {
    target: "es2020",
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const list = /[\\/]data[\\/]places[\\/]kodigehalli\.json\?(near|far)$/.exec(id);
          if (list) return `area-${list[1]}`;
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
