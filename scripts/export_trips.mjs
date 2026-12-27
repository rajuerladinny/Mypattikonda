// Writes data/trips.json from the family trips' own files, so the server can send search engines the same places, hours
// and prices the page shows. Run after changing a stops.ts:  node scripts/export_trips.mjs   (--check: only compare)
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("..", import.meta.url), at = (p) => new URL(p, root);
const KEEP = ["name", "point", "stay", "hours", "weekend", "sunday", "hoursFrom", "closedOn", "ticket", "note", "optional"];
const out = {};
for (const city of ["hyderabad", "visakhapatnam", "bengaluru", "vijayawada"]) {
  const { days } = await import(at(`frontend/src/pages/trip/${city}/stops.ts`));
  const sources = readFileSync(at(`frontend/src/pages/trip/${city}/index.tsx`), "utf8").match(/\bsources:\s*(\[[^\]]*\])/)[1];
  out[city] = {
    sources: JSON.parse(sources.replace(/,\s*\]$/, "]")),
    days: days.map((d) => ({ title: d.title, tip: d.tip, stops: d.stops.map((s) => Object.fromEntries(KEEP.filter((k) => s[k] !== undefined).map((k) => [k, s[k]]))) })),
  };
}
const text = JSON.stringify(out, null, 1) + "\n", file = at("data/trips.json");
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== text) { console.error("data/trips.json is out of date: run node scripts/export_trips.mjs"); process.exit(1); }
} else writeFileSync(file, text);
