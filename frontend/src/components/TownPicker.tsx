import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";

const TownPanel = lazy(() => import("./TownPanel").catch(() => ({ default: () => null }))); // loaded when opened (offlineReady.ts keeps a copy)

/** "📍 Change town ▾": switch to another town, or "Find my town" from the phone's location. Hidden while
 *  only one town is live (unless you're viewing a draft town, so editors can get back).
 *  The location is asked for only when the visitor taps "Find my town", is compared with the town
 *  centres on the phone, and is never sent anywhere or stored. It only suggests; the visitor decides. */
export function TownPicker() {
  const { pick } = useLang();
  const { town, towns } = useOoru();
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  // The home page's "Not your town? Find my town" opens this and looks up the nearest town.
  useEffect(() => {
    const go = () => { setOpen(true); setLook((n) => n + 1); window.scrollTo({ top: 0, behavior: "smooth" }); };
    window.addEventListener("mana:find-town", go);
    return () => window.removeEventListener("mana:find-town", go);
  }, []);
  if (towns.length < 2 && towns.some((t) => t.slug === town.slug)) return null;
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="flex min-h-11 items-center gap-1 whitespace-nowrap rounded-full border border-clay bg-white px-3 text-sm font-semibold text-ink hover:bg-sand"
        aria-haspopup="true" aria-expanded={open} onClick={() => { setLook(0); setOpen(!open); }}
        aria-label={pick(`Town: ${town.name_en}. Change town`, `ఊరు: ${town.name_te}. ఊరు మార్చండి`)}>
        <span aria-hidden="true">📍</span><span>{pick("Change town", "ఊరు మార్చండి")}</span><span aria-hidden="true">▾</span>
      </button>
      {open && <Suspense><TownPanel look={look} close={() => setOpen(false)} /></Suspense>}
    </div>
  );
}
