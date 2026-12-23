import { useEffect, useState } from "react";
import { useLang } from "../i18n";
import { kmBetween, useOoru, type Ooru } from "../ooru";

const NEAR_KM = 40; // as in the town picker
const QUIET_DAYS = 30;
const IN_TOWN_KM = 12; // inside or just outside the town on screen: say nothing
const CLOSER_KM = 10;

/** "You seem to be near Gooty. Switch?" Only on phones that have already allowed this site to use their
 *  location (no permission pop-up is ever shown from here), only when the phone is clearly closer to
 *  another town than to the one being viewed, and never switches by itself: people away from home often want their own town. "Stay"
 *  hides it for 30 days. The location is compared on the phone and never sent or stored. */
export function TownSuggest() {
  const { pick, lang } = useLang();
  const { town, towns, choose } = useOoru();
  const [near, setNear] = useState<{ town: Ooru; km: number } | null>(null);
  const key = `mana-town-suggest:${town.slug}`;
  useEffect(() => {
    setNear(null);
    if (towns.length < 2 || !navigator.geolocation || !navigator.permissions?.query) return;
    try { if (Number(localStorage.getItem(key)) > Date.now()) return; } catch { /* private mode: still fine */ }
    let gone = false;
    navigator.permissions.query({ name: "geolocation" as PermissionName }).then((s) => {
      if (s.state !== "granted" || gone) return;
      navigator.geolocation.getCurrentPosition((pos) => {
        if (gone) return;
        const me = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        const dist = (t: Ooru) => (t.latitude != null && t.longitude != null ? kmBetween(me, { latitude: t.latitude, longitude: t.longitude }) : Infinity);
        const here = dist(town);
        if (here <= IN_TOWN_KM) return; // in the town on screen
        // Towns here can be 30 km apart, so "near" means clearly closer to another town than to this one.
        const best = towns.filter((t) => t.slug !== town.slug).map((t) => ({ town: t, km: dist(t) })).sort((a, b) => a.km - b.km)[0];
        if (best && best.km <= NEAR_KM && best.km < here - CLOSER_KM) setNear({ town: best.town, km: Math.round(best.km) });
      }, () => { /* no location now: say nothing */ }, { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 });
    }).catch(() => { /* older browser */ });
    return () => { gone = true; };
  }, [town, towns, key]);
  if (!near) return null;
  const stay = () => { try { localStorage.setItem(key, String(Date.now() + QUIET_DAYS * 86_400_000)); } catch { /* private mode */ } setNear(null); };
  const other = lang === "en" ? near.town.name_en : near.town.name_te;
  return (
    <div className="town-suggest" role="status">
      <span>📍 {near.km < 3
        ? pick(`You seem to be in ${other}.`, `మీరు ${other}లో ఉన్నట్లున్నారు.`)
        : pick(`You seem to be near ${other} (${near.km} km).`, `మీరు ${other} దగ్గర ఉన్నట్లున్నారు (${near.km} కి.మీ).`)}</span>
      <span className="town-suggest-actions">
        <button type="button" className="btn btn-small" onClick={() => choose(near.town.slug)}>{pick(`Switch to ${near.town.name_en}`, `${other}కి మారండి`)}</button>
        <button type="button" className="btn btn-small btn-quiet" onClick={stay}>{pick(`Stay on ${town.name_en}`, `${lang === "en" ? town.name_en : town.name_te}లోనే ఉండండి`)}</button>
      </span>
    </div>);
}

const HINT = "mana-town-hint";

/** First visit only (the rest of that day): a small "Not your town? Find my town" under the home page's
 *  town line, which opens the town picker and looks up the nearest town. Asks for location only if tapped. */
export function TownHint() {
  const { pick, lang } = useLang();
  const { town, towns } = useOoru();
  const [show] = useState(() => {
    const today = new Date().toDateString();
    try {
      const v = localStorage.getItem(HINT);
      if (!v) localStorage.setItem(HINT, today);
      return !v || v === today;
    } catch { return false; }
  });
  if (!show || towns.length < 2) return null;
  return (
    <button type="button" className="town-hint" onClick={() => window.dispatchEvent(new Event("mana:find-town"))}>
      📍 {lang === "kn" ? `${town.name_te}ನಲ್ಲಿ ಇಲ್ಲವೇ? ನನ್ನ ಊರು ಹುಡುಕಿ` : pick(`Not in ${town.name_en}? Find my town`, `${town.name_te}లో లేరా? నా ఊరు కనుగొను`)}
    </button>);
}
