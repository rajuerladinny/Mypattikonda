import { lazy, Suspense, useEffect, useState } from "react";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { withArea } from "./areaStore";
import { nearBox, nearWord } from "./nearWord";

/* The "Find places near you" button of a town's first screen (NearYou.tsx), without its code: that comes with the tap,
   or by itself on a phone that already chose a starting point or lets this site see where it is. A first visit stays light. */
const NearYou = lazy(() => withArea(() => import("./NearYou"))().then((m) => ({ default: m.NearYou })));
const STARTS = "mana-ooru-apartment"; // the saved starting point's key and its event (myApartment.ts)

export function NearDoor() {
  const { lang } = useLang();
  const { slug } = useOoru().town;
  const [open, setOpen] = useState<"" | "look" | "tap">("");
  useEffect(() => {
    let gone = false;
    const look = () => { if (!gone) setOpen((o) => o || "look"); };
    try { if (localStorage.getItem(`${STARTS}:${slug}`) !== null) look(); } catch { /* private mode */ }
    navigator.permissions?.query({ name: "geolocation" as PermissionName }).then((s) => { if (s.state === "granted") look(); }).catch(() => { /* older browser */ });
    window.addEventListener(STARTS, look);
    return () => { gone = true; window.removeEventListener(STARTS, look); };
  }, [slug]);
  const button = (busy: boolean) => <div data-testid="near-you">
    <button type="button" className={`${nearBox} cursor-pointer border-0 text-base`} style={{ fontFamily: "inherit" }} onClick={() => setOpen("tap")} disabled={busy}>
      <span aria-hidden="true">📍</span>{nearWord(busy ? "finding" : "find", lang)}</button></div>;
  return open ? <Suspense fallback={button(open === "tap")}><NearYou tapped={open === "tap"} /></Suspense> : button(false);
}
