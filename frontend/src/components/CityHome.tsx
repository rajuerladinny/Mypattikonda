import { appWords, forApp } from "../inApp";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { CityRetail } from "./CityRetail";
import { useCityStart } from "./cityStart";
import { makeTr } from "./cityText";
import { labels } from "./NearbyRetail";
import { ShopIcon } from "./ShopIcon";
import { categoryIcon } from "./categoryIcon";
import "./near-area.css";

/* The home-page block of a city with a whole-city list other than Bengaluru (Hyderabad first): choose your area (or
   use the phone's location), then the nearest pharmacies, hospitals, groceries and the rest around it, from the
   server's whole-city list (Overture Maps and OpenStreetMap). The choice is kept on this phone, per city. */

const CATS = forApp<[string, string, string, string]>([
  ["pharmacies", "Pharmacies", "ಔಷಧಾಲಯಗಳು", "మందుల షాపులు"], ["hospitals", "Hospitals", "ಆಸ್ಪತ್ರೆಗಳು", "ఆసుపత్రులు"],
  ["kirana", "Groceries", "ದಿನಸಿ", "కిరాణా"], ["restaurants", "Restaurants", "ಹೋಟೆಲ್‌ಗಳು", "హోటళ్లు"],
  ["schools", "Schools", "ಶಾಲೆಗಳು", "బడులు"], ["bakeries", "Bakeries", "ಬೇಕರಿಗಳು", "బేకరీలు"],
  ["banks-atms", "Banks and ATMs", "ಬ್ಯಾಂಕ್, ಎಟಿಎಂ", "బ్యాంకులు, ఏటీఎంలు"], ["salons", "Salons", "ಸಲೂನ್‌ಗಳು", "సెలూన్లు"],
  ["gyms-yoga", "Gyms and yoga", "ಜಿಮ್, ಯೋಗ", "జిమ్, యోగా"], ["tuition-preschools", "Preschools and tuition", "ಪೂರ್ವಶಾಲೆ, ಟ್ಯೂಷನ್", "ప్రీస్కూల్, ట్యూషన్"],
  ["places-of-worship", "Temples, mosques, churches", "ದೇವಾಲಯಗಳು", "గుడులు, మసీదులు, చర్చిలు"], ["transport-stops", "Metro and rail stations", "ನಿಲ್ದಾಣಗಳು", "మెట్రో, రైలు స్టేషన్లు"],
]);

/** `fromCentre`: start at the middle of the town, also in one that otherwise asks for the area first. */
export function CityHome({ fromCentre = false }: { fromCentre?: boolean }) {
  const { lang } = useLang();
  const town = useOoru().town;
  const t = makeTr(lang);
  const te = lang === "te";
  // A small town starts at its centre, so its list shows at once; a city asks for the area first.
  const small = fromCentre || town.kind !== "city";
  const { chosen, picking, picker, line, cancel, none } = useCityStart(small);
  const [cat, setCat] = useState(CATS[0][0]);
  const [km, setRadius] = useState(0);
  const radius = km || (small ? 5 : 2);
  if (none) return null; // a city without a whole-city list yet
  return <section className="wrap mt-6" aria-labelledby="city-home-title" data-testid="city-home">
    <div className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-clay sm:p-7">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="city-home-title" className="m-0">{t(`Around you in ${town.name_en}`, "", `మన ${town.name_te}: మీ దగ్గర`)}</h2>
        {!small && <Link to="/near" data-testid="city-all-areas">{t("All areas, A to Z", "", "అన్ని ప్రాంతాలు")} →</Link>}
      </div>
      {!chosen || picking ? <>
        <p className="m-0 mb-2 font-semibold">{t(appWords("Where are you? Choose your area to see the nearest pharmacies, hospitals, groceries and more.", "Where are you? Choose your area to see the nearest groceries, schools, restaurants and more."), "",
          appWords("మీరు ఎక్కడ ఉన్నారు? మీ ప్రాంతం ఎంచుకోండి: దగ్గరి మందుల షాపులు, ఆసుపత్రులు, కిరాణా ఇంకా చాలా.", "మీరు ఎక్కడ ఉన్నారు? మీ ప్రాంతం ఎంచుకోండి: దగ్గరి కిరాణా, బడులు, హోటళ్లు ఇంకా చాలా."))}</p>
        {picker}
        {chosen && cancel}
      </> : <>
        {line}
        <div className="city-cats one-row" role="group" aria-label={t("What do you need?", "", "మీకు ఏం కావాలి?")} data-testid="city-cats">
          {CATS.map(([c, en, kn, tel]) => c === "transport-stops" && !town.metro ? [c, "Bus and rail stations", kn, "బస్, రైలు స్టేషన్లు"] : [c, en, kn, tel]).map(([c, en, kn, tel]) => <button type="button" key={c} aria-pressed={cat === c} onClick={() => setCat(c)}>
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
