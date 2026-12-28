/* The position this phone remembers for the nearby lists. Kept apart from myApartment.ts, which brings the whole area
   list with it: the "Delete my data" page needs only this. */

export const HERE_ID = "my-location"; // "my location" chosen as the starting point, instead of an apartment

const HERE = "mana-ooru-here:", CHOSEN = "mana-ooru-apartment:", LOCATE = "mana-ooru-locate:"; // LOCATE: how far away this phone was (LocationFirst)
/** "…:<town>" or "…:all": the phone's position is not used there until its owner taps for it again (myApartment.ts). */
export const WAIT_FOR_TAP = "mana-ooru-here-ask:";
const EVENT = "mana-ooru-apartment"; // the lists listen for it (myApartment.ts)

/** Whether this phone remembers where it was, in any town. */
export function remembersLocation(): boolean {
  try { return Object.keys(localStorage).some((k) => k.startsWith(HERE) || k.startsWith(LOCATE)); } catch { return false; }
}

/** Deletes the remembered position in every town, and stops the pages from looking again by themselves. */
export function forgetLocation() {
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith(HERE) || k.startsWith(LOCATE) || (k.startsWith(CHOSEN) && localStorage.getItem(k) === HERE_ID)) localStorage.removeItem(k);
    }
    localStorage.setItem(WAIT_FOR_TAP + "all", "1");
  } catch { /* private mode: nothing was kept */ }
  window.dispatchEvent(new Event(EVENT));
}
