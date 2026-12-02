import { useEffect, useRef, useState } from "react";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";

/** "📍 Adoni ▾": switch to another town. Hidden while only one town is live (unless you're viewing a
 *  draft town, so editors can get back). */
export function TownPicker() {
  const { pick, lang } = useLang();
  const { town, towns, choose } = useOoru();
  const [open, setOpen] = useState(false);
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
  const listed = towns.some((t) => t.slug === town.slug);
  if (towns.length < 2 && listed) return null;
  const options = listed ? towns : [town, ...towns];
  const name = (t: { name_en: string; name_te: string }) => (lang === "te" ? t.name_te : t.name_en);
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="flex min-h-11 items-center gap-1 rounded-full border border-clay bg-white px-3 text-sm font-semibold text-ink hover:bg-sand"
        aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}
        aria-label={pick(`Town: ${town.name_en}. Change town`, `ఊరు: ${town.name_te}. ఊరు మార్చండి`)}>
        <span aria-hidden="true">📍</span><span>{pick("Change town", "ఊరు మార్చండి")}</span><span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-64 rounded-2xl border border-clay bg-white p-2 shadow-lift">
          <p className="m-0 px-3 py-2 text-xs font-bold uppercase tracking-wide text-ink-2">{pick("Choose your town", "మీ ఊరు ఎంచుకోండి")}</p>
          <ul className="m-0 list-none p-0">
            {options.map((t) => (
              <li key={t.slug}>
                <button type="button" onClick={() => choose(t.slug)} aria-current={t.slug === town.slug ? "true" : undefined}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left hover:bg-sand ${t.slug === town.slug ? "bg-leaf-50 font-bold" : ""}`}>
                  <span><span className="block text-base">{name(t)}</span>
                    <span className="block text-xs text-ink-2">{lang === "te" ? (t.district_te ?? t.district) + " జిల్లా" : `${t.district} district`}
                      {t.status === "draft" && ` · ${pick("being prepared", "సిద్ధమవుతోంది")}`}</span></span>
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
