import "./distance.css";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useParams } from "react-router-dom";
import { api } from "../../api";
import { Crumbs } from "../../components/Crumbs";
import { trackShare } from "../../components/shareCount";
import { thisPageLink } from "../../components/shareLink";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { formatDate, useTitle } from "../../util";
import { NotFound } from "../NotFound";
import { useSay } from "../PhotoContest";
import { MEASURED, PAIRS, byName, drive, ends, isStation, nameOf, ofTown, points, route, sharing, slug, visits, type Pair } from "./data";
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

function All() {
  const { town } = useOoru();
  const { pick } = useLang();
  const say = useSay();
  const mine = ofTown(town.slug);
  const title = say(`Road distances from ${town.name_en}`, `${town.name_te} నుండి రోడ్డు దూరాలు`, "ರಸ್ತೆ ದೂರಗಳು");
  useTitle(title);
  return (
    <div className="wrap dist">
      <Crumbs>{say("Road distances", "రోడ్డు దూరాలు", "ರಸ್ತೆ ದೂರಗಳು")}</Crumbs>
      <h1>{mine.length ? title : say("Road distances", "రోడ్డు దూరాలు", "ರಸ್ತೆ ದೂರಗಳು")}</h1>
      <DistanceList pairs={mine.length ? mine : PAIRS} />
      <Source />
      <p><Link to="/visit">{pick("Places to visit", "దర్శనీయ స్థలాలు")} →</Link></p>
    </div>
  );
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
      {near.length > 0 && <section className="section"><h2>{say("Other distances", "ఇతర దూరాలు", "ಇತರ ದೂರಗಳು")}</h2><DistanceList pairs={near} /></section>}
    </div>
  );
}

const THROUGH: Record<string, [string, string, string]> = {
  dornala: ["Measured on the road through Dornala.", "దోర్నాల మీదుగా వెళ్లే రోడ్డులో కొలిచినది.", "ದೋರ್ನಾಳ ಮೂಲಕ ಹೋಗುವ ರಸ್ತೆಯಲ್ಲಿ ಅಳೆದದ್ದು."],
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
