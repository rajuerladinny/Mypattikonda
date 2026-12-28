import type { PlaceDetail } from "../api";
import { dayName, formatTime, useLang } from "../i18n";
import { ends, isStation, touching } from "../pages/distance/data";
import { useSay } from "../pages/PhotoContest";
import { useOoru } from "../ooru";
import { formatDate, telHref } from "../util";
import "./day-pages.css";

const RANGE = /([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)/g;

/** What a visitor asks first about a temple or sight: when it opens, how far it is, and the way there. Hours that only
 *  another website gives are said to be that, and never shown as "open now". */
export function TempleTop({ place, route }: { place: PlaceDetail; route: string }) {
  const { lang, locale, pick } = useLang();
  const say = useSay();
  const { town } = useOoru();
  const tr = place.travel, temple = place.category.slug === "temples";
  const sure = !!(tr?.timings_official || tr?.timings_told || /Government of India|district website/.test(tr?.timings_source?.title ?? ""));
  const st = place.open_status, tm = (x: string) => formatTime(x, lang);
  const road = touching([place.slug], town.slug).find((p) => !isStation(p) && p.km && ends(p, "en").includes(town.name_en));
  const next = st?.next_open;
  const state = !st ? "" : st.is_open ? say(`Open now${st.closes ? `, until ${tm(st.closes)}` : ""}`, `ఇప్పుడు తెరిచి ఉంది${st.closes ? `, ${tm(st.closes)} వరకు` : ""}`, `ಈಗ ತೆರೆದಿದೆ${st.closes ? `, ${tm(st.closes)} ವರೆಗೆ` : ""}`)
    : next ? (next.in_days === 0 ? say(`Opens at ${tm(next.time)}`, `${tm(next.time)}కి తెరుస్తారు`, `${tm(next.time)}ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ`)
      : next.in_days === 1 ? say(`Closed now, opens tomorrow ${tm(next.time)}`, `ఇప్పుడు మూసి ఉంది, రేపు ${tm(next.time)}కి తెరుస్తారు`, `ಈಗ ಮುಚ್ಚಿದೆ, ನಾಳೆ ${tm(next.time)}ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ`)
        : say(`Opens ${dayName(next.weekday, lang)} ${tm(next.time)}`, `${dayName(next.weekday, lang)} ${tm(next.time)}కి తెరుస్తారు`, `${dayName(next.weekday, lang)} ${tm(next.time)}ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ`)) : "";
  return (
    <section className="day-top temple-top" aria-labelledby="tt-h">
      <h2 id="tt-h">{temple ? say("Darshan timings", "దర్శన సమయాలు", "ದರ್ಶನ ಸಮಯ") : say("Opening hours", "తెరిచి ఉండే సమయాలు", "ತೆರೆಯುವ ಸಮಯ")}</h2>
      {place.hours.length ? place.hours.map((h) => <div key={h.label} className="temple-hours">
        <span>{h.label === "Daily" ? say("Every day", "ప్రతి రోజూ", "ಪ್ರತಿದಿನ") : h.label}</span>
        {[...h.value.matchAll(RANGE)].map((m) => <strong key={m[0]}>{tm(`${m[1]}:${m[2]}`)} – {tm(`${m[3]}:${m[4]}`)}</strong>)}
      </div>) : <p>{say("We don't have confirmed timings yet.", "నిర్ధారించిన సమయాలు మా దగ్గర ఇంకా లేవు.", "ಖಚಿತ ಸಮಯ ನಮ್ಮಲ್ಲಿ ಇನ್ನೂ ಇಲ್ಲ.")}</p>}
      {place.hours.length > 0 && (sure ? state && <span className={`day-state ${st?.is_open ? "" : "is-over"}`}>{state}</span>
        : <span className="day-state">{say("Not confirmed by the temple. Call before you go.", "ఆలయం నిర్ధారించలేదు. వెళ్లే ముందు ఫోన్ చేయండి.", "ದೇವಸ್ಥಾನ ಖಚಿತಪಡಿಸಿಲ್ಲ. ಹೋಗುವ ಮೊದಲು ಕರೆ ಮಾಡಿ.")}</span>)}
      <div className="temple-do">
        <a href={route} target="_blank" rel="noopener noreferrer"><b>🗺️ {say("Open the route", "దారి చూడండి", "ದಾರಿ ನೋಡಿ")}</b>
          {road && <small>{say(`about ${road.km} km by road from ${town.name_en}`, `${town.name_te} నుండి రోడ్డు మార్గంలో సుమారు ${road.km} కి.మీ.`, `${town.name_te}ನಿಂದ ರಸ್ತೆಯಲ್ಲಿ ಸುಮಾರು ${road.km} ಕಿ.ಮೀ.`)}</small>}</a>
        {place.phone && <a href={telHref(place.phone)}><b>📞 {say("Call the temple", "ఆలయానికి ఫోన్ చేయండి", "ದೇವಸ್ಥಾನಕ್ಕೆ ಕರೆ ಮಾಡಿ")}</b><small>{place.phone}</small></a>}
      </div>
      {tr?.timings_source && <p className="day-from">{say("Timings from", "సమయాల మూలం:", "ಸಮಯದ ಮೂಲ:")} {tr.timings_source.url
        ? <a href={tr.timings_source.url} target="_blank" rel="noopener noreferrer">{tr.timings_source.title}</a> : tr.timings_source.title}
        {tr.timings_checked && <> · {formatDate(tr.timings_checked, locale)}</>}. {pick("Festival days can differ.", "పండుగ రోజుల్లో మారవచ్చు.")}</p>}
    </section>
  );
}
