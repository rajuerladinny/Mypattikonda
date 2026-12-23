/* Last dates (editors): add a last date from the official page (government, university or exam-body site),
   then publish it after checking the date there. Publishing records today as the day it was checked;
   changing the link puts it back to draft. Phones that chose "Last dates" are reminded 3 days and 1 day before. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { KINDS } from "../../components/Deadline";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Row {
  id: number; kind: string; title_en: string; title_te: string | null; body_en: string | null; body_te: string | null; title_kn: string | null; body_kn: string | null; opens_on: string | null;
  last_day: string; days_left: number; source_url: string; checked_on: string | null; everywhere: boolean; status: string; official: boolean;
}
const blank = { kind: "exam", title_en: "", title_te: "", body_en: "", body_te: "", title_kn: "", body_kn: "", opens_on: "", last_day: "", source_url: "", everywhere: false };

export function DeadlinesAdmin() {
  const [past, setPast] = useState(false);
  const q = useQuery({ queryKey: ["admin-deadlines", past], queryFn: () => request<Row[]>("/admin/deadlines", { ...auth, params: { past: past ? 1 : 0 } }) });
  const act = useAct([["admin-deadlines"], ["deadlines"]]);
  const [f, setF] = useState(blank);
  const [editId, setEditId] = useState<number | null>(null);
  const nul = (v: string) => (v.trim() === "" ? null : v.trim());
  const save = () => {
    const body = { ...f, title_te: nul(f.title_te), body_en: nul(f.body_en), body_te: nul(f.body_te), title_kn: nul(f.title_kn), body_kn: nul(f.body_kn), opens_on: nul(f.opens_on) };
    act.mutate(() => request(editId ? `/admin/deadlines/${editId}` : "/admin/deadlines", { ...auth, method: editId ? "PUT" : "POST", body })
      .then(() => { setF(blank); setEditId(null); }));
  };
  const edit = (r: Row) => {
    setEditId(r.id);
    setF({ kind: r.kind, title_en: r.title_en, title_te: r.title_te ?? "", body_en: r.body_en ?? "", body_te: r.body_te ?? "", title_kn: r.title_kn ?? "", body_kn: r.body_kn ?? "", opens_on: r.opens_on ?? "",
      last_day: r.last_day, source_url: r.source_url, everywhere: r.everywhere });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const status = (id: number, v: string) => act.mutate(() => request(`/admin/deadlines/${id}/status/${v}`, { ...auth, method: "POST" }));
  const text = (k: "title_en" | "title_te" | "title_kn", label: string, req = false) => (
    <div className="field" style={{ flex: 1, minWidth: 220, margin: 0 }}><label htmlFor={`dl-${k}`}>{ta(label)}</label>
      <input id={`dl-${k}`} className="input" required={req} minLength={req ? 4 : undefined} maxLength={240} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>);
  const area = (k: "body_en" | "body_te" | "body_kn", label: string) => (
    <div className="field" style={{ flex: 1, minWidth: 220, margin: 0 }}><label htmlFor={`dl-${k}`}>{ta(label)}</label>
      <textarea id={`dl-${k}`} className="input" rows={3} maxLength={2000} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>);

  return (
    <>
      <p className="muted">{ta("Add last dates for exam applications, admissions, scheme applications and card updates. Copy the date from the official page (a government, university or exam-body website), never from a forwarded message. Publish only after opening that page and checking the date. Phones that chose Last dates are reminded 3 days and 1 day before.")}</p>
      <form className="panel" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <h3 style={{ marginTop: 0 }}>{editId ? ta("Edit") : `⏳ ${ta("Add a last date")}`}</h3>
        <div className="btn-row">
          <div className="field" style={{ minWidth: 180, margin: 0 }}><label htmlFor="dl-kind">{ta("Kind")}</label>
            <select id="dl-kind" className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              {KINDS.map((k) => <option key={k.k} value={k.k}>{k.icon} {ta(k.name[0])}</option>)}</select></div>
          {text("title_en", "Title (English)", true)}{text("title_te", f.everywhere ? "Title (Telugu)" : "Title (local language)")}
          {f.everywhere && text("title_kn", "Title (Kannada)")}
        </div>
        <div className="btn-row">{area("body_en", "Who it is for, fee, what to keep ready (English)")}{area("body_te", "Who it is for, fee, what to keep ready (local language)")}{f.everywhere && area("body_kn", "Who it is for, fee, what to keep ready (Kannada)")}</div>
        <div className="btn-row">
          <div className="field" style={{ margin: 0 }}><label htmlFor="dl-open">{ta("Opens on (optional)")}</label>
            <input id="dl-open" className="input" type="date" value={f.opens_on} onChange={(e) => setF({ ...f, opens_on: e.target.value })} /></div>
          <div className="field" style={{ margin: 0 }}><label htmlFor="dl-last">{ta("Last date")}</label>
            <input id="dl-last" className="input" type="date" required value={f.last_day} onChange={(e) => setF({ ...f, last_day: e.target.value })} /></div>
          <div className="field" style={{ flex: 1, minWidth: 260, margin: 0 }}><label htmlFor="dl-url">{ta("Official page (https)")}</label>
            <input id="dl-url" className="input" type="url" required pattern="https://.*" value={f.source_url} onChange={(e) => setF({ ...f, source_url: e.target.value })} placeholder="https://bse.ap.gov.in/…" /></div>
        </div>
        <label className="small" style={{ display: "flex", gap: 8, alignItems: "center", margin: "8px 0" }}>
          <input type="checkbox" checked={f.everywhere} onChange={(e) => setF({ ...f, everywhere: e.target.checked })} />
          {ta("For all of India (NEET, income tax): show in every state")}</label>
        <div className="btn-row"><button className="btn btn-small" disabled={act.isPending}>{editId ? ta("Save") : ta("Add as draft")}</button>
          {editId && <button type="button" className="btn btn-quiet btn-small" onClick={() => { setEditId(null); setF(blank); }}>{ta("Cancel")}</button>}</div>
      </form>
      <ErrorLine error={act.error} />

      <div className="seg" role="group" style={{ margin: "16px 0" }}>
        <button type="button" aria-pressed={!past} onClick={() => setPast(false)}>{ta("Open")}</button>
        <button type="button" aria-pressed={past} onClick={() => setPast(true)}>{ta("Closed")}</button>
      </div>
      {q.data?.length === 0 && <p className="muted">{ta("None yet.")}</p>}
      <ul className="job-list">
        {q.data?.map((r) => (
          <li key={r.id} className="panel" style={{ display: "grid", gap: 6 }}>
            <div className="btn-row" style={{ alignItems: "center" }}>
              <strong className={r.status === "published" ? "text-leaf-700" : "text-tomato-700"}>{r.status === "published" ? "✅" : "📝"} {ta(r.status === "published" ? "Published" : r.status === "draft" ? "Draft" : "Archived")}</strong>
              <strong>{r.last_day}</strong><span className="small muted">({r.days_left >= 0 ? `${r.days_left} ${ta(r.days_left === 1 ? "day left" : "days left")}` : ta("Closed")})</span>
              {r.everywhere && <span className="small muted">🇮🇳 {ta("All India")}</span>}
            </div>
            <div><strong>{r.title_en}</strong>{r.title_te && <div className="small">{r.title_te}</div>}{r.everywhere && r.title_kn && <div className="small">{r.title_kn}</div>}
              {r.body_en && <div className="small muted">{r.body_en}</div>}</div>
            <div className="small" style={{ wordBreak: "break-all" }}>
              {r.official ? "✅" : "⚠️"} <a href={r.source_url} target="_blank" rel="noopener noreferrer">{r.source_url}</a>
              {!r.official && <span className="muted"> · {ta("Not an official site: link the government or exam-body page to publish.")}</span>}
              {r.checked_on && <span className="muted"> · {ta("Checked")} {r.checked_on}</span>}</div>
            <div className="btn-row">
              {r.status !== "published" && <button type="button" className="btn btn-small" disabled={!r.official || act.isPending}
                onClick={() => confirm(ta("Did you open the official page today and see this same last date?")) && status(r.id, "published")}>{ta("Checked: publish")}</button>}
              {r.status === "published" && <button type="button" className="btn btn-quiet btn-small" onClick={() => status(r.id, "published")}>{ta("Checked again today")}</button>}
              {r.status === "published" && <button type="button" className="btn btn-quiet btn-small" onClick={() => status(r.id, "draft")}>{ta("Unpublish")}</button>}
              <button type="button" className="btn btn-quiet btn-small" onClick={() => edit(r)}>{ta("Edit")}</button>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this?")) && act.mutate(() => request(`/admin/deadlines/${r.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div>
          </li>))}
      </ul>
    </>
  );
}
