import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { ShareButton } from "../components/Share";
import { useLowData } from "../components/lowData";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";
import garden from "./trip/bengaluru/day-1.webp";
import charminar from "./trip/hyderabad/day-4.webp";
import { TRIP_LIST } from "./trip/list";
import type { Text } from "./trip/types";
import buddha from "./trip/vijayawada/day-2.webp";
import caves from "./trip/visakhapatnam/day-4.webp";
import "./trips.css";

// One photo a trip, with the credit its licence asks for (Wikimedia Commons; the same files as on the trip's own page).
const PHOTOS: Record<string, { src: string; file: string; by: string; licence: string; url: string }> = {
  hyderabad: { src: charminar, file: "Charminar,_Hyderabad,_Telangana,_India.jpg", by: "Craftofolio.media", licence: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
  visakhapatnam: { src: caves, file: "Borra_caves,_Viskhapatnam.jpg", by: "Apy Seth", licence: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
  bengaluru: { src: garden, file: "Lalbagh_Glasshouse_night_panorama.jpg", by: "PlaneMad/Wikimedia", licence: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
  vijayawada: { src: buddha, file: "Dhyana_buddha_statue_in_Amaravathi.jpg", by: "iMahesh", licence: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
};

/** Every family trip planner on the site, the town's own trip first. */
export function Trips() {
  const { lang, pick } = useLang();
  const { town } = useOoru();
  const low = useLowData();
  const t = (x: Text) => (lang === "kn" ? x[2] : pick(x[0], x[1]));
  const title = t(["Family trips", "కుటుంబ యాత్రలు", "ಕುಟುಂಬ ಪ್ರವಾಸಗಳು"]);
  useTitle(title);
  const far = town.second_lang === "hi";
  const own = useQuery({ queryKey: ["trips"], queryFn: api.trips, enabled: far });
  const trips = [...TRIP_LIST].sort((a, b) => Number(b.slug === town.slug) - Number(a.slug === town.slug));
  return (
    <div className="wrap trips">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{t(["Home", "హోమ్", "ಮುಖಪುಟ"])}</Link> / {title}</nav>
      <h1>{title}</h1>
      <p className="trips-lead">{t(["Ready day plans with maps, opening hours and a budget. Pick a city, change the stops and send the plan to your family.",
        "మ్యాప్‌లు, తెరిచే వేళలు, బడ్జెట్‌తో రోజువారీ ప్లాన్లు సిద్ధం. నగరం ఎంచుకుని, ప్రదేశాలు మార్చుకుని, కుటుంబానికి పంపండి.",
        "ನಕ್ಷೆ, ತೆರೆದಿರುವ ಸಮಯ ಮತ್ತು ಬಜೆಟ್‌ನೊಂದಿಗೆ ದಿನದ ಯೋಜನೆಗಳು ಸಿದ್ಧ. ನಗರ ಆರಿಸಿ, ಸ್ಥಳಗಳನ್ನು ಬದಲಿಸಿ, ಕುಟುಂಬಕ್ಕೆ ಕಳುಹಿಸಿ."])}</p>
      <Link to="/trips/my" className="trips-own"><span aria-hidden="true">🗺️</span>
        <span><strong>{t(["Make my own trip", "నా సొంత యాత్ర చేసుకుంటాను", "ನನ್ನ ಸ್ವಂತ ಪ್ರವಾಸ ಮಾಡುತ್ತೇನೆ"])}</strong>
          {t(["Choose your places and days. We work out the times.", "ప్రదేశాలు, రోజులు మీరు ఎంచుకోండి. సమయాలు మేం లెక్కిస్తాం.", "ಸ್ಥಳ, ದಿನಗಳನ್ನು ನೀವು ಆರಿಸಿ. ಸಮಯವನ್ನು ನಾವು ಲೆಕ್ಕ ಹಾಕುತ್ತೇವೆ."])}</span>
        <span aria-hidden="true">→</span></Link>
      {far && own.data?.map((x) => (
        <Link key={x.slug} to={`/visit/trips/${x.slug}`} className="trips-own"><span aria-hidden="true">📍</span>
          <span><strong>{x.title_en}</strong>{x.summary_en}</span><span aria-hidden="true">→</span></Link>))}
      {far && <h2 className="mt-8">Longer trips in the south</h2>}
      <ul className="trips-grid">
        {trips.map((x, i) => {
          const p = PHOTOS[x.slug];
          return (
            <li key={x.slug} className="trips-card">
              <Link to={`/journey/${x.slug}`} className="trips-main">
                <span className="trips-photo">
                  {!low && <img src={p.src} alt="" width="640" height="360" loading={i ? "lazy" : "eager"} decoding="async" />}
                  <b>{t([`${x.days} days`, `${x.days} రోజులు`, `${x.days} ದಿನಗಳು`])}</b>
                </span>
                <h2>{t(x.title)}</h2>
                <span className="trips-places">{t(x.places)}</span>
              </Link>
              <div className="trips-foot">
                <Link to={`/journey/${x.slug}`} className="btn btn-small" aria-label={`${t(["Plan this trip", "ఈ యాత్ర ప్లాన్ చేయండి", "ಈ ಪ್ರವಾಸ ಯೋಜಿಸಿ"])}: ${t(x.name)}`}>
                  {t(["Plan this trip", "ఈ యాత్ర ప్లాన్ చేయండి", "ಈ ಪ್ರವಾಸ ಯೋಜಿಸಿ"])}</Link>
                <ShareButton text={`🧳 ${t(x.title)}\n${t(x.places)}`} path={`/journey/${x.slug}`} />
              </div>
              {!low && <small>{t(["Photo", "ఫోటో", "ಫೋಟೋ"])}: <a href={"https://commons.wikimedia.org/wiki/File:" + p.file} target="_blank" rel="noreferrer">{p.by}</a>
                {" · "}<a href={p.url} target="_blank" rel="noreferrer">{p.licence}</a> · {t(["cropped", "కత్తిరించాం", "ಕತ್ತರಿಸಲಾಗಿದೆ"])}</small>}
            </li>
          );
        })}
      </ul>
      <ul className="trips-more">
        {!far && <li><Link to="/temple-trip">🛕 {t(["Plan a temple trip", "ఆలయ యాత్ర ప్లాన్", "ದೇವಸ್ಥಾನ ಯಾತ್ರೆ ಯೋಜಿಸಿ"])}</Link></li>}
        <li><Link to="/journey">🚌 {t(["Find a bus or train", "బస్సు, రైలు చూడండి", "ಬಸ್, ರೈಲು ಹುಡುಕಿ"])}</Link></li>
      </ul>
    </div>
  );
}
