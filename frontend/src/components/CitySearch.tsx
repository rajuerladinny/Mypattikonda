import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { request } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { hasPosition, HERE_ID, inCity, useMyApartment } from "./myApartment";

import { alreadyShown, type SearchPoint } from "./searchPlaces";
import { openLabel } from "./openingHours";

type Hit = { hours?: string; similar?: boolean; id: string; name: string; category: string; area: string; lat: number; lon: number; metres: number | null };
type Props = { queryKey: string; q: string; shown: SearchPoint[]; openOnly: boolean; onEmpty: (key: string | null) => void };

export default function CitySearch({ queryKey, q, shown, openOnly, onEmpty }: Props) {
  const { town } = useOoru();
  const { lang } = useLang();
  const tr = (en: string, te: string, kn: string) => lang === "te" ? te : lang === "kn" ? kn : en;
  const [home] = useMyApartment();
  const [radius, setRadius] = useState(0);
  const origin = hasPosition(home) && inCity(home) ? home : null;
  const km = origin ? radius : 0;
  const area = origin?.id === HERE_ID ? tr("My location", "నా స్థానం", "ನನ್ನ ಸ್ಥಳ") :
    (lang !== "en" && (origin?.name_local || origin?.name_kn)) || origin?.name;
  // Send the origin only when a distance is explicitly selected.
  const filter = origin && km ? { lat: origin.lat, lon: origin.lon, km } : {};
  const results = useQuery({
    queryKey: ["city-search", town.slug, q, lang, filter, openOnly],
    queryFn: () => request<{ items: Hit[] }>("/city-search", { method: "POST", body: { q, lang, with_hours: openOnly, ...filter } }),
    staleTime: 60_000,
    retry: false,
  });
  const matches = (results.data?.items ?? []).map(row => ({
    ...row, status: openLabel(row.hours, lang === "kn"),
  })).filter(row => !openOnly || row.status?.open);
  const items = matches.filter(row => !alreadyShown(row, shown)).slice(0, 24);
  const empty = results.isError || results.isPaused || (!results.isPending && !matches.length);
  useEffect(() => { onEmpty(empty && !km ? queryKey : null); }, [empty, km, queryKey, onEmpty]);
  return <section className="section" aria-labelledby="city-search-title" data-testid="city-search">
    <h2 id="city-search-title">{town.kind === "town" ? tr("Across the town", "ఊరంతటా", "ಊರಿನಾದ್ಯಂತ") : tr("Across the city", "నగరమంతటా", "ನಗರದಾದ್ಯಂತ")} · {lang === "en" ? town.name_en : town.name_te || town.name_en}</h2>
    {origin && <>
      <p className="small muted">{tr("Straight-line distance from", "ఇక్కడి నుంచి నేరుగా దూరం", "ಇಲ್ಲಿಂದ ನೇರ ದೂರ")} {area}</p>
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3, 5, 10].map(n => <button key={n} type="button" aria-pressed={km === n}
          className={km === n ? "btn btn-primary" : "btn btn-secondary"} onClick={() => setRadius(n)}>
          {n ? n + tr(" km", " కి.మీ.", " ಕಿಮೀ") : tr("All areas", "అన్ని ప్రాంతాలు", "ಎಲ್ಲ ಪ್ರದೇಶಗಳು")}
        </button>)}
      </div>
    </>}
    <div role="status" className="my-3 text-sm">
      {results.isError || results.isPaused ? tr("City search unavailable. Try again when online.", "నగర శోధన అందుబాటులో లేదు. మళ్లీ ప్రయత్నించండి.", "ನಗರ ಹುಡುಕಾಟ ಲಭ್ಯವಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.") :
        results.isPending ? tr("Searching…", "వెతుకుతున్నాం…", "ಹುಡುಕಲಾಗುತ್ತಿದೆ…") :
        items.length ? tr("Map listings may be unverified.", "మ్యాప్ వివరాలు ధృవీకరించి ఉండకపోవచ్చు.", "ನಕ್ಷೆಯ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸದೇ ಇರಬಹುದು.") :
        matches.length ? tr("Matching places are listed above.", "ఫలితాలు పైన ఉన్నాయి.", "ಫಲಿತಾಂಶಗಳು ಮೇಲಿವೆ.") :
        openOnly ? tr("No confirmed open matches. Turn off Open now to see all.", "తెరిచి ఉన్నట్లు తెలిసిన ఫలితాలు లేవు. ఫిల్టర్ తీసివేయండి.", "ತೆರೆದಿರುವ ಫಲಿತಾಂಶಗಳಿಲ್ಲ. ಫಿಲ್ಟರ್ ತೆಗೆದುಹಾಕಿ.") :
        km ? tr("Try a wider radius.", "దూరం పెంచి చూడండి.", "ಹುಡುಕಾಟದ ವ್ಯಾಪ್ತಿ ಹೆಚ್ಚಿಸಿ.") :
        shown.length ? tr("No additional matches.", "మరిన్ని ఫలితాలు లేవు.", "ಹೆಚ್ಚುವರಿ ಫಲಿತಾಂಶಗಳಿಲ್ಲ.") :
        tr("No city matches.", "నగరంలో ఫలితాలు లేవు.", "ನಗರದಲ್ಲಿ ಫಲಿತಾಂಶಗಳಿಲ್ಲ.")}
    </div>
    {km > 0 && !openOnly && results.isSuccess && !matches.length && <p><button type="button" className="btn btn-primary" onClick={() => setRadius(0)}>
      {tr("Search all areas", "అన్ని ప్రాంతాల్లో వెతకండి", "ಎಲ್ಲ ಪ್ರದೇಶಗಳಲ್ಲಿ ಹುಡುಕಿ")}</button></p>}
    {items.length > 0 && <>
      {items[0].similar && <p className="m-0 mb-2"><strong>{tr("No exact match. These names sound similar:", "సరిగ్గా అదే పేరు దొరకలేదు. ఇలా వినిపించే పేర్లు:", "ಅದೇ ಹೆಸರು ಸಿಗಲಿಲ್ಲ. ಹೀಗೆ ಕೇಳಿಸುವ ಹೆಸರುಗಳು:")}</strong></p>}
      <ul className="route-list">
        {items.map(row => <li key={row.id}><a href={`https://www.google.com/maps/search/?api=1&query=${row.lat},${row.lon}`}
          target="_blank" rel="noopener noreferrer" className="flex flex-wrap items-center justify-between gap-2 p-3">
          <span><strong>{row.name}</strong><span className="block small muted">{row.category}{row.area && " · " + row.area}</span>
            {row.status && <span className="block small">{lang === "te" ? (row.status.open ? "తెరిచి ఉంది" : "మూసి ఉంది") : row.status.text}</span>}</span>
          <span>{row.metres !== null && (row.metres < 1000 ? row.metres + " m · " : (row.metres / 1000).toFixed(1) + " km · ")}
            {tr("Map", "మ్యాప్", "ನಕ್ಷೆ")} ↗</span>
        </a></li>)}
      </ul>
      <p className="small muted">Overture Maps Places (CDLA-Permissive-2.0) · © OpenStreetMap contributors (ODbL)</p>
    </>}
  </section>;
}
