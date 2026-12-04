/* Namma Metro (Bengaluru; editors look, admins switch on). One check, then nothing to keep up: compare each
   line's stations below, in order, with BMRCL's network map. If every station matches, an admin switches the
   planner on, naming what they compared with. When BMRCL opens a new section, update the list in
   wasm/metro/src/data.rs and its VERSION; the planner then hides itself until compared again. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { pickT, type T3 } from "../../components/Deadline";
import { JourneyView, usePlanner } from "../Metro";
import { useLang } from "../../i18n";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Data { available: boolean; on: boolean; compared_with: string | null; on_since: string | null; official: string; network: string; needs_recheck: boolean; checked_network: string | null }

export function MetroAdmin({ isAdmin }: { isAdmin: boolean }) {
  const { lang } = useLang();
  const T = (x: T3) => pickT(lang, x);
  const q = useQuery({ queryKey: ["admin-metro"], queryFn: () => request<Data>("/admin/metro", auth) });
  const planner = usePlanner(!!q.data?.available);
  const act = useAct([["admin-metro"], ["metro"], ["sections"]]);
  const [compared, setCompared] = useState("");
  const [trip, setTrip] = useState({ from: "Whitefield", to: "Electronic City" });
  const d = q.data;
  if (d && !d.available) return <p className="muted">{ta("This town has no metro in the planner.")}</p>;
  const p = planner.data;
  const j = p && trip.from && trip.to ? p.plan(trip.from, trip.to) : null;
  return (
    <>
      <p className="muted">{ta("The metro planner works out routes in the visitor's phone. Before it is shown, compare each line's stations below, in order, with BMRCL's network map. If every station matches, an admin switches it on. When a new section opens and the list is updated, the planner hides itself until it is compared again.")}</p>
      <div className="panel" style={{ marginBottom: 16 }}>
        {d?.needs_recheck && (
          <p role="alert" style={{ marginTop: 0, padding: "8px 10px", borderRadius: 8, background: "#fff4e0", color: "#8a5300" }}>
            ⚠️ {ta("The station list has changed (a new section opened). The planner is hidden until it is compared with BMRCL's map again.")}
            {" "}<span className="small">({ta("Station list")}: {d.network}; {ta("last compared")}: {d.checked_network ?? "—"})</span>
          </p>)}
        <p style={{ marginTop: 0 }}><strong>{d?.on ? `✅ ${ta("Shown on the site")}` : `⏸️ ${ta("Not shown yet")}`}</strong>
          {d?.on && d.compared_with && <span className="small muted"> · {ta("Compared with")}: {d.compared_with} ({d.on_since}) · {ta("Station list")}: {d.network}</span>}</p>
        <p><a href={d?.official ?? "https://english.bmrc.co.in/"} target="_blank" rel="noopener noreferrer">BMRCL ↗</a></p>
        {isAdmin && (d?.on
          ? <button type="button" className="btn btn-quiet btn-small" onClick={() => confirm(ta("Hide the metro planner from the site?")) && act.mutate(() => request("/admin/metro", { ...auth, method: "PUT", body: { on: false } }))}>{ta("Hide it")}</button>
          : <form className="btn-row" onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/metro", { ...auth, method: "PUT", body: { on: true, compared_with: compared } })); }}>
              <div className="field" style={{ flex: 1, minWidth: 260, margin: 0 }}><label htmlFor="mt-cmp">{ta("What you compared with, and the date")}</label>
                <input id="mt-cmp" className="input" required minLength={5} maxLength={200} value={compared} onChange={(e) => setCompared(e.target.value)} placeholder="BMRCL network map, 4 Dec 2026" /></div>
              <button className="btn btn-small" style={{ alignSelf: "flex-end" }} disabled={act.isPending}>{ta("Every station matched: show it")}</button>
            </form>)}
        {!isAdmin && !d?.on && <p className="small muted" style={{ marginBottom: 0 }}>{ta("Tell an admin when you have compared every line and everything matched.")}</p>}
        <ErrorLine error={act.error} />
      </div>
      {planner.isError && <p role="alert">{ta("The planner could not load.")}</p>}
      {p && (
        <>
          <h3>{ta("Try a trip")}</h3>
          <div className="btn-row" style={{ marginBottom: 12 }}>
            {(["from", "to"] as const).map((k) => (
              <div key={k} className="field" style={{ flex: 1, minWidth: 200, margin: 0 }}><label htmlFor={`mt-${k}`}>{ta(k === "from" ? "From" : "To")}</label>
                <input id={`mt-${k}`} className="input" value={trip[k]} onChange={(e) => setTrip({ ...trip, [k]: e.target.value })} /></div>))}
          </div>
          {j?.found ? <JourneyView j={j} T={T} /> : <p className="muted">{ta("No route for these stations.")}</p>}
          <h3>{ta("Station positions to check")}</h3>
          <p className="small muted">{ta("Positions come from Wikipedia and are used only to suggest the nearest station. These look wrong (stations too close together or far apart) or are missing; until they are fixed in the station list, these stations are not suggested as nearest.")}</p>
          {(() => {
            const w = p.warnings();
            return w.length === 0 ? <p>✅ {ta("No problems found.")}</p> : (
              <ul>{w.map((x, i) => <li key={i}>{x.kind === "no_position"
                ? <>⚠️ {x.station}: {ta("no position")}</>
                : <>⚠️ {x.a} – {x.b}: {x.km} km {ta("apart")}</>}</li>)}</ul>);
          })()}
          <h3>{ta("Stations by line")}</h3>
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            {p.network.lines.map((l) => (
              <div key={l.id} className="panel" style={{ borderTop: `6px solid ${l.colour}` }}>
                <strong>{l.name}</strong> <span className="small muted">({l.stations.length})</span>
                <ol className="small" style={{ margin: "8px 0 0", paddingLeft: 24 }}>{l.stations.map((s) => <li key={s}>{s}</li>)}</ol>
              </div>))}
          </div>
        </>)}
    </>
  );
}
