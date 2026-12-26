import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useId, useMemo, useState } from "react";
import { Link, useMatch, useSearchParams } from "react-router-dom";
import { loadJourneyPlanner, type PlaceHit, type Planner, type Trip } from "../components/journey";
import { useLang } from "../i18n";
import { useTitle } from "../util";

type T3 = [string, string, string];

function useSay() {
  const { lang, pick } = useLang();
  return { lang, pick, T: (x: T3) => (lang === "kn" ? x[2] : pick(x[0], x[1])) };
}

function nowIST(): { minutes: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  return { minutes: Number(get("hour")) % 24 * 60 + Number(get("minute")), weekday: wd < 0 ? 0 : wd };
}

const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const dur = (m: number, T: (x: T3) => string) => {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h && !mm) return T([`${h} h`, `${h} గం`, `${h} ಗಂ`]);
  return h ? T([`${h} h ${mm} min`, `${h} గం ${mm} ని`, `${h} ಗಂ ${mm} ನಿ`]) : T([`${mm} min`, `${mm} ని`, `${mm} ನಿ`]);
};

function PlaceBox({ label, value, onChange, planner }: { label: string; value: string; onChange: (id: string) => void; planner: Planner }) {
  const id = useId();
  const { pick, T } = useSay();
  const current = planner.network.places.find((p) => p.id === value);
  const shown = current ? pick(current.name, current.local || null) : "";
  const [text, setText] = useState(shown);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  useEffect(() => setText(shown), [shown]);
  const matches: PlaceHit[] = useMemo(() => (open && text.trim() && text !== shown ? planner.places(text, 6) : []), [open, text, shown, planner]);
  const choose = (m: PlaceHit) => { onChange(m.id); setText(pick(m.name, m.local || null)); setOpen(false); };
  return (
    <div style={{ position: "relative" }}>
      <label htmlFor={id} className="small" style={{ fontWeight: 700 }}>{label}</label>
      <input id={id} role="combobox" aria-expanded={matches.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
        autoComplete="off" className="input" style={{ width: "100%" }} value={text}
        placeholder={T(["Type a town, e.g. Kurnool", "ఊరి పేరు, ఉదా. కర్నూలు", "ಊರಿನ ಹೆಸರು, ಉದಾ. ಕರ್ನೂಲು"])}
        onFocus={(e) => { setOpen(true); const el = e.target; setTimeout(() => el.select(), 0); }}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }}
        onBlur={() => setTimeout(() => {
          setOpen(false);
          if (text.trim() && text !== shown) { const best = planner.places(text, 1)[0]; if (best) choose(best); else setText(shown); }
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
            <li key={m.id} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); choose(m); (document.activeElement as HTMLElement | null)?.blur(); }}
              style={{ padding: "8px 10px", borderRadius: 8, cursor: "pointer", background: i === active ? "var(--mist, #eef3f0)" : undefined }}>
              {m.name}{m.local && <span className="muted"> · {m.local}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TripCard({ trip, first }: { trip: Trip; first: boolean }) {
  const { pick, T } = useSay();
  const nextDay = (d: number) => (d > 0 ? T([" (next day)", " (మరుసటి రోజు)", " (ಮರುದಿನ)"]) : "");
  return (
    <article className={`panel journey-card${first ? " is-best" : ""}`}>
      <header className="journey-head">
        <strong className="journey-times">{trip.depart} → {trip.arrive}{nextDay(trip.arrive_day)}</strong>
        <span className="small muted">{trip.estimated ? T(["about ", "సుమారు ", "ಸುಮಾರು "]) : ""}{dur(trip.minutes, T)} · {trip.changes === 0
          ? T(["direct", "నేరుగా", "ನೇರ"]) : trip.changes === 1 ? T(["1 change", "1 మార్పు", "1 ಬದಲಾವಣೆ"]) : T([`${trip.changes} changes`, `${trip.changes} మార్పులు`, `${trip.changes} ಬದಲಾವಣೆಗಳು`])}</span>
      </header>
      <ol className="journey-steps">
        {trip.steps.map((s, i) => (
          <li key={i}>
            <span aria-hidden="true" className="journey-mode">{s.mode === "train" ? "🚆" : "🚌"}</span>
            <div>
              <div><strong>{s.depart}</strong>{nextDay(s.depart_day)} {pick(s.from, s.from_local || null)} → <strong>{s.arrive}</strong>{nextDay(s.arrive_day && !s.depart_day ? 1 : 0)} {pick(s.to, s.to_local || null)}</div>
              <div className="small muted"><Link to={s.ref}>{s.label}</Link>{s.estimated && <> · {T(["arrival time estimated from the distance", "చేరే సమయం దూరం నుండి అంచనా", "ತಲುಪುವ ಸಮಯ ದೂರದಿಂದ ಅಂದಾಜು"])}</>}</div>
              {i < trip.steps.length - 1 && (
                <p className="small journey-change">↪ {T([`Change at ${s.to}`, `${s.to_local || s.to}లో మారండి`, `${s.to_local || s.to}ನಲ್ಲಿ ಬದಲಿಸಿ`])}
                  {(s.mode === "train" || trip.steps[i + 1].mode === "train") && <> · {T(["the bus stand and the railway station may be apart", "బస్ స్టాండ్, రైల్వే స్టేషన్ దూరంగా ఉండవచ్చు", "ಬಸ್ ನಿಲ್ದಾಣ, ರೈಲು ನಿಲ್ದಾಣ ದೂರವಿರಬಹುದು"])}</>}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </article>
  );
}

const TRIPS = {
  hyderabad: lazy(() => import("./trip/hyderabad")), visakhapatnam: lazy(() => import("./trip/visakhapatnam")),
  bengaluru: lazy(() => import("./trip/bengaluru")), vijayawada: lazy(() => import("./trip/vijayawada")),
};

export function Journey() {
  const [sp] = useSearchParams();
  const city = useMatch("/journey/:trip")?.params.trip ?? sp.get("trip") ?? "";
  const Trip = Object.hasOwn(TRIPS, city) ? TRIPS[city as keyof typeof TRIPS] : undefined;
  return Trip
    ? <Suspense fallback={<div className="wrap skeleton" aria-busy="true" style={{height:300}} />}><Trip key={city} /></Suspense>
    : <TransitJourney />;
}

function TransitJourney() {
  const { T } = useSay();
  useTitle(T(["Plan a journey by bus and train", "బస్సు, రైలు ప్రయాణ ప్రణాళిక", "ಬಸ್, ರೈಲು ಪ್ರಯಾಣ ಯೋಜನೆ"]));
  const [sp, setSp] = useSearchParams();
  const q = useQuery({ queryKey: ["journey-wasm"], queryFn: loadJourneyPlanner, staleTime: Infinity, gcTime: Infinity, retry: 1 });
  const planner = q.data;
  const now = nowIST();
  const from = sp.get("from") ?? planner?.network.home ?? "";
  const to = sp.get("to") ?? "";
  const day = sp.get("day") === "1" ? 1 : 0;
  const time = sp.get("at") ?? hm(Math.ceil(now.minutes / 5) * 5 % 1440);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const [h, m] = time.split(":").map(Number);
  const trips = planner && from && to && from !== to ? planner.plan(from, to, (h || 0) * 60 + (m || 0), (now.weekday + day) % 7, 3) : null;
  const toName = planner?.network.places.find((p) => p.id === to);
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{T(["Home", "హోమ్", "ಮುಖಪುಟ"])}</Link> / <Link to="/buses">{T(["Buses", "బస్సులు", "ಬಸ್‌ಗಳು"])}</Link> / {T(["Journey", "ప్రయాణం", "ಪ್ರಯಾಣ"])}</nav>
      <h1>🧭 {T(["Plan a journey", "ప్రయాణం ప్లాన్ చేయండి", "ಪ್ರಯಾಣ ಯೋಜಿಸಿ"])}</h1>
      <p className="muted">{T(["Buses and trains from every town on the site, with where to change. It works on your phone, even with no signal once loaded.",
        "సైట్‌లోని అన్ని ఊళ్ల బస్సులు, రైళ్లు, ఎక్కడ మారాలో సహా. ఒకసారి తెరిచాక సిగ్నల్ లేకపోయినా మీ ఫోన్‌లోనే పనిచేస్తుంది.",
        "ಸೈಟ್‌ನ ಎಲ್ಲಾ ಊರುಗಳ ಬಸ್, ರೈಲುಗಳು, ಎಲ್ಲಿ ಬದಲಿಸಬೇಕು ಎಂಬುದರೊಂದಿಗೆ. ಒಮ್ಮೆ ತೆರೆದ ನಂತರ ಸಿಗ್ನಲ್ ಇಲ್ಲದಿದ್ದರೂ ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಕೆಲಸ ಮಾಡುತ್ತದೆ."])}</p>
      <Link to="/journey/hyderabad" className="btn btn-secondary mb-4">
        {T(["Hyderabad · 4-day trip planner", "హైదరాబాద్ · 4 రోజుల ప్రణాళిక", "ಹೈದರಾಬಾದ್ · 4 ದಿನಗಳ ಯೋಜನೆ"])} →
      </Link>{" "}
      <Link to="/journey/visakhapatnam" className="btn btn-secondary mb-4">
        {T(["Visakhapatnam & Araku · 4-day trip planner", "విశాఖపట్నం, అరకు · 4 రోజుల ప్రణాళిక", "ವಿಶಾಖಪಟ್ಟಣ, ಅರಕು · 4 ದಿನಗಳ ಯೋಜನೆ"])} →
      </Link>{" "}
      <Link to="/journey/bengaluru" className="btn btn-secondary mb-4">
        {T(["Bengaluru & Mysuru · 4-day trip planner", "బెంగళూరు, మైసూరు · 4 రోజుల ప్రణాళిక", "ಬೆಂಗಳೂರು, ಮೈಸೂರು · 4 ದಿನಗಳ ಯೋಜನೆ"])} →
      </Link>{" "}
      <Link to="/journey/vijayawada" className="btn btn-secondary mb-4">
        {T(["Vijayawada & Amaravati · 3-day trip planner", "విజయవాడ, అమరావతి · 3 రోజుల ప్రణాళిక", "ವಿಜಯವಾಡ, ಅಮರಾವತಿ · 3 ದಿನಗಳ ಯೋಜನೆ"])} →
      </Link>
      {q.isLoading && <div className="skeleton" style={{ height: 220 }} aria-hidden="true" />}
      {q.isError && <p className="notice" role="alert">{T(["The planner couldn't load. Check your connection and try again.", "ప్లానర్ లోడ్ కాలేదు. కనెక్షన్ చూసి మళ్లీ ప్రయత్నించండి.", "ಯೋಜಕ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."])}</p>}
      {planner && (
        <>
          <div className="panel journey-form">
            <PlaceBox label={T(["From", "నుండి", "ಇಂದ"])} value={from} onChange={(v) => set("from", v)} planner={planner} />
            <button type="button" className="btn btn-quiet journey-swap" aria-label={T(["Swap", "మార్చు", "ಅದಲುಬದಲು"])} onClick={() => { const n = new URLSearchParams(sp); n.set("from", to); n.set("to", from); setSp(n, { replace: true }); }}>⇅</button>
            <PlaceBox label={T(["To", "కు", "ಗೆ"])} value={to} onChange={(v) => set("to", v)} planner={planner} />
            <div className="journey-when">
              <div className="seg" role="group" aria-label={T(["Day", "రోజు", "ದಿನ"])}>
                <button type="button" aria-pressed={day === 0} onClick={() => set("day", "")}>{T(["Today", "ఈరోజు", "ಇಂದು"])}</button>
                <button type="button" aria-pressed={day === 1} onClick={() => set("day", "1")}>{T(["Tomorrow", "రేపు", "ನಾಳೆ"])}</button>
              </div>
              <label className="small" style={{ display: "flex", alignItems: "center", gap: 8 }}>{T(["Leaving after", "బయలుదేరే సమయం", "ಹೊರಡುವ ಸಮಯ"])}
                <input type="time" className="input" value={time} onChange={(e) => set("at", e.target.value)} style={{ width: "auto" }} /></label>
            </div>
          </div>
          {trips && trips.length > 0 && (
            <section aria-live="polite" style={{ marginTop: 16 }}>
              <h2 style={{ fontSize: "1.125rem" }}>{T([`To ${toName?.name ?? ""}`, `${toName?.local || toName?.name || ""}కు`, `${toName?.local || toName?.name || ""}ಗೆ`])}</h2>
              <div className="journey-list">{trips.map((t, i) => <TripCard key={t.depart + t.arrive + i} trip={t} first={i === 0} />)}</div>
            </section>
          )}
          {trips && trips.length === 0 && (
            <p className="panel panel-mist" style={{ marginTop: 16 }}>{T(["No bus or train on the site connects these places yet. Know one? Add the time on the Buses page; when three people report it, it goes into the planner.",
              "ఈ ఊళ్లను కలిపే బస్సు, రైలు ఇంకా సైట్‌లో లేదు. మీకు తెలుసా? బస్సుల పేజీలో సమయం చేర్చండి; ముగ్గురు చెబితే ప్లానర్‌లోకి వస్తుంది.",
              "ಈ ಊರುಗಳನ್ನು ಜೋಡಿಸುವ ಬಸ್, ರೈಲು ಇನ್ನೂ ಸೈಟ್‌ನಲ್ಲಿಲ್ಲ. ಗೊತ್ತೇ? ಬಸ್ ಪುಟದಲ್ಲಿ ಸಮಯ ಸೇರಿಸಿ; ಮೂವರು ತಿಳಿಸಿದರೆ ಯೋಜಕಕ್ಕೆ ಬರುತ್ತದೆ."])} <Link to="/buses#tip-h">{T(["Add a bus time", "బస్సు సమయం చేర్చండి", "ಬಸ್ ಸಮಯ ಸೇರಿಸಿ"])}</Link></p>
          )}
          <p className="small muted" style={{ marginTop: 16 }}>{T([`${planner.legs} departures from ${planner.network.places.length} places. Times marked "about" are estimated from the distance. Buses run late; for trains, check with Indian Railways before you travel.`,
            `${planner.network.places.length} ప్రదేశాల నుండి ${planner.legs} బయలుదేరే సమయాలు. "సుమారు" అని ఉన్నవి దూరం నుండి అంచనా. బస్సులు ఆలస్యం కావచ్చు; రైళ్ల కోసం ప్రయాణానికి ముందు రైల్వేతో సరిచూడండి.`,
            `${planner.network.places.length} ಸ್ಥಳಗಳಿಂದ ${planner.legs} ಹೊರಡುವ ಸಮಯಗಳು. "ಸುಮಾರು" ಎಂದಿರುವುದು ದೂರದಿಂದ ಅಂದಾಜು. ಬಸ್‌ಗಳು ತಡವಾಗಬಹುದು; ರೈಲುಗಳಿಗಾಗಿ ಪ್ರಯಾಣದ ಮೊದಲು ರೈಲ್ವೆಯೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ.`])}</p>
        </>
      )}
    </div>
  );
}
