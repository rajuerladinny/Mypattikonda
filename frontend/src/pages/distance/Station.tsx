import { useQuery } from "@tanstack/react-query";
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { request } from "../../api";
import { Crumbs } from "../../components/Crumbs";
import { trackShare } from "../../components/shareCount";
import { thisPageLink } from "../../components/shareLink";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { useTitle } from "../../util";
import { useSay } from "../PhotoContest";
import { ends, points, route, sharing, stationsOf, walkMinutes, type Station } from "./data";
import { DistanceList } from "./List";

/* From a railway station to the town's bus stand: how far by road and on foot, both ways, and where to go next.
   The wording is the same as in backend/app/distances.py. */
export function StationPage({ pair, source }: { pair: Station; source: ReactNode }) {
  const { lang } = useLang();
  const { town } = useOoru();
  const say = useSay();
  const [station] = ends(pair, lang), [from, to] = points(pair, lang);
  const { km, walk_km: walk, road } = pair;
  const heading = say(`${station} to bus stand`, `${station} నుండి బస్టాండ్`, `${station} – ಬಸ್ ನಿಲ್ದಾಣ`);
  const unit = say("km", "కి.మీ.", "ಕಿ.ಮೀ.");
  useTitle(km ? say(`${station} to bus stand distance: ${km} km`, `${station} నుండి బస్టాండ్ దూరం: ${km} కి.మీ.`, `${station} – ಬಸ್ ನಿಲ್ದಾಣ ದೂರ: ${km} ಕಿ.ಮೀ.`)
    : say(`${station} to bus stand: ${walk} km on foot`, `${station} నుండి బస్టాండ్: నడకలో ${walk} కి.మీ.`, `${station} – ಬಸ್ ನಿಲ್ದಾಣ: ನಡಿಗೆ ${walk} ಕಿ.ಮೀ.`));
  const home = town.slug === pair.town;
  const trains = useQuery({ queryKey: ["trains"], queryFn: () => request<{ trains: unknown[] }>("/trains"), enabled: home });
  const far = km ? `${km} ${unit}` : `${road![0]}–${road![1]} ${unit}`;
  const ways: { icon: string; name: string; far: string; more?: string }[] = [
    { icon: "🛺", name: say("By road", "రోడ్డు మార్గంలో", "ರಸ್ತೆಯಲ್ಲಿ"), far, more: km ? undefined : say("depending on the road taken", "వెళ్లే దారిని బట్టి", "ಹೋಗುವ ದಾರಿಯಂತೆ") },
    ...(walk ? [{ icon: "🚶", name: say("On foot", "నడిచి వెళ్తే", "ನಡೆದು ಹೋದರೆ"), far: `${walk} ${unit}`, more: say(`about ${walkMinutes(walk)} minutes`, `సుమారు ${walkMinutes(walk)} నిమిషాలు`, `ಸುಮಾರು ${walkMinutes(walk)} ನಿಮಿಷ`) }] : []),
  ];
  if (!km) ways.reverse(); // the measured walk first
  const share = [heading, ...ways.map((w) => `${w.icon} ${w.name}: ${w.far}`), thisPageLink(lang)].join("\n");
  const near = sharing(pair).slice(0, 10);
  return (
    <div className="wrap dist">
      <Crumbs><Link to="/distance">{say("Road distances", "రోడ్డు దూరాలు", "ರಸ್ತೆ ದೂರಗಳು")}</Link> / {heading}</Crumbs>
      <h1>{heading}</h1>
      <section className="dist-card" aria-label={heading}>
        <dl className="dist-ways">
          {ways.map((w) => <div key={w.icon}><dt><span aria-hidden="true">{w.icon}</span> {w.name}</dt><dd><strong>{w.far}</strong>{w.more && <Fragment> <span>{w.more}</span></Fragment>}</dd></div>)}
        </dl>
        <ol className="dist-line"><li>{from}</li><li>{to}</li></ol>
      </section>
      <p>↔ {say("It is about the same from the bus stand to the railway station.", "బస్టాండ్ నుండి రైల్వే స్టేషన్‌కు కూడా దాదాపు ఇంతే దూరం.", "ಬಸ್ ನಿಲ್ದಾಣದಿಂದ ರೈಲು ನಿಲ್ದಾಣಕ್ಕೂ ಸುಮಾರು ಇಷ್ಟೇ ದೂರ.")}</p>
      {stationsOf(pair.town).length > 1 && <p className="panel panel-mist">🎫 {say("Gooty has two railway stations, Gooty Junction (GY) and Gooty Fort (GYF). Check the name on your ticket.",
        "గుత్తికి రెండు రైల్వే స్టేషన్లు ఉన్నాయి: గుత్తి జంక్షన్ (GY), గుత్తి ఫోర్ట్ (GYF). మీ టికెట్‌పై ఉన్న పేరు చూసుకోండి.",
        "ಗುತ್ತಿಯಲ್ಲಿ ಎರಡು ರೈಲು ನಿಲ್ದಾಣಗಳಿವೆ: ಗುತ್ತಿ ಜಂಕ್ಷನ್ (GY) ಮತ್ತು ಗುತ್ತಿ ಫೋರ್ಟ್ (GYF). ನಿಮ್ಮ ಟಿಕೆಟ್‌ನಲ್ಲಿರುವ ಹೆಸರು ನೋಡಿ.")}</p>}
      <div className="btn-row">
        <a className="btn" href={route(pair, km ? "driving" : "walking")} target="_blank" rel="noopener noreferrer">🗺️ {say("Open the route in maps", "మ్యాప్‌లో దారి చూడండి", "ನಕ್ಷೆಯಲ್ಲಿ ದಾರಿ ನೋಡಿ")}</a>
        <a className="btn btn-secondary" href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" onClick={() => trackShare("trip")}>{say("Share on WhatsApp", "వాట్సాప్‌లో పంపండి", "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಕಳುಹಿಸಿ")}</a>
      </div>
      {source}
      {home && <ul className="route-list">
        <li><Link to="/buses">🚌 {say(`Buses in ${town.name_en}`, `${town.name_te} బస్సులు`, "ಬಸ್‌ಗಳು")}</Link></li>
        {(trains.data?.trains.length ?? 0) > 0 && <li><Link to="/trains">🚆 {say(`Trains at ${town.name_en}`, `${town.name_te} రైళ్లు`, "ರೈಲುಗಳು")}</Link></li>}
      </ul>}
      {near.length > 0 && <section className="section"><h2>{say("Other distances", "ఇతర దూరాలు", "ಇತರ ದೂರಗಳು")}</h2><DistanceList pairs={near} /></section>}
    </div>
  );
}
