import { useState } from "react";
import { ShopIcon } from "./ShopIcon";
import { openNow, phoneOf, phoneText } from "./placeDetails";
import { hasPosition, metresBetween, ANCHOR, type Origin } from "./myApartment";
import { MAX_STARTS, MAX_STOPS, applyStart, comparePoints, legs, removeStart, routeBack, routeThere, saveStart, setTrip, shortestOrder,
  toggleStop, useSavedStarts, useTrip, isMapArea, type Stop } from "./tripPlan";
import { HERE_ID } from "./myApartment";
import "./trip-panel.css";

const far = (m: number, kn: boolean) => (m < 1000 ? Math.round(m / 10) * 10 + (kn ? " ಮೀ" : " m") : (m / 1000).toFixed(1) + (kn ? " ಕಿಮೀ" : " km"));

/** "＋ Trip" on a list card. */
export function TripButton({ stop, kn, menu = false }: { stop: Stop; kn: boolean; menu?: boolean }) {
  const stops = useTrip();
  const on = stops.some((s) => s.id === stop.id), full = !on && stops.length >= MAX_STOPS;
  return <button type="button" className={menu ? undefined : "trip-add"} aria-pressed={on} disabled={full} data-testid="trip-add"
    aria-label={(on ? (kn ? "ಪ್ರಯಾಣದಿಂದ ತೆಗೆಯಿರಿ: " : "Remove from trip: ") : (kn ? "ಪ್ರಯಾಣಕ್ಕೆ ಸೇರಿಸಿ: " : "Add to trip: ")) + stop.name}
    onClick={() => toggleStop(stop)}>
    {on ? "✓" : "＋"} {full ? (kn ? "ಪ್ರಯಾಣ ತುಂಬಿದೆ" : "Trip is full") : kn ? "ಪ್ರಯಾಣ" : "Trip"}</button>;
}

/** The chosen places in order, with straight-line legs, a comparison, and links to the road route. */
export function TripPanel({ home, homeName, origins, kn }: { home: Origin; homeName: string; origins: readonly Origin[]; kn: boolean }) {
  const stops = useTrip();
  const saved = useSavedStarts();
  const [back, setBack] = useState(true);
  const t = (en: string, k: string) => (kn ? k : en);
  if (!stops.length) return null;
  const start = hasPosition(home) ? home : ANCHOR;
  const leg = legs(start, stops, back), sum = leg.reduce((a, b) => a + b, 0);
  const best = shortestOrder(start, stops, back);
  const shorter = best.some((s, i) => s.id !== stops[i].id);
  const move = (i: number, by: number) => { const next = [...stops]; [next[i], next[i + by]] = [next[i + by], next[i]]; setTrip(next); };
  const points = comparePoints(home, homeName, saved, origins);
  return <section className="trip-panel" data-testid="trip-panel" aria-labelledby="trip-panel-title">
    <header><h2 id="trip-panel-title">{t("My trip", "ನನ್ನ ಪ್ರಯಾಣ")}</h2>
      <button type="button" onClick={() => setTrip([])}>{t("Clear", "ತೆರವುಗೊಳಿಸಿ")}</button></header>
    <p className="trip-total" data-testid="trip-total" aria-live="polite"><strong>≈ {far(sum, kn)}</strong> {back
      ? t("in straight lines, there and back. The road is longer.", "ನೇರ ದೂರ, ಹೋಗಿ ಬರಲು. ರಸ್ತೆಯಲ್ಲಿ ಹೆಚ್ಚು.")
      : t("in straight lines. The road is longer.", "ನೇರ ದೂರ. ರಸ್ತೆಯಲ್ಲಿ ಹೆಚ್ಚು.")}</p>
    <ol>
      <li className="trip-start"><b aria-hidden="true">●</b><span>{homeName}</span></li>
      {stops.map((s, i) => <li key={s.id} data-stop={s.id}><b aria-hidden="true">{i + 1}</b>
        <span><strong>{s.name}</strong><small>≈ {far(leg[i], kn)} {i ? t("from the stop before", "ಹಿಂದಿನ ನಿಲುಗಡೆಯಿಂದ") : t("from the start", "ಆರಂಭದಿಂದ")}
          {s.rough && t(" · approximate position", " · ಸ್ಥಾನ ಅಂದಾಜು")}</small></span>
        <span className="trip-do">
          <button type="button" disabled={!i} onClick={() => move(i, -1)} aria-label={t("Move earlier: ", "ಮೊದಲು: ") + s.name}>↑</button>
          <button type="button" disabled={i === stops.length - 1} onClick={() => move(i, 1)} aria-label={t("Move later: ", "ನಂತರ: ") + s.name}>↓</button>
          <button type="button" onClick={() => toggleStop(s)} aria-label={t("Remove from trip: ", "ಪ್ರಯಾಣದಿಂದ ತೆಗೆಯಿರಿ: ") + s.name}>✕</button>
        </span></li>)}
      {back && <li className="trip-start"><b aria-hidden="true">●</b><span>{homeName}<small>≈ {far(leg[leg.length - 1], kn)} {t("back to the start", "ಆರಂಭಕ್ಕೆ ಹಿಂತಿರುಗಿ")}</small></span></li>}
    </ol>
    <label className="trip-back"><input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} /> {t("Come back to the start", "ಆರಂಭಕ್ಕೆ ಹಿಂತಿರುಗಿ")}</label>
    <div className="trip-links">
      {shorter && <button type="button" className="btn btn-small btn-quiet" onClick={() => setTrip(best)}>{t("Use the shortest order", "ಕಡಿಮೆ ದೂರದ ಕ್ರಮ ಬಳಸಿ")}</button>}
      <a className="btn btn-small" target="_blank" rel="noreferrer" href={routeThere(start, stops)}>{t("Road route in Google Maps", "Google Maps ನಲ್ಲಿ ರಸ್ತೆ ಮಾರ್ಗ")} ↗</a>
      {back && <a className="btn btn-small btn-quiet" target="_blank" rel="noreferrer" href={routeBack(start, stops[stops.length - 1])}>{t("Road route back", "ಹಿಂತಿರುಗುವ ರಸ್ತೆ ಮಾರ್ಗ")} ↗</a>}
    </div>
    {stops.length > 1 && <details className="trip-compare" data-testid="trip-compare">
      <summary>{t("Compare these places", "ಈ ಸ್ಥಳಗಳನ್ನು ಹೋಲಿಸಿ")}</summary>
      <div><table>
        <thead><tr><td />{stops.map((s) => <th key={s.id} scope="col"><ShopIcon kind={s.kind} />{s.name}</th>)}</tr></thead>
        <tbody>
          {points.map((p, i) => {
            const d = stops.map((s) => metresBetween(p, s)), least = Math.min(...d);
            return <tr key={i}><th scope="row">{t("From ", "ಇಲ್ಲಿಂದ: ")}{p.name}</th>
              {d.map((m, j) => <td key={stops[j].id}>≈ {far(m, kn)}{m === least && <em>{t("nearest", "ಹತ್ತಿರ")}</em>}</td>)}</tr>;
          })}
          <tr><th scope="row">{t("Hours", "ಸಮಯ")}</th>{stops.map((s) => <td key={s.id}>{openNow(s.id, kn)?.text ?? t("Not known", "ತಿಳಿದಿಲ್ಲ")}</td>)}</tr>
          <tr><th scope="row">{t("Phone", "ಫೋನ್")}</th>{stops.map((s) => { const p = phoneOf(s.id); return <td key={s.id}>{p ? <a href={"tel:" + p}>{phoneText(p)}</a> : t("Not known", "ತಿಳಿದಿಲ್ಲ")}</td>; })}</tr>
        </tbody>
      </table></div>
      <small>{t("Straight-line distances. Hours and phone numbers come from map data; call before you go.", "ನೇರ ದೂರ. ಸಮಯ ಮತ್ತು ಫೋನ್ ನಕ್ಷೆ ಮಾಹಿತಿಯಿಂದ; ಹೋಗುವ ಮೊದಲು ಕರೆ ಮಾಡಿ.")}
        {points.length === 1 && t(" Save more starting points at the top to compare from there too.", " ಅಲ್ಲಿಂದಲೂ ಹೋಲಿಸಲು ಮೇಲೆ ಇನ್ನಷ್ಟು ಆರಂಭದ ಸ್ಥಳಗಳನ್ನು ಉಳಿಸಿ.")}</small>
    </details>}
  </section>;
}

/** Starting points kept on this phone (home, work, parents), one tap to switch between them. */
export function SavedStarts({ home, choose, kn }: { home: Origin; choose: (id: string) => void; kn: boolean }) {
  const saved = useSavedStarts();
  const [naming, setNaming] = useState(false);
  const t = (en: string, k: string) => (kn ? k : en);
  const current = saved.find((s) => s.id === home.id && (s.lat == null || home.lat == null || !s.id.startsWith("area:") || (s.lat === home.lat && s.lon === home.lon)));
  const suggestion = home.id === HERE_ID || isMapArea(home) ? "" : (kn && (home.name_local || home.name_kn)) || home.name;
  return <div className="saved-starts" data-testid="saved-starts">
    {saved.length > 0 && <div role="group" aria-label={t("Saved starting points", "ಉಳಿಸಿದ ಆರಂಭದ ಸ್ಥಳಗಳು")}>
      {saved.map((s) => <button type="button" key={s.id} aria-pressed={s === current} onClick={() => { setNaming(false); applyStart(s, choose); }}>{s.label}</button>)}
    </div>}
    {current ? <button type="button" className="start-link" onClick={() => removeStart(current.id)}
      aria-label={t("Remove saved starting point: ", "ಉಳಿಸಿದ ಸ್ಥಳ ತೆಗೆಯಿರಿ: ") + current.label}>{t("Remove", "ತೆಗೆಯಿರಿ")} {current.label}</button>
      : naming ? <form onSubmit={(e) => {
        e.preventDefault();
        const label = String(new FormData(e.currentTarget).get("label") ?? "").trim().slice(0, 24);
        if (label) { saveStart(home, label); setNaming(false); }
      }}>
        <input name="label" required maxLength={24} defaultValue={suggestion.slice(0, 24)} autoFocus placeholder={t("Home, Office…", "ಮನೆ, ಕಚೇರಿ…")}
          aria-label={t("Name for this starting point", "ಈ ಆರಂಭದ ಸ್ಥಳದ ಹೆಸರು")} />
        <button>{t("Save", "ಉಳಿಸಿ")}</button>
      </form>
        : saved.length >= MAX_STARTS ? <small>{t(`${MAX_STARTS} saved. Remove one to save another.`, `${MAX_STARTS} ಉಳಿಸಲಾಗಿದೆ. ಇನ್ನೊಂದಕ್ಕೆ ಒಂದನ್ನು ತೆಗೆಯಿರಿ.`)}</small>
          : <button type="button" className="start-link" onClick={() => setNaming(true)}>☆ {t("Save this starting point", "ಈ ಆರಂಭದ ಸ್ಥಳ ಉಳಿಸಿ")}</button>}
  </div>;
}
