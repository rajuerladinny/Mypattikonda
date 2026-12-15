import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { editorToken, request } from "../api";
import { contestDevice } from "./contest";
import { useLang } from "../i18n";
import { refreshPositions } from "./myApartment";
import { SHOP_KINDS } from "./AddPlace";

/* Apartments the map data files under another category (often a "historic site" or a "real estate" business),
   found by their names (scripts/area_import.py --rescue). Residents answer "is this an apartment, here?": when
   three phones agree it joins the lists and My apartment by itself; an editor's answer decides at once. */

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
  const [skipped, setSkipped] = useState<string[]>([]);
  const [last, setLast] = useState("");
  const m = useMutation({
    mutationFn: ({ id, answer }: { id: string; answer: "yes" | "no" }) =>
      request<{ result: "confirmed" | "hidden" | null; by?: string }>(`/area-checks/${encodeURIComponent(id)}`, { body: { device: contestDevice(), answer, area }, auth: !!editorToken.get() }),
    onSuccess: (r, v) => {
      const name = q.data?.places.find((p) => p.id === v.id)?.name ?? "";
      setLast(r.result === "confirmed" ? t(`Thanks! ${name} is now in the apartment list.`, `ಧನ್ಯವಾದ! ${name} ಈಗ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಪಟ್ಟಿಯಲ್ಲಿದೆ.`)
        : r.result === "hidden" ? t(`Thanks! Enough people said ${name} isn't an apartment there, so it won't be shown.`, `ಧನ್ಯವಾದ! ${name} ಅಲ್ಲಿ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಅಲ್ಲ ಎಂದು ಸಾಕಷ್ಟು ಜನ ಹೇಳಿದರು, ಆದ್ದರಿಂದ ತೋರಿಸುವುದಿಲ್ಲ.`)
          : t("Thanks! Your answer is counted.", "ಧನ್ಯವಾದ! ನಿಮ್ಮ ಉತ್ತರ ಎಣಿಕೆಯಾಗಿದೆ."));
      if (r.result === "confirmed") void refreshPositions();
      void qc.invalidateQueries({ queryKey: ["area-checks", area] });
    },
  });
  const places = (q.data?.places ?? []).filter((p) => !skipped.includes(p.id));
  const box = useRef<HTMLElement>(null);
  const ready = Boolean(q.data?.waiting);
  useEffect(() => { // arriving from "Can't find your apartment?" in the picker
    if (ready && window.location.hash === "#apartments") box.current?.scrollIntoView({ block: "start" });
  }, [ready]);
  if (!q.data || (!q.data.waiting && !last)) return null;
  const isShop = (p: AreaCheck) => !!p.category && p.category !== "apartments";
  const kindOf = (p: AreaCheck) => { const k = SHOP_KINDS.find(([c]) => c === p.category); return k ? t(k[1], k[2]) : ""; };
  const shops = (q.data.places ?? []).some(isShop);
  return (
    <section ref={box} className="panel apt-checks" id="apartments" aria-labelledby="apt-checks-title" data-testid="apartment-checks">
      <h2 id="apt-checks-title">{shops ? t("Apartments and shops waiting for a check", "ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿರುವ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಮತ್ತು ಅಂಗಡಿಗಳು") : t("Apartments waiting for a check", "ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿರುವ ಅಪಾರ್ಟ್‌ಮೆಂಟ್‌ಗಳು")} <span className="aptc-count">{q.data.waiting}</span></h2>
      <p className="small muted">{t(`The map data lists these names near Kodigehalli but files them as a business or a "historic site". Is it an apartment, there? When ${q.data.needed} people agree, it joins the apartment list by itself.`,
        `ನಕ್ಷೆಯ ಮಾಹಿತಿ ಈ ಹೆಸರುಗಳನ್ನು ಕೊಡಿಗೇಹಳ್ಳಿ ಹತ್ತಿರ ತೋರಿಸುತ್ತದೆ, ಆದರೆ ವ್ಯಾಪಾರ ಅಥವಾ "ಐತಿಹಾಸಿಕ ಸ್ಥಳ" ಎಂದು. ಇದು ಅಲ್ಲಿರುವ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹೌದೇ? ${q.data.needed} ಜನ ಒಪ್ಪಿದರೆ, ಅದು ತಾನಾಗಿಯೇ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಪಟ್ಟಿಗೆ ಸೇರುತ್ತದೆ.`)}</p>
      {editorToken.get() && <p className="small"><strong>{t("You're signed in as an editor: your answer decides at once.", "ನೀವು ಸಂಪಾದಕರಾಗಿ ಲಾಗಿನ್ ಆಗಿದ್ದೀರಿ: ನಿಮ್ಮ ಉತ್ತರ ತಕ್ಷಣ ನಿರ್ಧರಿಸುತ್ತದೆ.")}</strong></p>}
      {last && <p className="notice notice-info" role="status">{last}</p>}
      {!places.length && <p className="small">{t("You've answered them all. Thank you!", "ನೀವು ಎಲ್ಲಕ್ಕೂ ಉತ್ತರಿಸಿದ್ದೀರಿ. ಧನ್ಯವಾದ!")}</p>}
      <ul className="aptc-list">
        {places.slice(0, shown).map((p) => (
          <li key={p.id} className="aptc-card" data-testid="apartment-check">
            <div className="aptc-head">
              <strong>{p.name}{p.added && <small className="aptc-added">{t("Added by a resident", "ನಿವಾಸಿ ಸೇರಿಸಿದ್ದು")}</small>}
                {isShop(p) && <small className="aptc-added">{kindOf(p)}</small>}</strong>
              <span className="apt-dist">≈ {km(p.band)}</span>
            </div>
            <p className="small muted">{t(`About ${km(p.band)} from Sowmya Sankalp`, `ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ ಸುಮಾರು ${km(p.band)}`)}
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
