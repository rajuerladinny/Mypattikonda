import { Suspense, lazy, useEffect, useState } from "react";
import { useLang } from "../i18n";
import { DEFAULT_OORU, chosenTown, useOoru, type Ooru } from "../ooru";
import { OPENED_INSTEAD_OF, knownPosition, nearestTown, openLate, staysWith } from "../townOpening";

const TownLine = lazy(() => import("./TownLine").catch(() => ({ default: () => null }))); // few visits need it, so the others don't load it

/** "You seem to be near Gooty. Switch?" Only on phones that have already allowed this site to use their
 *  location (no permission pop-up is ever shown from here), only when the phone is clearly closer to
 *  another town than to the one being viewed, and never switches by itself (openLate is for the plain address): this page's address named the town. "Stay"
 *  hides it for 30 days near that town. The location is compared on the phone and never sent or stored.
 *  When the plain address opened this town because the phone is near it (townOpening.ts), it says that instead, with the way back. */
export function TownSuggest() {
  const { town, towns } = useOoru();
  const [near, setNear] = useState<{ town: Ooru; km: number } | null>(null);
  const [told, setTold] = useState(false);
  useEffect(() => {
    setNear(null);
    if (towns.length < 2) return;
    let gone = false;
    void knownPosition().then((me) => {
      const best = me && !gone ? nearestTown(me, towns, town) : null;
      if (best && !staysWith(town.slug, best.town.slug) && !openLate(best.town.slug)) setNear({ town: best.town, km: Math.round(best.km) });
    });
    return () => { gone = true; };
  }, [town, towns]);
  const own = told ? undefined : towns.find((t) => t.slug === OPENED_INSTEAD_OF);
  if (own && own.slug !== town.slug) return <Suspense><TownLine town={town} own={own} close={() => setTold(true)} /></Suspense>;
  return near && <Suspense><TownLine town={town} near={near} close={() => setNear(null)} /></Suspense>;
}

const HINT = "mana-town-hint";

/** On the first day in any town, and on the default town for as long as no town was chosen (a phone that doesn't share its location
 *  gets the default one at the plain address): a small "Not your town? Find my town" under the home page's
 *  town line, which opens the town picker and looks up the nearest town. Asks for location only if tapped. */
export function TownHint() {
  const { pick, lang } = useLang();
  const { town, towns } = useOoru();
  const [show] = useState(() => {
    const today = new Date().toDateString();
    try {
      const v = localStorage.getItem(HINT);
      if (!v) localStorage.setItem(HINT, today);
      return !v || v === today || (town.slug === DEFAULT_OORU && !chosenTown());
    } catch { return false; }
  });
  if (!show || towns.length < 2 || OPENED_INSTEAD_OF) return null; // the line above the page already says it
  return (
    <button type="button" className="town-hint" onClick={() => window.dispatchEvent(new Event("mana:find-town"))}>
      📍 {lang === "kn" ? `${town.name_te}ನಲ್ಲಿ ಇಲ್ಲವೇ? ನನ್ನ ಊರು ಹುಡುಕಿ` : pick(`Not in ${town.name_en}? Find my town`, `${town.name_te}లో లేరా? నా ఊరు కనుగొను`)}
    </button>);
}
