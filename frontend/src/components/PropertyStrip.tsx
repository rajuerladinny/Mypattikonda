import { lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useOoru } from "../ooru";
import type { Listing } from "./propertyKit";
import { useT3 } from "./useT3";

const PropertyRow = lazy(() => import("./PropertyRow")); // only once the town has a listing

export interface Summary { counts: { rent: number; sale: number; plot: number; land: number; house_sale: number }; total: number; newest: Listing[] }

/** Home page: the newest property (highlighted first) as a row of cards with photos, and quick links to
 *  plots, houses for sale and rentals. Before anything is listed, a single "post free" invitation (not with `invite={false}`). */
export function PropertyStrip({ inColumn = false, invite = true }: { inColumn?: boolean; invite?: boolean }) {
  const tr = useT3();
  const { town } = useOoru();
  const q = useQuery({ queryKey: ["property-summary", town.slug], queryFn: () => request<Summary>("/property/summary"), staleTime: 120_000 });
  const s = q.data;
  if (!s) return null;
  // Before anything is listed, wide screens show the invitation at the foot of the home page's left column,
  // beside the alerts card, so the column doesn't end early; phones and tablets keep it full width below.
  if (s.total ? inColumn : !invite) return null;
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
  return <Suspense fallback={null}><PropertyRow s={s} /></Suspense>;
}
