import { withOoru } from "../ooru";

export type ShareCard = "prices" | "prices_text" | "morning" | "padham" | "quiz" | "bus" | "holidays" | "wish" | "league" | "channel" | "trip" | "story" | "instagram" | "live" | "directory" | "week";

/** Our links to the family trips and the festival page, by the page they are on (backend: app/taps.py). */
export type LinkName = "home-sim" | "home-sankranti" | "home-shivaratri" | "holidays-shivaratri" | "events-shivaratri" | "home-ugadi" | "holidays-ugadi" | "events-ugadi" | "home-trips" | "holidays-sankranti" | "holidays-trips" | "events-sankranti" | "buses-trips"
  | "trains-trips" | "temples-trips" | "place-add-trip"
  | "visit-route" | "listing-route" | "listing-share"
  | "trip-route" | "trip-share" | "listing-call" | "listing-save" | "listing-correction" | "rentals-empty"
  | "market-open" | "market-missing" | "market-nearby" | "market-pdf" | "market-calc" | "market-alert";

function send(path: string, what: object) {
  const body = JSON.stringify(what);
  try {
    if (navigator.sendBeacon?.(withOoru(path), new Blob([body], { type: "application/json" }))) return;
  } catch { /* fall through */ }
  fetch(withOoru(path), { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
}

/** Count one share of a town card (a number per card per day; nothing about the person is sent). */
export const trackShare = (card: ShareCard) => send("/api/share", { card });

/** Count one tap on one of those links (a number per link per day; nothing about the person is sent). */
export const trackTap = (link: LinkName) => send("/api/stats/tap", { link });
