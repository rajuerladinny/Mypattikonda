import "./bus-top.css";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { request } from "../../api";
import { about } from "../../components/distText";
import { HERE_ID, metresBetween, saveHere, useMyApartment } from "../../components/myApartment";
import { useT3 } from "../../components/useT3";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { useSections } from "../../sections";

/* The parts of a town's Buses page that don't need a timetable: its bus stand, where people go from it and the railway
   station. The server works them out from the town's own data (backend bus_page.py) and writes them into the page. */

interface Named { name_en: string; name_te: string }
interface Stand extends Named { lat: number; lon: number; dist: number | null }
interface Road extends Named { slug: string; km: number; bus: string | null }
interface Station extends Named { slug: string; km: number | null; walk_km: number | null; town_en: string | null; town_te: string | null }
interface BusPage { stand: Stand | null; roads: Road[]; trains: Station[]; more: (Named & { bus: string })[] }

export const useBusPage = () => useQuery({ queryKey: ["bus-page"], queryFn: () => request<BusPage>("/buses/page"), staleTime: 60 * 60_000 });
const useName = () => {
  const te = useLang().lang === "te";
  return (x: Named) => (te ? x.name_te : x.name_en);
};

/** The dark top; what comes first (the bus stand, or the form for a bus time) sits on its lower edge. */
export function BusHero({ title, children }: { title: string; children: ReactNode }) {
  const say = useT3();
  const d = useBusPage().data;
  return (
    <>
      <div className="bus-hero">
        <div className="wrap">
          <h1>{title}</h1>
          {d && (d.stand || d.roads.length > 0) && <p>{d.trains.length > 0 && d.roads.length > 0 ? say(["Bus stand, distances and trains", "బస్టాండ్, దూరాలు, రైళ్లు", "ಬಸ್ ನಿಲ್ದಾಣ, ದೂರಗಳು, ರೈಲುಗಳು"])
            : d.trains.length > 0 ? say(["Bus stand and railway station", "బస్టాండ్, రైల్వే స్టేషన్", "ಬಸ್ ನಿಲ್ದಾಣ, ರೈಲು ನಿಲ್ದಾಣ"]) : say(["Bus stand and bus stops", "బస్టాండ్, బస్ స్టాపులు", "ಬಸ್ ನಿಲ್ದಾಣಗಳು"])}</p>}
          <svg viewBox="0 0 96 58" aria-hidden="true"><g fill="none" stroke="#ffd166" strokeWidth="2.5" strokeLinejoin="round">
            <rect x="4" y="4" width="84" height="38" rx="8" fill="#0e5a3f" /><path d="M4 26h84M24 4v22M44 4v22M64 4v22" />
            <circle cx="23" cy="44" r="7" fill="#04261c" /><circle cx="69" cy="44" r="7" fill="#04261c" /></g></svg>
        </div>
      </div>
      <div className="wrap bus-first">{children}</div>
    </>
  );
}

/** The main bus stand: where it is, the way there, and how far it is from the reader once they ask. */
export function BusStand() {
  const { lang } = useLang();
  const say = useT3(), name = useName();
  const q = useBusPage(), stand = q.data?.stand;
  const [home] = useMyApartment();
  const [spot, setSpot] = useState<{ lat: number; lon: number } | null>(null); // outside the town it isn't kept as a starting point
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (q.isLoading) return <div className="bus-stand skeleton min-h-48" aria-hidden="true" />;
  if (!stand) return null;
  const me = spot ?? (home.id === HERE_ID && typeof home.lat === "number" && typeof home.lon === "number" ? { lat: home.lat, lon: home.lon } : null);
  const locate = () => {
    if (!navigator.geolocation) { setFailed(true); return; }
    setBusy(true); setFailed(false);
    navigator.geolocation.getCurrentPosition(({ coords: { latitude: lat, longitude: lon } }) => { setBusy(false); setSpot({ lat, lon }); saveHere(lat, lon); },
      () => { setBusy(false); setFailed(true); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  };
  const way = "https://www.google.com/maps/dir/?" + new URLSearchParams({ api: "1", destination: `${stand.lat},${stand.lon}` });
  return (
    <section className="bus-stand" aria-labelledby="stand-h" data-testid="bus-stand">
      <small>{say(["Bus stand", "బస్టాండ్", "ಬಸ್ ನಿಲ್ದಾಣ"])}</small>
      <h2 id="stand-h">{name(stand)}</h2>
      <p role="status">{me ? say([`${about(metresBetween(me, stand), "en")} from you, in a straight line`, `మీ నుంచి ${about(metresBetween(me, stand), "te")} (నేరు దూరం)`, `ನಿಮ್ಮಿಂದ ${about(metresBetween(me, stand), "kn")} (ನೇರ ದೂರ)`])
        : stand.dist !== null && say([`${about(stand.dist, "en")} from the town centre`, `ఊరి మధ్య నుంచి ${about(stand.dist, "te")}`, `ಊರಿನ ಮಧ್ಯದಿಂದ ${about(stand.dist, "kn")}`])}</p>
      <div className="bus-acts">
        <a href={way} target="_blank" rel="noopener noreferrer">🧭 {say(["Open the route", "దారి చూడండి", "ದಾರಿ ನೋಡಿ"])}</a>
        <button type="button" onClick={locate} disabled={busy}>📍 {busy ? say(["Finding you…", "చూస్తున్నాం…", "ಹುಡುಕುತ್ತಿದ್ದೇವೆ…"]) : say(["How far from me?", "నా నుంచి ఎంత?", "ನನ್ನಿಂದ ಎಷ್ಟು ದೂರ?"])}</button>
      </div>
      {failed && <p className="small bus-failed" role="alert" lang={lang}>{say(["Couldn't get your location. Allow it for this site and try again.", "లొకేషన్ రాలేదు. ఈ సైట్‌కు అనుమతి ఇచ్చి మళ్లీ ప్రయత్నించండి.", "ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ. ಈ ಸೈಟ್‌ಗೆ ಅನುಮತಿ ನೀಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."])}</p>}
    </section>
  );
}

/** Where people go from here, nearest first. `next` gives a timetable's next bus; undefined while the town has no times. */
export function WhereTo({ next }: { next?: (route: string) => string }) {
  const say = useT3(), name = useName();
  const d = useBusPage().data;
  if (!d || d.roads.length + d.more.length === 0) return null;
  const all = d.roads.length >= 8;
  return (
    <section className="bus-part" aria-labelledby="go-h" data-testid="where-to">
      <h2 id="go-h">{say(["Where do you want to go?", "ఎక్కడికి వెళ్తున్నారు?", "ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು?"])}</h2>
      {d.roads.length > 0 && <p className="muted">{say(["Distance by road", "రోడ్డు దూరం", "ರಸ್ತೆ ದೂರ"])}</p>}
      <ul className="bus-go">
        {d.roads.map((r) => (
          <li key={r.slug}>
            <Link to={`/distance/${r.slug}`}><b>{name(r)}</b><strong>{r.km} <small>{say(["km", "కి.మీ.", "ಕಿ.ಮೀ."])}</small></strong>
              <span>{say(["Way there", "దారి చూడండి", "ದಾರಿ ನೋಡಿ"])} →</span></Link>
            {next && r.bus && <Link to={`/buses/${r.bus}`} className="bus-go-next">🚌 {next(r.bus)} →</Link>}
          </li>))}
        {d.more.map((r) => (
          <li key={r.bus}><Link to={`/buses/${r.bus}`}><b>{name(r)}</b><span>🚌 {next?.(r.bus) ?? say(["Buses", "బస్సులు", "ಬಸ್ಸುಗಳು"])} →</span></Link></li>))}
      </ul>
      {all && <p className="mt-3"><Link to="/distance">{say(["All distances", "అన్ని దూరాలు", "ಎಲ್ಲ ದೂರಗಳು"])} →</Link></p>}
    </section>
  );
}

/** The railway stations and how far the bus stand is from them, or the nearest town with a station we have measured. */
export function ByTrain() {
  const say = useT3(), name = useName();
  const { has } = useSections();
  const { town } = useOoru();
  const trains = useBusPage().data?.trains ?? [];
  if (!trains.length) return null;
  const km = say(["km", "కి.మీ.", "ಕಿ.ಮೀ."]);
  return (
    <section className="bus-part bus-train" aria-labelledby="train-h" data-testid="station-to-bus-stand">
      <h2 id="train-h">{say(["Going by train?", "రైల్లో వెళ్తున్నారా?", "ರೈಲಿನಲ್ಲಿ ಹೋಗುತ್ತೀರಾ?"])}</h2>
      <ul>
        {trains.map((s) => (
          <li key={s.slug}><Link to={`/distance/${s.slug}`}><span aria-hidden="true">🚆</span>
            <span><b>{name(s)}</b><small>{s.town_en ? say([`${s.town_en}, by road from here`, `${s.town_te}, ఇక్కడి నుంచి రోడ్డు దూరం`, `${s.town_en}, ಇಲ್ಲಿಂದ ರಸ್ತೆ ದೂರ`])
              : s.km ? say(["From the bus stand, by road", "బస్టాండ్ నుంచి రోడ్డు దూరం", "ಬಸ್ ನಿಲ್ದಾಣದಿಂದ ರಸ್ತೆ ದೂರ"])
                : say(["From the bus stand, on foot", "బస్టాండ్ నుంచి నడకలో", "ಬಸ್ ನಿಲ್ದಾಣದಿಂದ ನಡಿಗೆ"])}</small></span>
            <strong>{s.km ?? s.walk_km} {km}</strong></Link></li>))}
      </ul>
      {has("/trains") && <Link to="/trains" className="bus-train-all">{say([`Train times at ${town.name_en}`, `${town.name_te}: రైళ్ల సమయాలు`, `${town.name_te}: ರೈಲು ಸಮಯ`])} →</Link>}
    </section>
  );
}
