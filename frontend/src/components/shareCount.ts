import { withOoru } from "../ooru";

export type ShareCard = "prices" | "prices_text" | "morning" | "padham" | "quiz" | "bus" | "holidays" | "wish" | "league" | "channel" | "trip" | "story" | "instagram" | "live" | "directory" | "week";

/** Count one share of a town card (a number per card per day; nothing about the person is sent). */
export function trackShare(card: ShareCard) {
  const body = JSON.stringify({ card });
  try {
    if (navigator.sendBeacon?.(withOoru("/api/share"), new Blob([body], { type: "application/json" }))) return;
  } catch { /* fall through */ }
  fetch(withOoru("/api/share"), { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
}
