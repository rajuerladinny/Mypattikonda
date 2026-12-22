import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { kmBetween, useOoru } from "../ooru";
import { ShareButton } from "./Share";

/* Areas of a city (Whitefield, Koramangala…): pick one, or let the phone find yours, and lists of shops
   and services show that area. Like choosing your area in a delivery app. The choice is remembered on
   this phone for this city only; the location is used on the phone and never sent or stored. */

export interface Area { slug: string; name_en: string; name_te: string | null; kind: string; latitude: number | null; longitude: number | null }

/** Within this distance of an area's centre, the phone suggests it. */
const NEAR_KM = 6;
const key = (town: string) => `mana-ooru-area:${town}`;
const listeners = new Set<() => void>();

export function useAreas() {
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["towns"], queryFn: () => request<Area[]>("/towns"), staleTime: 10 * 60_000 });
  const areas = town.kind === "city" ? (q.data ?? []).filter((a) => a.kind === "area") : [];
  return areas;
}

/** The area the page shows ("" = the whole city): the one in the address (?area=, from a shared link), else the one chosen
 *  on this phone. A shared link never changes the phone's own choice; choosing an area does, and drops the link's. */
export function useMyArea(): [string, (slug: string) => void] {
  const { town } = useOoru();
  const areas = useAreas();
  const [params, setParams] = useSearchParams();
  const read = useCallback(() => { try { return localStorage.getItem(key(town.slug)) ?? ""; } catch { return ""; } }, [town.slug]);
  const [saved, setSaved] = useState(read);
  useEffect(() => {
    const sync = () => setSaved(read());
    listeners.add(sync);
    return () => { listeners.delete(sync); };
  }, [read]);
  const linked = town.kind === "city" ? params.get("area") : null;
  const known = linked !== null && (linked === "" || areas.length === 0 || areas.some((a) => a.slug === linked));
  const setArea = useCallback((slug: string) => {
    try { if (slug) localStorage.setItem(key(town.slug), slug); else localStorage.removeItem(key(town.slug)); } catch { /* private mode */ }
    listeners.forEach((l) => l()); // every AreaBar and the home page follow at once
    if (linked !== null) setParams((p) => { const next = new URLSearchParams(p); next.delete("area"); return next; }, { replace: true, preventScrollReset: true });
  }, [town.slug, linked, setParams]);
  return [known ? linked : saved, setArea];
}

export function areaName(a: Pick<Area, "name_en" | "name_te">, lang: string) {
  return lang === "en" ? a.name_en : a.name_te ?? a.name_en;
}

/** "📍 Area: [All of Bengaluru ▾]  🧭 Find my area". Renders nothing outside cities.
 *  `share`: the page's address, on lists that show one area: a button to send that area's list to someone. */
export function AreaBar({ share }: { share?: string }) {
  const { pick: pick2, lang } = useLang();
  // English, Telugu, and Kannada for Kannada cities (pick() alone would fall back to English there).
  const KN: Record<string, string> = {
    "Send this area's list to someone": "ಈ ಪ್ರದೇಶದ ಪಟ್ಟಿಯನ್ನು ಯಾರಿಗಾದರೂ ಕಳುಹಿಸಿ",
    "Your area": "ನಿಮ್ಮ ಪ್ರದೇಶ", "Find my area": "ನನ್ನ ಪ್ರದೇಶ", "Finding…": "ಹುಡುಕುತ್ತಿದೆ…",
    "Location isn't available on this phone.": "ಈ ಫೋನ್‌ನಲ್ಲಿ ಸ್ಥಳ ಲಭ್ಯವಿಲ್ಲ.",
    "You don't seem to be near any area we list yet. Choose one from the list.": "ನಾವು ತೋರಿಸುವ ಯಾವುದೇ ಪ್ರದೇಶದ ಬಳಿ ನೀವು ಇಲ್ಲ. ಪಟ್ಟಿಯಿಂದ ಆರಿಸಿ.",
    "Location is off or not allowed. Choose your area from the list.": "ಸ್ಥಳ ಆಫ್ ಆಗಿದೆ ಅಥವಾ ಅನುಮತಿ ಇಲ್ಲ. ಪಟ್ಟಿಯಿಂದ ನಿಮ್ಮ ಪ್ರದೇಶ ಆರಿಸಿ.",
  };
  const pick = (en: string, te: string) => (lang === "kn" ? KN[en] ?? en : pick2(en, te));
  const { town } = useOoru();
  const areas = useAreas();
  const [area, setArea] = useMyArea();
  const [note, setNote] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const chosen = areas.find((a) => a.slug === area);
  if (areas.length === 0) return null;
  const find = () => {
    if (!("geolocation" in navigator)) { setNote(pick("Location isn't available on this phone.", "ఈ ఫోన్‌లో లొకేషన్ లేదు.")); return; }
    setFinding(true);
    navigator.geolocation.getCurrentPosition((pos) => {
      setFinding(false);
      const me = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      const best = areas.filter((a) => a.latitude != null && a.longitude != null)
        .map((a) => ({ a, km: kmBetween(me, { latitude: a.latitude!, longitude: a.longitude! }) }))
        .sort((x, y) => x.km - y.km)[0];
      if (best && best.km <= NEAR_KM) { setArea(best.a.slug); setNote(null); }
      else setNote(pick("You don't seem to be near any area we list yet. Choose one from the list.", "మీ దగ్గర మేము చూపే ప్రాంతం లేదు. జాబితా నుండి ఎంచుకోండి."));
    }, () => { setFinding(false); setNote(pick("Location is off or not allowed. Choose your area from the list.", "లొకేషన్ ఆఫ్‌లో ఉంది. జాబితా నుండి ఎంచుకోండి.")); },
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 });
  };
  return (
    <div className="mb-4 flex flex-wrap items-end gap-2 rounded-2xl border border-clay bg-white p-3">
      <div className="field m-0 min-w-52 flex-1">
        <label htmlFor="area-pick">📍 {pick("Your area", "మీ ప్రాంతం")}</label>
        <select id="area-pick" value={area} onChange={(e) => { setArea(e.target.value); setNote(null); }}>
          <option value="">{lang === "kn" ? `${town.name_te} ಪೂರ್ತಿ` : pick(`All of ${town.name_en}`, `${town.name_te} అంతా`)}</option>
          {areas.map((a) => <option key={a.slug} value={a.slug}>{areaName(a, lang)}</option>)}
        </select>
      </div>
      <button type="button" className="btn btn-quiet btn-small" onClick={find} disabled={finding}>
        🧭 {finding ? pick("Finding…", "వెతుకుతోంది…") : pick("Find my area", "నా ప్రాంతం")}</button>
      {note && <p className="small muted m-0 w-full" role="status">{note}</p>}
      {share && chosen && <div className="w-full" data-testid="area-share">
        <p className="small muted m-0 mb-1">{pick("Send this area's list to someone", "ఈ ప్రాంతం జాబితా ఎవరికైనా పంపండి")}</p>
        <ShareButton path={share} area={area} text={`📍 ${areaName(chosen, lang)}, ${lang === "en" ? town.name_en : town.name_te || town.name_en}`} /></div>}
    </div>
  );
}
