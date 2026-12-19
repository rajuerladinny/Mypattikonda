import details from "../../../data/places/details/kodigehalli.json" with { type: "json" };
import { openLabel } from "./openingHours";

/* Opening hours and phone numbers for Kodigehalli places, from OpenStreetMap (hours, phones) and Overture Maps
   (phones) only, made by scripts/place_details.py. A place without a record simply shows no badge and no Call. */

type Detail = { hours?: string; phone?: string; src: "osm" | "overture" };
const ALL = details as Record<string, Detail>;

export const phoneOf = (id: string): string | undefined => ALL[id]?.phone;
export const hoursOf = (id: string): string | undefined => ALL[id]?.hours;
export const openNow = (id: string, kn: boolean) => openLabel(ALL[id]?.hours, kn);
/** Shown as 080 1234 5678 / 98450 12345, dialled as +91… */
export const phoneText = (p: string) => {
  const d = p.replace(/^\+91/, "");
  return /^[6-9]/.test(d) ? `${d.slice(0, 5)} ${d.slice(5)}` : `0${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}`;
};
