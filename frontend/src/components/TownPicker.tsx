import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";

const TownPanel = lazy(() => import("./TownPanel").catch(() => ({ default: () => null }))); // loaded when opened (offlineReady.ts keeps a copy)

/** "📍 Change town ▾": switch to another town, or "Find my town" from the phone's location. Hidden while
 *  only one town is live (unless you're viewing a draft town, so editors can get back).
 *  The location is asked for only when the visitor taps "Find my town", is compared with the town
 *  centres on the phone, and is never sent anywhere or stored. It only suggests; the visitor decides. */
export function TownPicker({ onHome = false }: { onHome?: boolean }) {
  const { lang, pick } = useLang();
  const { town, towns } = useOoru();
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        setOpen(false);
        if (onHome) trigger.current?.focus();
      } else if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [onHome, open]);
  // The Android welcome screen can open the navigation picker and look for a town.
  useEffect(() => {
    if (onHome) return;
    const go = () => { setOpen(true); setLook((n) => n + 1); window.scrollTo({ top: 0, behavior: "smooth" }); };
    window.addEventListener("mana:find-town", go);
    return () => window.removeEventListener("mana:find-town", go);
  }, [onHome]);
  if (towns.length < 2 && towns.some((t) => t.slug === town.slug)) return null;
  const label = onHome
    ? lang === "kn" ? "ಊರು ಬದಲಿಸಿ" : pick(town.kind === "city" ? "Change city" : "Change town", "ఊరు మార్చండి")
    : pick("Change town", "ఊరు మార్చండి");
  return (
    <div className={onHome ? "shrink-0" : "relative"} ref={ref}>
      <button ref={trigger} type="button" className={onHome
        ? "town-hint m-0 inline-flex min-h-11 items-center gap-1 whitespace-nowrap px-2"
        : "flex min-h-11 items-center gap-1 whitespace-nowrap rounded-full border border-clay bg-white px-3 text-sm font-semibold text-ink hover:bg-sand"}
        aria-expanded={open} onClick={() => { setLook(0); setOpen(!open); }}
        aria-label={onHome ? undefined : pick(`Town: ${town.name_en}. Change town`, `ఊరు: ${town.name_te}. ఊరు మార్చండి`)}>
        {!onHome && <span aria-hidden="true">📍</span>}<span>{label}</span><span aria-hidden="true">▾</span>
      </button>
      {open && <Suspense><TownPanel onHome={onHome} look={look} close={() => setOpen(false)} /></Suspense>}
    </div>
  );
}
