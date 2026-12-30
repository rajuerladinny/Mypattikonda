import "./distance.css";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { api } from "../../api";
import { Crumbs } from "../../components/Crumbs";
import { trackShare } from "../../components/shareCount";
import { thisPageLink } from "../../components/shareLink";
import { TownPageTop } from "../../components/TownPageTop";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { formatDate, useTitle } from "../../util";
import { NotFound } from "../NotFound";
import { useSay } from "../PhotoContest";
import { MEASURED, PAIRS, byName, drive, ends, far, find, isStation, nameOf, ofTown, points, route, sharing, slug, startOf, visits, type Any, type Pair } from "./data";
import { DistanceList } from "./List";
import { StationPage } from "./Station";

/* How far is it by road? One page per pair people search for, and each town's list. */
export default function Distance() {
  const { slug: name } = useParams();
  const pair = name ? byName(name) : undefined;
  if (!name) return <All />;
  if (!pair) return <NotFound />;
  if (slug(pair) !== name) return <Navigate to={`/distance/${slug(pair)}`} replace />;
  return isStation(pair) ? <StationPage key={name} pair={pair} source={<Source />} /> : <One key={name} pair={pair} />;
}

const ROAD = <svg viewBox="0 0 96 58" aria-hidden="true"><g fill="none" stroke="#ffd166" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
  <path d="M34 54 42 14M74 54 60 14" /><path d="M54 52v-6M53 38v-5M52 26v-4" /><path d="M14 40c-7-8-10-12-10-17a10 10 0 0 1 20 0c0 5-3 9-10 17Z" fill="#0e5a3f" />
  <circle cx="14" cy="23" r="3" /><path d="M84 24c-5-6-7-8-7-12a7 7 0 0 1 14 0c0 4-2 6-7 12Z" fill="#0e5a3f" /></g></svg>;

function All() {
  const { town } = useOoru();
  const { lang } = useLang();
  const say = useSay();
  const [q, setQ] = useState("");
  const mine = ofTown(town.slug), from = startOf(town.slug, lang);
  const plain = say("Road distances", "రోడ్డు దూరాలు", "ರಸ್ತೆ ದೂರಗಳು");
  const title = mine.length ? say(`Road distances from ${town.name_en}`, `${town.name_te} నుండి రోడ్డు దూరాలు`, `${town.name_te}: ರಸ್ತೆ ದೂರಗಳು`) : plain;
  useTitle(title);
  const roads = mine.filter((p) => far(p, town.slug)), others = mine.filter((p) => !isStation(p) && !far(p, town.slug)), stations = mine.filter(isStation);
  const found = find(q, town.slug), asked = q.trim().length > 1;
  return (
    <>
      <TownPageTop title={title} line={from && roads.length > 0 ? say(`From ${from}`, `${from} నుండి`, from) : undefined} art={ROAD}>
        <div className="dist-find" role="search">
          <label htmlFor="dist-q">{say("How far is it to…", "ఎంత దూరం…", "ಎಷ್ಟು ದೂರ…")}</label>
          <input id="dist-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={say("Town or temple", "ఊరు లేదా గుడి", "ಊರು ಅಥವಾ ದೇವಾಲಯ")} autoComplete="off" />
          {asked && <div role="status">{found.length > 0 ? <DistanceList pairs={found.slice(0, 8)} />
            : <p>{say("We haven't measured that one yet.", "ఆ దూరం ఇంకా కొలవలేదు.", "ಆ ದೂರವನ್ನು ಇನ್ನೂ ಅಳೆದಿಲ್ಲ.")}</p>}</div>}
        </div>
      </TownPageTop>
      <div className="wrap page-body dist-all">
        {roads.length > 0 && (
          <section className="page-part" aria-labelledby="near-h">
            <h2 id="near-h">{say("Nearest first", "దగ్గరివి ముందు", "ಹತ್ತಿರದವು ಮೊದಲು")}</h2>
            <p className="muted">{say("Distance by road", "రోడ్డు దూరం", "ರಸ್ತೆ ದೂರ")}</p>
            <ul className="road-cards">
              {roads.map((p) => <li key={slug(p)}><Link to={`/distance/${slug(p)}`}><b>{nameOf(far(p, town.slug)!, lang)}</b>
                <strong>{p.km} <small>{say("km", "కి.మీ.", "ಕಿ.ಮೀ.")}</small></strong><span>{say("Way there", "దారి చూడండి", "ದಾರಿ ನೋಡಿ")} →</span></Link></li>)}
            </ul>
          </section>)}
        {stations.length > 0 && <Part title={say("Railway station to bus stand", "రైల్వే స్టేషన్ నుండి బస్టాండ్", "ರೈಲು ನಿಲ್ದಾಣದಿಂದ ಬಸ್ ನಿಲ್ದಾಣ")} pairs={stations} />}
        {others.length > 0 && <Part title={say("Between other places", "ఇతర ఊళ్ల మధ్య", "ಇತರ ಸ್ಥಳಗಳ ನಡುವೆ")} pairs={others} />}
        {mine.length === 0 && <Part title={plain} pairs={PAIRS} />}
        <Source />
      </div>
    </>
  );
}

function Part({ title, pairs }: { title: string; pairs: Any[] }) {
  return <section className="page-part"><h2>{title}</h2><DistanceList pairs={pairs} /></section>;
}

function One({ pair }: { pair: Pair }) {
  const { lang } = useLang();
  const say = useSay();
  const [a, b] = ends(pair, lang), [from, to] = points(pair, lang);
  const about = say(`about ${pair.km} km`, `సుమారు ${pair.km} కి.మీ.`, `ಸುಮಾರು ${pair.km} ಕಿ.ಮೀ.`);
  const heading = say(`${a} to ${b} distance`, `${a} నుండి ${b} దూరం`, `${a} – ${b} ದೂರ`);
  useTitle(say(`${heading}: ${about} by road`, `${heading}: ${about}`, `${heading}: ${about}`));
  const buses = useQuery({ queryKey: ["bus-routes"], queryFn: () => api.busRoutes() });
  const places = useQuery({ queryKey: ["places", { group: "visit", sort: "distance" }], queryFn: () => api.places({ group: "visit", sort: "distance", limit: 60 }) });
  const bus = buses.data?.find((r) => r.slug === slug(pair));
  const see = visits(pair).filter((v) => places.data?.items.some((p) => p.slug === v.slug));
  const near = sharing(pair);
  const share = `${heading}: ${about}\n${thisPageLink(lang)}`;
  return (
    <div className="wrap dist">
      <Crumbs><Link to="/distance">{say("Road distances", "రోడ్డు దూరాలు", "ರಸ್ತೆ ದೂರಗಳು")}</Link> / {a} – {b}</Crumbs>
      <h1>{heading}</h1>
      <section className="dist-card" aria-label={heading}>
        <p className="dist-km"><span>{say("About", "సుమారు", "ಸುಮಾರು")}</span> <strong>{pair.km}</strong> <span>{say("km by road", "కి.మీ. రోడ్డు దూరం", "ಕಿ.ಮೀ. ರಸ್ತೆ ದೂರ")}</span></p>
        <ol className="dist-line"><li>{from}</li><li>{to}</li></ol>
      </section>
      <dl className="dist-facts">
        <div><dt>{say("There and back", "వెళ్లి రావడానికి", "ಹೋಗಿ ಬರಲು")}</dt><dd>{say(`about ${pair.km * 2} km`, `సుమారు ${pair.km * 2} కి.మీ.`, `ಸುಮಾರು ${pair.km * 2} ಕಿ.ಮೀ.`)}</dd></div>
        <div><dt>{say("At 40 km an hour, without stops", "గంటకు 40 కి.మీ. వేగంతో, ఆగకుండా", "ಗಂಟೆಗೆ 40 ಕಿ.ಮೀ. ವೇಗದಲ್ಲಿ, ನಿಲ್ಲದೆ")}</dt><dd>{drive(pair, lang)}</dd></div>
        {pair.other_km && <div><dt>{say("By another main road", "మరో ప్రధాన రోడ్డులో", "ಇನ್ನೊಂದು ಮುಖ್ಯ ರಸ್ತೆಯಲ್ಲಿ")}</dt><dd>{say(`about ${pair.other_km} km`, `సుమారు ${pair.other_km} కి.మీ.`, `ಸುಮಾರು ${pair.other_km} ಕಿ.ಮೀ.`)}</dd></div>}
      </dl>
      <div className="btn-row">
        <a className="btn" href={route(pair)} target="_blank" rel="noopener noreferrer">🗺️ {say("Open the route", "దారి చూడండి", "ದಾರಿ ನೋಡಿ")}</a>
        <a className="btn btn-secondary" href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" onClick={() => trackShare("trip")}>{say("Share on WhatsApp", "వాట్సాప్‌లో పంపండి", "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಕಳುಹಿಸಿ")}</a>
      </div>
      <Source through={pair.through} />
      {(see.length > 0 || bus) && (
        <ul className="route-list">
          {bus && <li><Link to={`/buses/${bus.slug}`}>🚌 {say(`${a} to ${b} buses`, `${a} నుండి ${b} బస్సులు`, `${a} – ${b} ಬಸ್‌ಗಳು`)}</Link></li>}
          {see.map((v) => <li key={v.id}><Link to={`/visit/${v.slug}`}>🛕 {say(`About ${nameOf(v.id, lang)}`, `${nameOf(v.id, lang)} వివరాలు`, `${nameOf(v.id, lang)}: ವಿವರಗಳು`)}</Link></li>)}
        </ul>
      )}
      {near.length > 0 && <section className="section"><h2>{say("Other distances", "ఇతర దూరాలు", "ಇತರ ದೂರಗಳು")}</h2><DistanceList pairs={near.slice(0, 10)} />
        <p className="mt-3"><Link to="/distance">{say("All distances", "అన్ని దూరాలు", "ಎಲ್ಲ ದೂರಗಳು")} →</Link></p></section>}
    </div>
  );
}

const THROUGH: Record<string, [string, string, string]> = {
  dornala: ["Measured on the road through Dornala.", "దోర్నాల మీదుగా వెళ్లే రోడ్డులో కొలిచినది.", "ದೋರ್ನಾಳ ಮೂಲಕ ಹೋಗುವ ರಸ್ತೆಯಲ್ಲಿ ಅಳೆದದ್ದು."],
  pattikonda: ["Measured on the road through Pattikonda.", "పత్తికొండ మీదుగా వెళ్లే రోడ్డులో కొలిచినది.", "ಪತ್ತಿಕೊಂಡ ಮೂಲಕ ಹೋಗುವ ರಸ್ತೆಯಲ್ಲಿ ಅಳೆದದ್ದು."],
  gooty: ["Measured on the road through Gooty.", "గుత్తి మీదుగా వెళ్లే రోడ్డులో కొలిచినది.", "ಗುತ್ತಿ ಮೂಲಕ ಹೋಗುವ ರಸ್ತೆಯಲ್ಲಿ ಅಳೆದದ್ದು."],
};

function Source({ through = [] }: { through?: string[] }) {
  const { locale } = useLang();
  const say = useSay();
  const day = formatDate(MEASURED, locale);
  return (
    <p className="small muted">
      {through.filter((x) => THROUGH[x]).map((x) => say(...THROUGH[x]) + " ")}
      {say(`Measured on OpenStreetMap roads on ${day}. It can change a little with the road you take.`,
        `ఓపెన్‌స్ట్రీట్‌మ్యాప్ రోడ్ల మీద ${day} న కొలిచినది. మీరు వెళ్లే దారిని బట్టి కొంచెం మారవచ్చు.`,
        `ಓಪನ್‌ಸ್ಟ್ರೀಟ್‌ಮ್ಯಾಪ್ ರಸ್ತೆಗಳಲ್ಲಿ ${day} ರಂದು ಅಳೆದದ್ದು. ನೀವು ಹೋಗುವ ದಾರಿಯಿಂದ ಸ್ವಲ್ಪ ಬದಲಾಗಬಹುದು.`)}{" "}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
    </p>
  );
}
