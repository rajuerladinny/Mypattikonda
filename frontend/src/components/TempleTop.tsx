import { trackTap } from "./shareCount";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import type { PlaceDetail } from "../api";
import { dayName, formatTime, useLang } from "../i18n";
import { useSay } from "../pages/PhotoContest";
import { useOoru } from "../ooru";
import { formatDate, telHref } from "../util";
import "./day-pages.css";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const government = (url?: string | null) => { try { return new URL(url ?? "").hostname.endsWith(".gov.in"); } catch { return false; } };
const RANGE = /([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)/g;

/** What a visitor asks first about a temple or sight: when it opens, how far it is, and the way there. Hours that only
 *  another website gives are said to be that, and never shown as "open now". */
export function TempleTop({ place, route, children }: { place: PlaceDetail; route: string; children?: ReactNode }) {
  const { lang, locale, pick, t } = useLang();
  const say = useSay();
  const { town } = useOoru();
  const tr = place.travel, temple = place.category.slug === "temples";
  const sure = !!(tr?.timings_official || tr?.timings_told || government(tr?.timings_source?.url)); // as the server has it (visit_page.py)
  const st = place.open_status, tm = (x: string) => formatTime(x, lang);
  const road = place.road_km ?? tr?.road_km, straight = place.town_km == null ? null : Math.max(1, Math.round(place.town_km));
  const day = (d: string) => new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2024, 0, 1 + WEEK.indexOf(d))); // 1 January 2024 was a Monday
  const days = (l: string) => {
    if (l === "Daily") return say("Every day", "ప్రతి రోజూ", "ಪ್ರತಿದಿನ");
    const names = l.split(/[-,]/);
    if (names.some((d) => !WEEK.includes(d))) return l; // an editor's own words
    const n = names.map(day);
    return l.includes("-") ? say(`${n[0]} to ${n[1]}`, `${n[0]} నుండి ${n[1]} వరకు`, `${n[0]} – ${n[1]}`) : n.join(", ");
  };
  const note = pick(tr?.timings_note_en ?? "", tr?.timings_note_te);
  const next = st?.next_open;
  const state = !st ? "" : st.is_open ? say(`Open now${st.closes ? `, until ${tm(st.closes)}` : ""}`, `ఇప్పుడు తెరిచి ఉంది${st.closes ? `, ${tm(st.closes)} వరకు` : ""}`, `ಈಗ ತೆರೆದಿದೆ${st.closes ? `, ${tm(st.closes)} ವರೆಗೆ` : ""}`)
    : next ? (next.in_days === 0 ? say(`Opens at ${tm(next.time)}`, `${tm(next.time)}కి తెరుస్తారు`, `${tm(next.time)}ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ`)
      : next.in_days === 1 ? say(`Closed now, opens tomorrow ${tm(next.time)}`, `ఇప్పుడు మూసి ఉంది, రేపు ${tm(next.time)}కి తెరుస్తారు`, `ಈಗ ಮುಚ್ಚಿದೆ, ನಾಳೆ ${tm(next.time)}ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ`)
        : say(`Opens ${dayName(next.weekday, lang)} ${tm(next.time)}`, `${dayName(next.weekday, lang)} ${tm(next.time)}కి తెరుస్తారు`, `${dayName(next.weekday, lang)} ${tm(next.time)}ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ`)) : "";
  return (
    <section className="day-top temple-top" aria-labelledby="tt-h">
      <h2 id="tt-h">{temple ? say("Darshan timings", "దర్శన సమయాలు", "ದರ್ಶನ ಸಮಯ") : say("Opening hours", "తెరిచి ఉండే సమయాలు", "ತೆರೆಯುವ ಸಮಯ")}</h2>
      {place.hours.length ? place.hours.map((h) => <div key={h.label} className="temple-hours">
        <span>{days(h.label)}</span>
        {[...h.value.matchAll(RANGE)].map((m) => <strong key={m[0]}>{tm(`${m[1]}:${m[2]}`)} – {tm(`${m[3]}:${m[4]}`)}</strong>)}
        {!h.value.match(RANGE) && <strong>{h.value}</strong>}
      </div>) : <p>{say("We don't have confirmed timings yet.", "నిర్ధారించిన సమయాలు మా దగ్గర ఇంకా లేవు.", "ಖಚಿತ ಸಮಯ ನಮ್ಮಲ್ಲಿ ಇನ್ನೂ ಇಲ್ಲ.")} <Link to={`/contact?type=correction&place=${place.slug}`}>{say("Do you know them? Tell us.", "మీకు తెలుసా? మాకు చెప్పండి.", "ನಿಮಗೆ ಗೊತ್ತೇ? ನಮಗೆ ತಿಳಿಸಿ.")}</Link></p>}
      {place.hours.length > 0 && (sure ? state && <span className={`day-state ${st?.is_open ? "is-open" : "is-over"}`}>{state}</span>
        : <span className="day-state">{temple ? say("Not confirmed by the temple.", "ఆలయం నిర్ధారించలేదు.", "ದೇವಸ್ಥಾನ ಖಚಿತಪಡಿಸಿಲ್ಲ.") : say("Not confirmed by the place itself.", "నిర్వాహకులు నిర్ధారించలేదు.", "ನಿರ್ವಾಹಕರು ಖಚಿತಪಡಿಸಿಲ್ಲ.")}{" "}
          {place.phone ? say("Call before you go.", "వెళ్లే ముందు ఫోన్ చేయండి.", "ಹೋಗುವ ಮೊದಲು ಕರೆ ಮಾಡಿ.") : say("Check before you go.", "వెళ్లే ముందు కనుక్కోండి.", "ಹೋಗುವ ಮೊದಲು ವಿಚಾರಿಸಿ.")}</span>)}
      <div className="temple-do">
        <a href={route} onClick={() => trackTap("visit-route")} target="_blank" rel="noopener noreferrer"><b>🗺️ {say("Open the route", "దారి చూడండి", "ದಾರಿ ನೋಡಿ")}</b>
          {road && <small>{say(`about ${road} km by road from ${town.name_en}`, `${town.name_te} నుండి రోడ్డు మార్గంలో సుమారు ${road} కి.మీ.`, `${town.name_te}ನಿಂದ ರಸ್ತೆಯಲ್ಲಿ ಸುಮಾರು ${road} ಕಿ.ಮೀ.`)}</small>}
          {!road && children && (straight !== null ? <small>{say(`about ${straight} km from ${town.name_en} in a straight line`, `${town.name_te} నుండి నేరుగా సుమారు ${straight} కి.మీ.`, `${town.name_te}ನಿಂದ ನೇರವಾಗಿ ಸುಮಾರು ${straight} ಕಿ.ಮೀ.`)}</small> : place.latitude == null && <small>{t("visit.noLocation")}</small>)}</a>
        {place.phone && <a href={telHref(place.phone)}><b>📞 {temple ? say("Call the temple", "ఆలయానికి ఫోన్ చేయండి", "ದೇವಸ್ಥಾನಕ್ಕೆ ಕರೆ ಮಾಡಿ") : say("Call them", "ఫోన్ చేయండి", "ಕರೆ ಮಾಡಿ")}</b><small>{place.phone}</small></a>}
      </div>
      {children}
      {place.hours.length > 0 && tr?.timings_source && <p className="day-from">{tr.timings_told ? say("Told to us by the people who run it; we called to check", "నిర్వాహకులే చెప్పారు; ఫోన్ చేసి నిర్ధారించుకున్నాం", "ನಡೆಸುವವರೇ ತಿಳಿಸಿದ್ದು; ಕರೆ ಮಾಡಿ ಪರಿಶೀಲಿಸಿದ್ದೇವೆ")
        : <>{say("Timings from", "సమయాల మూలం:", "ಸಮಯದ ಮೂಲ:")} {tr.timings_source.url
          ? <a href={tr.timings_source.url} target="_blank" rel="noopener noreferrer">{tr.timings_source.title}</a> : tr.timings_source.title}</>}
        {tr.timings_checked && <> · {formatDate(tr.timings_checked, locale)}</>}.{note && <> {note}</>}
        {temple && <> {say("Festival days can differ.", "పండుగ రోజుల్లో మారవచ్చు.", "ಹಬ್ಬದ ದಿನಗಳಲ್ಲಿ ಬದಲಾಗಬಹುದು.")}</>}</p>}
    </section>
  );
}
