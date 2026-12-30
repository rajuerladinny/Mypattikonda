import { useMemo, useState } from "react";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { findAreas, useLocalities, usePopularAreas } from "./cityNearby";
import { exampleOf, makeTr } from "./cityText";
import { nearestArea } from "./NearYou";
import { AREA_PREFIX, HERE_ID, hasPosition, inCity, isAway, metresBetween, cityCentre, saveArea, saveHere, useFreshHere, useMyApartment, type Locality, type Placed } from "./myApartment";

/** Where a town's lists are measured from: the area or phone position chosen on this phone or, with fromCentre, the
    town's centre until one is chosen. Also the picker to change it. Shared by the home page and the Shops page. */
export function useCityStart(fromCentre: boolean) {
  const { lang } = useLang();
  const town = useOoru().town;
  const t = makeTr(lang);
  const te = lang === "te";
  const [home] = useMyApartment();
  useFreshHere(home);
  const centre: Placed | null = fromCentre ? { id: AREA_PREFIX + town.slug, name: town.name_en, name_local: town.name_te, band: 0, ...cityCentre() } : null;
  const chosen = (isAway(home) || home.id === HERE_ID) && hasPosition(home) && inCity(home) ? (home as Placed) : centre;
  const here = chosen?.id === HERE_ID;
  const [picking, setPicking] = useState(false);
  const [term, setTerm] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const locs = useLocalities(!fromCentre || picking || here);
  const all = locs.data ?? [];
  const hits = useMemo(() => findAreas(all, term), [all, term]);
  const popular = usePopularAreas(!fromCentre || picking);
  const ex = exampleOf(popular);
  const local = (l: { name: string; name_local?: string | null }) => (lang !== "en" && l.name_local ? l.name_local : l.name);
  const pick = (l: Locality) => { saveArea(l); setPicking(false); setTerm(""); setMsg(""); };
  const locate = () => {
    if (!navigator.geolocation) { setMsg(t("This phone can't share its location.", "ಈ ಫೋನ್ ಸ್ಥಳ ತಿಳಿಸುತ್ತಿಲ್ಲ.", "ఈ ఫోన్ లొకేషన్ ఇవ్వలేదు.")); return; }
    setMsg(""); setBusy(true);
    navigator.geolocation.getCurrentPosition((p) => {
      setBusy(false);
      const { latitude: lat, longitude: lon } = p.coords;
      if (saveHere(lat, lon)) { setMsg(""); setPicking(false); return; }
      const km = Math.max(1, Math.round(metresBetween(cityCentre(), { lat, lon }) / 1000));
      setMsg(t(`You seem to be about ${km} km from ${town.name_en}. Choose an area instead.`, `ನೀವು ${town.name_te}ನಿಂದ ಸುಮಾರು ${km} ಕಿ.ಮೀ. ದೂರದಲ್ಲಿದ್ದೀರಿ. ಪ್ರದೇಶ ಆರಿಸಿ.`,
        `మీరు ${town.name_te}కు సుమారు ${km} కి.మీ. దూరంలో ఉన్నారు. ప్రాంతం ఎంచుకోండి.`));
    }, () => { setBusy(false); setMsg(t("Couldn't get your location. Allow it for this site, or choose your area.", "ನಿಮ್ಮ ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ. ಈ ಸೈಟ್‌ಗೆ ಅನುಮತಿ ನೀಡಿ, ಅಥವಾ ನಿಮ್ಮ ಪ್ರದೇಶ ಆರಿಸಿ.", "లొకేషన్ రాలేదు. ఈ సైట్‌కు అనుమతి ఇవ్వండి, లేదా మీ ప్రాంతం ఎంచుకోండి.")); },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  };
  // The phone's position is named after the area around it, worked out on the phone.
  const around = here && chosen ? nearestArea(chosen, all) : null;
  const where = here ? t("your location", "ನಿಮ್ಮ ಸ್ಥಳ", "మీ లొకేషన్") + (around ? ` (${local(around)})` : "") : chosen ? local(chosen) : "";

  const locateButton = (quiet: boolean) => <button type="button" className={`btn btn-small${quiet ? " btn-quiet" : ""}`} onClick={locate} disabled={busy} data-testid="city-locate">
    📍 {busy ? t("Finding you…", "ನಿಮ್ಮ ಸ್ಥಳ ನೋಡುತ್ತಿದ್ದೇವೆ…", "మీ లొకేషన్ చూస్తున్నాం…") : quiet ? t("Update", "ಮತ್ತೆ ನೋಡಿ", "మళ్లీ చూడండి") : t("Use my location", "ನನ್ನ ಸ್ಥಳ ಬಳಸಿ", "నా లొకేషన్ వాడండి")}</button>;
  const problem = msg && <p className="small mb-0 mt-1" role="status">{msg}</p>;

  const picker = <div className="city-pick" data-testid="city-pick">
    <div className="mb-3">{locateButton(false)}{problem}</div>
    <input type="search" className="input w-full" value={term} onChange={(e) => setTerm(e.target.value)} autoFocus={picking}
      data-testid="city-area-search" aria-label={t("Search your area", "ನಿಮ್ಮ ಪ್ರದೇಶ ಹುಡುಕಿ", "మీ ప్రాంతం వెతకండి")}
      placeholder={ex ? t(`Type your area: ${ex[0]}, ${ex[1]}…`, `ನಿಮ್ಮ ಪ್ರದೇಶ ಟೈಪ್ ಮಾಡಿ: ${ex[1]}, ${ex[0]}…`, `మీ ప్రాంతం టైప్ చేయండి: ${ex[1]}, ${ex[0]}…`) : t("Type your area", "ನಿಮ್ಮ ಪ್ರದೇಶ ಟೈಪ್ ಮಾಡಿ", "మీ ప్రాంతం టైప్ చేయండి")} />
    {term.trim().length >= 2 ? <ul className="city-pick-list" data-testid="city-area-hits">
      {hits.map((l) => <li key={l.name + l.lat}><button type="button" onClick={() => pick(l)}>
        <b>{local(l)}</b>{l.name_local && <small lang={te ? "en" : "te"}>{te ? l.name : l.name_local}</small>}</button></li>)}
      {!hits.length && <li className="small muted">{t("No area by that name. Try another spelling.", "ಆ ಹೆಸರಿನ ಪ್ರದೇಶ ಇಲ್ಲ. ಬೇರೆ ಕಾಗುಣಿತ ಪ್ರಯತ್ನಿಸಿ.", "ఆ పేరుతో ప్రాంతం లేదు. వేరే స్పెల్లింగ్ ప్రయత్నించండి.")}</li>}
    </ul> : popular.length > 0 && <div className="city-pick-popular">
      {popular.map((l) => <button type="button" key={l.name} className="chip" onClick={() => pick(l)}>{local(l)}</button>)}
    </div>}
  </div>;

  /** "Distances from Kurnool · Use my location · Change" */
  const line = <div data-testid="city-where">
    <p className="m-0 flex flex-wrap items-center gap-2">
      <span className="basis-full">{t("Distances from", "ದೂರ ಇಲ್ಲಿಂದ:", "దూరం ఇక్కడి నుంచి:")} <b>{where}</b></span>
      {locateButton(here)}
      <button type="button" className="btn btn-small btn-quiet" onClick={() => { setMsg(""); setPicking(true); }} data-testid="city-change">{t("Change", "ಬದಲಿಸಿ", "మార్చండి")}</button>
    </p>
    {problem}
  </div>;
  const change = <button type="button" className="linklike" onClick={() => { setMsg(""); setPicking(true); }} data-testid="city-change">{chosen === centre
    ? t("Or choose your area", "ಅಥವಾ ನಿಮ್ಮ ಪ್ರದೇಶ ಆರಿಸಿ", "లేదా మీ ప్రాంతం ఎంచుకోండి") : t("Change area", "ಪ್ರದೇಶ ಬದಲಿಸಿ", "ప్రాంతం మార్చండి")}</button>;
  const cancel = <button type="button" className="btn btn-small btn-quiet mt-2" onClick={() => setPicking(false)}>{t("Cancel", "ಬೇಡ", "వద్దు")}</button>;
  return { chosen, locate, busy, problem, change, picking, picker, line, cancel, none: locs.isSuccess && !all.length };
}
