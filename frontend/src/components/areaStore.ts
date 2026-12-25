import { IN_APP, withoutHealth } from "../inApp";
import { ooruSlug } from "../ooru";
import type { LocalRow } from "./areaData";

/* The Kodigehalli lists (places within 3 km, opening hours, phones: about 90 KB compressed) are only for Bengaluru.
   They used to come with every page that shows nearby shops, in every city. Now such pages are imported through
   withArea(), which fetches the lists first in Bengaluru and adds nothing elsewhere. areaData.ts and placeDetails.ts
   read this store once, when first imported, so they refuse to start before it is filled. */

export type Area = { area: string; town: string; anchor: { name: string; lat: number; lon: number }; notes: string[]; places: LocalRow[] };
const here = ooruSlug() === "bengaluru";
const store: { filled: boolean; near: Area; details: unknown } = {
  filled: !here, details: {},
  near: { area: "kodigehalli", town: "bengaluru", anchor: { name: "Sowmya Sankalp", lat: 13.004874, lon: 77.730565 }, notes: [], places: [] },
};
let coming: Promise<void> | undefined;

export function filled() {
  if (!store.filled) throw new Error("Import this page through withArea(): the Kodigehalli lists aren't loaded yet.");
  return store;
}

/** Also used by the browser tests, which read the lists from the files themselves. */
export function fillArea(near: unknown, details: unknown) {
  store.near = (IN_APP ? withoutHealth(near) : near) as Area;
  store.details = details;
  store.filled = true;
}

export function areaReady(): Promise<void> {
  if (store.filled) return Promise.resolve();
  return coming ??= Promise.all([import("../../../data/places/kodigehalli.json?near"), import("../../../data/places/details/kodigehalli.json")])
    .then(([near, details]) => fillArea(near.default, details.default)).catch((e) => { coming = undefined; throw e; });
}

export const withArea = <T,>(load: () => Promise<T>) => () => areaReady().then(load);
