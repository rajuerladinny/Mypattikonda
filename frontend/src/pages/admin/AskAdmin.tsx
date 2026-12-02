/* Editor tabs for Milestone 8: questions and answers, missing alerts, polls. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";
import { ReportsAdmin } from "./Round8";

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

interface AQ { id: number; topic: string; title: string; details: string | null; asker_name: string | null; status: string; reference: string; created_at: string;
  answers: { id: number; body: string; name: string | null; by_editor: boolean; status: string }[] }
interface AA { id: number; body: string; name: string | null; status: string; created_at: string; question: { id: number; title: string } }

export function AskAdmin() {
  const [filter, setFilter] = useState("draft");
  const q = useQuery({ queryKey: ["admin-questions", filter], queryFn: () => request<AQ[]>("/admin/questions", { ...auth, params: { status_filter: filter || undefined } }) });
  const ans = useQuery({ queryKey: ["admin-answers"], queryFn: () => request<AA[]>("/admin/answers", auth) });
  const act = useAct([["admin-questions"], ["admin-answers"], ["questions"], ["admin-today"], ["live"]]);
  const [reply, setReply] = useState<Record<number, string>>({});
  return (
    <>
      <ReportsAdmin />
      <p className="muted">{ta("Publish questions that are useful to others. Don't publish personal details, accusations against named people or politics. Your own answer is published straight away and marked Editor; only answer what you have checked.")}</p>
      {ans.data && ans.data.length > 0 && (
        <section className="panel" style={{ marginBottom: 16 }}>
          <h2 style={{ marginTop: 0 }}>{ta("Answers waiting")} ({ans.data.length})</h2>
          <ul className="m-0 grid list-none gap-3 p-0">{ans.data.map((a) => (
            <li key={a.id} className="rounded-2xl border border-clay bg-cream p-3">
              <div className="small muted">{ta("On")}: {a.question.title}</div>
              <p style={{ margin: "4px 0", whiteSpace: "pre-wrap" }}>{a.body}</p>
              <div className="small muted">{a.name ?? "—"} · {fmt(a.created_at)}</div>
              <div className="btn-row" style={{ marginTop: 8 }}>
                <button className="btn btn-small" onClick={() => act.mutate(() => request(`/admin/answers/${a.id}/status/published`, { ...auth, method: "POST" }))}>{ta("Publish")}</button>
                <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/answers/${a.id}/status/archived`, { ...auth, method: "POST" }))}>{ta("Don't publish")}</button>
              </div>
            </li>))}</ul>
        </section>
      )}
      <div className="seg" style={{ marginBottom: 12 }}>
        {[["draft", "Waiting"], ["published", "Published"], ["archived", "Removed"], ["", "All"]].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{ta(l)}</button>))}
      </div>
      <ErrorLine error={act.error} />
      {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      <ul className="m-0 grid list-none gap-3 p-0">{q.data?.map((x) => (
        <li key={x.id} className="panel">
          <div className="small muted">{x.topic} · {x.reference} · {fmt(x.created_at)} · {x.status}</div>
          <strong>{x.title}</strong>{x.details && <p style={{ margin: "4px 0", whiteSpace: "pre-wrap" }}>{x.details}</p>}
          {x.answers.filter((a) => a.status === "published").map((a) => <p key={a.id} className="small" style={{ margin: "6px 0 0" }}>{a.by_editor ? "✔ " : "• "}{a.body}</p>)}
          <div className="field" style={{ marginTop: 8 }}><label htmlFor={`rp${x.id}`}>{ta("Your answer as editor (optional)")}</label>
            <textarea id={`rp${x.id}`} rows={2} value={reply[x.id] ?? ""} onChange={(e) => setReply({ ...reply, [x.id]: e.target.value })} /></div>
          <div className="btn-row" style={{ marginTop: 8 }}>
            {reply[x.id]?.trim() && <button className="btn btn-small" onClick={() => act.mutate(async () => { await request(`/admin/questions/${x.id}/answer`, { ...auth, body: { body: reply[x.id] } }); setReply({ ...reply, [x.id]: "" }); })}>{ta("Publish with my answer")}</button>}
            {x.status !== "published" && <button className="btn btn-secondary btn-small" onClick={() => act.mutate(() => request(`/admin/questions/${x.id}/status/published`, { ...auth, method: "POST" }))}>{ta("Publish")}</button>}
            {x.status !== "archived" && <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/questions/${x.id}/status/archived`, { ...auth, method: "POST" }))}>{ta("Remove")}</button>}
          </div>
        </li>))}</ul>
    </>
  );
}

interface AM { id: number; kind: string; name: string; age: number | null; description: string; last_seen_place: string; contact_name: string; contact_phone: string;
  police_station: string | null; status: string; reference: string; created_at: string; found_at: string | null; expires_on: string; photo: { variants: { url: string }[]; src: string } | null }

export function MissingAdmin() {
  const q = useQuery({ queryKey: ["admin-missing"], queryFn: () => request<AM[]>("/admin/missing", auth) });
  const act = useAct([["admin-missing"], ["missing"], ["live"], ["admin-today"]]);
  return (
    <>
      <p className="muted">{ta("Before publishing: call the number and speak to the family. For a missing person, ask whether they have told the police, and if not, ask them to go now. Publishing sends a phone alert to everyone who chose missing alerts, once. Alerts disappear after 30 days, or 2 days after being marked found.")}</p>
      <ErrorLine error={act.error} />
      {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      <ul className="m-0 grid list-none gap-3 p-0">{q.data?.map((m) => (
        <li key={m.id} className={`panel ${m.status === "draft" ? "!border-tomato-600" : ""}`}>
          <div className="flex gap-3">
            {m.photo && <img src={(m.photo.variants[0] ?? { url: m.photo.src }).url} alt="" width={84} height={84} style={{ objectFit: "cover", borderRadius: 12 }} />}
            <div>
              <div className="small muted">{m.kind} · {m.reference} · {fmt(m.created_at)} · {m.status}{m.found_at && ` · ${ta("found")}`}</div>
              <strong>{m.name}{m.age != null && `, ${m.age}`}</strong>
              <p style={{ margin: "4px 0" }}>{m.description}</p>
              <div className="small">{ta("Last seen")}: {m.last_seen_place}{m.police_station && ` · 👮 ${m.police_station}`}</div>
              <div className="small"><a href={`tel:${m.contact_phone}`}>{m.contact_name}: {m.contact_phone}</a></div>
            </div>
          </div>
          <div className="btn-row" style={{ marginTop: 10 }}>
            {m.status !== "published" && <button className="btn btn-small" onClick={() => confirm(ta("Have you spoken to the family? Publishing sends phone alerts now.")) && act.mutate(() => request(`/admin/missing/${m.id}/status/published`, { ...auth, method: "POST" }))}>{ta("Checked: publish and alert")}</button>}
            {m.status === "published" && !m.found_at && <button className="btn btn-secondary btn-small" onClick={() => act.mutate(() => request(`/admin/missing/${m.id}/found`, { ...auth, method: "POST" }))}>✅ {ta("Mark found")}</button>}
            {m.status !== "archived" && <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/missing/${m.id}/status/archived`, { ...auth, method: "POST" }))}>{ta("Remove")}</button>}
            <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this alert and its photo for good?")) && act.mutate(() => request(`/admin/missing/${m.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
          </div>
        </li>))}</ul>
    </>
  );
}

interface AP { id: number; question_en: string; question_te: string | null; options: { en: string; te?: string | null }[]; closes_on: string; status: string; counts: number[] | null; total: number | null }

export function PollsAdmin() {
  const q = useQuery({ queryKey: ["admin-polls"], queryFn: () => request<AP[]>("/admin/polls", auth) });
  const act = useAct([["admin-polls"], ["polls"], ["live"]]);
  const week = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  const [f, setF] = useState({ question_en: "", question_te: "", options: "", closes_on: week });
  return (
    <>
      <p className="muted">{ta("Ask the town a simple question with 2 to 6 choices. Keep it neutral and about the town (no parties or candidates). One vote per person.")}</p>
      <form className="form panel" style={{ maxWidth: 720 }} onSubmit={(e) => { e.preventDefault(); act.mutate(async () => {
        const options = f.options.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [en, te] = l.split("|").map((x) => x.trim()); return { en, te: te || null }; });
        await request("/admin/polls", { ...auth, body: { question_en: f.question_en, question_te: f.question_te || null, options, closes_on: f.closes_on } });
        setF({ question_en: "", question_te: "", options: "", closes_on: week }); }); }}>
        <div className="field"><label htmlFor="pl-q">{ta("Question (English)")}</label><input id="pl-q" className="input" required minLength={5} value={f.question_en} onChange={(e) => setF({ ...f, question_en: e.target.value })} /></div>
        <div className="field"><label htmlFor="pl-qt">{ta("Question (Telugu)")}</label><input id="pl-qt" className="input" value={f.question_te} onChange={(e) => setF({ ...f, question_te: e.target.value })} /></div>
        <div className="field"><label htmlFor="pl-o">{ta("Choices: one per line, English | Telugu")}</label><textarea id="pl-o" rows={4} required value={f.options} onChange={(e) => setF({ ...f, options: e.target.value })} placeholder={"Gooty road | గుత్తి రోడ్డు\nMarket road | మార్కెట్ రోడ్డు"} /></div>
        <div className="field"><label htmlFor="pl-c">{ta("Closes on")}</label><input id="pl-c" className="input" type="date" value={f.closes_on} onChange={(e) => setF({ ...f, closes_on: e.target.value })} style={{ maxWidth: 220 }} /></div>
        <ErrorLine error={act.error} />
        <div><button className="btn">{ta("Add poll (draft)")}</button></div>
      </form>
      <ul className="m-0 mt-4 grid list-none gap-3 p-0">{q.data?.map((p) => (
        <li key={p.id} className="panel">
          <strong>{p.question_en}</strong> <span className="small muted">· {ta("closes")} {p.closes_on} · {p.status}</span>
          <ul className="small">{p.options.map((o, i) => <li key={i}>{o.en}{p.counts && `: ${p.counts[i]}`}</li>)}</ul>
          <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/polls/${p.id}/status/${p.status === "published" ? "archived" : "published"}`, { ...auth, method: "POST" }))}>
            {p.status === "published" ? ta("Close and hide") : ta("Publish")}</button>
        </li>))}</ul>
    </>
  );
}
