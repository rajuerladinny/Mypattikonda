import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useId, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { request } from "../api";
import { pickT, type T3 } from "../components/Deadline";
import { useAreas } from "../components/AreaBar";
import { loadPlanner, type Journey, type Match, type Near, type Planner } from "../components/metro";
import { hasMetroMap, loadMetroMap } from "../components/metroMaps";
import { ShareButton } from "../components/Share";
import { useLang } from "../i18n";
import { useOoru } from "../ooru";
import { useTitle } from "../util";

/* Namma Metro journey planner (Bengaluru). Type two stations, spelling mistakes and other names welcome
   ("majestc", "silk board", "kr puram"), and see which line to take, which way, where to change and roughly
   how long. The planning runs in the browser (Rust compiled to WebAssembly), so it is instant. The page is
   hidden until an admin has compared the station list with BMRCL's map. Fares and first and last trains
   are on BMRCL's own site; this page links there rather than guessing. */

type MetroState = { available: boolean; enabled: boolean; on_since: string | null; official: string };

export const useMetroState = () => useQuery({ queryKey: ["metro"], queryFn: () => request<MetroState>("/metro"), staleTime: 3_600_000 });

export function usePlanner(enabled: boolean) {
  return useQuery({ queryKey: ["metro-wasm"], queryFn: loadPlanner, enabled, staleTime: Infinity, gcTime: Infinity, retry: 1 });
}

const LAST = "ptk-metro-last";

type Place = { name: string; lat: number; lon: number };
const fold = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0c00-\u0cff]/g, "");

/** Stations, and the city's areas (Koramangala…): picking an area picks the station nearest to it. */
function StationBox({ label, value, onChange, planner, areas, T }: {
  label: string; value: string; onChange: (v: string, note?: string) => void; planner: Planner; areas: Place[]; T: (x: T3) => string;
}) {
  const id = useId();
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  useEffect(() => setText(value), [value]);
  type Opt = { name: string; lines: string[]; area?: { name: string; near: Near } };
  const matches: Opt[] = useMemo(() => {
    if (!open || !text.trim() || text === value) return [];
    const stations: Opt[] = planner.search(text, 6);
    const t = fold(text);
    const nearAreas: Opt[] = t.length < 3 ? [] : areas.filter((a) => fold(a.name).includes(t)).slice(0, 3).flatMap((a) => {
      const near = planner.nearest(a.lat, a.lon, 1)[0];
      return near ? [{ name: near.name, lines: near.lines, area: { name: a.name, near } }] : [];
    });
    return [...nearAreas, ...stations.filter((s) => !nearAreas.some((a) => a.name === s.name && fold(a.area!.name) === fold(s.name)))].slice(0, 7);
  }, [open, text, value, planner, areas]);
  const colour = (l: string) => planner.network.lines.find((x) => x.id === l)?.colour ?? "#888";
  const choose = (m: Match | Opt) => {
    const a = (m as Opt).area;
    onChange(m.name, a ? `${a.name} → ${m.name} (${a.near.km} km)` : undefined);
    setText(m.name);
    setOpen(false);
  };
  return (
    <div style={{ position: "relative" }}>
      <label htmlFor={id} className="small" style={{ fontWeight: 700 }}>{label}</label>
      <input id={id} role="combobox" aria-expanded={matches.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
        autoComplete="off" className="input" style={{ width: "100%" }} value={text}
        placeholder={T(["Type a station, e.g. Majestic", "స్టేషన్ పేరు, ఉదా. మెజెస్టిక్", "ನಿಲ್ದಾಣ, ಉದಾ. ಮೆಜೆಸ್ಟಿಕ್"])}
        onFocus={(e) => { setOpen(true); e.target.select(); }}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }}
        onBlur={() => setTimeout(() => {
          setOpen(false);
          if (text.trim() && text !== value) { const best = planner.search(text, 1)[0]; if (best) choose(best); else setText(value); }
        }, 150)}
        onKeyDown={(e) => {
          if (!matches.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % matches.length); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + matches.length) % matches.length); }
          if (e.key === "Enter") { e.preventDefault(); choose(matches[active]); }
          if (e.key === "Escape") setOpen(false);
        }} />
      {matches.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="panel" style={{ position: "absolute", zIndex: 20, left: 0, right: 0, margin: "4px 0 0", padding: 4, listStyle: "none", boxShadow: "0 8px 24px rgba(0,0,0,.15)" }}>
          {matches.map((m, i) => (
            <li key={(m.area?.name ?? "") + m.name} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(m); }}
              style={{ padding: "10px 8px", borderRadius: 10, cursor: "pointer", display: "flex", alignItems: "center", gap: 8, background: i === active ? "var(--color-sand, #f4efe6)" : undefined }}>
              <span aria-hidden="true" style={{ display: "inline-flex", gap: 3 }}>
                {m.lines.map((l) => <span key={l} style={{ width: 10, height: 10, borderRadius: 99, background: colour(l) }} />)}
              </span>
              {m.area
                ? <span>🏘️ {m.area.name} <span className="small muted">· {T(["nearest station", "దగ్గరి స్టేషన్", "ಹತ್ತಿರದ ನಿಲ್ದಾಣ"])}: {m.name} ({m.area.near.km} km)</span></span>
                : m.name}
            </li>))}
        </ul>)}
    </div>
  );
}

export function JourneyView({ j, T }: { j: Extract<Journey, { found: true }>; T: (x: T3) => string }) {
  return (
    <div className="panel" style={{ display: "grid", gap: 14 }} aria-live="polite">
      <p className="m-0" style={{ fontSize: "1.25rem" }}>
        <strong>≈ {j.minutes} {T(["min", "నిమి", "ನಿಮಿ"])}</strong>
        <span className="muted"> · {j.stops} {T(["stops", "స్టాపులు", "ನಿಲ್ದಾಣಗಳು"])} · {j.changes === 0 ? T(["no change", "మారనక్కర్లేదు", "ಬದಲಾವಣೆ ಇಲ್ಲ"]) : `${j.changes} ${T(j.changes === 1 ? ["change", "సారి మారాలి", "ಬದಲಾವಣೆ"] : ["changes", "సార్లు మారాలి", "ಬದಲಾವಣೆಗಳು"])}`}</span>
      </p>
      <ol className="m-0 p-0" style={{ listStyle: "none", display: "grid", gap: 12 }}>
        {j.legs.map((l, i) => (
          <li key={i} style={{ borderLeft: `6px solid ${l.colour}`, paddingLeft: 12, display: "grid", gap: 4 }}>
            {i > 0 && <p className="m-0 small" style={{ fontWeight: 700 }}>🔁 {T(["Change trains at", "ఇక్కడ రైలు మారండి:", "ಇಲ್ಲಿ ರೈಲು ಬದಲಿಸಿ:"])} {l.from}</p>}
            <p className="m-0"><strong style={{ color: l.colour }}>{l.line_name}</strong> · {T(["towards", "దిశ", "ಕಡೆಗೆ"])} <strong>{l.towards}</strong></p>
            <p className="m-0">{l.from} → {l.to} <span className="muted small">({l.stops} {T(["stops", "స్టాపులు", "ನಿಲ್ದಾಣಗಳು"])})</span></p>
            <details>
              <summary className="small">{T(["All stations on the way", "దారిలో అన్ని స్టేషన్లు", "ದಾರಿಯ ಎಲ್ಲ ನಿಲ್ದಾಣಗಳು"])}</summary>
              <ol className="small" style={{ margin: "6px 0 0", paddingLeft: 22 }}>{l.stations.map((s) => <li key={s}>{s}</li>)}</ol>
            </details>
          </li>))}
      </ol>
      <p className="small muted m-0">{T([
        "Time is an estimate (about 2 minutes a station, 5 to change trains) and does not include waiting for the train.",
        "సమయం అంచనా మాత్రమే (స్టేషన్‌కు సుమారు 2 నిమిషాలు, రైలు మారడానికి 5), రైలు కోసం వేచి ఉండే సమయం కలపలేదు.",
        "ಸಮಯ ಅಂದಾಜು ಮಾತ್ರ (ನಿಲ್ದಾಣಕ್ಕೆ ಸುಮಾರು 2 ನಿಮಿಷ, ರೈಲು ಬದಲಿಸಲು 5), ರೈಲಿಗಾಗಿ ಕಾಯುವ ಸಮಯ ಸೇರಿಲ್ಲ."])}</p>
    </div>
  );
}

const MetroMap = lazy(() => import("../components/MetroMap"));
const StationList = lazy(() => import("./metroStation/StationList"));
const waiting = <div className="min-h-[80svh]" aria-busy="true" />;

/** What is around each station, in the cities that have such a map (Gurugram); the journey planner in Bengaluru. */
export function Metro() {
  const { town } = useOoru();
  return hasMetroMap(town.slug) ? <StationMap town={town.slug} /> : <MetroPlanner />;
}

function StationMap({ town }: { town: string }) {
  const q = useQuery({ queryKey: ["metro-map", town], queryFn: () => loadMetroMap(town), staleTime: Infinity });
  if (q.isError) return <div className="wrap py-6"><p>The metro map could not load. <button type="button" className="btn btn-secondary" onClick={() => void q.refetch()}>Try again</button></p></div>;
  return q.data ? <Suspense fallback={waiting}><MetroMap key={town} data={q.data} /></Suspense> : waiting;
}

function MetroPlanner() {
  const { lang, pick } = useLang();
  const T = (x: T3) => pickT(lang, x);
  const st = useMetroState();
  const title = T(st.data?.available && !st.data.enabled ? ["Namma Metro stations", "నమ్మ మెట్రో స్టేషన్లు", "ನಮ್ಮ ಮೆಟ್ರೋ ನಿಲ್ದಾಣಗಳು"] : ["Namma Metro route planner", "నమ్మ మెట్రో మార్గం", "ನಮ್ಮ ಮೆಟ್ರೋ ಮಾರ್ಗ"]);
  useTitle(title);
  const planner = usePlanner(!!st.data?.enabled);
  const [sp, setSp] = useSearchParams();
  const saved = (() => { try { return JSON.parse(localStorage.getItem(LAST) ?? "null") as [string, string] | null; } catch { return null; } })();
  const from = sp.get("from") ?? saved?.[0] ?? "";
  const to = sp.get("to") ?? saved?.[1] ?? "";
  const areas: Place[] = useAreas().flatMap((a) => (a.latitude != null && a.longitude != null ? [{ name: pick(a.name_en, a.name_te), lat: a.latitude, lon: a.longitude }] : []));
  const [notes, setNotes] = useState<{ from?: string; to?: string }>({});
  const [near, setNear] = useState<Near[] | null>(null);
  const [locating, setLocating] = useState<"" | "busy" | "denied">("");
  const findMe = () => {
    if (!navigator.geolocation || !planner.data) { setLocating("denied"); return; }
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      (pos) => { setNear(planner.data!.nearest(pos.coords.latitude, pos.coords.longitude, 3)); setLocating(""); },
      () => setLocating("denied"),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 },
    );
  };
  const set = (f: string, t: string) => {
    setSp(f || t ? { ...(f && { from: f }), ...(t && { to: t }) } : {}, { replace: true });
    try { localStorage.setItem(LAST, JSON.stringify([f, t])); } catch { /* private window */ }
  };
  const p = planner.data;
  const journey = p && from && to ? p.plan(from, to) : null;

  const head = (
    <>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{T(["Home", "హోమ్", "ಮುಖಪುಟ"])}</Link> / {title}</nav>
      <h1>🚇 {title}</h1>
    </>
  );
  if (st.isLoading) return <div className="wrap" style={{ maxWidth: 760 }}>{head}<p className="muted">…</p></div>;
  if (!st.data?.available || !st.data.enabled) {
    return (
      <div className="wrap" style={{ maxWidth: 760 }}>{head}
        <p>{st.data?.available
          ? T(["Tap a station to see food, ATMs and hospitals within 1 km. A route planner will open here once we have checked it against BMRCL's map.", "స్టేషన్‌ను నొక్కితే 1 కి.మీ. లోపు హోటళ్లు, ఏటీఎంలు, ఆసుపత్రులు కనిపిస్తాయి. బీఎంఆర్‌సీఎల్ మ్యాప్‌తో సరిచూసిన తర్వాత మార్గదర్శి ఇక్కడ వస్తుంది.", "ನಿಲ್ದಾಣವನ್ನು ಒತ್ತಿ, 1 ಕಿಮೀ ಒಳಗಿನ ಹೋಟೆಲ್, ಎಟಿಎಂ, ಆಸ್ಪತ್ರೆಗಳನ್ನು ನೋಡಿ. ಬಿಎಂಆರ್‌ಸಿಎಲ್ ನಕ್ಷೆಯೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿದ ನಂತರ ಮಾರ್ಗದರ್ಶಿ ಇಲ್ಲಿ ಬರುತ್ತದೆ."])
          : T(["The metro planner is for Bengaluru.", "మెట్రో మార్గదర్శి బెంగళూరు కోసం.", "ಮೆಟ್ರೋ ಮಾರ್ಗದರ್ಶಿ ಬೆಂಗಳೂರಿಗಾಗಿ."])}</p>
        <a className="btn btn-secondary" href="https://english.bmrc.co.in/" target="_blank" rel="noopener noreferrer">BMRCL ↗</a>
        {st.data?.available && <Suspense fallback={waiting}><StationList /></Suspense>}
      </div>);
  }

  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      {head}
      <p>{T(["Type a station or your area (Koramangala, Marathahalli) for where you start and where you are going. Spelling mistakes and other names are fine (KR Puram, Silk Board, Kempegowda). Works even on a weak signal once the page has opened.",
        "ఎక్కడ ఎక్కుతారో, ఎక్కడికి వెళ్తారో స్టేషన్ లేదా మీ ఏరియా పేరు (Koramangala) టైప్ చేయండి. స్పెల్లింగ్ తప్పులు, ఇతర పేర్లు పర్వాలేదు (KR Puram, Silk Board, Kempegowda). పేజీ తెరిచాక సిగ్నల్ బలహీనంగా ఉన్నా పనిచేస్తుంది.",
        "ಎಲ್ಲಿಂದ ಹೊರಡುತ್ತೀರಿ, ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತೀರಿ — ನಿಲ್ದಾಣ ಅಥವಾ ನಿಮ್ಮ ಏರಿಯಾ (Koramangala) ಟೈಪ್ ಮಾಡಿ. ಕಾಗುಣಿತ ತಪ್ಪುಗಳು, ಬೇರೆ ಹೆಸರುಗಳು ಪರವಾಗಿಲ್ಲ (KR Puram, Silk Board, Kempegowda). ಪುಟ ತೆರೆದ ನಂತರ ದುರ್ಬಲ ಸಿಗ್ನಲ್‌ನಲ್ಲೂ ಕೆಲಸ ಮಾಡುತ್ತದೆ."])}</p>
      {planner.isError && <p className="panel" role="alert">{T(["The planner could not load. Please refresh the page.", "మార్గదర్శి లోడ్ కాలేదు. పేజీని రిఫ్రెష్ చేయండి.", "ಮಾರ್ಗದರ್ಶಿ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಪುಟವನ್ನು ರಿಫ್ರೆಶ್ ಮಾಡಿ."])}</p>}
      {p && (
        <div className="panel" style={{ display: "grid", gap: 12, marginBottom: 16 }}>
          <StationBox label={T(["From", "ఎక్కడ నుంచి", "ಎಲ್ಲಿಂದ"])} value={from} onChange={(v, n) => { set(v, to); setNotes({ ...notes, from: n }); }} planner={p} areas={areas} T={T} />
          {notes.from && <p className="small muted m-0">🏘️ {notes.from}</p>}
          <div>
            <button type="button" className="btn btn-quiet btn-small" onClick={findMe} disabled={locating === "busy"}>
              📍 {locating === "busy" ? T(["Finding you…", "మీ స్థానం వెతుకుతోంది…", "ನಿಮ್ಮ ಸ್ಥಳ ಹುಡುಕುತ್ತಿದೆ…"]) : T(["Nearest station to me", "నాకు దగ్గరి స్టేషన్", "ನನಗೆ ಹತ್ತಿರದ ನಿಲ್ದಾಣ"])}
            </button>
            {locating === "denied" && <p className="small muted m-0">{T(["Could not get your location. Type your area instead (e.g. Koramangala).", "మీ స్థానం దొరకలేదు. మీ ఏరియా పేరు టైప్ చేయండి (ఉదా. Koramangala).", "ನಿಮ್ಮ ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ. ನಿಮ್ಮ ಏರಿಯಾ ಹೆಸರು ಟೈಪ್ ಮಾಡಿ (ಉದಾ. Koramangala)."])}</p>}
            {near && near.length > 0 && (
              <ul className="m-0 p-0" style={{ listStyle: "none", display: "grid", gap: 6, marginTop: 8 }} aria-label={T(["Nearest stations", "దగ్గరి స్టేషన్లు", "ಹತ್ತಿರದ ನಿಲ್ದಾಣಗಳು"])}>
                {near.map((n) => (
                  <li key={n.name}><button type="button" className="btn btn-secondary btn-small" style={{ width: "100%", justifyContent: "space-between" }}
                    onClick={() => { set(n.name, to); setNotes({ ...notes, from: undefined }); setNear(null); }}>
                    <span>🚇 {n.name}</span><span className="small">{n.km} km</span></button></li>))}
                <li className="small muted">{T(["Straight-line distance; the walk is usually a little longer. Your location stays on your phone.", "సరళ రేఖ దూరం; నడక కొంచెం ఎక్కువ ఉంటుంది. మీ స్థానం మీ ఫోన్‌లోనే ఉంటుంది.", "ನೇರ ರೇಖೆಯ ದೂರ; ನಡಿಗೆ ಸ್ವಲ್ಪ ಹೆಚ್ಚು. ನಿಮ್ಮ ಸ್ಥಳ ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತದೆ."])} {T(["Station positions:", "స్టేషన్ స్థానాలు:", "ನಿಲ್ದಾಣ ಸ್ಥಾನಗಳು:"])} <a href="https://en.wikipedia.org/wiki/List_of_Namma_Metro_stations" target="_blank" rel="noopener noreferrer">Wikipedia</a>.</li>
              </ul>)}
          </div>
          <div className="btn-row" style={{ justifyContent: "center" }}>
            <button type="button" className="btn btn-quiet btn-small" onClick={() => { set(to, from); setNotes({ from: notes.to, to: notes.from }); }} disabled={!from && !to}>⇅ {T(["Swap", "మార్చు", "ಅದಲು ಬದಲು"])}</button>
          </div>
          <StationBox label={T(["To", "ఎక్కడికి", "ಎಲ್ಲಿಗೆ"])} value={to} onChange={(v, n) => { set(from, v); setNotes({ ...notes, to: n }); }} planner={p} areas={areas} T={T} />
          {notes.to && <p className="small muted m-0">🏘️ {notes.to}</p>}
        </div>)}
      {journey?.found && (
        <>
          <JourneyView j={journey} T={T} />
          <div className="btn-row" style={{ marginTop: 12 }}>
            <ShareButton text={`🚇 ${journey.from} → ${journey.to}: ${journey.legs.map((l) => `${l.line_name} ${T(["towards", "దిశ", "ಕಡೆಗೆ"])} ${l.towards}`).join(" → ")} (≈ ${journey.minutes} min)`}
              path={`/metro?from=${encodeURIComponent(journey.from)}&to=${encodeURIComponent(journey.to)}`} />
          </div>
        </>)}
      {from && to && from === to && <p className="muted">{T(["Pick two different stations.", "రెండు వేర్వేరు స్టేషన్లు ఎంచుకోండి.", "ಎರಡು ಬೇರೆ ನಿಲ್ದಾಣಗಳನ್ನು ಆರಿಸಿ."])}</p>}

      <section className="panel" style={{ marginTop: 20 }}>
        <h2 style={{ fontSize: "1.125rem", marginTop: 0 }}>🎫 {T(["Fares, first and last trains", "ఛార్జీలు, మొదటి, చివరి రైళ్లు", "ದರ, ಮೊದಲ ಮತ್ತು ಕೊನೆಯ ರೈಲು"])}</h2>
        <p className="m-0">{T(["Fares and train timings change, so check them on BMRCL's official site. Tickets: Namma Metro app, QR ticket on WhatsApp, smart card, or the station counter.",
          "ఛార్జీలు, సమయాలు మారుతుంటాయి కాబట్టి బీఎంఆర్‌సీఎల్ అధికారిక సైట్‌లో చూడండి. టికెట్లు: నమ్మ మెట్రో యాప్, వాట్సాప్‌లో QR టికెట్, స్మార్ట్ కార్డ్, లేదా స్టేషన్ కౌంటర్.",
          "ದರ ಮತ್ತು ಸಮಯ ಬದಲಾಗುತ್ತವೆ, ಆದ್ದರಿಂದ ಬಿಎಂಆರ್‌ಸಿಎಲ್ ಅಧಿಕೃತ ಸೈಟ್‌ನಲ್ಲಿ ನೋಡಿ. ಟಿಕೆಟ್: ನಮ್ಮ ಮೆಟ್ರೋ ಆ್ಯಪ್, ವಾಟ್ಸಾಪ್ QR ಟಿಕೆಟ್, ಸ್ಮಾರ್ಟ್ ಕಾರ್ಡ್ ಅಥವಾ ನಿಲ್ದಾಣದ ಕೌಂಟರ್."])}</p>
        <p className="mb-0"><a className="btn btn-secondary btn-small" href={st.data.official} target="_blank" rel="noopener noreferrer">BMRCL {T(["official site", "అధికారిక సైట్", "ಅಧಿಕೃತ ಸೈಟ್"])} ↗</a></p>
      </section>

      {p && (
        <section style={{ marginTop: 20 }}>
          <h2 style={{ fontSize: "1.125rem" }}>{T(["Lines and stations", "లైన్లు, స్టేషన్లు", "ಮಾರ್ಗಗಳು ಮತ್ತು ನಿಲ್ದಾಣಗಳು"])}</h2>
          {p.network.lines.map((l) => (
            <details key={l.id} className="panel" style={{ borderLeft: `6px solid ${l.colour}`, marginBottom: 8 }}>
              <summary><strong>{l.name}</strong> <span className="muted small">· {l.stations[0]} – {l.stations[l.stations.length - 1]} · {l.stations.length} {T(["stations", "స్టేషన్లు", "ನಿಲ್ದಾಣಗಳು"])}</span></summary>
              <ol className="small" style={{ margin: "8px 0 0", paddingLeft: 22, columns: "14rem" }}>{l.stations.map((s) => <li key={s}>{s}</li>)}</ol>
            </details>))}
        </section>)}
      <Suspense fallback={null}><StationList /></Suspense>
    </div>
  );
}
