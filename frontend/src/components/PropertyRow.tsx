import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { ListingCard, useT3 } from "./propertyKit";
import type { Summary } from "./PropertyStrip";

/** The newest property as a row of cards, for the home page of a town that has some. */
export default function PropertyRow({ s }: { s: Summary }) {
  const tr = useT3();
  const { pick } = useLang();
  const { town } = useOoru();
  const name = pick(town.name_en, town.name_te);
  const chips: [string, string, number][] = [
    ["/plots", `📐 ${tr(["Plots", "ఇంటి స్థలాలు", "ನಿವೇಶನಗಳು"])}`, s.counts.plot],
    ["/property?deal=sale&kind=house", `🏠 ${tr(["Houses for sale", "అమ్మకానికి ఇళ్లు", "ಮಾರಾಟಕ್ಕೆ ಮನೆ"])}`, s.counts.house_sale],
    ["/property?deal=sale&kind=land", `🌾 ${tr(["Land", "భూములు", "ಭೂಮಿ"])}`, s.counts.land],
    ["/rentals", `🔑 ${tr(["To rent", "అద్దెకు", "ಬಾಡಿಗೆಗೆ"])}`, s.counts.rent],
  ];
  return (
    <section className="wrap pt-14" aria-labelledby="prop-h">
      <div className="prop-strip-head">
        <div>
          <p className="mb-1 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-tomato-600">
            <span aria-hidden="true" className="h-0.5 w-6 rounded-full bg-turmeric-400" />{tr(["Buy · Sell · Rent", "కొనండి · అమ్మండి · అద్దె", "ಖರೀದಿ · ಮಾರಾಟ · ಬಾಡಿಗೆ"])}</p>
          <h2 id="prop-h" className="m-0">🏠 {tr([`Property in ${town.name_en}`, `${name}లో ఇళ్లు, స్థలాలు`, `${name}ನಲ್ಲಿ ಆಸ್ತಿ`])}</h2>
        </div>
        <Link className="btn btn-small" to="/property/post">➕ {tr(["Post free", "ఉచితంగా పెట్టండి", "ಉಚಿತವಾಗಿ ಹಾಕಿ"])}</Link>
      </div>
      <div className="chips-scroll" style={{ marginBottom: 12 }}>
        {chips.filter(([, , n]) => n > 0).map(([to, label, n]) => <Link key={to} to={to} className="chip">{label} <span className="prop-chip-n">{n}</span></Link>)}
        <Link to="/property" className="chip">{tr(["See all", "అన్నీ చూడండి", "ಎಲ್ಲಾ ನೋಡಿ"])} ({s.total}) →</Link>
      </div>
      <div className="prop-rail">{s.newest.map((p) => <ListingCard key={p.id} p={p} compact />)}</div>
    </section>
  );
}
