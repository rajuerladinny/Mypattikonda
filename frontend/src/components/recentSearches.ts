/* The last few searches typed on this phone, per town. Kept only here: never sent to the server, and cleared from the
   search box or the "Delete my data" page. */

const KEY = "mana-ooru-recent:", KEEP = 6;

export function recentSearches(town: string): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY + town) ?? "[]");
    return Array.isArray(kept) ? kept.filter((q): q is string => typeof q === "string").slice(0, KEEP) : [];
  } catch { return []; }
}

export function rememberSearch(town: string, typed: string) {
  const q = typed.trim().replace(/\s+/g, " ");
  if (q.length < 2 || q.length > 80 || (q.match(/\d/g)?.length ?? 0) >= 7) return; // a phone number is not worth keeping
  const same = (other: string) => other.toLocaleLowerCase() === q.toLocaleLowerCase();
  try { localStorage.setItem(KEY + town, JSON.stringify([q, ...recentSearches(town).filter((x) => !same(x))].slice(0, KEEP))); } catch { /* private mode */ }
}

export const hasRecentSearches = () => {
  try { return Object.keys(localStorage).some((k) => k.startsWith(KEY)); } catch { return false; }
};

/** One town's searches, or every town's. */
export function clearSearches(town = "") {
  try { for (const k of Object.keys(localStorage)) if (town ? k === KEY + town : k.startsWith(KEY)) localStorage.removeItem(k); } catch { /* nothing kept */ }
}
