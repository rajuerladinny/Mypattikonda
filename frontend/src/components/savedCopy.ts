import { useSyncExternalStore } from "react";

/* Which answers on this page came from the phone's saved copy, and how old the oldest is. The service worker marks
   them (X-Saved-Copy); the banner at the top says so, so an old price is never taken for today's. */

const old = new Map<string, number>();
let oldest: number | null = null;
const listeners = new Set<() => void>();
function changed() {
  const next = old.size ? Math.min(...old.values()) : null;
  if (next === oldest) return;
  oldest = next;
  listeners.forEach((f) => f());
}

export function noteAnswer(path: string, res: Response) {
  const mark = res.headers.get("X-Saved-Copy");
  if (mark === null) { if (old.delete(path)) changed(); return; }
  old.set(path, Date.parse(mark) || 0); // 0: saved, but nobody knows when
  changed();
}
export function clearSaved() { old.clear(); changed(); }

export const useOldestSaved = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => oldest, () => null);
