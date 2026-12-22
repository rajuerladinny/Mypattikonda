/* data/places/<area>.json split by vite.config.ts (slimAreaLists): ?near and ?far load on demand, in Bengaluru only. */
declare module "*.json?near" { const data: { places: unknown[] } & Record<string, unknown>; export default data; }
declare module "*.json?far" { const data: { places: unknown[] } & Record<string, unknown>; export default data; }
