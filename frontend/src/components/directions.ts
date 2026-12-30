import type { PlaceCard, TravelInfo } from "../api";
import type { Ooru } from "../ooru";

/** Google Maps' driving route from the town to a place to visit. */
export function directionsUrl(p: PlaceCard, origin: Ooru, travel?: TravelInfo | null) {
  // Coordinates when known; otherwise let Google Maps find the place by name.
  const dest = p.latitude != null && p.longitude != null ? `${p.latitude},${p.longitude}`
    : [p.name_en, p.locality, travel?.district, travel?.state || origin.state].filter(Boolean).join(", ");
  const q = new URLSearchParams({ api: "1", origin: `${origin.name_en}, ${origin.state}`, destination: dest, travelmode: "driving" });
  return `https://www.google.com/maps/dir/?${q}`;
}
