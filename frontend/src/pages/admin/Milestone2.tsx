/* Editor tabs for Milestone 2: local news from residents, tournaments with an organiser link, and the
   7 am morning alert. */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../../api";
import type { Story } from "../LocalNews";
import type { Match, Tournament } from "../Sports";
import { MatchRow } from "../Sports";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";
import { useOoru } from "../../ooru";
import { ReportsAdmin } from "./Round8";

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

/* ---------- local news ---------- */

interface AdminStory extends Story { status: string; reference: string; contact_phone: string; created_at: string }

export function LocalNewsAdmin() {
  const [filter, setFilter] = useState("draft");
  const [editing, setEditing] = useState<AdminStory | null>(null);
  const q = useQuery({ queryKey: ["admin-local-news", filter], queryFn: () => request<AdminStory[]>("/admin/local-news", { ...auth, params: { status_filter: filter || undefined } }) });
  const act = useAct([["admin-local-news"], ["local-news"], ["admin-today"], ["live"], ["sections"]]);
  return (
    <>
      <ReportsAdmin />
      <p className="muted">{ta("Before publishing, call the sender if anything is unclear. Fix spelling and the headline if needed. Don't publish rumours, politics, accusations against named people, or photos of children without the parents' permission.")}</p>
      <div className="seg" style={{ marginBottom: 12 }}>
        {[["draft", "Waiting"], ["published", "Published"], ["archived", "Removed"], ["", "All"]].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{ta(l)}</button>))}
      </div>
      <ErrorLine error={act.error} />
      {editing && <StoryEdit s={editing} onDone={() => setEditing(null)} />}
      {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Photo")}</th><th>{ta("Story")}</th><th>{ta("Contact")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((s) => (
          <tr key={s.id}>
            <td>{s.photo ? <img src={(s.photo.variants[0] ?? { url: s.photo.src }).url} alt="" width={72} height={72} style={{ objectFit: "cover", borderRadius: 8 }} /> : "—"}</td>
            <td><span className="tag">{s.category}</span> <strong>{s.title}</strong>
              <div className="small" style={{ maxWidth: 480, whiteSpace: "pre-wrap" }}>{s.body}</div>
              <div className="small muted">{s.place && `${s.place} · `}{s.reporter_name ?? ta("No name")} · {s.reference} · {fmt(s.created_at)}</div></td>
            <td><a href={`tel:${s.contact_phone}`}>{s.contact_phone}</a></td>
            <td>{s.status}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/local-news/${s.id}/status/${s.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>{s.status === "published" ? ta("Unpublish") : ta("Publish")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => setEditing(s)}>{ta("Edit")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this post for good?")) && act.mutate(() => request(`/admin/local-news/${s.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>))}</tbody></table></div>
    </>
  );
}

function StoryEdit({ s, onDone }: { s: AdminStory; onDone: () => void }) {
  const act = useAct([["admin-local-news"], ["local-news"], ["local-news-item"]]);
  const [f, setF] = useState({ title: s.title, body: s.body, category: s.category });
  return (
    <form className="form panel" style={{ maxWidth: 720, marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); act.mutate(async () => { await request(`/admin/local-news/${s.id}`, { ...auth, method: "PATCH", body: f }); onDone(); }); }}>
      <div className="field"><label htmlFor="se-t">{ta("Headline")}</label><input id="se-t" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} minLength={8} maxLength={160} /></div>
      <div className="field"><label htmlFor="se-c">{ta("Topic")}</label>
        <select id="se-c" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Story["category"] })}>
          {["town", "school", "sports", "health", "farming", "other"].map((c) => <option key={c} value={c}>{c}</option>)}
        </select></div>
      <div className="field"><label htmlFor="se-b">{ta("Story")}</label><textarea id="se-b" rows={8} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} minLength={30} maxLength={2500} /></div>
      <ErrorLine error={act.error} />
      <div className="btn-row"><button className="btn">{ta("Save")}</button><button type="button" className="btn btn-quiet" onClick={onDone}>{ta("Cancel")}</button></div>
    </form>
  );
}

/* ---------- tournaments ---------- */

interface AdminTournament extends Tournament { status: string; has_organiser_link: boolean }
const BLANK = { slug: "", name: "", name_te: "", sport: "cricket", place: "", organiser: "", starts_on: "", ends_on: "", notes: "" };

export function TournamentsAdmin() {
  const q = useQuery({ queryKey: ["admin-tournaments"], queryFn: () => request<AdminTournament[]>("/admin/tournaments", auth) });
  const act = useAct([["admin-tournaments"], ["sports"], ["live"], ["sections"]]);
  const [form, setForm] = useState<AdminTournament | "new" | null>(null);
  const [link, setLink] = useState<{ slug: string; url: string } | null>(null);
  const [matchFor, setMatchFor] = useState<string | null>(null);
  return (
    <>
      <p className="muted">{ta("Add a tournament, publish it, then send the organiser their private scores link on WhatsApp. They can add matches and update scores from the ground. Making a new link stops the old one.")}</p>
      {form ? <TournamentForm t={form === "new" ? undefined : form} onDone={() => setForm(null)} />
        : <button type="button" className="btn" onClick={() => setForm("new")}>＋ {ta("Add tournament")}</button>}
      <ErrorLine error={act.error} />
      {link && (
        <div className="panel panel-mist" style={{ marginTop: 16 }}>
          <p style={{ marginTop: 0 }}><strong>{ta("Private scores link")}</strong> — {ta("send it only to the organiser.")}</p>
          <p style={{ wordBreak: "break-all" }}><code>{link.url}</code></p>
          <div className="btn-row">
            <a className="btn btn-small btn-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(`Update your tournament scores on the Pattikonda website (keep this link private):\n${link.url}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <button type="button" className="btn btn-small btn-quiet" onClick={() => navigator.clipboard?.writeText(link.url)}>{ta("Copy")}</button>
          </div>
        </div>
      )}
      {q.data?.map((t) => (
        <section key={t.slug} className="panel" style={{ marginTop: 16 }}>
          <div className="live-head">
            <h3 style={{ margin: 0 }}>{t.name} <span className="small muted">{t.sport} · {t.status}</span></h3>
            <div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/tournaments/${t.slug}/status/${t.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>{t.status === "published" ? ta("Unpublish") : ta("Publish")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => setForm(t)}>{ta("Edit")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(async () => setLink({ slug: t.slug, url: (await request<{ url: string }>(`/admin/tournaments/${t.slug}/organiser-link`, { ...auth, method: "POST" })).url }))}>
                🔗 {t.has_organiser_link ? ta("New organiser link") : ta("Organiser link")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => setMatchFor(matchFor === t.slug ? null : t.slug)}>＋ {ta("Add match")}</button>
            </div>
          </div>
          {matchFor === t.slug && <QuickMatch slug={t.slug} onDone={() => setMatchFor(null)} />}
          <ul className="matches">
            {t.matches.map((m) => (
              <li key={m.id} className="organiser-match">
                <ul className="matches" style={{ margin: 0 }}><MatchRow m={m} /></ul>
                <button type="button" className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this match?")) && act.mutate(() => request(`/admin/tournaments/${t.slug}/matches/${m.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
              </li>))}
          </ul>
        </section>
      ))}
    </>
  );
}

function TournamentForm({ t, onDone }: { t?: AdminTournament; onDone: () => void }) {
  const act = useAct([["admin-tournaments"], ["sports"]]);
  const [f, setF] = useState(t ? { slug: t.slug, name: t.name, name_te: t.name_te ?? "", sport: t.sport, place: t.place ?? "", organiser: t.organiser ?? "",
    starts_on: t.starts_on ?? "", ends_on: t.ends_on ?? "", notes: t.notes ?? "" } : BLANK);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const inp = (k: keyof typeof f, label: string, type = "text") => (
    <div className="field"><label htmlFor={`tf-${k}`}>{ta(label)}</label><input id={`tf-${k}`} className="input" type={type} value={f[k]} onChange={set(k)} disabled={k === "slug" && !!t} /></div>);
  const save = () => act.mutate(async () => {
    const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === "" && k !== "slug" && k !== "name" ? null : v]));
    await request(t ? `/admin/tournaments/${t.slug}` : "/admin/tournaments", { ...auth, method: t ? "PUT" : "POST", body });
    onDone();
  });
  return (
    <form className="form panel" style={{ maxWidth: 720 }} onSubmit={(e) => { e.preventDefault(); save(); }}>
      {inp("name", "Name (English)")}{inp("name_te", "Name (Telugu)")}
      {inp("slug", "Address (slug), e.g. pattikonda-premier-league-2026")}
      <div className="field"><label htmlFor="tf-sport">{ta("Sport")}</label>
        <select id="tf-sport" value={f.sport} onChange={set("sport")}>{["cricket", "kabaddi", "volleyball", "kho-kho", "other"].map((s) => <option key={s}>{s}</option>)}</select></div>
      {inp("place", "Ground / place")}{inp("organiser", "Organiser")}
      <div className="cards-grid grid-2">{inp("starts_on", "Starts", "date")}{inp("ends_on", "Ends", "date")}</div>
      <div className="field"><label htmlFor="tf-notes">{ta("Notes (entry fee, prizes, contact)")}</label><textarea id="tf-notes" rows={3} value={f.notes} onChange={set("notes")} maxLength={1000} /></div>
      <ErrorLine error={act.error} />
      <div className="btn-row"><button className="btn">{ta("Save")}</button><button type="button" className="btn btn-quiet" onClick={onDone}>{ta("Cancel")}</button></div>
    </form>
  );
}

function QuickMatch({ slug, onDone }: { slug: string; onDone: () => void }) {
  const act = useAct([["admin-tournaments"], ["sports"]]);
  const [f, setF] = useState({ team_a: "", team_b: "", stage: "", starts_at: "" });
  return (
    <form className="form" style={{ margin: "12px 0" }} onSubmit={(e) => {
      e.preventDefault();
      act.mutate(async () => {
        const body: Partial<Match> = { team_a: f.team_a, team_b: f.team_b, stage: f.stage || null, starts_at: f.starts_at ? `${f.starts_at}:00+05:30` : null, status: "upcoming" };
        await request(`/admin/tournaments/${slug}/matches`, { ...auth, body });
        onDone();
      });
    }}>
      <div className="cards-grid grid-2">
        <div className="field"><label htmlFor="qm-a">{ta("Team 1")}</label><input id="qm-a" className="input" required value={f.team_a} onChange={(e) => setF({ ...f, team_a: e.target.value })} /></div>
        <div className="field"><label htmlFor="qm-b">{ta("Team 2")}</label><input id="qm-b" className="input" required value={f.team_b} onChange={(e) => setF({ ...f, team_b: e.target.value })} /></div>
        <div className="field"><label htmlFor="qm-s">{ta("Stage")}</label><input id="qm-s" className="input" value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })} /></div>
        <div className="field"><label htmlFor="qm-t">{ta("Start time")}</label><input id="qm-t" className="input" type="datetime-local" value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></div>
      </div>
      <ErrorLine error={act.error} />
      <div className="btn-row"><button className="btn btn-small">{ta("Add match")}</button></div>
    </form>
  );
}

/* ---------- today's WhatsApp channel post ---------- */

/** Written by the site every morning from today's facts; the editor shares it to the channel (WhatsApp has
 *  no way for a site to post to a channel by itself) and marks it posted for the Today list. */
export function ChannelPostAdmin() {
  const local = useOoru().town.second_lang ?? "te";
  const q = useQuery({ queryKey: ["channel-post"], queryFn: () => request<{ text: Record<string, string>; posted_today: boolean; posted_on: string | null }>("/admin/channel-post", auth) });
  const act = useAct([["channel-post"], ["admin-today"]]);
  const [copied, setCopied] = useState(false);
  const d = q.data;
  const post = d ? `${d.text[local] ?? d.text.te}\n\n${d.text.en}` : "";
  return (
    <section className="panel" style={{ maxWidth: 720, marginBottom: 24 }}>
      <h2 style={{ marginTop: 0 }}>📢 {ta("Today's WhatsApp channel post")}</h2>
      <p className="muted">{ta("Written by the site every morning from today's price, weather, Rahu kalam and notices. Tap Share, choose your town's channel, and send. Then tap \"Posted\".")}</p>
      {d && <>
        <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", background: "var(--mist)", padding: 12, borderRadius: 12, margin: "0 0 12px" }}>{post}</pre>
        <div className="btn-row">
          <a className="btn btn-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(post)}`} target="_blank" rel="noopener noreferrer">{ta("Share on WhatsApp")}</a>
          <button type="button" className="btn btn-secondary" onClick={() => navigator.clipboard?.writeText(post).then(() => setCopied(true)).catch(() => {})}>{copied ? `✓ ${ta("Copied")}` : ta("Copy")}</button>
          <button type="button" className="btn btn-quiet" disabled={d.posted_today} onClick={() => act.mutate(() => request("/admin/channel-post/posted", { ...auth, method: "POST" }))}>
            {d.posted_today ? `✅ ${ta("Posted today")}` : ta("Posted")}</button>
        </div>
        <ErrorLine error={act.error} />
      </>}
    </section>
  );
}

/* ---------- 7 am alert ---------- */

export function MorningPushAdmin() {
  const local = useOoru().town.second_lang ?? "te";
  const q = useQuery({ queryKey: ["morning-preview"], queryFn: () => request<{ title: Record<string, string>; body: Record<string, string>; subscribers: number }>("/admin/morning-push/preview", auth) });
  const act = useAct([["morning-preview"]]);
  const [result, setResult] = useState<{ sent: number } | null>(null);
  return (
    <section className="panel" style={{ maxWidth: 720, marginBottom: 24 }}>
      <h2 style={{ marginTop: 0 }}>☀️ {ta("7 am morning alert")}</h2>
      <p className="muted">{ta("Every day at 7 am the site sends this to phones that chose the morning alert (when MORNING_PUSH is on in the server settings). It opens the morning card.")}</p>
      {q.data && <>
        {/* The town's own language: Kannada in Bengaluru, Telugu elsewhere. */}
        <p><strong>{q.data.title[local] ?? q.data.title.te}</strong><br />{q.data.body[local] ?? q.data.body.te}</p>
        <p><strong>{q.data.title.en}</strong><br />{q.data.body.en}</p>
        <p className="small muted">{ta("Phones that chose it")}: <strong>{q.data.subscribers}</strong></p>
      </>}
      <ErrorLine error={act.error} />
      {result && <p className="success">{ta("Sent to")} {result.sent}</p>}
      <button type="button" className="btn btn-secondary" disabled={!q.data?.subscribers}
        onClick={() => confirm(ta("Send today's morning alert now? It won't be sent again at 7 am today.")) && act.mutate(async () => setResult(await request<{ sent: number }>("/admin/morning-push/send", { ...auth, method: "POST" })))}>
        {ta("Send now")}</button>
    </section>
  );
}
