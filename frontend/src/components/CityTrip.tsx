import { CityFeed } from "./CityFeed";
import { useState } from "react";
import { useLang } from "../i18n";
import { areaName, useAreas, useMyArea } from "./AreaBar";

export function CityTrip() {
  const { lang } = useLang();
  const areas = useAreas();
  const [saved] = useMyArea();
  const [start, setStart] = useState(saved);
  const [end, setEnd] = useState("airport");
  const tr = (en: string, kn: string) => lang === "kn" ? kn : en;
  const places = [
    { slug: "airport", name_en: "Kempegowda International Airport", name_te: "ಕೆಂಪೇಗೌಡ ಅಂತರರಾಷ್ಟ್ರೀಯ ವಿಮಾನ ನಿಲ್ದಾಣ" },
    { slug: "majestic-station", name_en: "Majestic Metro Station", name_te: "ಮೆಜೆಸ್ಟಿಕ್ ಮೆಟ್ರೋ ನಿಲ್ದಾಣ" },
    ...areas,
  ];
  const from = places.find(p => p.slug === start);
  const to = places.find(p => p.slug === end);
  const params = from && to && from !== to ? new URLSearchParams({
    api: "1", origin: from.name_en + ", Bengaluru, India", destination: to.name_en + ", Bengaluru, India", travelmode: "transit",
  }) : null;
  const options = places.map(p => <option key={p.slug} value={p.slug}>{areaName(p, lang)}</option>);
  return <section className="panel mb-4" aria-labelledby="trip-title">
    <h2 id="trip-title">{tr("Plan a bus or Metro trip", "ಬಸ್ ಅಥವಾ ಮೆಟ್ರೋ ಪ್ರಯಾಣ")}</h2>
    <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
      <label className="min-w-0">{tr("From", "ಇಂದ")}
        <select id="trip-start" value={start} onChange={e => setStart(e.target.value)}>
          <option value="">{tr("Choose a starting point", "ಆರಂಭದ ಸ್ಥಳ ಆಯ್ಕೆಮಾಡಿ")}</option>{options}
        </select>
      </label>
      <button type="button" className="btn btn-quiet justify-self-start" disabled={!from}
        onClick={() => { setStart(end); setEnd(start); }}>⇄ {tr("Swap", "ಬದಲಿಸಿ")}</button>
      <label className="min-w-0">{tr("To", "ಗೆ")}
        <select id="trip-end" value={end} onChange={e => setEnd(e.target.value)}>{options}</select>
      </label>
    </div>
    <p className="small my-3">{tr("Google Maps opens with your two places. Check the exact stops and departure time there.",
      "ಆಯ್ದ ಸ್ಥಳಗಳು ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್‌ನಲ್ಲಿ ತೆರೆಯುತ್ತವೆ. ನಿಲ್ದಾಣ ಮತ್ತು ಸಮಯವನ್ನು ಅಲ್ಲಿ ಪರಿಶೀಲಿಸಿ.")}</p>
    {params && <a className="btn" href={`https://www.google.com/maps/dir/?${params}`} rel="noreferrer" target="_blank">
      {tr("See routes in Google Maps", "ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್‌ನಲ್ಲಿ ಮಾರ್ಗಗಳನ್ನು ನೋಡಿ")} ↗</a>}
    {from && from === to && <p role="status">{tr("Choose two different places.", "ಎರಡು ಬೇರೆ ಸ್ಥಳಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ.")}</p>}
    {from && <CityFeed stop={from.slug} />}
  </section>;
}
