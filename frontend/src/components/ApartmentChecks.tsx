import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { editorToken, request } from "../api";
import { contestDevice } from "./contest";
import { useLang } from "../i18n";
import { ANCHOR, hasPosition, metresBetween, refreshPositions } from "./myApartment";
import { categoryIcon } from "./categoryIcon";
import { categoryLabel, useStart } from "./PilotStart";
import { ShopIcon } from "./ShopIcon";

/* Places waiting for residents to check them. Apartments: the map data files them under another category (often a
   "historic site" or a "real estate" business) and only their names say apartment (scripts/area_import.py --rescue).
   Shops: map data the import is less sure of (--fill), or shops residents added. When three phones agree a place
   joins the lists by itself; an editor's answer decides at once. Two tabs keep the apartments from being buried
   under hundreds of shops, and everything is measured from the resident's own starting point, nearest first. */

type Tab = "apartments" | "shops";
const isShop = (p: AreaCheck) => !!p.category && p.category !== "apartments";
const firstTab = (): Tab | null => {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search).get("checks");
  if (q === "shops" || q === "apartments") return q;
  return window.location.hash === "#apartments" || new URLSearchParams(window.location.search).has("apartment") ? "apartments" : null;
};

export type AreaCheck = { id: string; name: string; locality: string; band: number; lat: number | null; lon: number | null; map_url: string | null; yes: number; no: number; added?: boolean; category?: string };
export type AreaChecksData = { area: string; places: AreaCheck[]; waiting: number; needed: number; credit?: string };

export const areaChecks = (area = "kodigehalli") =>
  request<AreaChecksData>("/area-checks", { params: { area, device: contestDevice() } });
export const useAreaChecks = (area = "kodigehalli", enabled = true) =>
  useQuery({ queryKey: ["area-checks", area], queryFn: () => areaChecks(area), staleTime: 5 * 60_000, retry: false, enabled });

const km = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(m % 1000 ? 2 : 0).replace(/0$/, "")} km`);

export function ApartmentChecks({ area = "kodigehalli" }: { area?: string }) {
  const { lang } = useLang();
  const t = (en: string, kn: string) => (lang === "kn" ? kn : en);
  const qc = useQueryClient();
  const q = useAreaChecks(area);
  const [shown, setShown] = useState(5);
  const [tab, setTab] = useState<Tab | null>(firstTab);
  const [cat, setCat] = useState("");
  const [home] = useStart();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [last, setLast] = useState("");
  const m = useMutation({
    mutationFn: ({ id, answer }: { id: string; answer: "yes" | "no" }) =>
      request<{ result: "confirmed" | "hidden" | null; by?: string }>(`/area-checks/${encodeURIComponent(id)}`, { body: { device: contestDevice(), answer, area }, auth: !!editorToken.get() }),
    onSuccess: (r, v) => {
      const name = q.data?.places.find((p) => p.id === v.id)?.name ?? "";
      const shop = q.data?.places.find((p) => p.id === v.id)?.category;
      const isApt = !shop || shop === "apartments";
      setLast(r.result === "confirmed" ? (isApt ? t(`Thanks! ${name} is now in the apartment list.`, `ಧನ್ಯವಾದ! ${name} ಈಗ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಪಟ್ಟಿಯಲ್ಲಿದೆ.`)
          : t(`Thanks! ${name} is now on the list.`, `ಧನ್ಯವಾದ! ${name} ಈಗ ಪಟ್ಟಿಯಲ್ಲಿದೆ.`))
        : r.result === "hidden" ? (isApt ? t(`Thanks! Enough people said ${name} isn't an apartment there, so it won't be shown.`, `ಧನ್ಯವಾದ! ${name} ಅಲ್ಲಿ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಅಲ್ಲ ಎಂದು ಸಾಕಷ್ಟು ಜನ ಹೇಳಿದರು, ಆದ್ದರಿಂದ ತೋರಿಸುವುದಿಲ್ಲ.`)
          : t(`Thanks! Enough people said ${name} isn't there, so it won't be shown.`, `ಧನ್ಯವಾದ! ${name} ಅಲ್ಲಿ ಇಲ್ಲ ಎಂದು ಸಾಕಷ್ಟು ಜನ ಹೇಳಿದರು, ಆದ್ದರಿಂದ ತೋರಿಸುವುದಿಲ್ಲ.`))
          : t("Thanks! Your answer is counted.", "ಧನ್ಯವಾದ! ನಿಮ್ಮ ಉತ್ತರ ಎಣಿಕೆಯಾಗಿದೆ."));
      if (r.result === "confirmed") void refreshPositions();
      void qc.invalidateQueries({ queryKey: ["area-checks", area] });
    },
  });
  const kn = lang === "kn";
  const from = hasPosition(home) ? home : ANCHOR;
  const fromName = from.id === ANCHOR.id ? (kn ? "ಸೌಮ್ಯ ಸಂಕಲ್ಪ್" : "Sowmya Sankalp") : home.name;
  // Measured from the resident's starting point when both have a position; otherwise the list's band from Sowmya Sankalp.
  const metres = (p: AreaCheck) => (from.id !== ANCHOR.id && p.lat != null && p.lon != null
    ? Math.round(metresBetween(from, { lat: p.lat, lon: p.lon }) / 50) * 50 || 50 : p.band);
  const open = (q.data?.places ?? []).filter((p) => !skipped.includes(p.id));
  const apartments = open.filter((p) => !isShop(p));
  const shopRows = open.filter(isShop);
  const current: Tab = tab ?? (apartments.length || !shopRows.length ? "apartments" : "shops");
  const cats = [...new Set(shopRows.map((p) => p.category!))]
    .map((c) => [c, shopRows.filter((p) => p.category === c).length] as const).sort((a, b) => b[1] - a[1]);
  const places = (current === "apartments" ? apartments : shopRows.filter((p) => !cat || p.category === cat))
    .map((p) => ({ ...p, m: metres(p) })).sort((a, b) => a.m - b.m || a.name.localeCompare(b.name));
  const pick = (next: Tab) => { setTab(next); setCat(""); setShown(5); };
  const box = useRef<HTMLElement>(null);
  const ready = Boolean(q.data?.waiting);
  useEffect(() => { // arriving from "Can't find your apartment?" in the picker
    if (ready && window.location.hash === "#apartments") box.current?.scrollIntoView({ block: "start" });
  }, [ready]);
  if (!q.data || (!q.data.waiting && !last)) return null;
  const shops = (q.data.places ?? []).some(isShop);
  return (
    <section ref={box} className="panel apt-checks" id="apartments" aria-labelledby="apt-checks-title" data-testid="apartment-checks">
      <h2 id="apt-checks-title">{shops ? t("Apartments and shops waiting for a check", "ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿರುವ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಮತ್ತು ಅಂಗಡಿಗಳು") : t("Apartments waiting for a check", "ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿರುವ ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಳು")} <span className="aptc-count">{q.data.waiting}</span></h2>
      {shops && <div className="aptc-tabs" role="group" aria-label={t("What to check", "ಏನು ಪರಿಶೀಲಿಸಬೇಕು")}>
        {([["apartments", t("Apartments", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಳು"), apartments.length], ["shops", t("Shops & services", "ಅಂಗಡಿ ಮತ್ತು ಸೇವೆಗಳು"), shopRows.length]] as const).map(([k, name, n]) => (
          <button key={k} type="button" className="aptc-tab" aria-pressed={current === k} data-testid="checks-tab" data-kind={k} onClick={() => pick(k)}>
            {name} <span className="aptc-tab-n">{n}</span>
          </button>))}
      </div>}
      <p className="small muted">{current === "apartments"
        ? t(`The map data lists these names near Kodigehalli but files them as a business or a "historic site". Is it an apartment, there? When ${q.data.needed} people agree, it joins the apartment list by itself.`,
          `ನಕ್ಷೆಯ ಮಾಹಿತಿ ಈ ಹೆಸರುಗಳನ್ನು ಕೊಡಿಗೇಹಳ್ಳಿ ಹತ್ತಿರ ತೋರಿಸುತ್ತದೆ, ಆದರೆ ವ್ಯಾಪಾರ ಅಥವಾ "ಐತಿಹಾಸಿಕ ಸ್ಥಳ" ಎಂದು. ಇದು ಅಲ್ಲಿರುವ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹೌದೇ? ${q.data.needed} ಜನ ಒಪ್ಪಿದರೆ, ಅದು ತಾನಾಗಿಯೇ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಪಟ್ಟಿಗೆ ಸೇರುತ್ತದೆ.`)
        : t(`Shops the map data isn't sure about, and shops neighbours added. Is it there? When ${q.data.needed} people agree, it joins the lists by itself.`,
          `ನಕ್ಷೆಯ ಮಾಹಿತಿಗೆ ಖಚಿತವಿಲ್ಲದ ಅಂಗಡಿಗಳು ಮತ್ತು ನೆರೆಯವರು ಸೇರಿಸಿದ ಅಂಗಡಿಗಳು. ಅದು ಅಲ್ಲಿದೆಯೇ? ${q.data.needed} ಜನ ಒಪ್ಪಿದರೆ, ಅದು ತಾನಾಗಿಯೇ ಪಟ್ಟಿಗೆ ಸೇರುತ್ತದೆ.`)}
        {" "}<strong>{t(`Nearest to ${fromName} first.`, `${fromName}ಗೆ ಹತ್ತಿರದವು ಮೊದಲು.`)}</strong></p>
      {current === "shops" && cats.length > 1 && <div className="aptc-cats" role="group" aria-label={t("Kind of shop", "ಅಂಗಡಿಯ ಬಗೆ")}>
        <button type="button" className="aptc-cat" aria-pressed={!cat} data-testid="checks-cat" onClick={() => { setCat(""); setShown(5); }}>{t("All", "ಎಲ್ಲಾ")}</button>
        {cats.map(([c, n]) => (
          <button key={c} type="button" className="aptc-cat" aria-pressed={cat === c} data-testid="checks-cat" data-cat={c} onClick={() => { setCat(c); setShown(5); }}>
            <ShopIcon kind={categoryIcon(c)} /> {categoryLabel(c, kn)} <span className="aptc-tab-n">{n}</span>
          </button>))}
      </div>}
      {editorToken.get() && <p className="small"><strong>{t("You're signed in as an editor: your answer decides at once.", "ನೀವು ಸಂಪಾದಕರಾಗಿ ಲಾಗಿನ್ ಆಗಿದ್ದೀರಿ: ನಿಮ್ಮ ಉತ್ತರ ತಕ್ಷಣ ನಿರ್ಧರಿಸುತ್ತದೆ.")}</strong></p>}
      {last && <p className="notice notice-info" role="status">{last}</p>}
      {!places.length && <p className="small">{t("You've answered them all. Thank you!", "ನೀವು ಎಲ್ಲಕ್ಕೂ ಉತ್ತರಿಸಿದ್ದೀರಿ. ಧನ್ಯವಾದ!")}</p>}
      <ul className="aptc-list">
        {places.slice(0, shown).map((p) => (
          <li key={p.id} className="aptc-card" data-testid="apartment-check">
            <div className="aptc-head">
              <strong>{p.name}{p.added && <small className="aptc-added">{t("Added by a resident", "ನಿವಾಸಿ ಸೇರಿಸಿದ್ದು")}</small>}
                {isShop(p) && <small className="aptc-added">{categoryLabel(p.category!, kn)}</small>}</strong>
              <span className="apt-dist">≈ {km(p.m)}</span>
            </div>
            <p className="small muted">{t(`About ${km(p.m)} from ${fromName}`, `${fromName}ನಿಂದ ಸುಮಾರು ${km(p.m)}`)}
              {p.map_url && <> · <a href={p.map_url} target="_blank" rel="noopener noreferrer">{t("See it on the map", "ನಕ್ಷೆಯಲ್ಲಿ ನೋಡಿ")}</a></>}
              {p.yes + p.no > 0 && <> · {t(`${p.yes} yes, ${p.no} no so far`, `ಇದುವರೆಗೆ ${p.yes} ಹೌದು, ${p.no} ಇಲ್ಲ`)}</>}</p>
            <div className="btn-row">
              <button className="btn" disabled={m.isPending} onClick={() => m.mutate({ id: p.id, answer: "yes" })}>{isShop(p) ? t("Yes, it's here", "ಹೌದು, ಇಲ್ಲಿದೆ") : t("Yes, an apartment here", "ಹೌದು, ಇಲ್ಲಿ ಅಪಾರ್ಟ್‌ಮೆಂಟ್")}</button>
              <button className="btn btn-secondary" disabled={m.isPending} onClick={() => m.mutate({ id: p.id, answer: "no" })}>{t("No", "ಇಲ್ಲ")}</button>
              <button className="btn btn-quiet" onClick={() => setSkipped((s) => [...s, p.id])}>{t("Don't know", "ಗೊತ್ತಿಲ್ಲ")}</button>
            </div>
          </li>
        ))}
      </ul>
      {places.length > shown && <button className="btn btn-quiet" onClick={() => setShown((n) => n + 10)}>{t(`Show more (${places.length - shown})`, `ಇನ್ನಷ್ಟು ತೋರಿಸಿ (${places.length - shown})`)}</button>}
      {m.isError && <p className="small" role="alert">{(m.error as Error).message}</p>}
      {q.data.credit && <p className="small muted">{q.data.credit}</p>}
    </section>
  );
}
