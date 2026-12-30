import { Link } from "react-router-dom";
import { minutes, type Coming, type Station } from "./data";
import { useTrainWords } from "./words";

const SPEED = 40, SPARE = 30; // km an hour, as on the distance pages; minutes at the station
const roadMinutes = (s: Station) => Math.round((((s.km ?? 0) + (s.from_road ?? 0)) / SPEED) * 12) * 5;

/** For a station in another town: when to leave home for the first train that can still be caught. */
export function Reach({ station: s, trains, town }: { station: Station; trains: Coming[]; town: { name_en: string; name_te: string } }) {
  const { say, clock, long, name, trainName } = useTrainWords();
  const road = roadMinutes(s);
  const x = trains.find((c) => c.wait >= road + SPARE);
  const there = name({ name_en: s.town_en ?? s.name_en, name_te: s.town_te ?? s.name_te });
  const at = x ? minutes(x.train.departs!) : 0;
  const tomorrow = x?.tomorrow && at - road - SPARE >= 0 ? say([" tomorrow", " రేపు", " ನಾಳೆ"]) : "";
  return <>
    {x && <section className="page-part" aria-labelledby="reach-h" data-testid="reach">
      <h2 id="reach-h">{say(["Reach the station in time", "సమయానికి స్టేషన్ చేరండి", "ಸಮಯಕ್ಕೆ ನಿಲ್ದಾಣ ತಲುಪಿ"])}</h2>
      <div className="load-card">
        <dl className="reach-sum">
          <div><dt>🚆 {trainName(x.train)}</dt><dd>{clock(at)}</dd></div>
          <div><dt>🛣️ {say([`${s.km} km by road${s.from_road ? `, then ${s.from_road} km to the station` : ""}`, `రోడ్డు మార్గంలో ${s.km} కి.మీ.${s.from_road ? `, స్టేషన్‌కు మరో ${s.from_road} కి.మీ.` : ""}`, `ರಸ್ತೆಯಲ್ಲಿ ${s.km} ಕಿ.ಮೀ.${s.from_road ? `, ನಿಲ್ದಾಣಕ್ಕೆ ಇನ್ನೂ ${s.from_road} ಕಿ.ಮೀ.` : ""}`])}</dt><dd>{long(road)}</dd></div>
          <div><dt>⏳ {say(["Time to spare", "ముందుగా ఉండాల్సిన సమయం", "ಮುಂಚಿತವಾಗಿ"])}</dt><dd>{long(SPARE)}</dd></div>
        </dl>
        <p><span>{say([`Leave ${town.name_en} by`, `${town.name_te} నుంచి ఈ సమయానికి బయలుదేరండి`, `${town.name_te} ಇಂದ ಈ ಸಮಯದೊಳಗೆ ಹೊರಡಿ`])}</span><strong>{clock(at - road - SPARE)}<small>{tomorrow}</small></strong></p>
        <small>{say([`A plain sum at ${SPEED} km an hour. Add time in rain or at festivals.`, `గంటకు ${SPEED} కి.మీ. వేగంతో లెక్క. వర్షం, పండుగ రోజుల్లో ఇంకా ముందే బయలుదేరండి.`, `ಗಂಟೆಗೆ ${SPEED} ಕಿ.ಮೀ. ವೇಗದ ಲೆಕ್ಕ. ಮಳೆ, ಹಬ್ಬದ ದಿನಗಳಲ್ಲಿ ಇನ್ನೂ ಬೇಗ ಹೊರಡಿ.`])}</small>
      </div></section>}
    {s.slug && <Link className="tell-card" to={`/distance/${s.slug}`}><span aria-hidden="true">🛣️</span>
      <span><b>{say([`The way to ${there}`, `${there}: దారి`, `${there}: ದಾರಿ`])}</b><small>{say([`${s.km} km by road, with a map`, `రోడ్డు మార్గంలో ${s.km} కి.మీ., మ్యాప్‌తో`, `ರಸ್ತೆಯಲ್ಲಿ ${s.km} ಕಿ.ಮೀ., ನಕ್ಷೆಯೊಂದಿಗೆ`])}</small></span><b aria-hidden="true">→</b></Link>}
  </>;
}
