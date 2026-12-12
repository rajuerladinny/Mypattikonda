import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { ListingCard, useT3, type Listing } from "./propertyKit";

interface Summary { counts: { rent: number; sale: number; plot: number; land: number; house_sale: number }; total: number; newest: Listing[] }

/** Home page: the newest property (highlighted first) as a row of cards with photos, and quick links to
 *  plots, houses for sale and rentals. Before anything is listed, a single "post free" invitation. */
export function PropertyStrip({ inColumn = false }: { inColumn?: boolean }) {
  const tr = useT3();
  const { pick } = useLang();
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["property-summary", town.slug], queryFn: () => request<Summary>("/property/summary"), staleTime: 120_000 });
  const s = q.data;
  if (!s) return null;
  // Before anything is listed, wide screens show the invitation at the foot of the home page's left column,
  // beside the alerts card, so the column doesn't end early; phones and tablets keep it full width below.
  if (inColumn && s.total) return null;
  const name = pick(town.name_en, town.name_te);
  if (!s.total) return (
    <section className={inColumn ? "hidden min-[900px]:flex min-[900px]:flex-1 min-[900px]:flex-col" : "wrap pt-14 min-[900px]:hidden"} aria-labelledby={inColumn ? "prop-h-col" : "prop-h"}>
      <Link to="/property/post" className={inColumn ? "prop-invite prop-invite-fill" : "prop-invite"}>
        <span aria-hidden="true" className="prop-invite-icon">🏡</span>
        <span>
          <strong id={inColumn ? "prop-h-col" : "prop-h"}>{tr([`Selling a plot or a house in ${town.name_en}?`, `${town.name_te}లో స్థలం, ఇల్లు అమ్ముతున్నారా?`, `${town.name_te}ನಲ್ಲಿ ನಿವೇಶನ, ಮನೆ ಮಾರುತ್ತಿದ್ದೀರಾ?`])}</strong>
          <span>{tr(["Or a house, room or shop to rent? Post it free with photos: it's on the site straight away.",
            "లేదా ఇల్లు, గది, దుకాణం అద్దెకు ఉందా? ఫోటోలతో ఉచితంగా పెట్టండి: వెంటనే సైట్‌లో కనిపిస్తుంది.",
            "ಅಥವಾ ಮನೆ, ಕೊಠಡಿ, ಅಂಗಡಿ ಬಾಡಿಗೆಗೆ ಇದೆಯೇ? ಫೋಟೋಗಳೊಂದಿಗೆ ಉಚಿತವಾಗಿ ಹಾಕಿ."])}</span>
        </span>
        <span className="prop-invite-cta">{tr(["Post free", "ఉచితంగా పెట్టండి", "ಉಚಿತವಾಗಿ ಹಾಕಿ"])} →</span>
      </Link>
    </section>);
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
