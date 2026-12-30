/* Trains (editors): name the station, paste the trains from the railway timetable, check each draft,
   then publish. Every train keeps its source and the day it was last checked. */

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Station { name: string; name_te: string | null; code: string | null; km_from_town: number | null; note: string | null }
interface Row {
  id: number; number: string; name: string; name_te: string | null; origin: string; destination: string; arrives: string | null;
  departs: string | null; days: number[]; platform: string | null; note: string | null; verified_at: string | null; source: string; status: string;
  calls: string; station: string | null;
}
interface ImportResult { added: number; problems: { line: number; text: string; problem: string }[] }
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const daysText = (d: number[]) => (d.length ? d.map((x) => DAYS[x]).join(",") : "daily");
const blank = { number: "", name: "", name_te: "", origin: "", destination: "", arrives: "", departs: "", days: "daily", platform: "", calls: "", station: "", note: "", source: "" };

export function TrainsAdmin() {
  const st = useQuery({ queryKey: ["admin-station"], queryFn: () => request<Station | null>("/admin/station", auth) });
  const q = useQuery({ queryKey: ["admin-trains"], queryFn: () => request<Row[]>("/admin/trains", auth) });
  const act = useAct([["admin-trains"], ["admin-station"], ["trains"], ["train-page"]]);
  const [s, setS] = useState({ name: "", name_te: "", code: "", km_from_town: "", note: "" });
  useEffect(() => { if (st.data) setS({ name: st.data.name, name_te: st.data.name_te ?? "", code: st.data.code ?? "", km_from_town: st.data.km_from_town?.toString() ?? "", note: st.data.note ?? "" }); }, [st.data]);
  const [lines, setLines] = useState("");
  const [source, setSource] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [f, setF] = useState(blank);
  const [editId, setEditId] = useState<number | null>(null);
  const drafts = q.data?.filter((r) => r.status === "draft").length ?? 0;
  const nul = (v: string) => (v.trim() === "" ? null : v.trim());
  const field = (k: keyof typeof blank, label: string, ph = "") => (
    <div className="field" style={{ flex: 1, minWidth: 130, margin: 0 }}><label htmlFor={`tr-${k}`}>{ta(label)}</label>
      <input id={`tr-${k}`} className="input" value={f[k]} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>);
  return (
    <>
      <p className="muted">{ta("Enter the trains that stop at the town's station from the Indian Railways timetable (NTES app or indianrail.gov.in), and name where you checked them. Everything is added as a draft: check each train, then publish.")}</p>
      <form className="panel" onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/station", { ...auth, method: "PUT", body: { name: s.name, name_te: nul(s.name_te), code: nul(s.code), km_from_town: s.km_from_town ? Number(s.km_from_town) : null, note: nul(s.note) } })); }}>
        <h3 style={{ marginTop: 0 }}>🚉 {ta("Station")}</h3>
        <div className="btn-row">
          <div className="field" style={{ flex: 2, minWidth: 200, margin: 0 }}><label htmlFor="st-name">{ta("Station name")}</label><input id="st-name" className="input" required minLength={3} value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} placeholder="Guntakal Junction" /></div>
          <div className="field" style={{ flex: 2, minWidth: 160, margin: 0 }}><label htmlFor="st-te">{ta("Local name")}</label><input id="st-te" className="input" value={s.name_te} onChange={(e) => setS({ ...s, name_te: e.target.value })} /></div>
          <div className="field" style={{ width: 100, margin: 0 }}><label htmlFor="st-code">{ta("Code")}</label><input id="st-code" className="input" value={s.code} maxLength={6} onChange={(e) => setS({ ...s, code: e.target.value })} placeholder="GTL" /></div>
          <div className="field" style={{ width: 120, margin: 0 }}><label htmlFor="st-km">{ta("km from town")}</label><input id="st-km" className="input" inputMode="decimal" value={s.km_from_town} onChange={(e) => setS({ ...s, km_from_town: e.target.value })} /></div>
        </div>
        <div className="field"><label htmlFor="st-note">{ta("Note (optional)")}</label><input id="st-note" className="input" maxLength={300} value={s.note} onChange={(e) => setS({ ...s, note: e.target.value })} placeholder="Autos wait outside the main gate." /></div>
        <button className="btn btn-small" disabled={act.isPending}>{ta("Save")}</button>
      </form>

      <form className="panel" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); act.mutate(() => request<ImportResult>("/admin/trains/import", { ...auth, body: { lines, source } }).then((r) => { setResult(r); if (!r.problems.length) setLines(""); })); }}>
        <h3 style={{ marginTop: 0 }}>{ta("Add trains, one per line")}</h3>
        <p className="small muted">{ta("number | name | from | to | arrives | departs | days | platform | later stops | station. Later stops: Kurnool 18:30, Hyderabad 23:55 (add +1 for the next day). Station: its code, only in a town with more than one. Use - where the train starts or ends here. Days: daily, Mon-Sat, Tue,Fri or except Sun.")}</p>
        <textarea className="input" rows={6} required value={lines} onChange={(e) => setLines(e.target.value)} aria-label={ta("Trains, one per line")}
          placeholder={"17603 | Kacheguda Yelahanka Express | Kacheguda | Yelahanka | 05:10 | 05:15 | daily | 2 | Yelahanka 11:20\n12345 | Example Weekly Express | Start | End | 23:40 | 23:45 | Tue,Fri"} />
        <div className="field"><label htmlFor="tr-src">{ta("Source (where you checked)")}</label>
          <input id="tr-src" className="input" required minLength={5} maxLength={300} value={source} onChange={(e) => setSource(e.target.value)} placeholder="NTES app, checked 4 Dec 2026" /></div>
        <button className="btn" disabled={act.isPending}>{ta("Add as drafts")}</button>
        {result && <div role="status" className="small" style={{ marginTop: 8 }}>✅ {result.added} {ta("added")}
          {result.problems.length > 0 && <ul>{result.problems.map((p) => <li key={p.line}>⚠️ {ta("Line")} {p.line}: {p.problem} <span className="muted">({p.text})</span></li>)}</ul>}</div>}
      </form>
      <ErrorLine error={act.error} />

      {editId !== null && (
        <form className="panel" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); act.mutate(() => request(`/admin/trains/${editId}`, { ...auth, method: "PUT", body: { ...f, name_te: nul(f.name_te), arrives: nul(f.arrives), departs: nul(f.departs), platform: nul(f.platform), calls: nul(f.calls), station: nul(f.station), note: nul(f.note) } }), { onSuccess: () => setEditId(null) }); }}>
          <h3 style={{ marginTop: 0 }}>{ta("Edit")} {f.number}</h3>
          <div className="btn-row">{field("number", "Number")}{field("name", "Name")}{field("name_te", "Local name")}</div>
          <div className="btn-row">{field("origin", "From")}{field("destination", "To")}{field("arrives", "Arrives", "05:10")}{field("departs", "Leaves", "05:15")}</div>
          <div className="btn-row">{field("days", "Days", "Mon-Sat")}{field("platform", "Platform")}{field("calls", "Later stops", "Hyderabad 23:55")}{field("station", "Station code")}{field("note", "Note")}{field("source", "Source")}</div>
          <div className="btn-row" style={{ marginTop: 8 }}><button className="btn btn-small">{ta("Save")}</button><button type="button" className="btn btn-quiet btn-small" onClick={() => setEditId(null)}>{ta("Cancel")}</button></div>
        </form>
      )}

      <div className="btn-row" style={{ margin: "16px 0" }}>
        <strong>{q.data?.length ?? 0} {ta("trains")}</strong>
        {drafts > 0 && <button type="button" className="btn btn-small" onClick={() => confirm(ta("Checked every draft against the timetable? Publish them all?")) && act.mutate(() => request("/admin/trains/publish-drafts", { ...auth, method: "POST" }))}>{ta("Publish all drafts")} ({drafts})</button>}
      </div>
      <div className="table-scroll"><table className="admin-table">
        <thead><tr><th>{ta("Train")}</th><th>{ta("Arrives")}</th><th>{ta("Leaves")}</th><th>{ta("Days")}</th><th>{ta("Checked")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((r) => (
          <tr key={r.id}>
            <td><strong>{r.number}</strong> {r.name}<div className="small muted">{r.origin} → {r.destination}{r.platform ? ` · PF ${r.platform}` : ""}{r.station ? ` · ${r.station}` : ""}{r.calls && <><br />{r.calls}</>}</div></td>
            <td>{r.arrives ?? "–"}</td><td>{r.departs ?? "–"}</td><td className="small">{daysText(r.days)}</td>
            <td className="small" title={r.source}>{r.verified_at ?? ta("never")}</td><td>{ta(r.status)}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => { setEditId(r.id); setF({ number: r.number, name: r.name, name_te: r.name_te ?? "", origin: r.origin, destination: r.destination, arrives: r.arrives ?? "", departs: r.departs ?? "", days: daysText(r.days), platform: r.platform ?? "", calls: r.calls, station: r.station ?? "", note: r.note ?? "", source: r.source }); window.scrollTo({ top: 0 }); }}>{ta("Edit")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/trains/${r.id}/checked`, { ...auth, method: "POST" }))}>{ta("Checked today")}</button>
              {r.status === "published"
                ? <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/trains/${r.id}/status/draft`, { ...auth, method: "POST" }))}>{ta("Unpublish")}</button>
                : <button className="btn btn-small" onClick={() => act.mutate(() => request(`/admin/trains/${r.id}/status/published`, { ...auth, method: "POST" }))}>{ta("Publish")}</button>}
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this train?")) && act.mutate(() => request(`/admin/trains/${r.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>))}</tbody>
      </table></div>
    </>
  );
}
