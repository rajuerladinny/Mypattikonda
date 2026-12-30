import "./distance.css";
import { Link } from "react-router-dom";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { useSay } from "../PhotoContest";
import { ends, isStation, ofTown, slug, touching, type Any } from "./data";

export function DistanceList({ pairs }: { pairs: Any[] }) {
  const { lang } = useLang();
  const say = useSay();
  return (
    <ul className="route-list">
      {pairs.map((p) => {
        const [a, b] = ends(p, lang);
        const km = p.km ?? (isStation(p) ? p.walk_km : undefined);
        return <li key={slug(p)}><Link to={`/distance/${slug(p)}`}><span><strong>{a} – {isStation(p) ? say("Bus stand", "బస్టాండ్", "ಬಸ್ ನಿಲ್ದಾಣ") : b}</strong></span><span className="small muted">{p.km
          ? say(`about ${km} km`, `సుమారు ${km} కి.మీ.`, `ಸುಮಾರು ${km} ಕಿ.ಮೀ.`)
          : say(`${km} km on foot`, `నడకలో ${km} కి.మీ.`, `ನಡಿಗೆ ${km} ಕಿ.ಮೀ.`)}</span></Link></li>;
      })}
    </ul>
  );
}

/** Road distances to these places to visit, or the town's own; nothing where we have none. */
export default function RoadDistances({ places }: { places?: string[] }) {
  const { town } = useOoru();
  const say = useSay();
  const found = places ? touching(places, town.slug) : ofTown(town.slug);
  if (!found.length) return null;
  return (
    <section className="section" aria-labelledby="rd-h" data-noread>
      <h2 id="rd-h">{say("Road distances", "రోడ్డు దూరాలు", "ರಸ್ತೆ ದೂರಗಳು")}</h2>
      <DistanceList pairs={found.slice(0, 6)} />
      {found.length > 6 && <p><Link to="/distance">{say("All distances", "అన్ని దూరాలు", "ಎಲ್ಲ ದೂರಗಳು")} →</Link></p>}
    </section>
  );
}
