import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { CityRetail } from "./CityRetail";
import { findAreas, useLocalities } from "./cityNearby";
import { POPULAR_BY_CITY, exampleArea, makeTr } from "./cityText";
import { AREA_PREFIX, HERE_ID, hasPosition, inCity, isAway, metresBetween, cityCentre, saveArea, saveHere, useMyApartment, type Locality, type Placed } from "./myApartment";
import { labels } from "./NearbyRetail";
import { ShopIcon } from "./ShopIcon";
import { categoryIcon } from "./PilotStart";
import "./near-area.css";

/* The home-page block of a city with a whole-city list other than Bengaluru (Hyderabad first): choose your area (or
   use the phone's location), then the nearest pharmacies, hospitals, groceries and the rest around it, from the
   server's whole-city list (Overture Maps and OpenStreetMap). The choice is kept on this phone, per city. */

const CATS: [string, string, string, string][] = [
  ["pharmacies", "Pharmacies", "ಔಷಧಾಲಯಗಳು", "మందుల షాపులు"], ["hospitals", "Hospitals", "ಆಸ್ಪತ್ರೆಗಳು", "ఆసుపత్రులు"],
  ["kirana", "Groceries", "ದಿನಸಿ", "కిరాణా"], ["restaurants", "Restaurants", "ಹೋಟೆಲ್‌ಗಳು", "హోటళ్లు"],
  ["schools", "Schools", "ಶಾಲೆಗಳು", "బడులు"], ["bakeries", "Bakeries", "ಬೇಕರಿಗಳು", "బేకరీలు"],
  ["banks-atms", "Banks and ATMs", "ಬ್ಯಾಂಕ್, ಎಟಿಎಂ", "బ్యాంకులు, ఏటీఎంలు"], ["salons", "Salons", "ಸಲೂನ್‌ಗಳು", "సెలూన్లు"],
  ["gyms-yoga", "Gyms and yoga", "ಜಿಮ್, ಯೋಗ", "జిమ్, యోగా"], ["tuition-preschools", "Preschools and tuition", "ಪೂರ್ವಶಾಲೆ, ಟ್ಯೂಷನ್", "ప్రీస్కూల్, ట్యూషన్"],
  ["places-of-worship", "Temples, mosques, churches", "ದೇವಾಲಯಗಳು", "గుడులు, మసీదులు, చర్చిలు"], ["transport-stops", "Metro and rail stations", "ನಿಲ್ದಾಣಗಳು", "మెట్రో, రైలు స్టేషన్లు"],
];

export function CityHome() {
  const { lang } = useLang();
  const town = useOoru().town;
  const ex = exampleArea(town.slug);
  const t = makeTr(lang);
  const te = lang === "te";
  const [home] = useMyApartment();
  // A small town starts at its centre, so its list shows at once; a city asks for the area first.
  const small = town.kind !== "city";
  const centre: Placed | null = small ? { id: AREA_PREFIX + town.slug, name: town.name_en, name_local: town.name_te, band: 0, ...cityCentre() } : null;
  const chosen = isAway(home) && hasPosition(home) && inCity(home) ? (home as Placed) : centre;
  const [picking, setPicking] = useState(false);
  const [term, setTerm] = useState("");
  const [cat, setCat] = useState("pharmacies");
  const [km, setRadius] = useState(0);
  const radius = km || (small ? 5 : 2);
  const [msg, setMsg] = useState("");
  const locs = useLocalities(true);
  const all = locs.data ?? [];
  const hits = useMemo(() => findAreas(all, term), [all, term]);
  const popular = useMemo(() => (POPULAR_BY_CITY[town.slug] ?? []).map((n) => all.find((l) => l.name === n)).filter((l): l is Locality => !!l), [all, town.slug]);
  if (locs.isSuccess && !all.length) return null; // a city without a whole-city list yet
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
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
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

  return <section className="wrap mt-6" aria-labelledby="city-home-title" data-testid="city-home">
    <div className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-clay sm:p-7">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="city-home-title" className="m-0">{t(`Around you in ${town.name_en}`, "", `మన ${town.name_te}: మీ దగ్గర`)}</h2>
        {!small && <Link to="/near" data-testid="city-all-areas">{t("All areas, A to Z", "", "అన్ని ప్రాంతాలు")} →</Link>}
      </div>
      {!chosen || picking ? <>
        <p className="m-0 mb-2 font-semibold">{t("Where are you? Choose your area to see the nearest pharmacies, hospitals, groceries and more.", "",
          "మీరు ఎక్కడ ఉన్నారు? మీ ప్రాంతం ఎంచుకోండి: దగ్గరి మందుల షాపులు, ఆసుపత్రులు, కిరాణా ఇంకా చాలా.")}</p>
        {picker}
        {chosen && <button type="button" className="btn btn-small btn-quiet mt-2" onClick={() => setPicking(false)}>{t("Cancel", "", "వద్దు")}</button>}
      </> : <>
        <p className="m-0 flex flex-wrap items-center gap-2" data-testid="city-where">
          <span>{t("Distances from", "", "దూరం ఇక్కడి నుంచి:")} <b>{where}</b></span>
          <button type="button" className="btn btn-small btn-quiet" onClick={() => setPicking(true)} data-testid="city-change">{t("Change", "", "మార్చండి")}</button>
        </p>
        <div className="city-cats" role="group" aria-label={t("What do you need?", "", "మీకు ఏం కావాలి?")} data-testid="city-cats">
          {CATS.map(([c, en, kn, tel]) => c === "transport-stops" && town.slug !== "hyderabad" ? [c, "Bus and rail stations", kn, "బస్, రైలు స్టేషన్లు"] : [c, en, kn, tel]).map(([c, en, kn, tel]) => <button type="button" key={c} aria-pressed={cat === c} onClick={() => setCat(c)}>
            <ShopIcon kind={categoryIcon(c)} />{t(en, kn, tel)}</button>)}
        </div>
        <div className="city-km" role="group" aria-label={t("How far", "", "ఎంత దూరం")}>
          {[1, 2, 3, 5].map((k) => <button key={k} type="button" aria-pressed={k === radius} onClick={() => setRadius(k)}>{k} {t("km", "", "కి.మీ.")}</button>)}
        </div>
        <CityRetail key={chosen.id + cat + radius} category={cat} term="" radius={radius} home={chosen} kn={false} te={te}
          hero={false} labels={labels} picker={null} />
      </>}
    </div>
  </section>;
}
