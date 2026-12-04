/* Tirumala (editors): copy each booking opening from TTD's own announcement (news.tirumala.org), naming it
   as the source; publish after checking. People who chose the Tirumala alert get a message the evening
   before. "Guide checked today" records that the how-to text on /tirumala was read against TTD's site. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { formatDate, formatShow } from "../../util";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";
import { TtdFeesAdmin } from "./TtdFeesAdmin";

interface Row { id: number; kind: string; title_en: string; title_te: string | null; for_month: string | null; opens_at: string; note: string | null; source: string; status: string }
const KINDS: [string, string][] = [["special_entry", "₹300 Special Entry Darshan"], ["seniors", "Seniors and differently-abled"], ["srivani", "SRIVANI Trust"],
  ["seva_dip", "Seva lucky dip"], ["seva", "Sevas"], ["angapradakshinam", "Angapradakshinam"], ["rooms", "Rooms"], ["other", "Other"]];
const blank = { kind: "special_entry", title_en: "", title_te: "", for_month: "", opens_at: "", note: "", source: "" };
const toLocal = (iso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(" ", "T");

export function TirumalaAdmin() {
  const q = useQuery({ queryKey: ["admin-ttd"], queryFn: () => request<{ releases: Row[]; guide_checked: string | null }>("/admin/ttd-releases", auth) });
  const act = useAct([["admin-ttd"], ["tirumala"]]);
  const [f, setF] = useState(blank);
  const [editId, setEditId] = useState<number | null>(null);
  const nul = (v: string) => (v.trim() === "" ? null : v.trim());
  const body = () => ({ ...f, title_te: nul(f.title_te), note: nul(f.note), for_month: f.for_month ? `${f.for_month}-01` : null });
  const save = () => act.mutate(() => (editId === null
    ? request("/admin/ttd-releases", { ...auth, body: body() })
    : request(`/admin/ttd-releases/${editId}`, { ...auth, method: "PUT", body: body() })), { onSuccess: () => { setF(blank); setEditId(null); } });
  return (
    <>
      <p className="muted">{ta("When TTD announces a booking date (₹300 darshan for a month, sevas, rooms), copy it from TTD's own press note on news.tirumala.org and name it as the source. It is added as a draft: check the date and time, then publish. People who chose the Tirumala alert get a message the evening before.")}</p>
      <div className="panel btn-row" style={{ marginBottom: 16 }}>
        <span>{ta("How-to guide on /tirumala last checked")}: <strong>{q.data?.guide_checked ? formatDate(q.data.guide_checked) : ta("never")}</strong></span>
        <button type="button" className="btn btn-small" onClick={() => confirm(ta("Read the whole guide against TTD's site and it is still right?")) && act.mutate(() => request("/admin/tirumala/checked", { ...auth, method: "POST" }))}>{ta("Guide checked today")}</button>
      </div>
      <form className="panel" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <h3 style={{ marginTop: 0 }}>{editId === null ? ta("Add a booking date") : ta("Edit")}</h3>
        <div className="btn-row">
          <div className="field" style={{ minWidth: 200, margin: 0 }}><label htmlFor="tt-kind">{ta("Kind")}</label>
            <select id="tt-kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{KINDS.map(([k, l]) => <option key={k} value={k}>{ta(l)}</option>)}</select></div>
          <div className="field" style={{ margin: 0 }}><label htmlFor="tt-month">{ta("For the month of")}</label>
            <input id="tt-month" className="input" type="month" value={f.for_month} onChange={(e) => setF({ ...f, for_month: e.target.value })} /></div>
          <div className="field" style={{ margin: 0 }}><label htmlFor="tt-at">{ta("Booking opens (India time)")}</label>
            <input id="tt-at" className="input" type="datetime-local" required value={f.opens_at} onChange={(e) => setF({ ...f, opens_at: e.target.value })} /></div>
        </div>
        <div className="field"><label htmlFor="tt-en">{ta("Title in English")}</label>
          <input id="tt-en" className="input" required minLength={5} maxLength={160} value={f.title_en} onChange={(e) => setF({ ...f, title_en: e.target.value })} placeholder="₹300 Special Entry Darshan tickets for March 2027" /></div>
        <div className="field"><label htmlFor="tt-te">{ta("Title in Telugu")}</label>
          <input id="tt-te" className="input" maxLength={200} value={f.title_te} onChange={(e) => setF({ ...f, title_te: e.target.value })} /></div>
        <div className="field"><label htmlFor="tt-note">{ta("Note (optional)")}</label>
          <input id="tt-note" className="input" maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        <div className="field"><label htmlFor="tt-src">{ta("Source (TTD press note title or link)")}</label>
          <input id="tt-src" className="input" required minLength={5} maxLength={300} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="news.tirumala.org, 'March month online quota details'" /></div>
        <div className="btn-row"><button className="btn btn-small" disabled={act.isPending}>{ta("Save")}</button>
          {editId !== null && <button type="button" className="btn btn-quiet btn-small" onClick={() => { setEditId(null); setF(blank); }}>{ta("Cancel")}</button>}</div>
      </form>
      <ErrorLine error={act.error} />
      <div className="table-scroll" style={{ marginTop: 16 }}><table className="admin-table">
        <thead><tr><th>{ta("Booking")}</th><th>{ta("Opens")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.releases.map((r) => (
          <tr key={r.id}>
            <td><strong>{r.title_en}</strong>{r.title_te && <div className="small">{r.title_te}</div>}<div className="small muted">{r.source}</div></td>
            <td className="small">{formatShow(r.opens_at)}</td>
            <td>{ta(r.status)}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => { setEditId(r.id); setF({ kind: r.kind, title_en: r.title_en, title_te: r.title_te ?? "", for_month: r.for_month?.slice(0, 7) ?? "", opens_at: toLocal(r.opens_at), note: r.note ?? "", source: r.source }); window.scrollTo({ top: 0 }); }}>{ta("Edit")}</button>
              {r.status === "published"
                ? <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/ttd-releases/${r.id}/status/draft`, { ...auth, method: "POST" }))}>{ta("Unpublish")}</button>
                : <button className="btn btn-small" onClick={() => confirm(ta("Checked the date and time against TTD's announcement?")) && act.mutate(() => request(`/admin/ttd-releases/${r.id}/status/published`, { ...auth, method: "POST" }))}>{ta("Publish")}</button>}
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this?")) && act.mutate(() => request(`/admin/ttd-releases/${r.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>))}</tbody>
      </table></div>
      <p className="small muted" style={{ marginTop: 12 }}>{ta("TTD news headlines come from the news feeds (section Tirumala) in the News tab, where you can hide any headline.")}</p>
      <TtdFeesAdmin />
    </>
  );
}
