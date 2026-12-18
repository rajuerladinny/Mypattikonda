/* data/places/<area>.json split by vite.config.ts (slimAreaLists): ?near is bundled, ?far loads on demand. */
declare module "*.json?far" { const data: { places: unknown[] } & Record<string, unknown>; export default data; }
