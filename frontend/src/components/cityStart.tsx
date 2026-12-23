import { useMemo, useState } from "react";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { findAreas, useLocalities } from "./cityNearby";
import { POPULAR_BY_CITY, exampleArea, makeTr } from "./cityText";
import { AREA_PREFIX, HERE_ID, hasPosition, inCity, isAway, metresBetween, cityCentre, saveArea, saveHere, useMyApartment, type Locality, type Placed } from "./myApartment";

/** Where a town's lists are measured from: the area or phone position chosen on this phone or, with fromCentre, the
    town's centre until one is chosen. Also the picker to change it. Shared by the home page and the Shops page. */
export function useCityStart(fromCentre: boolean) {
  const { lang } = useLang();
  const town = useOoru().town;
  const ex = exampleArea(town.slug);
  const t = makeTr(lang);
  const te = lang === "te";
  const [home] = useMyApartment();
  const centre: Placed | null = fromCentre ? { id: AREA_PREFIX + town.slug, name: town.name_en, name_local: town.name_te, band: 0, ...cityCentre() } : null;
  const chosen = isAway(home) && hasPosition(home) && inCity(home) ? (home as Placed) : centre;
  const [picking, setPicking] = useState(false);
  const [term, setTerm] = useState("");
  const [msg, setMsg] = useState("");
  const locs = useLocalities(!fromCentre || picking);
  const all = locs.data ?? [];
  const hits = useMemo(() => findAreas(all, term), [all, term]);
  const popular = useMemo(() => (POPULAR_BY_CITY[town.slug] ?? []).map((n) => all.find((l) => l.name === n)).filter((l): l is Locality => !!l), [all, town.slug]);
  const local = (l: { name: string; name_local?: string | null }) => (te && l.name_local ? l.name_local : l.name);
  const pick = (l: Locality) => { saveArea(l); setPicking(false); setTerm(""); setMsg(""); };
  const locate = () => {
    if (!navigator.geolocation) { setMsg(t("This phone can't share its location.", "", "ఈ ఫోన్ లొకేషన్ ఇవ్వలేదు.")); return; }
    setMsg(t("Finding you…", "", "మీ లొకేషన్ చూస్తున్నాం…"));
    navigator.geolocation.getCurrentPosition((p) => {
      const { latitude: lat, longitude: lon } = p.coords;
      if (saveHere(lat, lon)) { setMsg(""); setPicking(false); return; }
      const km = Math.max(1, Math.round(metresBetween(cityCentre(), { lat, lon }) / 1000));
      setMsg(t(`You seem to be about ${km} km from ${town.name_en}. Choose an area instead.`, "",
        `మీరు ${town.name_te}కు సుమారు ${km} కి.మీ. దూరంలో ఉన్నారు. ప్రాంతం ఎంచుకోండి.`));
    }, () => setMsg(t("Couldn't get your location. Choose your area instead.", "", "లొకేషన్ రాలేదు. మీ ప్రాంతం ఎంచుకోండి.")),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  };
  const here = chosen?.id === HERE_ID;
  const where = here ? t("Your location", "", "మీ లొకేషన్") : chosen ? local(chosen) : "";

  const picker = <div className="city-pick" data-testid="city-pick">
    <input type="search" className="input w-full" value={term} onChange={(e) => setTerm(e.target.value)} autoFocus={picking}
      data-testid="city-area-search" aria-label={t("Search your area", "", "మీ ప్రాంతం వెతకండి")}
      placeholder={t(`Type your area: ${ex[0]}, ${ex[1]}…`, "", `మీ ప్రాంతం టైప్ చేయండి: ${ex[1]}, ${ex[0]}…`)} />
    {term.trim().length >= 2 ? <ul className="city-pick-list" data-testid="city-area-hits">
      {hits.map((l) => <li key={l.name + l.lat}><button type="button" onClick={() => pick(l)}>
        <b>{local(l)}</b>{l.name_local && <small lang={te ? "en" : "te"}>{te ? l.name : l.name_local}</small>}</button></li>)}
      {!hits.length && <li className="small muted">{t("No area by that name. Try another spelling.", "", "ఆ పేరుతో ప్రాంతం లేదు. వేరే స్పెల్లింగ్ ప్రయత్నించండి.")}</li>}
    </ul> : popular.length > 0 && <div className="city-pick-popular">
      {popular.map((l) => <button type="button" key={l.name} className="chip" onClick={() => pick(l)}>{local(l)}</button>)}
    </div>}
    <button type="button" className="btn btn-quiet mt-2" onClick={locate} data-testid="city-locate">
      📍 {t("Use my location", "", "నా లొకేషన్ వాడండి")}</button>
    {msg && <p className="small" role="status">{msg}</p>}
  </div>;

  /** "Distances from Kurnool · Change" */
  const line = <p className="m-0 flex flex-wrap items-center gap-2" data-testid="city-where">
    <span>{t("Distances from", "", "దూరం ఇక్కడి నుంచి:")} <b>{where}</b></span>
    <button type="button" className="btn btn-small btn-quiet" onClick={() => setPicking(true)} data-testid="city-change">{t("Change", "", "మార్చండి")}</button>
  </p>;
  const cancel = <button type="button" className="btn btn-small btn-quiet mt-2" onClick={() => setPicking(false)}>{t("Cancel", "", "వద్దు")}</button>;
  return { chosen, picking, picker, line, cancel, none: locs.isSuccess && !all.length };
}
