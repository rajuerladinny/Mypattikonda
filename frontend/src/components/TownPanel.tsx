import { useCallback, useEffect, useState, type ReactElement } from "react";
import { useLang } from "../i18n";
import { logoUrl } from "./Logo";
import { districtLine, useOoru, type Ooru } from "../ooru";
import { townName } from "../townName";
import { nearestTown } from "../townOpening";

type Found = { state: "idle" | "finding" | "denied" | "far" } | { state: "near"; town: Ooru; km: number };

/** What "Change town" opens (TownPicker.tsx): "Find my town" and the list. `look` counts the times the page asked it to look by itself. */
export default function TownPanel({ onHome, look, close }: { onHome: boolean; look: number; close: () => void }): ReactElement | null {
  const { pick, lang } = useLang();
  const { town, towns, choose } = useOoru();
  const [found, setFound] = useState<Found>({ state: "idle" });
  const options = towns.some((t) => t.slug === town.slug) ? towns : [town, ...towns];
  const name = (t: Ooru) => (lang === "kn" ? t.name_te : townName(t, lang)); // the list on Kannada pages: each town in its own letters
  const findMe = useCallback(() => {
    if (!("geolocation" in navigator)) { setFound({ state: "denied" }); return; }
    setFound({ state: "finding" });
    navigator.geolocation.getCurrentPosition((pos) => {
      const best = nearestTown(pos.coords, towns);
      setFound(best ? { state: "near", town: best.town, km: Math.round(best.km) } : { state: "far" });
    }, () => setFound({ state: "denied" }), { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 });
  }, [towns]);
  useEffect(() => { if (look) findMe(); }, [look, findMe]);

  return (
    <div data-testid="town-panel" className={`absolute top-full z-30 mt-2 w-72 rounded-2xl border border-clay bg-white p-2 text-ink shadow-lift ${
      onHome ? "left-0 max-h-[min(55svh,28rem)] max-w-full overflow-y-auto overscroll-contain" : "right-0"}`}>
      <div className="px-1 pb-2" aria-live="polite">
        {found.state === "near" ? (
          found.town.slug === town.slug
            ? <p className="m-0 rounded-xl bg-leaf-50 px-3 py-2 text-sm">✓ {pick(`You're in ${town.name_en}.`, `మీరు ${townName(town, "te")}లో ఉన్నారు.`)}</p>
            : <div className="rounded-xl bg-turmeric-50 px-3 py-2 text-sm">
                <p className="m-0">{pick(`You seem to be near ${found.town.name_en} (${found.km} km).`, `మీరు ${townName(found.town, "te")} దగ్గర ఉన్నట్లున్నారు (${found.km} కి.మీ).`)}</p>
                <button type="button" className="btn btn-small mt-2" onClick={() => choose(found.town.slug)}>
                  {pick(`Switch to ${found.town.name_en}`, `${townName(found.town, "te")}కి మారండి`)}</button>
              </div>
        ) : (
          <button type="button" className="flex w-full cursor-pointer items-center gap-2 rounded-xl border-0 bg-transparent px-3 py-2.5 font-[family-name:inherit] text-left text-sm font-semibold text-leaf-700 hover:bg-sand"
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
            <button type="button" onClick={() => { choose(t.slug); if (t.slug === town.slug) close(); }} aria-current={t.slug === town.slug ? "true" : undefined}
              className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border-0 px-3 py-2.5 text-left font-[family-name:inherit] text-ink hover:bg-sand ${t.slug === town.slug ? "bg-leaf-50 font-bold" : "bg-transparent"}`}>
              <span className="flex items-center gap-2.5"><img src={logoUrl(t.slug, t.logo_v)} width={28} height={28} alt="" aria-hidden="true" loading="lazy" />
              <span><span className="block text-base">{name(t)}</span>
                <span className="block text-xs text-ink-2">{districtLine(t, lang)}
                  {t.status === "draft" && ` · ${pick("being prepared", "సిద్ధమవుతోంది")}`}</span></span></span>
              {t.slug === town.slug && <span aria-hidden="true">✓</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>);
}
