import type { PlaceCard } from "../api";

export type SearchPoint = { id?: string; name: string; lat?: number; lon?: number };

export function directoryPoints(cards: PlaceCard[]): SearchPoint[] {
  return cards.flatMap(card => [card.name_en, card.name_te].flatMap(name =>
    name && card.latitude != null && card.longitude != null
      ? [{ name, lat: card.latitude, lon: card.longitude }] : []));
}

const normal = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

// IDs belong to the map data only. A directory entry needs both a matching
// name and a close pin. Never merge branches by brand name alone.
export function alreadyShown(row: SearchPoint, shown: SearchPoint[]) {
  return shown.some(other => {
    if (row.id && row.id === other.id) return true;
    if (row.lat == null || other.lat == null || row.lon == null || other.lon == null) return false;
    const name = normal(row.name);
    if (!name || name !== normal(other.name)) return false;
    const east = (other.lon - row.lon) * Math.cos(row.lat * Math.PI / 180);
    return Math.hypot(other.lat - row.lat, east) * 111195 <= 50;
  });
}
