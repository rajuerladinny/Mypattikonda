/* On its own, so that a page outside Bengaluru's lists can use it (see withArea in areaStore.ts). */
// Icon kinds for category keys the shop icons don't know by that name.
const ICON: Record<string, string> = { hospitals: "pharmacy", "tuition-preschools": "school", apartments: "apartment", parks: "park" };
export const categoryIcon = (c: string) => ICON[c] ?? c;
