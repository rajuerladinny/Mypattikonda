/* Weekly digest (editors): the site writes /this-week every Monday (app/week_page.py). Here an editor reads it,
   hides it, or saves their own text instead, and sends it to WhatsApp groups. */

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { request } from "../../api";
import { DigestText, waLink } from "../../components/DigestText";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";

interface Saved { week_start: string; text_en: string; text_te: string | null; status: string; published_at: string | null; by_site: boolean }
interface Data { week_start: string; saved: Saved | null; draft: { text_en: string; text_te: string }; recent: { week_start: string; status: string }[] }

const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

export function DigestAdmin() {
  const [week, setWeek] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["admin-digest", week], staleTime: 0,
    queryFn: () => request<Data>("/admin/digest", { ...auth, params: week ? { week } : undefined }) });
  const act = useAct([["admin-digest"], ["this-week"]]);
  const [en, setEn] = useState("");
  const [te, setTe] = useState("");
  const [preview, setPreview] = useState<"en" | "te">("en");
  const d = q.data;
  useEffect(() => {
    if (!d) return;
    setEn(d.saved?.text_en ?? d.draft.text_en);
    setTe(d.saved?.text_te ?? d.draft.text_te);
  }, [d]);
  if (!d) return <ErrorLine error={q.error} />;
  const wk = d.week_start;
  const changed = !d.saved || d.saved.text_en !== en || (d.saved.text_te ?? "") !== te;
  const save = () => request(`/admin/digest/${wk}`, { ...auth, method: "PUT", body: { text_en: en, text_te: te || null } });
  const status = d.saved?.status ?? "not saved";
  return (
    <>
      <p className="muted">{ta("The site writes this page itself every Monday, from last dates, weather, holidays, events, notices, prices and jobs, and keeps it fresh all week. Unpublish hides the week. If you save your own text, the site leaves that week to you, so publish it too. It appears at /this-week, ready to forward on WhatsApp.")}</p>
      <div className="btn-row" style={{ marginBottom: 12 }}>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setWeek(addDays(wk, -7))}>← {ta("Week before")}</button>
        <strong>{ta("Week of")} {wk}</strong> <span className="tag">{ta(status)}</span>{d.saved?.by_site && <> <span className="tag">{ta("written by the site")}</span></>}
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setWeek(addDays(wk, 7))}>{ta("Next week")} →</button>
      </div>
      <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <div className="field"><label htmlFor="dg-en">{ta("English")}</label>
          <textarea id="dg-en" className="input" rows={18} value={en} onChange={(e) => setEn(e.target.value)} maxLength={4000} /></div>
        <div className="field"><label htmlFor="dg-te">{ta("Telugu")}</label>
          <textarea id="dg-te" className="input" rows={18} value={te} onChange={(e) => setTe(e.target.value)} maxLength={4000} /></div>
      </div>
      <div className="btn-row" style={{ marginTop: 8 }}>
        <button type="button" className="btn" disabled={act.isPending || !changed || en.trim().length < 10} onClick={() => act.mutate(save)}>{ta("Save")}</button>
        {d.saved?.status !== "published"
          ? <button type="button" className="btn" disabled={act.isPending || en.trim().length < 10} onClick={() => confirm(ta("Checked every line? Publish it on the site?")) && act.mutate(() => (changed ? save() : Promise.resolve()).then(() => request(`/admin/digest/${wk}/status/published`, { ...auth, method: "POST" })))}>{ta("Publish")}</button>
          : <button type="button" className="btn btn-quiet" disabled={act.isPending} onClick={() => act.mutate(() => request(`/admin/digest/${wk}/status/draft`, { ...auth, method: "POST" }))}>{ta("Unpublish")}</button>}
        <button type="button" className="btn btn-quiet" onClick={() => { if (!changed || confirm(ta("Replace your text with a fresh draft from the site?"))) { setEn(d.draft.text_en); setTe(d.draft.text_te); } }}>{ta("Fresh draft from the site")}</button>
        <a className="btn btn-whatsapp" href={waLink(preview === "en" ? en : te)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      </div>
      <ErrorLine error={act.error} />
      <h3 style={{ marginTop: 24 }}>{ta("Preview")}{" "}
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setPreview(preview === "en" ? "te" : "en")}>{preview === "en" ? ta("Telugu") : ta("English")}</button></h3>
      <div className="panel"><DigestText text={preview === "en" ? en : te} /></div>
      {d.recent.length > 0 && (
        <>
          <h3 style={{ marginTop: 24 }}>{ta("Recent weeks")}</h3>
          <ul className="chips">{d.recent.map((r) => (
            <li key={r.week_start}><button type="button" className={`chip${r.week_start === wk ? " chip-on" : ""}`} onClick={() => setWeek(r.week_start)}>{r.week_start} · {ta(r.status)}</button></li>))}</ul>
        </>
      )}
    </>
  );
}
