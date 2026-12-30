import "./market/market.css";
import "./trains/trains.css";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type MouseEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { LoadFailed } from "../components/LoadFailed";
import { TripsLink } from "../components/SeasonLink";
import { ShareButton } from "../components/Share";
import { TownPageTop } from "../components/TownPageTop";
import { townPath, useOoru } from "../ooru";
import { formatDate, useTitle } from "../util";
import { useLang } from "../i18n";
import { Board, Row } from "./trains/Board";
import { coming, indiaNow, minutes, runs, type Station, type TrainPage } from "./trains/data";
import { Reach } from "./trains/Reach";
import { useTrainWords } from "./trains/words";

/* Trains for a town: the next one from its station, where the trains go and every train of the day. A town without a
   station chooses among those near it. Editors enter the trains from the railway timetable (Admin → Trains). */

const LIVE = "https://enquiry.indianrail.gov.in/mntes/"; // the railway's own running status
const PLACES = 8, SOON = 5;

export function Trains() {
  const { lang, locale } = useLang();
  const { say, clock, long, days, name, trainName, heading } = useTrainWords();
  const { town } = useOoru();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const asked = params.get("station") ?? "", to = params.get("to") ?? "";
  const q = useQuery({ queryKey: ["train-page", asked], queryFn: () => request<TrainPage>("/trains/page", { params: { station: asked || undefined } }),
    staleTime: 5 * 60_000, placeholderData: (before) => before });
  const [ms, setMs] = useState(Date.now);
  useEffect(() => { const id = setInterval(() => setMs(Date.now()), 20_000); return () => clearInterval(id); }, []);
  const [allPlaces, setAllPlaces] = useState(false);
  const d = q.data, now = indiaNow(ms), st = d?.station ?? null;
  const home = { name_en: town.name_en, name_te: town.name_te || town.name_en };
  const from = st ? name(st.own && d!.stations.filter((s) => s.own).length === 1 ? home : { name_en: st.town_en ?? st.name_en, name_te: st.town_te ?? st.name_te }) : name(home);
  const place = d?.places.find((p) => p.key === to);
  const title = place ? say([`${from} to ${name(place)}`, `${from} నుంచి ${name(place)}`, `${from} – ${name(place)}`])
    : to === "all" || !d || d.own_station || !d.stations.length ? say([`Trains from ${from}`, `${from} రైళ్లు`, `${from} ರೈಲುಗಳು`])
      : say([`Trains near ${name(home)}`, `${name(home)} దగ్గరి రైళ్లు`, `${name(home)} ಹತ್ತಿರದ ರೈಲುಗಳು`]);
  useTitle(place ? say([`${title}: train times`, `${title}: రైళ్ల సమయాలు`, `${title}: ರೈಲು ಸಮಯ`]) : title);

  const address = (station: string, where = "") => {
    const p = new URLSearchParams();
    if (station) p.set("station", station);
    if (where) p.set("to", where);
    if (params.get("lang")) p.set("lang", params.get("lang")!);
    return `/trains${p.size ? `?${p}` : ""}`;
  };
  const link = (path: string) => ({ href: townPath(path), onClick: (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // a new tab
    e.preventDefault(); navigate(path); window.scrollTo({ top: 0 });
  } });
  const trains = d?.trains ?? [], soon = coming(trains, now), next = soon[0];
  const goesTo = (k: string) => trains.filter((t) => t.goes.some((g) => g.to === k));
  const board = d && (place || to === "all");
  const far = (s: Station) => (s.own ? s.km ? say([`${s.km} km from the bus stand`, `బస్టాండ్ నుంచి ${s.km} కి.మీ.`, `ಬಸ್ ನಿಲ್ದಾಣದಿಂದ ${s.km} ಕಿ.ಮೀ.`])
    : s.walk_km ? say([`${s.walk_km} km on foot from the bus stand`, `బస్టాండ్ నుంచి నడకలో ${s.walk_km} కి.మీ.`, `ಬಸ್ ನಿಲ್ದಾಣದಿಂದ ನಡಿಗೆ ${s.walk_km} ಕಿ.ಮೀ.`]) : ""
    : s.km ? say([`${s.km} km by road`, `రోడ్డు మార్గంలో ${s.km} కి.మీ.`, `ರಸ್ತೆಯಲ್ಲಿ ${s.km} ಕಿ.ಮೀ.`]) : "");
  const line = !d ? " " : place ? say([`${goesTo(to).filter((t) => runs(t, now.day)).length} trains today, ${goesTo(to).length} in the week`, `ఈరోజు ${goesTo(to).filter((t) => runs(t, now.day)).length} రైళ్లు, వారంలో ${goesTo(to).length}`, `ಇಂದು ${goesTo(to).filter((t) => runs(t, now.day)).length} ರೈಲುಗಳು, ವಾರದಲ್ಲಿ ${goesTo(to).length}`])
    : !d.own_station && d.stations.length && to !== "all" ? say([`${town.name_en} has no station. Choose one nearby.`, `${home.name_te}లో స్టేషన్ లేదు. దగ్గరిది ఎంచుకోండి.`, `${home.name_te}: ನಿಲ್ದಾಣ ಇಲ್ಲ. ಹತ್ತಿರದ್ದು ಆರಿಸಿ.`])
      : st ? [name(st), far(st)].filter(Boolean).join(" · ") : "";

  const others = d?.own_station ? d.stations.filter((s) => s.code !== st?.code) : d?.stations ?? []; // without a station of its own, a town chooses from all of them
  const pick = others.length > 0 && <ul className="market-list" data-testid="stations">{others.map((s) => (
    <li key={s.code}><a {...link(address(s.code))} aria-current={s.code === st?.code ? "true" : undefined}>
      <span><b>{name(s)}</b><small>{[far(s), s.next && say([`next ${clock(indiaNow(Date.parse(s.next)).minute)}`, `తదుపరి ${clock(indiaNow(Date.parse(s.next)).minute)}`, `ಮುಂದಿನದು ${clock(indiaNow(Date.parse(s.next)).minute)}`])].filter(Boolean).join(" · ")}</small></span>
      {s.today > 0 && <strong>{s.today}<small> {say(["today", "ఈరోజు", "ಇಂದು"])}</small></strong>}</a></li>))}</ul>;

  const card = d && !board && <div className="price-big train-big" data-testid="next-train">
    {next ? <>
      <div className="price-head"><h2>{say(["Next train", "తదుపరి రైలు", "ಮುಂದಿನ ರೈಲು"])}{!d.own_station || !st?.own ? ` · ${from}` : ""}</h2>
        <em className="up">{next.wait === 0 ? say(["now", "ఇప్పుడే", "ಈಗ"]) : say([`in ${long(next.wait)}`, `${long(next.wait)}లో`, `${long(next.wait)} ನಂತರ`])}</em></div>
      <p className="price-num">{clock(minutes(next.train.departs!))} {next.tomorrow && <small>{say(["tomorrow", "రేపు", "ನಾಳೆ"])}</small>}</p>
      <h3>{trainName(next.train)} · {next.train.number}</h3>
      <p>{heading(next.train, d.places)}</p>
      <p>{[next.train.platform && say([`Platform ${next.train.platform}`, `ప్లాట్‌ఫాం ${next.train.platform}`, `ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ${next.train.platform}`]), days(next.train)].filter(Boolean).join(" · ")}</p>
    </> : <>
      <h2>🚆 {trains.length ? say(["No more trains today or tomorrow", "ఈరోజు, రేపు ఇక రైళ్లు లేవు", "ಇಂದು, ನಾಳೆ ಇನ್ನು ರೈಲುಗಳಿಲ್ಲ"]) : say(["Train times are coming", "రైళ్ల సమయాలు త్వరలో", "ರೈಲು ಸಮಯ ಶೀಘ್ರದಲ್ಲಿ"])}</h2>
      {!trains.length && <p>{say(["We add them only from the official railway timetable. Until then, see them on the railway's own site.", "అధికారిక రైల్వే టైమ్‌టేబుల్ నుంచి మాత్రమే చేరుస్తాం. అప్పటివరకు రైల్వే సొంత సైట్‌లో చూడండి.", "ಅಧಿಕೃತ ರೈಲ್ವೆ ವೇಳಾಪಟ್ಟಿಯಿಂದ ಮಾತ್ರ ಸೇರಿಸುತ್ತೇವೆ. ಅಲ್ಲಿಯವರೆಗೆ ರೈಲ್ವೆಯ ಸ್ವಂತ ಸೈಟ್‌ನಲ್ಲಿ ನೋಡಿ."])}</p>}
    </>}
    {st?.lat && <a className="btn btn-quiet" target="_blank" rel="noopener noreferrer" href={"https://www.google.com/maps/dir/?" + new URLSearchParams({ api: "1", destination: `${st.lat},${st.lon}` })}>🧭 {say([`The way to ${st.name_en}`, `${st.name_te}: దారి`, `${st.name_te}: ದಾರಿ`])}</a>}
  </div>;
  const share = (list: typeof trains, head: string, path: string) => <div className="price-share-row"><ShareButton small={false} path={path}
    text={[`🚆 ${head}`, ...list.slice(0, 8).map((t) => { const g = t.goes.find((x) => x.to === to); return `${clock(minutes(t.departs!))} · ${trainName(t)} ${t.number}${g?.at ? ` → ${clock(minutes(g.at))}` : ""} (${days(t)})`; })].join("\n")} /></div>;
  const places = d?.places.slice(0, allPlaces ? undefined : PLACES) ?? [];

  return <>
    <TownPageTop title={title} line={line} art={<span className="market-art" aria-hidden="true">🚆</span>}>
      {q.isError && !d && <div className="panel"><LoadFailed again={() => void q.refetch()} /></div>}
      {!d && !q.isError && <div className="skeleton min-h-56" aria-busy="true" />}
      {d && !board && (d.own_station || !d.stations.length ? card : pick)}
    </TownPageTop>
    {d && <div className="wrap page-body" aria-busy={q.isPlaceholderData || undefined}>
      {board && <>
        <a className="train-back" {...link(address(asked))}>← {say([`All trains from ${from}`, `${from} రైళ్లన్నీ`, `${from}: ಎಲ್ಲ ರೈಲುಗಳು`])}</a>
        <Board key={to} trains={trains} places={d.places} to={place ? to : undefined} now={now} />
        {place && share(goesTo(to), say([`Trains: ${title}`, `రైళ్లు: ${title}`, `ರೈಲುಗಳು: ${title}`]), address(asked, to))}
      </>}
      {!board && !d.own_station && d.stations.length > 0 && <section className="page-part">{card}</section>}
      {!board && places.length > 0 && <section className="page-part" aria-labelledby="where-h" data-testid="train-places">
        <h2 id="where-h">{say(["Where do you want to go?", "ఎక్కడికి వెళ్లాలి?", "ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು?"])}</h2>
        <ul className="go-cards">{places.map((p) => { const n = goesTo(p.key).filter((t) => runs(t, now.day)).length;
          return <li key={p.key}><a {...link(address(asked, p.key))}><b>{name(p)}</b><small>{n ? say([`${n} today`, `ఈరోజు ${n}`, `ಇಂದು ${n}`]) : say([`${p.trains} in the week`, `వారంలో ${p.trains}`, `ವಾರದಲ್ಲಿ ${p.trains}`])}</small></a></li>; })}</ul>
        {!allPlaces && d.places.length > PLACES && <button type="button" className="btn btn-quiet mt-3" onClick={() => setAllPlaces(true)}>{say([`All ${d.places.length} places`, `మొత్తం ${d.places.length} ఊళ్లు`, `ಎಲ್ಲ ${d.places.length} ಊರುಗಳು`])}</button>}
      </section>}
      {!board && soon.length > 1 && <section className="page-part" aria-labelledby="later-h">
        <h2 id="later-h">{soon[1].tomorrow ? say(["Tomorrow", "రేపు", "ನಾಳೆ"]) : say(["Later today", "ఈరోజు తర్వాత", "ಇಂದು ನಂತರ"])}</h2>
        <ul className="train-list">{soon.slice(1, 1 + SOON).filter((x) => x.tomorrow === soon[1].tomorrow).map((x) => <Row key={x.train.id} train={x.train} places={d.places} />)}</ul></section>}
      {!board && trains.length > 0 && <>
        <p className="mt-3"><a className="btn btn-quiet" {...link(address(asked, "all"))}>{say([`All ${trains.length} trains`, `మొత్తం ${trains.length} రైళ్లు`, `ಎಲ್ಲ ${trains.length} ರೈಲುಗಳು`])}</a></p>
        {soon.length > 0 && share(soon.map((x) => x.train), say([`Trains from ${from}`, `${from} రైళ్లు`, `${from} ರೈಲುಗಳು`]), address(asked))}</>}
      {st && !st.own && <Reach station={st} trains={place ? soon.filter((x) => x.train.goes.some((g) => g.to === to)) : soon} town={home} />}
      {!board && d.own_station && pick && <section className="page-part" aria-labelledby="near-h"><h2 id="near-h">{say(["Other stations nearby", "దగ్గరి ఇతర స్టేషన్లు", "ಹತ್ತಿರದ ಇತರ ನಿಲ್ದಾಣಗಳು"])}</h2>{pick}</section>}
      <a className="tell-card" href={LIVE} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">📍</span>
        <span><b>{trains.length ? say(["Is my train late?", "నా రైలు ఆలస్యమా?", "ನನ್ನ ರೈಲು ತಡವೇ?"]) : say(["See trains on the railway's site", "రైల్వే సైట్‌లో రైళ్లు చూడండి", "ರೈಲ್ವೆ ಸೈಟ್‌ನಲ್ಲಿ ರೈಲುಗಳನ್ನು ನೋಡಿ"])}</b>
          <small>{say(["The railway's own running status, or call 139", "రైల్వే సొంత సమాచారం, లేదా 139కు ఫోన్ చేయండి", "ರೈಲ್ವೆಯ ಸ್ವಂತ ಮಾಹಿತಿ, ಅಥವಾ 139ಗೆ ಕರೆ ಮಾಡಿ"])}</small></span><b aria-hidden="true">→</b></a>
      {st?.own && st.slug && <Link className="tell-card" to={`/distance/${st.slug}`}><span aria-hidden="true">🚌</span>
        <span><b>{say(["From the station to the bus stand", "స్టేషన్ నుంచి బస్టాండ్‌కు", "ನಿಲ್ದಾಣದಿಂದ ಬಸ್ ನಿಲ್ದಾಣಕ್ಕೆ"])}</b><small>{far(st)}</small></span><b aria-hidden="true">→</b></Link>}
      <div className="my-5 max-w-md"><TripsLink on="trains" /></div>
      <p><Link to="/journey">🧭 {say(["Plan a journey with bus and train changes", "బస్సు, రైలు మార్పులతో ప్రయాణం ప్లాన్", "ಬಸ್, ರೈಲು ಬದಲಾವಣೆಗಳೊಂದಿಗೆ ಪ್ರಯಾಣ ಯೋಜನೆ"])}</Link></p>
      {trains.length > 0 && <p className="small muted" lang={lang}>{say(["From the Indian Railways timetable, entered and checked by our editors. Some small passenger trains may be missing.", "భారతీయ రైల్వే టైమ్‌టేబుల్ నుంచి, మా ఎడిటర్లు చేర్చి సరిచూసినవి. కొన్ని చిన్న ప్యాసింజర్ రైళ్లు లేకపోవచ్చు.", "ಭಾರತೀಯ ರೈಲ್ವೆ ವೇಳಾಪಟ್ಟಿಯಿಂದ, ನಮ್ಮ ಸಂಪಾದಕರು ಸೇರಿಸಿ ಪರಿಶೀಲಿಸಿದವು. ಕೆಲವು ಸಣ್ಣ ಪ್ಯಾಸೆಂಜರ್ ರೈಲುಗಳು ಇಲ್ಲದಿರಬಹುದು."])}
        {d.checked && ` ${say(["Oldest check", "పాత తనిఖీ", "ಹಳೆಯ ಪರಿಶೀಲನೆ"])}: ${formatDate(d.checked, locale)}.`}
        {" "}{say(["Trains run late and times change: check with the railway before you travel.", "రైళ్లు ఆలస్యం కావచ్చు, సమయాలు మారవచ్చు: బయలుదేరే ముందు రైల్వేలో కనుక్కోండి.", "ರೈಲುಗಳು ತಡವಾಗಬಹುದು, ಸಮಯ ಬದಲಾಗಬಹುದು: ಹೊರಡುವ ಮೊದಲು ರೈಲ್ವೆಯಲ್ಲಿ ಕೇಳಿ."])}
        {" "}<Link to="/contact?type=correction">{say(["Report a wrong time", "తప్పు సమయం తెలపండి", "ತಪ್ಪು ಸಮಯ ತಿಳಿಸಿ"])}</Link></p>}
    </div>}
  </>;
}
