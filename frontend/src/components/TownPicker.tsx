import { useEffect, useRef, useState } from "react";
import { useLang } from "../i18n";
import { logoUrl } from "./Logo";
import { districtLine, kmBetween, useOoru, type Ooru } from "../ooru";

/** Beyond this distance a town isn't "near you" (Bengaluru's limits reach about 25 km from its centre). */
const NEAR_KM = 40;

type Found = { state: "idle" | "finding" | "denied" | "far" } | { state: "near"; town: Ooru; km: number };

/** "📍 Change town ▾": switch to another town, or "Find my town" from the phone's location. Hidden while
 *  only one town is live (unless you're viewing a draft town, so editors can get back).
 *  The location is asked for only when the visitor taps "Find my town", is compared with the town
 *  centres on the phone, and is never sent anywhere or stored. It only suggests; the visitor decides. */
export function TownPicker() {
  const { pick, lang } = useLang();
  const { town, towns, choose } = useOoru();
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Found>({ state: "idle" });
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
    const go = () => { setOpen(true); findMeRef.current?.(); window.scrollTo({ top: 0, behavior: "smooth" }); };
    window.addEventListener("mana:find-town", go);
    return () => window.removeEventListener("mana:find-town", go);
  }, []);
  const findMeRef = useRef<(() => void) | null>(null);
  const listed = towns.some((t) => t.slug === town.slug);
  if (towns.length < 2 && listed) return null;
  const options = listed ? towns : [town, ...towns];
  const name = (t: Ooru) => (lang === "en" ? t.name_en : t.name_te);

  const findMe = () => {
    if (!("geolocation" in navigator)) { setFound({ state: "denied" }); return; }
    setFound({ state: "finding" });
    navigator.geolocation.getCurrentPosition((pos) => {
      const me = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      const best = towns.filter((t) => t.latitude != null && t.longitude != null)
        .map((t) => ({ town: t, km: kmBetween(me, { latitude: t.latitude!, longitude: t.longitude! }) }))
        .sort((a, b) => a.km - b.km)[0];
      setFound(best && best.km <= NEAR_KM ? { state: "near", town: best.town, km: Math.round(best.km) } : { state: "far" });
    }, () => setFound({ state: "denied" }), { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 });
  };

  findMeRef.current = findMe;
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="flex min-h-11 items-center gap-1 whitespace-nowrap rounded-full border border-clay bg-white px-3 text-sm font-semibold text-ink hover:bg-sand"
        aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}
        aria-label={pick(`Town: ${town.name_en}. Change town`, `ఊరు: ${town.name_te}. ఊరు మార్చండి`)}>
        <span aria-hidden="true">📍</span><span>{pick("Change town", "ఊరు మార్చండి")}</span><span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-72 rounded-2xl border border-clay bg-white p-2 shadow-lift">
          <div className="px-1 pb-2" aria-live="polite">
            {found.state === "near" ? (
              found.town.slug === town.slug
                ? <p className="m-0 rounded-xl bg-leaf-50 px-3 py-2 text-sm">✓ {pick(`You're in ${town.name_en}.`, `మీరు ${town.name_te}లో ఉన్నారు.`)}</p>
                : <div className="rounded-xl bg-turmeric-50 px-3 py-2 text-sm">
                    <p className="m-0">{pick(`You seem to be near ${found.town.name_en} (${found.km} km).`, `మీరు ${found.town.name_te} దగ్గర ఉన్నట్లున్నారు (${found.km} కి.మీ).`)}</p>
                    <button type="button" className="btn btn-small mt-2" onClick={() => choose(found.town.slug)}>
                      {pick(`Switch to ${found.town.name_en}`, `${found.town.name_te}కి మారండి`)}</button>
                  </div>
            ) : (
              <button type="button" className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-leaf-700 hover:bg-sand"
                onClick={findMe} disabled={found.state === "finding"}>
                <span aria-hidden="true">🧭</span>{found.state === "finding" ? pick("Finding your town…", "మీ ఊరు వెతుకుతోంది…") : pick("Find my town", "నా ఊరు కనుగొను")}
              </button>
            )}
            {found.state === "denied" && <p className="m-0 px-3 text-xs text-ink-2">{pick("Location is off or not allowed. Choose your town below.", "లొకేషన్ ఆఫ్‌లో ఉంది. కింద మీ ఊరు ఎంచుకోండి.")}</p>}
            {found.state === "far" && <p className="m-0 px-3 text-xs text-ink-2">{pick("None of our towns is near you yet. Choose one below.", "మీ దగ్గర మా ఊరు ఇంకా లేదు. కింద ఒకటి ఎంచుకోండి.")}</p>}
            {found.state === "idle" && <p className="m-0 px-3 text-xs text-ink-2">{pick("Your location stays on your phone.", "మీ లొకేషన్ మీ ఫోన్‌లోనే ఉంటుంది.")}</p>}
          </div>
          <p className="m-0 border-t border-clay px-3 pb-2 pt-3 text-xs font-bold uppercase tracking-wide text-ink-2">{pick("Choose your town", "మీ ఊరు ఎంచుకోండి")}</p>
          <ul className="m-0 list-none p-0">
            {options.map((t) => (
              <li key={t.slug}>
                <button type="button" onClick={() => choose(t.slug)} aria-current={t.slug === town.slug ? "true" : undefined}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left hover:bg-sand ${t.slug === town.slug ? "bg-leaf-50 font-bold" : ""}`}>
                  <span className="flex items-center gap-2.5"><img src={logoUrl(t.slug, t.logo_v)} width={28} height={28} alt="" aria-hidden="true" loading="lazy" />
                  <span><span className="block text-base">{name(t)}</span>
                    <span className="block text-xs text-ink-2">{districtLine(t, lang)}
                      {t.status === "draft" && ` · ${pick("being prepared", "సిద్ధమవుతోంది")}`}</span></span></span>
                  {t.slug === town.slug && <span aria-hidden="true">✓</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
