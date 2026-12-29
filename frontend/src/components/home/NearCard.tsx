import { lazy, Suspense, useState } from "react";
import { useLang } from "../../i18n";
import { useOoru } from "../../ooru";
import { AnswerList } from "../AreaAnswers";
import { useCloseBy } from "../cityNearby";
import { useCityStart } from "../cityStart";
import { HERE_ID } from "../myApartment";

// Every list, only for someone who asks for it.
const CityHome = lazy(() => import("../CityHome").then((m) => ({ default: m.CityHome })));
const PAGE: Record<string, string> = { hospitals: "/doctors", pharmacies: "/shops?category=pharmacies", "banks-atms": "/banks", "transport-stops": "/buses" };

/** What people look for first, by name and nearest first: from the middle of the town, or from this phone once its reader
 *  allows it. "See all" opens the full lists in its place. */
export function NearCard() {
  const { lang, pick } = useLang();
  const { town } = useOoru();
  const { chosen, picking, picker, line, cancel } = useCityStart(true);
  const near = useCloseBy(chosen);
  const [all, setAll] = useState(false);
  if (all || near.isError || near.data?.length === 0) return <Suspense fallback={<div className="wrap skeleton mt-6 min-h-96" aria-busy="true" />}><CityHome fromCentre /></Suspense>;
  const say = (en: string, te: string, kn: string) => (lang === "kn" ? kn : pick(en, te));
  return (
    <section className="wrap town-part" aria-labelledby="near-h" data-testid="near-card">
      <h2 id="near-h">{chosen?.id === HERE_ID ? say("Close to you", "మీకు దగ్గరలో", "ನಿಮ್ಮ ಹತ್ತಿರ")
        : chosen?.name === town.name_en ? say("Close to the town centre", "ఊరి మధ్యలో, దగ్గరగా", "ಊರಿನ ಮಧ್ಯದ ಹತ್ತಿರ")
        : say(`Close to ${chosen?.name}`, `${chosen?.name_local ?? chosen?.name} దగ్గరలో`, `${chosen?.name_local ?? chosen?.name} ಹತ್ತಿರ`)}</h2>
      <div className="near-box">
        {near.data ? <AnswerList answers={near.data} to={(c) => PAGE[c] ?? "/map"} lang={lang} /> : <div className="skeleton min-h-64" aria-busy="true" />}
        <div className="near-foot">
          {picking ? <>{picker}{cancel}</> : line}
          <button type="button" className="need-all" onClick={() => setAll(true)}>{say("See all kinds of places", "అన్ని రకాల చోట్లు చూడండి", "ಎಲ್ಲ ಬಗೆಯ ಸ್ಥಳಗಳು")} →</button>
          <p className="small muted">{say("Straight-line distance. From OpenStreetMap and Overture maps; check before you go.",
            "నేరు దూరం. OpenStreetMap, Overture మ్యాప్‌ల నుంచి; వెళ్లే ముందు కనుక్కోండి.", "ನೇರ ದೂರ. OpenStreetMap, Overture ನಕ್ಷೆಗಳಿಂದ; ಹೋಗುವ ಮುನ್ನ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.")}</p>
        </div>
      </div>
    </section>
  );
}
