import details from "../../../data/places/details/kodigehalli.json" with { type: "json" };
import { openLabel } from "./openingHours";

/* Opening hours, phone numbers and food details for Kodigehalli places, from OpenStreetMap and Overture Maps only
   (food details may also come from what a place's own name says outright), made by scripts/place_details.py.
   A place without a record simply shows no badge, no Call and no veg mark. */

export type Diet = "veg" | "both" | "veg-options" | "non-veg";
type Detail = { hours?: string; phone?: string; src?: "osm" | "overture"; diet?: Diet; food?: string[]; fsrc?: string };
const ALL = details as Record<string, Detail>;

export const phoneOf = (id: string): string | undefined => ALL[id]?.phone;
export const hoursOf = (id: string): string | undefined => ALL[id]?.hours;
export const openNow = (id: string, kn: boolean) => openLabel(ALL[id]?.hours, kn);
/** Shown as 080 1234 5678 / 98450 12345, dialled as +91… */
export const phoneText = (p: string) => {
  const d = p.replace(/^\+91/, "");
  return /^[6-9]/.test(d) ? `${d.slice(0, 5)} ${d.slice(5)}` : `0${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}`;
};

export const dietOf = (id: string): Diet | undefined => ALL[id]?.diet;
export const foodOf = (id: string): string[] => ALL[id]?.food ?? [];

/** [English, Kannada] for the veg mark. */
export const DIET_TEXT: Record<Diet, [string, string]> = {
  veg: ["Pure veg", "ಶುದ್ಧ ಸಸ್ಯಾಹಾರ"],
  both: ["Veg & non-veg", "ಸಸ್ಯ ಮತ್ತು ಮಾಂಸಾಹಾರ"],
  "veg-options": ["Veg options", "ಸಸ್ಯಾಹಾರ ಲಭ್ಯ"],
  "non-veg": ["Non-veg", "ಮಾಂಸಾಹಾರ"],
};

/** [English, Kannada] for each kind of food the script writes. */
export const FOOD_TEXT: Record<string, [string, string]> = {
  south_indian: ["South Indian", "ದಕ್ಷಿಣ ಭಾರತೀಯ"], north_indian: ["North Indian", "ಉತ್ತರ ಭಾರತೀಯ"],
  indian: ["Indian", "ಭಾರತೀಯ"], andhra: ["Andhra", "ಆಂಧ್ರ"], kerala: ["Kerala", "ಕೇರಳ"],
  biryani: ["Biryani", "ಬಿರಿಯಾನಿ"], chinese: ["Chinese", "ಚೈನೀಸ್"], asian: ["Asian", "ಏಷ್ಯನ್"],
  pizza: ["Pizza", "ಪಿಜ್ಜಾ"], burger: ["Burgers", "ಬರ್ಗರ್"], fast_food: ["Fast food", "ಫಾಸ್ಟ್ ಫುಡ್"],
  chaat: ["Chaat", "ಚಾಟ್"], shawarma: ["Shawarma", "ಶವರ್ಮಾ"], kebab: ["Kebabs", "ಕಬಾಬ್"],
  arabian: ["Arabian", "ಅರೇಬಿಯನ್"], momos: ["Momos", "ಮೊಮೊಸ್"], chicken: ["Chicken", "ಚಿಕನ್"],
  seafood: ["Seafood", "ಸೀಫುಡ್"], barbecue: ["Barbecue", "ಬಾರ್ಬೆಕ್ಯೂ"], bar_grill: ["Bar & grill", "ಬಾರ್ ಮತ್ತು ಗ್ರಿಲ್"],
  italian: ["Italian", "ಇಟಾಲಿಯನ್"], mexican: ["Mexican", "ಮೆಕ್ಸಿಕನ್"], japanese: ["Japanese", "ಜಪಾನೀಸ್"],
  korean: ["Korean", "ಕೊರಿಯನ್"], thai: ["Thai", "ಥಾಯ್"], continental: ["Continental", "ಕಾಂಟಿನೆಂಟಲ್"],
  coffee: ["Coffee", "ಕಾಫಿ"], tea: ["Tea", "ಟೀ"], juice: ["Juice", "ಜ್ಯೂಸ್"], ice_cream: ["Ice cream", "ಐಸ್ ಕ್ರೀಮ್"],
  desserts: ["Desserts", "ಡೆಸರ್ಟ್"], cakes: ["Cakes", "ಕೇಕ್"], sweets: ["Sweets", "ಸಿಹಿತಿಂಡಿ"],
  sandwich: ["Sandwiches", "ಸ್ಯಾಂಡ್‌ವಿಚ್"], rolls: ["Rolls", "ರೋಲ್ಸ್"], breakfast: ["Breakfast", "ಬೆಳಗಿನ ಉಪಾಹಾರ"],
  buffet: ["Buffet", "ಬಫೆ"],
};
export const foodText = (k: string, kn: boolean) => FOOD_TEXT[k]?.[kn ? 1 : 0] ?? k.replace(/_/g, " ");

/** Food filter chips: "veg" keeps pure-veg places, "non-veg" places that serve meat, anything else is a kind of food. */
export const matchesFood = (id: string, pick: string) =>
  pick === "veg" ? ALL[id]?.diet === "veg"
    : pick === "non-veg" ? ALL[id]?.diet === "non-veg" || ALL[id]?.diet === "both"
    : foodOf(id).includes(pick);
