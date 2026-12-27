/** Admin tabs for Phase 1 (statistics, activity log, users) and Phase 2 (numbers, notices, events, jobs). */
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent, type JSX } from "react";
import { editorToken, request, type TravelInfo } from "../../api";
import guideEn from "../../content/editor-guide.en.md?raw";
import guideTe from "../../content/editor-guide.te.md?raw";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";
import { ComeBack } from "./ComeBack";
import { Taps } from "./Taps";
import { Demand } from "./Demand";
import { useOoru } from "../../ooru";
import { TownSelect } from "../../components/TownSelect";
import { CopyToTowns, ReportLink } from "./Campaigns";
import { useAreas } from "../../components/AreaBar";

const IST = "+05:30";
const toLocalInput = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(" ", "T") : "";
const fromLocalInput = (v: string) => (v ? `${v}:00${IST}` : null);
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

function StatusButton({ path, status, onAct }: { path: string; status: string; onAct: (fn: () => Promise<unknown>) => void }) {
  return (
    <button className="btn btn-quiet" onClick={() => onAct(() => request(`${path}/status/${status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>
      {status === "published" ? ta("Unpublish") : ta("Publish")}
    </button>
  );
}

/* ---------------- essential numbers ---------------- */

interface Num { id: number; label_en: string; label_te: string | null; number: string; note_en: string | null; note_te: string | null; scope: string; is_emergency: boolean; status: string; sort_order: number; checked_on: string | null }

export function NumbersAdmin() {
  const q = useQuery({ queryKey: ["admin-numbers"], queryFn: () => request<Num[]>("/admin/essential-numbers", auth) });
  const act = useAct([["admin-numbers"], ["numbers"]]);
  const blank = { label_en: "", label_te: "", number: "", note_en: "", note_te: "", scope: "local", is_emergency: false, sort_order: "100" };
  const [f, setF] = useState(blank);
  const [editId, setEditId] = useState<number | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = { ...f, label_te: f.label_te || null, note_en: f.note_en || null, note_te: f.note_te || null, sort_order: Number(f.sort_order) || 0 };
    act.mutate(() => request(editId ? `/admin/essential-numbers/${editId}` : "/admin/essential-numbers", { ...auth, method: editId ? "PUT" : "POST", body }),
      { onSuccess: () => { setF(blank); setEditId(null); } });
  };
  return (
    <>
      <p className="muted">{ta("Numbers marked as emergency appear as large buttons at the top of the Emergency page. Add local hospital and police station numbers here, and confirm each one by calling it.")}</p>
      <form className="panel btn-row" style={{ alignItems: "end", marginBottom: 16 }} onSubmit={submit}>
        <div className="field"><label htmlFor="n-en">{ta("Label (English)")}</label><input id="n-en" className="input" value={f.label_en} onChange={(e) => setF({ ...f, label_en: e.target.value })} required /></div>
        <div className="field"><label htmlFor="n-te">{ta("Label (Telugu)")}</label><input id="n-te" className="input" lang="te" value={f.label_te} onChange={(e) => setF({ ...f, label_te: e.target.value })} /></div>
        <div className="field"><label htmlFor="n-num">{ta("Number")}</label><input id="n-num" className="input" inputMode="tel" value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} required /></div>
        <div className="field"><label htmlFor="n-note">{ta("Note")}</label><input id="n-note" className="input" value={f.note_en} onChange={(e) => setF({ ...f, note_en: e.target.value })} /></div>
        <div className="field"><label htmlFor="n-scope">{ta("Scope")}</label><select id="n-scope" value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })}><option value="local">{ta("Local")}</option><option value="state">{ta("State")}</option><option value="national">{ta("National")}</option></select></div>
        <label className="check"><input type="checkbox" checked={f.is_emergency} onChange={(e) => setF({ ...f, is_emergency: e.target.checked })} /> Emergency</label>
        <div className="field"><label htmlFor="n-ord">{ta("Order")}</label><input id="n-ord" className="input" type="number" value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: e.target.value })} style={{ width: 90 }} /></div>
        <button className="btn">{editId ? "Save" : "Add (draft)"}</button>
        {editId && <button type="button" className="btn btn-quiet" onClick={() => { setF(blank); setEditId(null); }}>{ta("Cancel")}</button>}
      </form>
      <ErrorLine error={act.error} />
      <table className="admin-table"><thead><tr><th>{ta("Label")}</th><th>{ta("Number")}</th><th>{ta("Scope")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((n) => (
          <tr key={n.id}><td>{n.is_emergency && "🆘 "}{n.label_en}{n.label_te && <div className="te small" lang="te">{n.label_te}</div>}</td><td><strong>{n.number}</strong><div className="small muted">{ta("Last checked")}: {n.checked_on ?? ta("never")}</div></td><td>{n.scope}</td><td>{n.status}</td>
            <td><div className="btn-row">
              {!n.is_emergency && n.scope !== "national" && <button className="btn btn-quiet" title={ta("You called it today and it answered")} onClick={() => act.mutate(() => request(`/admin/essential-numbers/${n.id}/checked`, { ...auth, method: "POST" }))}>📞 {ta("Called, it works")}</button>}
              <button className="btn btn-quiet" onClick={() => { setEditId(n.id); setF({ label_en: n.label_en, label_te: n.label_te ?? "", number: n.number, note_en: n.note_en ?? "", note_te: n.note_te ?? "", scope: n.scope, is_emergency: n.is_emergency, sort_order: String(n.sort_order) }); }}>{ta("Edit")}</button>
              <StatusButton path={`/admin/essential-numbers/${n.id}`} status={n.status} onAct={(fn) => act.mutate(fn)} />
            </div></td></tr>
        ))}</tbody></table>
    </>
  );
}

/* ---------------- notices ---------------- */

interface AdminNotice { town_slug?: string | null; id: number; kind: string; title_en: string; title_te: string | null; body_en: string | null; body_te: string | null; area: string | null; starts_at: string; ends_at: string | null; source: string | null; status: string; reporter_contact?: string | null; alerted_at?: string | null; outage?: { out: number; back: number; back_at: string | null } | null }

export function NoticesAdmin({ townEditor = false }: { townEditor?: boolean }) {
  const q = useQuery({ queryKey: ["admin-notices"], queryFn: () => request<AdminNotice[]>("/admin/notices", auth) });
  const act = useAct([["admin-notices"], ["notices"]]);
  const blank = { kind: "power", title_en: "", title_te: "", body_en: "", body_te: "", area: "", starts_at: "", ends_at: "", source: "", town_slug: "" };
  const [f, setF] = useState(blank);
  const [editId, setEditId] = useState<number | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = { ...f, title_te: f.title_te || null, body_en: f.body_en || null, body_te: f.body_te || null, area: f.area || null,
      source: f.source || null, starts_at: fromLocalInput(f.starts_at), ends_at: fromLocalInput(f.ends_at), town_slug: f.town_slug || null };
    act.mutate(() => request(editId ? `/admin/notices/${editId}` : "/admin/notices", { ...auth, method: editId ? "PUT" : "POST", body }),
      { onSuccess: () => { setF(blank); setEditId(null); } });
  };
  return (
    <>
      <p className="muted">{ta("Power cuts, water timings, road closures. A notice disappears automatically after its end time. Times are India time (IST).")}</p>
      {(() => {
        const waiting = (q.data ?? []).filter((n) => n.source === "Resident report" && n.status === "draft").length;
        return waiting > 0 && <p className="panel" role="status" style={{ background: "var(--turmeric-50, #fff8e6)" }}>📣 <strong>{waiting}</strong> {ta("problem reports from residents are waiting. Call the person or check with the office, edit the wording if needed, then publish.")}</p>;
      })()}
      <form className="panel form" style={{ maxWidth: "none", marginBottom: 16 }} onSubmit={submit}>
        <div className="btn-row">
          <div className="field"><label htmlFor="nt-kind">{ta("Type")}</label><select id="nt-kind" value={f.kind} onChange={set("kind")}>{["power", "water", "road", "health", "general", "exam"].map((k) => <option key={k}>{k}</option>)}</select></div>
          <div className="field"><label htmlFor="nt-start">{ta("Starts")}</label><input id="nt-start" className="input" type="datetime-local" value={f.starts_at} onChange={set("starts_at")} required /></div>
          <div className="field"><label htmlFor="nt-end">{ta("Ends")}</label><input id="nt-end" className="input" type="datetime-local" value={f.ends_at} onChange={set("ends_at")} /></div>
          {!townEditor && <TownSelect id="nt-town" value={f.town_slug} onChange={(v) => setF({ ...f, town_slug: v })} label={ta("Town")} />}
          <div className="field" style={{ flex: 1 }}><label htmlFor="nt-area">{ta("Area")}</label><input id="nt-area" className="input" value={f.area} onChange={set("area")} placeholder="e.g. Ward 3, market area" /></div>
        </div>
        <div className="field"><label htmlFor="nt-ten">{ta("Title (English)")}</label><input id="nt-ten" className="input" value={f.title_en} onChange={set("title_en")} required /></div>
        <div className="field"><label htmlFor="nt-tte">{ta("Title (Telugu)")}</label><input id="nt-tte" className="input" lang="te" value={f.title_te} onChange={set("title_te")} /></div>
        <div className="field"><label htmlFor="nt-ben">{ta("Details (English)")}</label><textarea id="nt-ben" value={f.body_en} onChange={set("body_en")} style={{ minHeight: 72 }} /></div>
        <div className="field"><label htmlFor="nt-bte">{ta("Details (Telugu)")}</label><textarea id="nt-bte" lang="te" value={f.body_te} onChange={set("body_te")} style={{ minHeight: 72 }} /></div>
        <div className="field"><label htmlFor="nt-src">{ta("Source")}</label><input id="nt-src" className="input" value={f.source} onChange={set("source")} placeholder="e.g. APSPDCL SMS, municipal announcement" /></div>
        <div className="btn-row"><button className="btn">{editId ? "Save" : "Add notice (draft)"}</button>{editId && <button type="button" className="btn btn-quiet" onClick={() => { setF(blank); setEditId(null); }}>{ta("Cancel")}</button>}</div>
      </form>
      <ErrorLine error={act.error} />
      <table className="admin-table"><thead><tr><th>{ta("Notice")}</th><th>{ta("When")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((n) => (
          <tr key={n.id}><td>{n.kind}: <strong>{n.title_en}</strong>{n.town_slug && <span className="tag" style={{ marginLeft: 6 }}>📍 {n.town_slug}</span>}{n.area && <div className="small muted">{n.area}</div>}
            {n.source === "Resident report" && <div className="small" style={{ marginTop: 4 }}><span className="tag">📣 {ta("From a resident")}</span>{n.body_en && <div className="muted">{n.body_en}</div>}
              {n.reporter_contact ? <div>{ta("Contact (private)")}: <strong>{n.reporter_contact}</strong></div> : <div className="muted">{ta("No contact left")}</div>}</div>}</td>
            <td className="small">{fmt(n.starts_at)}{n.ends_at && <> → {fmt(n.ends_at)}</>}</td><td>{n.status}{n.alerted_at && <div className="small muted">🔔 {ta("Phone alert")}: {fmt(n.alerted_at)}</div>}
              {n.outage && <div className="small muted">🙋 {ta("Neighbours")}: {n.outage.out} {ta("still out")}, {n.outage.back} {ta("back")}{n.outage.back_at && <> · ✅ {fmt(n.outage.back_at)}</>}</div>}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet" onClick={() => { setEditId(n.id); setF({ kind: n.kind, title_en: n.title_en, title_te: n.title_te ?? "", body_en: n.body_en ?? "", body_te: n.body_te ?? "", area: n.area ?? "", starts_at: toLocalInput(n.starts_at), ends_at: toLocalInput(n.ends_at), source: n.source ?? "", town_slug: n.town_slug ?? "" }); }}>{ta("Edit")}</button>
              <StatusButton path={`/admin/notices/${n.id}`} status={n.status} onAct={(fn) => act.mutate(fn)} />
            </div></td></tr>
        ))}</tbody></table>
    </>
  );
}

/* ---------------- events ---------------- */

interface AdminEvent { town_slug?: string | null; id: number; kind: string; title_en: string; title_te: string | null; venue: string | null; starts_at: string; ends_at: string | null; weekly_weekday: number | null; description_en: string | null; description_te: string | null; source: string | null; status: string }
/* Where festival and event dates are announced, for editors to look in. */
const LOOK: [string, string][] = [["Mantralayam", "https://srsmatha.org/latestnews.php"], ["Srisailam", "https://www.srisailadevasthanam.org/"],
  ["Ministry of Tourism", "https://utsav.gov.in/event-calenders"], ["Kurnool", "https://kurnool.ap.gov.in/"], ["Nandyal", "https://nandyal.ap.gov.in/events/"],
  ["Anantapur", "https://ananthapuramu.ap.gov.in/"], ["BLR Hubba", "https://blrhubba.in/"]];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function EventsAdmin({ townEditor = false }: { townEditor?: boolean }) {
  const q = useQuery({ queryKey: ["admin-events"], queryFn: () => request<AdminEvent[]>("/admin/events", auth) });
  const act = useAct([["admin-events"], ["events"]]);
  const blank = { kind: "festival", title_en: "", title_te: "", description_en: "", description_te: "", venue: "", place_slug: "", starts_at: "", ends_at: "", all_day: false, weekly: "", town_slug: "", source: "" };
  const [f, setF] = useState(blank);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = { source: f.source || null, kind: f.kind, title_en: f.title_en, title_te: f.title_te || null, description_en: f.description_en || null,
      description_te: f.description_te || null, venue: f.venue || null, place_slug: f.place_slug || null, all_day: f.all_day,
      starts_at: fromLocalInput(f.starts_at), ends_at: fromLocalInput(f.ends_at), weekly_weekday: f.weekly === "" ? null : Number(f.weekly), town_slug: f.town_slug || null };
    act.mutate(() => request("/admin/events", { ...auth, body }), { onSuccess: () => setF(blank) });
  };
  return (
    <>
      <p className="muted">For a weekly event such as the market day, choose the weekday; "Starts" sets the first date and time, and "Ends" (optional) stops the series.</p>
      <p className="small muted">{ta("Where to look for real dates")}: {LOOK.map(([n, u], i) => <span key={u}>{i > 0 && " · "}<a href={u} target="_blank" rel="noopener noreferrer">{n} ↗</a></span>)}. {ta("Add only dates the organiser has announced.")}</p>
      <form className="panel form" style={{ maxWidth: "none", marginBottom: 16 }} onSubmit={submit}>
        <div className="btn-row">
          <div className="field"><label htmlFor="ev-kind">{ta("Type")}</label><select id="ev-kind" value={f.kind} onChange={set("kind")}>{["festival", "school", "market", "sports", "community", "other"].map((k) => <option key={k}>{k}</option>)}</select></div>
          <div className="field"><label htmlFor="ev-start">{ta("Starts")}</label><input id="ev-start" className="input" type="datetime-local" value={f.starts_at} onChange={set("starts_at")} required /></div>
          <div className="field"><label htmlFor="ev-end">{ta("Ends")}</label><input id="ev-end" className="input" type="datetime-local" value={f.ends_at} onChange={set("ends_at")} /></div>
          <div className="field"><label htmlFor="ev-week">{ta("Repeats weekly on")}</label><select id="ev-week" value={f.weekly} onChange={set("weekly")}><option value="">{ta("Doesn't repeat")}</option>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></div>
          <label className="check"><input type="checkbox" checked={f.all_day} onChange={(e) => setF({ ...f, all_day: e.target.checked })} /> All day</label>
        </div>
        <div className="field"><label htmlFor="ev-ten">{ta("Title (English)")}</label><input id="ev-ten" className="input" value={f.title_en} onChange={set("title_en")} required /></div>
        <div className="field"><label htmlFor="ev-tte">{ta("Title (Telugu)")}</label><input id="ev-tte" className="input" lang="te" value={f.title_te} onChange={set("title_te")} /></div>
        <div className="btn-row">
          {!townEditor && <TownSelect id="ev-town" value={f.town_slug} onChange={(v) => setF({ ...f, town_slug: v })} label={ta("Town")} />}
          <div className="field" style={{ flex: 1 }}><label htmlFor="ev-venue">{ta("Venue")}</label><input id="ev-venue" className="input" value={f.venue} onChange={set("venue")} /></div>
          <div className="field"><label htmlFor="ev-place">{ta("Listing slug (optional)")}</label><input id="ev-place" className="input" value={f.place_slug} onChange={set("place_slug")} /></div>
        </div>
        <div className="field"><label htmlFor="ev-den">{ta("Description (English)")}</label><textarea id="ev-den" value={f.description_en} onChange={set("description_en")} style={{ minHeight: 72 }} /></div>
        <div className="field"><label htmlFor="ev-dte">{ta("Description (Telugu)")}</label><textarea id="ev-dte" lang="te" value={f.description_te} onChange={set("description_te")} style={{ minHeight: 72 }} /></div>
        <div className="field"><label htmlFor="ev-src">{ta("Organiser's page (link, optional)")}</label><input id="ev-src" className="input" type="url" value={f.source} onChange={set("source")} placeholder="https://" /></div>
        <div><button className="btn">{ta("Add event (draft)")}</button></div>
      </form>
      <ErrorLine error={act.error} />
      <table className="admin-table"><thead><tr><th>{ta("Event")}</th><th>{ta("When")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((e) => (
          <tr key={e.id}><td>{e.kind}: <strong>{e.title_en}</strong>{e.town_slug && <span className="tag" style={{ marginLeft: 6 }}>📍 {e.town_slug}</span>}{e.title_te && <div>{e.title_te}</div>}{e.venue && <div className="small muted">{e.venue}</div>}
            {e.status === "draft" && e.description_en && <div className="small muted">{e.description_en}</div>}{e.status === "draft" && e.description_te && <div className="small muted">{e.description_te}</div>}
            {e.source?.startsWith("https://") && <div className="small"><a href={e.source} target="_blank" rel="noopener noreferrer">{ta("Organiser's page")} ↗</a>{e.status === "draft" && <> · {ta("Same dates there? Then publish.")}</>}</div>}</td>
            <td className="small">{e.weekly_weekday != null ? `Every ${DAYS[e.weekly_weekday]} from ` : ""}{fmt(e.starts_at)}{e.ends_at && <> → {fmt(e.ends_at)}</>}</td>
            <td>{e.status}</td><td><StatusButton path={`/admin/events/${e.id}`} status={e.status} onAct={(fn) => act.mutate(fn)} /></td></tr>
        ))}</tbody></table>
    </>
  );
}

/* ---------------- jobs ---------------- */

interface AdminJob { id: number; reference: string; title: string; employer: string; description: string; location: string | null; pay: string | null; contact_phone: string; expires_on: string; status: string; created_at: string }

export function JobsAdmin() {
  const q = useQuery({ queryKey: ["admin-jobs"], queryFn: () => request<AdminJob[]>("/admin/jobs", auth) });
  const act = useAct([["admin-jobs"], ["jobs"]]);
  return (
    <>
      <p className="muted">{ta("Anyone can submit a job; it appears only after you publish it. Before approving, call the number to confirm the employer is real, and reject any post that asks applicants for money.")}</p>
      <ErrorLine error={act.error} />
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Job")}</th><th>{ta("Contact")}</th><th>{ta("Shown until")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((j) => (
          <tr key={j.id}><td><strong>{j.title}</strong> · {j.employer}<div className="small muted">{j.reference} · {j.location ?? ""} {j.pay && `· ${j.pay}`}</div><div className="small" style={{ maxWidth: 420, whiteSpace: "pre-wrap" }}>{j.description}</div></td>
            <td>{j.contact_phone}</td><td>{j.expires_on}</td><td>{j.status}</td>
            <td><div className="btn-row">
              <StatusButton path={`/admin/jobs/${j.id}`} status={j.status} onAct={(fn) => act.mutate(fn)} />
              <button className="btn btn-quiet" onClick={() => confirm("Delete this job post?") && act.mutate(() => request(`/admin/jobs/${j.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td></tr>
        ))}</tbody></table></div>
    </>
  );
}

/* ---------------- statistics ---------------- */

interface Stats { recent?: { day: string; visitors: number; views: number; shares: number }[]; days: number; total_views: number; daily: { day: string; views: number }[]; top_pages: { key: string; count: number }[]; top_searches: { query: string; searches: number; results: number }[]; no_result_searches: { query: string; searches: number; results: number }[] }

type LaunchCounts = Record<"visits" | "returning" | "searches" | "misses" | "guide_gaps" | "corrections" | "suggestions" | "shares", number>;

function LaunchStats({ days }: { days: number }) {
  const report = useQuery({
    queryKey: ["launch-stats", "bengaluru", days],
    queryFn: () => request<LaunchCounts>("/admin/launch-stats", { ...auth, params: { days } }),
  });
  const metrics: [keyof LaunchCounts, string][] = [
    ["visits", "Daily visitors summed"], ["returning", "Returning visits"],
    ["searches", "Directory searches"], ["misses", "Searches with no match"],
    ["guide_gaps", "Unanswered guide requests"], ["corrections", "Correction messages"],
    ["suggestions", "New listing messages"], ["shares", "WhatsApp taps"],
  ];
  return <section className="mb-6 rounded-2xl border border-clay bg-white p-4" aria-labelledby="launch-title">
    <h3 id="launch-title" className="mt-0">Bengaluru launch · {days} days</h3>
    {report.isError ? <button className="btn btn-small" onClick={() => report.refetch()}>Retry launch report</button> :
      !report.data ? <p role="status">Loading launch figures…</p> : <>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {metrics.map(([key, label]) => <div key={key} className="rounded-xl bg-leaf-50 p-3">
            <dt className="text-sm">{label}</dt>
            <dd className="m-0 text-2xl font-bold text-leaf-900">{report.data[key].toLocaleString("en-IN")}</dd>
          </div>)}
        </dl>
        <p className="small muted">Visitors count once per browser per day in Bengaluru. Messages come from Contact Us.
          Directory searches and WhatsApp taps cover the Kodigehalli pilot. Taps do not confirm delivery.
          See searches below for missing categories and distances.</p>
      </>}
  </section>;
}

export function StatsAdmin() {
  const { town } = useOoru();
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ["admin-stats", days], queryFn: () => request<Stats>("/admin/stats", { ...auth, params: { days } }) });
  const d = q.data;
  const max = Math.max(1, ...(d?.daily.map((x) => x.views) ?? [1]));
  return (
    <>
      <p className="muted">{ta("Counts only: no cookies, IP addresses or visitor identifiers are stored. Searches that found nothing tell you which places to add next.")}</p>
      <Demand />
      <ComeBack />
      <div className="seg" role="group" aria-label="Period" style={{ marginBottom: 16 }}>
        {[7, 30, 90].map((n) => <a key={n} href="#" aria-current={days === n} onClick={(e) => { e.preventDefault(); setDays(n); }}>Last {n} days</a>)}
      </div>
      <Taps days={days} />
      {town.slug === "bengaluru" && <LaunchStats days={days} />}
      {d?.recent && d.recent.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, marginBottom: 16 }}>
          {d.recent.map((r, n) => (
            <div key={r.day} className="stat">
              <p className="muted small" style={{ margin: 0 }}>{n === 0 ? ta("Today") : ta("Yesterday")} · {r.day}</p>
              <p style={{ margin: "4px 0 0", fontSize: "1.05rem" }}>
                👥 <strong style={{ fontSize: "1.8rem" }}>{r.visitors.toLocaleString("en-IN")}</strong> {ta("visitors")} · 📄 <strong>{r.views.toLocaleString("en-IN")}</strong> {ta("page views")} · 📤 <strong>{r.shares.toLocaleString("en-IN")}</strong> {ta("shares")}</p>
            </div>))}
        </div>)}
      <UsagePanel />
      {d && (
        <>
          <div className="stat" style={{ maxWidth: 320 }}><p className="muted small" style={{ margin: 0 }}>{ta("Page views")}</p><p className="big" style={{ margin: 0, fontSize: "2.5rem" }}>{d.total_views.toLocaleString("en-IN")}</p></div>
          {d.daily.length > 1 && (
            <div className="panel" style={{ marginTop: 16 }} aria-label="Views per day">
              <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 80 }}>
                {d.daily.map((x) => <div key={x.day} title={`${x.day}: ${x.views}`} style={{ flex: 1, height: `${(x.views / max) * 100}%`, minHeight: 2, background: "var(--cobalt)", borderRadius: "3px 3px 0 0" }} />)}
              </div>
              <p className="small muted" style={{ margin: "6px 0 0" }}>{d.daily[0].day} → {d.daily[d.daily.length - 1].day}</p>
            </div>
          )}
          <div className="split" style={{ marginTop: 16 }}>
            <div><h3>{ta("Top pages")}</h3><table className="admin-table"><tbody>{d.top_pages.map((p) => <tr key={p.key}><td>{p.key}</td><td style={{ textAlign: "right" }}>{p.count}</td></tr>)}</tbody></table></div>
            <div>
              <h3>{ta("Searches with no results")}</h3>
              {d.no_result_searches.length === 0 ? <p className="muted">None. 🎉</p> :
                <table className="admin-table"><tbody>{d.no_result_searches.map((s) => <tr key={s.query}><td>{s.query}</td><td style={{ textAlign: "right" }}>{s.searches}×</td></tr>)}</tbody></table>}
              <h3 style={{ marginTop: 24 }}>{ta("Top searches")}</h3>
              <table className="admin-table"><tbody>{d.top_searches.map((s) => <tr key={s.query}><td>{s.query}</td><td style={{ textAlign: "right" }}>{s.searches}× · {s.results} results</td></tr>)}</tbody></table>
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** "What's used": the sections that carry this town's visits, and the quiet ones the home page moves
 *  behind "All sections" (worked out from the visit counts; see app/usage.py). */
interface Usage { days: number; total: number; enough: boolean; core: number; pages: { path: string; views: number; share: number }[]; quiet: string[] }

function UsagePanel() {
  const q = useQuery({ queryKey: ["admin-usage"], queryFn: () => request<Usage>("/admin/usage", { ...auth, params: { days: 60 } }) });
  const d = q.data;
  if (!d) return null;
  const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
  return (
    <section className="panel" style={{ marginBottom: 16 }} aria-labelledby="usage-h">
      <h3 id="usage-h" style={{ marginTop: 0 }}>📊 {ta("What's used (last 60 days)")}</h3>
      {!d.enough ? (
        <p className="muted" style={{ margin: 0 }}>{ta("Not enough visits yet to tell")} ({d.total.toLocaleString("en-IN")} / 500). {ta("The home page keeps its usual order until then.")}</p>
      ) : (
        <>
          <p style={{ marginTop: 0 }}><strong>{d.core}</strong> {ta("sections carry 80% of visits")} ({d.total.toLocaleString("en-IN")} {ta("views")}).</p>
          <div className="split">
            <div>
              <h4>{ta("Most used")}</h4>
              <table className="admin-table"><tbody>{d.pages.slice(0, 10).map((p) => (
                <tr key={p.path}><td>{p.path}</td><td style={{ textAlign: "right" }}>{p.views.toLocaleString("en-IN")}</td><td style={{ textAlign: "right" }} className="muted">{pct(p.share)}</td></tr>))}</tbody></table>
            </div>
            <div>
              <h4>{ta("Quiet")} ({d.quiet.length})</h4>
              <p className="small muted">{ta("Under 0.5% of visits. The home page shows these after the others, behind \"All sections\". Nothing is removed. Worth checking: is the section empty, out of date, or not needed in this town?")}</p>
              {d.quiet.length === 0 ? <p className="muted">None. 🎉</p> : <p>{d.quiet.join(" · ")}</p>}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/* ---------------- activity log ---------------- */

interface Activity { id: number; at: string; user_name: string | null; action: string; entity: string; entity_id: number | null; label: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null; undone_at: string | null }

export function ActivityAdmin({ isAdmin }: { isAdmin: boolean }) {
  const [who, setWho] = useState("");
  const users = useQuery({ queryKey: ["admin-users"], queryFn: () => request<User[]>("/admin/users", auth), enabled: isAdmin });
  const q = useQuery({ queryKey: ["admin-activity", who], queryFn: () => request<Activity[]>("/admin/activity", { ...auth, params: who ? { limit: 500, user_id: Number(who) } : { limit: 200 } }), staleTime: 0 });
  const act = useAct([["admin-activity"]]);
  const short = (v: unknown) => { const s = typeof v === "string" ? v : JSON.stringify(v); return s && s.length > 60 ? s.slice(0, 57) + "…" : s; };
  return (
    <>
      <p className="muted">Every change made by editors, newest first. {isAdmin ? "Admins can undo a change; undo is refused if the item was edited again afterwards." : "Ask an admin to undo a change."}</p>
      {isAdmin && <div className="field" style={{ maxWidth: 320, marginBottom: 16 }}><label htmlFor="act-who">{ta("Changes made by")}</label>
        <select id="act-who" className="input" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">{ta("Everyone")}</option>
          {users.data?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>}
      <ErrorLine error={act.error} />
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("When")}</th><th>{ta("Who")}</th><th>{ta("Change")}</th><th>{ta("Details")}</th><th /></tr></thead>
        <tbody>{q.data?.map((a) => (
          <tr key={a.id} style={a.undone_at ? { opacity: 0.55 } : undefined}>
            <td className="small">{fmt(a.at)}</td><td>{a.user_name ?? "—"}</td>
            <td><strong>{a.action}</strong> {a.entity.replace(/_/g, " ")}{a.label && <div className="small">{a.label}</div>}</td>
            <td className="small" style={{ maxWidth: 420 }}>
              {a.action === "update" && a.after && Object.keys(a.after).map((k) => <div key={k}><code>{k}</code>: {short(a.before?.[k])} → {short(a.after?.[k])}</div>)}
              {a.undone_at && <div><em>Undone {fmt(a.undone_at)}</em></div>}
            </td>
            <td>{isAdmin && !a.undone_at && (a.before || a.after) && <button className="btn btn-quiet" onClick={() => confirm("Undo this change?") && act.mutate(() => request(`/admin/activity/${a.id}/undo`, { ...auth, method: "POST" }))}>{ta("Undo")}</button>}</td>
          </tr>
        ))}</tbody></table></div>
    </>
  );
}

/* ---------------- users ---------------- */

interface User { id: number; email: string; name: string; role: string; is_active: boolean; two_step?: boolean; town?: { slug: string; name_en: string } | null }

export function UsersAdmin() {
  const q = useQuery({ queryKey: ["admin-users"], queryFn: () => request<User[]>("/admin/users", auth) });
  const act = useAct([["admin-users"]]);
  const [f, setF] = useState({ email: "", name: "", password: "", role: "editor", town_slug: "" });
  const patch = (id: number, body: unknown) => act.mutate(() => request(`/admin/users/${id}`, { ...auth, method: "PATCH", body }));
  return (
    <>
      <p className="muted"><strong>{ta("Editors")}</strong> manage content. <strong>{ta("Admins")}</strong> can also add people, change roles and undo changes. Passwords must be at least 10 characters.</p>
      <p className="small muted">{ta("Deactivate stops someone signing in for now. Close account is for good, when they leave: their name and email are deleted.")}</p>
      <form className="panel btn-row" style={{ alignItems: "end", marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/users", { ...auth, body: { ...f, town_slug: f.role === "town" ? f.town_slug : null } }), { onSuccess: () => setF({ email: "", name: "", password: "", role: "editor", town_slug: "" }) }); }}>
        <div className="field"><label htmlFor="u-name">{ta("Name")}</label><input id="u-name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
        <div className="field"><label htmlFor="u-email">{ta("Email")}</label><input id="u-email" className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
        <div className="field"><label htmlFor="u-pw">{ta("Temporary password")}</label><input id="u-pw" className="input" type="text" minLength={10} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required autoComplete="new-password" /></div>
        <div className="field"><label htmlFor="u-role">{ta("Role")}</label><select id="u-role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="editor">{ta("Editor")}</option><option value="town">{ta("Town editor")}</option><option value="admin">{ta("Admin")}</option></select></div>
        {f.role === "town" && <TownSelect id="u-town" value={f.town_slug} onChange={(v) => setF({ ...f, town_slug: v })} label={ta("Town they look after")} emptyLabel={ta("Choose")} />}
        <button className="btn">{ta("Add person")}</button>
      </form>
      <ErrorLine error={act.error} />
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Name")}</th><th>{ta("Email")}</th><th>{ta("Role")}</th><th>{ta("Active")}</th><th>{ta("Two-step")}</th><th /></tr></thead>
        <tbody>{q.data?.map((u) => (
          <tr key={u.id} style={!u.is_active ? { opacity: 0.55 } : undefined}><td>{u.name}</td><td>{u.email}</td><td>{u.role}{u.town && <div className="small muted">📍 {u.town.name_en}</div>}</td><td>{u.is_active ? "yes" : "no"}</td><td>{u.two_step ? "on" : "off"}</td>
            <td><div className="btn-row">
              {u.role !== "town" && <button className="btn btn-quiet" onClick={() => patch(u.id, { role: u.role === "admin" ? "editor" : "admin" })}>Make {u.role === "admin" ? "editor" : "admin"}</button>}
              <button className="btn btn-quiet" onClick={() => patch(u.id, { is_active: !u.is_active })}>{u.is_active ? "Deactivate" : "Reactivate"}</button>
              <button className="btn btn-quiet" onClick={() => { const pw = prompt("New password (10+ characters)"); if (pw) patch(u.id, { password: pw }); }}>{ta("Reset password")}</button>
              {u.two_step && <button className="btn btn-quiet" onClick={() => confirm(`Turn off two-step sign in for ${u.name}? Only do this after confirming in person or by phone that they lost their phone and recovery codes.`) && act.mutate(() => request(`/admin/users/${u.id}/reset-two-step`, { ...auth, method: "POST" }))}>{ta("Reset two-step")}</button>}
              <button className="btn btn-quiet" onClick={() => confirm(`${ta("Close this account for good? The name, email and password are deleted and can't be brought back. The record of changes stays.")}\n\n${u.name}`) && act.mutate(() => request(`/admin/users/${u.id}/close`, { ...auth, method: "POST" }))}>{ta("Close account")}</button>
            </div></td></tr>
        ))}</tbody></table></div>
    </>
  );
}

/* ---------------- ads ---------------- */

interface AdminAd {
  id: number; advertiser: string; title: string; alt_text: string; link_url: string; placements: string[]; starts_on: string; ends_on: string;
  price_note: string | null; status: string; active: boolean; views: number; clicks: number; image: { src: string; width: number; height: number };
}
const PLACEMENTS = [["home", "Home"], ["news", "News"], ["shops", "Shop listings"], ["learn", "Learn"], ["listing", "Listing pages"], ["visit", "Places to visit"], ["property", "Property (new layouts)"]] as const;

export function AdsAdmin({ isAdmin }: { isAdmin: boolean }) {
  const q = useQuery({ queryKey: ["admin-ads"], queryFn: () => request<AdminAd[]>("/admin/ads", auth) });
  const act = useAct([["admin-ads"], ["ads"]]);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const [places, setPlaces] = useState<string[]>(["home"]);
  const [msg, setMsg] = useState<string | null>(null);
  const toggle = (p: string) => setPlaces((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));
  return (
    <>
      <p className="muted">{ta("Banners sold directly to local businesses. Every ad is labelled")} <strong>{ta("Sponsored")}</strong> and disappears after its end date. Ads never appear on the Emergency page, forms or this admin. Upload a wide banner (about 4:1, e.g. 1200×300).</p>
      <form className="panel form" style={{ maxWidth: "none", marginBottom: 16 }} onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        form.set("placements", places.join(","));
        if (!form.get("price_note")) form.delete("price_note");
        setMsg(null);
        act.mutate(() => request("/admin/ads", { ...auth, form }), { onSuccess: () => { setMsg("Saved as a draft. Publish it when the advertiser has paid."); (e.target as HTMLFormElement).reset(); } });
      }}>
        <div className="btn-row">
          <div className="field"><label htmlFor="ad-file">{ta("Banner image")}</label><input id="ad-file" name="file" type="file" accept="image/*" required /></div>
          <div className="field"><label htmlFor="ad-adv">{ta("Advertiser")}</label><input id="ad-adv" className="input" name="advertiser" required /></div>
          <div className="field" style={{ flex: 1, minWidth: 240 }}><label htmlFor="ad-title">{ta("Line shown under the banner")}</label><input id="ad-title" className="input" name="title" required placeholder="e.g. Diwali offer: 10% off making charges" /></div>
        </div>
        <div className="btn-row">
          <div className="field" style={{ flex: 1, minWidth: 240 }}><label htmlFor="ad-alt">{ta("Image description (for screen readers)")}</label><input id="ad-alt" className="input" name="alt_text" required /></div>
          <div className="field" style={{ flex: 1, minWidth: 240 }}><label htmlFor="ad-link">{ta("Link (website, WhatsApp wa.me link, or their shop page)")}</label><input id="ad-link" className="input" name="link_url" type="url" required placeholder="https://" /></div>
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend>{ta("Where to show it")}</legend>
          <div className="btn-row">{PLACEMENTS.map(([id, label]) => <label key={id} className="check"><input type="checkbox" checked={places.includes(id)} onChange={() => toggle(id)} /> {label}</label>)}</div>
        </fieldset>
        <div className="btn-row">
          <div className="field"><label htmlFor="ad-start">{ta("First day")}</label><input id="ad-start" className="input" type="date" name="starts_on" defaultValue={today} required /></div>
          <div className="field"><label htmlFor="ad-end">{ta("Last day")}</label><input id="ad-end" className="input" type="date" name="ends_on" required /></div>
          <div className="field"><label htmlFor="ad-price">{ta("Price note (private)")}</label><input id="ad-price" className="input" name="price_note" placeholder="e.g. ₹800 for 30 days, paid UPI" /></div>
        </div>
        {msg && <p className="success" role="status">{msg}</p>}
        <div><button className="btn" disabled={places.length === 0}>{ta("Add ad (draft)")}</button></div>
      </form>
      <ErrorLine error={act.error} />
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Ad")}</th><th>{ta("Where")}</th><th>{ta("Dates")}</th><th>{ta("Views")}</th><th>{ta("Clicks")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((a) => (
          <tr key={a.id}>
            <td><img src={a.image.src} alt="" width={160} style={{ borderRadius: 6, display: "block", marginBottom: 6 }} /><strong>{a.advertiser}</strong><div className="small">{a.title}</div>
              <div className="small muted" style={{ wordBreak: "break-all" }}>{a.link_url}</div>{a.price_note && <div className="small muted">{a.price_note}</div>}
              {isAdmin && <CopyToTowns kind="ad" id={a.id} />}<ReportLink id={a.id} /></td>
            <td className="small">{a.placements.join(", ")}</td>
            <td className="small">{a.starts_on} → {a.ends_on}</td>
            <td>{a.views}</td>
            <td>{a.clicks}{a.views > 0 && <div className="small muted">{((a.clicks / a.views) * 100).toFixed(1)}%</div>}</td>
            <td>{a.status}{a.status === "published" && <div className="small muted">{a.active ? "showing now" : "outside its dates"}</div>}</td>
            <td><div className="btn-row">
              <StatusButton path={`/admin/ads/${a.id}`} status={a.status} onAct={(fn) => act.mutate(fn)} />
              <button className="btn btn-quiet" onClick={() => confirm("Delete this ad and its image?") && act.mutate(() => request(`/admin/ads/${a.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>
        ))}</tbody></table></div>
      {isAdmin ? <AdSenseSettings /> : <p className="muted" style={{ marginTop: 24 }}>{ta("Google AdSense settings are managed by an admin.")}</p>}
    </>
  );
}

interface AdSense { enabled: boolean; client: string | null; slots: Record<string, string> }

function AdSenseSettings() {
  const q = useQuery({ queryKey: ["admin-adsense"], queryFn: () => request<AdSense>("/admin/settings/adsense", auth) });
  const act = useAct([["admin-adsense"], ["site-config"]]);
  const [saved, setSaved] = useState(false);
  if (!q.data) return null;
  const d = q.data;
  return (
    <form className="panel form" style={{ maxWidth: 720, marginTop: 32 }} onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const slots = Object.fromEntries(PLACEMENTS.map(([id]) => [id, String(f.get(`slot-${id}`) ?? "").trim()]).filter(([, v]) => v));
      setSaved(false);
      act.mutate(() => request("/admin/settings/adsense", { ...auth, method: "PUT", body: { enabled: f.get("enabled") === "on", client: String(f.get("client") ?? "").trim() || null, slots } }),
        { onSuccess: () => setSaved(true) });
    }}>
      <h3 style={{ margin: 0 }}>{ta("Google AdSense")}</h3>
      <p className="small muted" style={{ margin: 0 }}>{ta("Optional. Google ads fill a placement only when no sponsored ad is booked there, and only for visitors who allow ad cookies. Apply at adsense.google.com once the site has regular visitors; after approval enter your IDs here. The site then serves")} <code>/ads.txt</code> automatically.</p>
      <label className="check"><input type="checkbox" name="enabled" defaultChecked={d.enabled} /> <strong>{ta("Show Google ads")}</strong></label>
      <div className="field"><label htmlFor="as-client">{ta("Publisher ID")}</label><input id="as-client" className="input" name="client" defaultValue={d.client ?? ""} placeholder="ca-pub-1234567890123456" /></div>
      {PLACEMENTS.map(([id, label]) => (
        <div className="field" key={id}><label htmlFor={`as-${id}`}>Ad unit ID for {label} <span className="muted">(optional)</span></label>
          <input id={`as-${id}`} className="input" name={`slot-${id}`} defaultValue={d.slots[id] ?? ""} inputMode="numeric" placeholder="1234567890" /></div>
      ))}
      <ErrorLine error={act.error} />
      {saved && <p className="success" role="status">{ta("Saved.")}</p>}
      <div><button className="btn">{ta("Save AdSense settings")}</button></div>
    </form>
  );
}

/* ---------------- places to visit: travel details ---------------- */


const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);

export function TravelForm({ slug, travel }: { slug: string; travel: TravelInfo | null | undefined }) {
  const act = useAct([["admin-places"], ["place"]]);
  const tr = travel ?? {};
  const [saved, setSaved] = useState(false);
  const [f, setF] = useState({
    deity_en: tr.deity_en ?? "", deity_te: tr.deity_te ?? "", district: tr.district ?? "", state: tr.state ?? "",
    highlights_en: (tr.highlights_en ?? []).join("\n"), highlights_te: (tr.highlights_te ?? []).join("\n"),
    festivals: (tr.festivals ?? []).map((x) => [x.name_en, x.name_te ?? "", x.when ?? ""].join(" | ")).join("\n"),
    tips_en: (tr.tips_en ?? []).join("\n"), tips_te: (tr.tips_te ?? []).join("\n"),
    rituals_en: (tr.rituals_en ?? []).join("\n"), rituals_te: (tr.rituals_te ?? []).join("\n"),
    official_url: tr.official_url ?? "", road_km: tr.road_km ? String(tr.road_km) : "",
    timings_source: tr.timings_source ? [tr.timings_source.title, tr.timings_source.url ?? ""].join(" | ") : "",
    timings_checked: tr.timings_checked ?? "", timings_official: tr.timings_official ? "yes" : "",
    timings_note_en: tr.timings_note_en ?? "", timings_note_te: tr.timings_note_te ?? "",
    sources: (tr.sources ?? []).map((x) => [x.title, x.url ?? ""].join(" | ")).join("\n"),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const area = (k: keyof typeof f, label: string, help?: string, te = false) => (
    <div className="field"><label htmlFor={`tv-${k}`}>{label}</label>{help && <p className="help">{help}</p>}
      <textarea id={`tv-${k}`} lang={te ? "te" : undefined} value={f[k]} onChange={set(k)} style={{ minHeight: 72 }} /></div>
  );
  return (
    <form className="panel form" style={{ maxWidth: "none" }} onSubmit={(e) => {
      e.preventDefault();
      setSaved(false);
      const body = {
        deity_en: f.deity_en || null, deity_te: f.deity_te || null, district: f.district || null, state: f.state || null,
        highlights_en: lines(f.highlights_en), highlights_te: lines(f.highlights_te),
        festivals: lines(f.festivals).map((l) => { const [name_en, name_te, when] = l.split("|").map((x) => x.trim()); return { name_en, name_te: name_te || null, when: when || null }; }),
        tips_en: lines(f.tips_en), tips_te: lines(f.tips_te), rituals_en: lines(f.rituals_en), rituals_te: lines(f.rituals_te),
        official_url: f.official_url || null,
        road_km: f.road_km ? Number(f.road_km) : null,
        timings_source: f.timings_source ? (() => { const [title, url] = f.timings_source.split("|").map((x) => x.trim()); return { title, url: url || null }; })() : null,
        timings_checked: f.timings_checked || null, timings_official: f.timings_official === "yes",
        timings_told: !!tr.timings_told && f.timings_source.split("|")[0].trim() === tr.timings_source?.title,
        timings_note_en: f.timings_note_en || null, timings_note_te: f.timings_note_te || null,
        sources: lines(f.sources).map((l) => { const [title, url] = l.split("|").map((x) => x.trim()); return { title, url: url || null }; }),
      };
      act.mutate(() => request(`/admin/places/${slug}/travel`, { ...auth, method: "PUT", body }), { onSuccess: () => setSaved(true) });
    }}>
      <h3 style={{ margin: 0 }}>{ta("Temple and visit details")}</h3>
      <p className="small muted" style={{ margin: 0 }}>{ta("Keep to facts you can source. Leave out timings and fees, which change; link the temple's official site instead. Add the road distance once someone has checked it.")}</p>
      <div className="btn-row">
        <div className="field" style={{ flex: 1 }}><label htmlFor="tv-de">{ta("Deity (English)")}</label><input id="tv-de" className="input" value={f.deity_en} onChange={set("deity_en")} /></div>
        <div className="field" style={{ flex: 1 }}><label htmlFor="tv-dt">{ta("Deity (Telugu)")}</label><input id="tv-dt" className="input" lang="te" value={f.deity_te} onChange={set("deity_te")} /></div>
      </div>
      <div className="btn-row">
        <div className="field"><label htmlFor="tv-dist">{ta("District")}</label><input id="tv-dist" className="input" value={f.district} onChange={set("district")} /></div>
        <div className="field"><label htmlFor="tv-state">{ta("State")}</label><input id="tv-state" className="input" value={f.state} onChange={set("state")} /></div>
        <div className="field"><label htmlFor="tv-road">{ta("Checked road distance from Pattikonda (km)")}</label><input id="tv-road" className="input" type="number" min={1} value={f.road_km} onChange={set("road_km")} /></div>
        <div className="field" style={{ flex: 1 }}><label htmlFor="tv-url">{ta("Official website")}</label><input id="tv-url" className="input" type="url" value={f.official_url} onChange={set("official_url")} /></div>
      </div>
      <fieldset className="field" style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12 }}>
        <legend>Timings source (set the hours themselves in "Opening hours" below)</legend>
        <div className="btn-row">
          <div className="field" style={{ flex: 1, minWidth: 260 }}><label htmlFor="tv-tsrc">{ta("Where the timings came from")}</label><input id="tv-tsrc" className="input" value={f.timings_source} onChange={set("timings_source")} placeholder="Temple notice board | https://…" /></div>
          <div className="field"><label htmlFor="tv-tchk">{ta("Checked on")}</label><input id="tv-tchk" className="input" type="date" value={f.timings_checked} onChange={set("timings_checked")} /></div>
          <label className="check"><input type="checkbox" checked={f.timings_official === "yes"} onChange={(e) => setF({ ...f, timings_official: e.target.checked ? "yes" : "" })} /> From the temple itself</label>
        </div>
        <div className="field"><label htmlFor="tv-tne">{ta("Timings note (English)")}</label><input id="tv-tne" className="input" value={f.timings_note_en} onChange={set("timings_note_en")} /></div>
        <div className="field"><label htmlFor="tv-tnt">{ta("Timings note (Telugu)")}</label><input id="tv-tnt" className="input" lang="te" value={f.timings_note_te} onChange={set("timings_note_te")} /></div>
      </fieldset>
      {area("highlights_en", "Why visit (English), one per line")}
      {area("highlights_te", "Why visit (Telugu), one per line", undefined, true)}
      {area("rituals_en", "Daily pujas and sevas (English), one per line", "e.g. Abhishekam: 6:00 am daily")}
      {area("rituals_te", "Daily pujas and sevas (Telugu), one per line", undefined, true)}
      {area("festivals", "Festivals, one per line", "English name | Telugu name | when")}
      {area("tips_en", "Before you go (English), one per line")}
      {area("tips_te", "Before you go (Telugu), one per line", undefined, true)}
      {area("sources", "Sources, one per line", "Title | URL")}
      <ErrorLine error={act.error} />
      {saved && <p className="success" role="status">{ta("Saved.")}</p>}
      <div><button className="btn">{ta("Save travel details")}</button></div>
    </form>
  );
}

/* ---------------- trips ---------------- */

interface AdminTrip { id: number; slug: string; title_en: string; title_te: string | null; summary_en: string; days: number; stops: string[]; status: string; sort_order: number }

export function TripsAdmin() {
  const q = useQuery({ queryKey: ["admin-trips"], queryFn: () => request<AdminTrip[]>("/admin/trips", auth) });
  const act = useAct([["admin-trips"], ["trips"]]);
  const blank = { slug: "", title_en: "", title_te: "", summary_en: "", summary_te: "", days: "1", stops: "", notes_en: "", notes_te: "", sort_order: "100" };
  const [f, setF] = useState(blank);
  const [editSlug, setEditSlug] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = { ...f, title_te: f.title_te || null, summary_te: f.summary_te || null, notes_en: f.notes_en || null, notes_te: f.notes_te || null,
      days: Number(f.days) || 1, sort_order: Number(f.sort_order) || 0, stops: f.stops.split(",").map((x) => x.trim()).filter(Boolean) };
    act.mutate(() => request(editSlug ? `/admin/trips/${editSlug}` : "/admin/trips", { ...auth, method: editSlug ? "PUT" : "POST", body }),
      { onSuccess: () => { setF(blank); setEditSlug(null); } });
  };
  return (
    <>
      <p className="muted">{ta("Suggested trips list places to visit in order. Stops are listing slugs (e.g.")} <code>yaganti, mahanandi, ahobilam</code>). Each trip page shows straight-line distances and a Google Maps route from Pattikonda.</p>
      <form className="panel form" style={{ maxWidth: "none", marginBottom: 16 }} onSubmit={submit}>
        <div className="btn-row">
          <div className="field"><label htmlFor="tp-slug">{ta("URL slug")}</label><input id="tp-slug" className="input" value={f.slug} onChange={set("slug")} required /></div>
          <div className="field"><label htmlFor="tp-days">{ta("Days")}</label><input id="tp-days" className="input" type="number" min={1} value={f.days} onChange={set("days")} style={{ width: 90 }} /></div>
          <div className="field" style={{ flex: 1, minWidth: 260 }}><label htmlFor="tp-stops">{ta("Stops, in order (comma separated)")}</label><input id="tp-stops" className="input" value={f.stops} onChange={set("stops")} required /></div>
          <div className="field"><label htmlFor="tp-ord">{ta("Order")}</label><input id="tp-ord" className="input" type="number" value={f.sort_order} onChange={set("sort_order")} style={{ width: 90 }} /></div>
        </div>
        <div className="field"><label htmlFor="tp-ten">{ta("Title (English)")}</label><input id="tp-ten" className="input" value={f.title_en} onChange={set("title_en")} required /></div>
        <div className="field"><label htmlFor="tp-tte">{ta("Title (Telugu)")}</label><input id="tp-tte" className="input" lang="te" value={f.title_te} onChange={set("title_te")} /></div>
        <div className="field"><label htmlFor="tp-sen">{ta("Summary (English)")}</label><textarea id="tp-sen" value={f.summary_en} onChange={set("summary_en")} required style={{ minHeight: 64 }} /></div>
        <div className="field"><label htmlFor="tp-ste">{ta("Summary (Telugu)")}</label><textarea id="tp-ste" lang="te" value={f.summary_te} onChange={set("summary_te")} style={{ minHeight: 64 }} /></div>
        <div className="field"><label htmlFor="tp-nen">{ta("Notes (English)")}</label><input id="tp-nen" className="input" value={f.notes_en} onChange={set("notes_en")} /></div>
        <div className="field"><label htmlFor="tp-nte">{ta("Notes (Telugu)")}</label><input id="tp-nte" className="input" lang="te" value={f.notes_te} onChange={set("notes_te")} /></div>
        <div className="btn-row"><button className="btn">{editSlug ? "Save trip" : "Add trip (draft)"}</button>{editSlug && <button type="button" className="btn btn-quiet" onClick={() => { setF(blank); setEditSlug(null); }}>{ta("Cancel")}</button>}</div>
      </form>
      <ErrorLine error={act.error} />
      <table className="admin-table"><thead><tr><th>{ta("Trip")}</th><th>{ta("Stops")}</th><th>{ta("Days")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((tp) => (
          <tr key={tp.id}><td><strong>{tp.title_en}</strong><div className="small muted">/visit/trips/{tp.slug}</div></td><td className="small">{tp.stops.join(" → ")}</td><td>{tp.days}</td><td>{tp.status}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet" onClick={() => { setEditSlug(tp.slug); setF({ ...blank, slug: tp.slug, title_en: tp.title_en, title_te: tp.title_te ?? "", summary_en: tp.summary_en, days: String(tp.days), stops: tp.stops.join(", "), sort_order: String(tp.sort_order) }); }}>{ta("Edit")}</button>
              <StatusButton path={`/admin/trips/${tp.slug}`} status={tp.status} onAct={(fn) => act.mutate(fn)} />
            </div></td></tr>
        ))}</tbody></table>
    </>
  );
}

/* ---------------- doctors ---------------- */

interface AdminDoctor {
  id: number; name: string; name_te: string | null; qualification: string | null; specialty: string; clinic: { slug: string; name_en: string } | null;
  clinic_text: string | null; opd_hours_spec: string | null; phone: string | null; languages: string | null; notes_en: string | null; notes_te: string | null;
  verified_at: string | null; status: string; has_token_link: boolean;
}
const SPECIALTY_OPTIONS = ["general", "paediatrics", "gynaecology", "orthopaedics", "dental", "eye", "ent", "skin", "cardiology", "surgery", "psychiatry", "ayush"];

export function DoctorsAdmin() {
  const q = useQuery({ queryKey: ["admin-doctors"], queryFn: () => request<AdminDoctor[]>("/admin/doctors", auth) });
  const act = useAct([["admin-doctors"], ["doctors"]]);
  const blank = { name: "", name_te: "", qualification: "", specialty: "general", place_slug: "", clinic_text: "", opd_hours_spec: "", phone: "", languages: "", notes_en: "", notes_te: "" };
  const [f, setF] = useState(blank);
  const [editId, setEditId] = useState<number | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === "" ? null : v]));
    body.specialty = f.specialty;
    act.mutate(() => request(editId ? `/admin/doctors/${editId}` : "/admin/doctors", { ...auth, method: editId ? "PUT" : "POST", body }),
      { onSuccess: () => { setF(blank); setEditId(null); } });
  };
  const field = (k: keyof typeof f, label: string, extra: { placeholder?: string; te?: boolean; required?: boolean } = {}) => (
    <div className="field" style={{ flex: 1, minWidth: 200 }}><label htmlFor={`dr-${k}`}>{label}</label>
      <input id={`dr-${k}`} className="input" value={f[k]} onChange={set(k)} placeholder={extra.placeholder} lang={extra.te ? "te" : undefined} required={extra.required} /></div>
  );
  return (
    <>
      <p className="muted">Doctors appear on the public Doctors page with "In OPD now" status. Use the clinic or appointment number only, never a personal mobile without permission. Confirm timings by phone, then press Verify.</p>
      <form className="panel form" style={{ maxWidth: "none", marginBottom: 16 }} onSubmit={submit}>
        <div className="btn-row">{field("name", "Name", { required: true, placeholder: "Dr. …" })}{field("name_te", "Name (Telugu)", { te: true })}{field("qualification", "Qualification", { placeholder: "MBBS, MD" })}</div>
        <div className="btn-row">
          <div className="field"><label htmlFor="dr-sp">{ta("Speciality")}</label><select id="dr-sp" value={f.specialty} onChange={set("specialty")}>{SPECIALTY_OPTIONS.map((s) => <option key={s}>{s}</option>)}</select></div>
          {field("place_slug", "Hospital/clinic listing slug (optional)")}{field("clinic_text", "…or clinic name and landmark")}
        </div>
        <div className="btn-row">{field("opd_hours_spec", "OPD timings", { placeholder: "Mon-Sat 10:00-13:00, 17:00-20:00" })}{field("phone", "Clinic phone")}{field("languages", "Languages", { placeholder: "Telugu, Kannada, English" })}</div>
        <div className="btn-row">{field("notes_en", "Note (English)", { placeholder: "e.g. Appointment needed on Sundays" })}{field("notes_te", "Note (Telugu)", { te: true })}</div>
        <div className="btn-row"><button className="btn">{editId ? "Save doctor" : "Add doctor (draft)"}</button>{editId && <button type="button" className="btn btn-quiet" onClick={() => { setF(blank); setEditId(null); }}>{ta("Cancel")}</button>}</div>
      </form>
      <ErrorLine error={act.error} />
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Doctor")}</th><th>{ta("OPD")}</th><th>{ta("Checked")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((d) => (
          <tr key={d.id}><td><strong>{d.name}</strong> · {d.specialty}<div className="small muted">{d.clinic?.name_en ?? d.clinic_text ?? ""} {d.phone && `· ${d.phone}`}</div></td>
            <td className="small">{d.opd_hours_spec ?? "—"}</td><td className="small">{d.verified_at ?? "never"}</td><td>{d.status}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet" onClick={() => { setEditId(d.id); setF({ name: d.name, name_te: d.name_te ?? "", qualification: d.qualification ?? "", specialty: d.specialty, place_slug: d.clinic?.slug ?? "", clinic_text: d.clinic_text ?? "", opd_hours_spec: d.opd_hours_spec ?? "", phone: d.phone ?? "", languages: d.languages ?? "", notes_en: d.notes_en ?? "", notes_te: d.notes_te ?? "" }); }}>{ta("Edit")}</button>
              <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/doctors/${d.id}/verify`, { ...auth, method: "POST" }))}>{ta("Verify")}</button>
              <StatusButton path={`/admin/doctors/${d.id}`} status={d.status} onAct={(fn) => act.mutate(fn)} />
            </div><TokenLink d={d} /></td></tr>
        ))}</tbody></table></div>
    </>
  );
}

/** A private link for the clinic's assistant to update today's token from a phone. */
function TokenLink({ d }: { d: AdminDoctor }) {
  const act = useAct([["admin-doctors"]]);
  const [link, setLink] = useState("");
  return (
    <div className="mt-2">
      <div className="btn-row">
        <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => {
          if (d.has_token_link && !confirm(ta("Make a new link? The clinic's current link stops working."))) return;
          act.mutate(() => request<{ link: string }>(`/admin/doctors/${d.id}/token-link`, { ...auth, method: "POST" }).then((r) => setLink(r.link)));
        }}>🎫 {ta(d.has_token_link ? "New token link" : "Token link for the clinic")}</button>
        {d.has_token_link && <button type="button" className="btn btn-quiet btn-small" disabled={act.isPending} onClick={() => {
          if (confirm(ta("Turn off the clinic's token link?"))) act.mutate(() => request(`/admin/doctors/${d.id}/token-link`, { ...auth, method: "DELETE" }).then(() => setLink("")));
        }}>{ta("Turn off token")}</button>}
      </div>
      {link && <div className="small" role="status"><input className="input" readOnly value={link} onFocus={(e) => e.target.select()} aria-label={ta("Token link")} />
        <span className="muted">{ta("Send this to the clinic on WhatsApp, only with the doctor's agreement. It is shown only once; an older link stops working.")}</span></div>}
      <ErrorLine error={act.error} />
    </div>
  );
}

/* ---------------- re-check ---------------- */

interface RecheckItem { kind: "listing" | "doctor" | "timings" | "number"; id: number; slug: string | null; name: string; path: string | null; last_checked: string | null; days_since: number | null }

interface ResidentChange { kind: "phone" | "published" | "hidden" | "bus" | "photo" | "gone"; on: string; slug: string; name: string; before: string | null; after: string | null; area?: string }

/** What residents changed on their own (map places, phone numbers, bus times), to look over and correct if needed. */
function ResidentChanges() {
  const q = useQuery({ queryKey: ["resident-changes"], queryFn: () => request<ResidentChange[]>("/admin/resident-changes", auth), staleTime: 0 });
  const act = useAct([["resident-changes"]]);
  if (!q.data?.length) return null;
  const what = (c: ResidentChange) => c.kind === "gone" ? `Hidden from the ${c.area ?? "area"} list (${c.before ?? ""}): ${c.after === "editor" ? "an editor" : "three residents"} said it's closed or not at that spot`
    : c.kind === "phone" ? `Phone: ${c.before ?? "(none)"} → ${c.after ?? "(removed: residents said it doesn't work)"}`
    : c.kind === "bus" ? `Bus time added: ${c.after}` : c.kind === "photo" ? `Photo added from Wikimedia Commons (${c.after}). Wrong place? Archive it under Photos & slides.` : c.kind === "published" ? "Map place published (residents said it's there)" : "Map place hidden (residents said it isn't there)";
  const link = (c: ResidentChange) => (c.kind === "gone" ? `/bengaluru/map?pilot=kodigehalli&view=list` : c.kind === "bus" ? `/buses/${c.slug}` : c.kind === "photo" ? `/visit/${c.slug}` : `/shops/${c.slug}`);
  return (
    <section style={{ marginBottom: 32 }} aria-labelledby="rc-h">
      <h2 id="rc-h">{ta("Changed without an editor (last 30 days)")}</h2>
      <p className="muted small">{ta("Three residents from two connections agreed on each of these (photos come from Wikimedia Commons with a free licence). If one looks wrong, fix it in Listings, Bus routes or Photos & slides.")}</p>
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("What")}</th><th>{ta("Date")}</th></tr></thead>
        <tbody>{q.data.map((c, i) => (
          <tr key={i}><td><strong>{c.name}</strong><div className="small muted">{what(c)} · <a href={link(c)} target="_blank" rel="noreferrer">{link(c)}</a></div>
            {c.kind === "gone" && <button className="btn btn-quiet" data-testid="restore-gone" onClick={() => act.mutate(() => request(`/admin/area-gone/${encodeURIComponent(c.slug)}/restore`, { ...auth, method: "POST", params: { area: c.area ?? "kodigehalli" } }))}>{ta("Restore")}</button>}</td><td>{c.on}</td></tr>
        ))}</tbody></table></div>
    </section>
  );
}

export function RecheckAdmin() {
  const q = useQuery({ queryKey: ["admin-recheck"], queryFn: () => request<RecheckItem[]>("/admin/recheck", auth), staleTime: 0 });
  const act = useAct([["admin-recheck"]]);
  const label = { listing: "Listing details", timings: "Timings", doctor: "Doctor's OPD", number: "Helpline number (every 3 months)" } as const;
  return (
    <>
      <ResidentChanges />
      <p className="muted">{ta("Published information not checked for 6 months or more (or never), oldest first. Confirm it by phone or a visit, correct anything that changed, then press")} <strong>{ta("Checked today")}</strong>. For timings, update them and their "checked on" date under Listings → Manage.</p>
      {q.data?.length === 0 && <p className="success">{ta("Everything has been checked in the last 6 months.")}</p>}
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("What")}</th><th>{ta("Last checked")}</th><th /></tr></thead>
        <tbody>{q.data?.map((i) => (
          <tr key={`${i.kind}-${i.id}`}>
            <td><strong>{i.name}</strong><div className="small muted">{ta(label[i.kind])}{i.path && <> · <a href={i.path} target="_blank" rel="noreferrer">{i.path}</a></>}</div></td>
            <td className="small">{i.last_checked ? `${i.last_checked} (${i.days_since} days ago)` : "never"}</td>
            <td>{i.kind === "listing" && i.slug && <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/places/${i.slug}/verify`, { ...auth, method: "POST" }))}>{ta("Checked today")}</button>}
              {i.kind === "doctor" && <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/doctors/${i.id}/verify`, { ...auth, method: "POST" }))}>{ta("Checked today")}</button>}
              {i.kind === "number" && <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/essential-numbers/${i.id}/checked`, { ...auth, method: "POST" }))}>📞 {ta("Called, it works")}</button>}
              {i.kind === "timings" && <span className="small muted">{ta("Update in Listings → Manage")}</span>}</td>
          </tr>
        ))}</tbody></table></div>
    </>
  );
}

/* ---------------- help (editor guide) ---------------- */

function inline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((p, i) => p.startsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong>
    : p.startsWith("`") ? <code key={i}>{p.slice(1, -1)}</code>
      : p.startsWith("*") && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em> : p);
}

export function HelpAdmin() {
  const [lang, setLang] = useState<"en" | "te">("en");
  const md = lang === "te" ? guideTe : guideEn;
  const blocks: JSX.Element[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const items = list.items.map((it, i) => <li key={i}>{inline(it)}</li>);
    blocks.push(list.ordered ? <ol key={blocks.length}>{items}</ol> : <ul key={blocks.length}>{items}</ul>);
    list = null;
  };
  md.split("\n").forEach((line) => {
    const t = line.trim();
    const ordered = /^\d+\.\s/.test(t);
    if (t.startsWith("- ") || ordered) {
      if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] }; }
      list.items.push(t.replace(/^(- |\d+\.\s)/, ""));
      return;
    }
    flush();
    if (t.startsWith("## ")) blocks.push(<h3 key={blocks.length} style={{ marginTop: 24 }}>{t.slice(3)}</h3>);
    else if (t.startsWith("# ")) blocks.push(<h2 key={blocks.length}>{t.slice(2)}</h2>);
    else if (t) blocks.push(<p key={blocks.length}>{inline(t)}</p>);
  });
  flush();
  return (
    <div className="article" lang={lang}>
      <div className="seg" role="group" aria-label="Guide language" style={{ marginBottom: 16 }}>
        <a href="#" aria-current={lang === "en"} onClick={(e) => { e.preventDefault(); setLang("en"); }}>{ta("English")}</a>
        <a href="#" aria-current={lang === "te"} lang="te" onClick={(e) => { e.preventDefault(); setLang("te"); }}>తెలుగు</a>
      </div>
      {blocks}
    </div>
  );
}

/* ---------------- phone alerts (web push) ---------------- */

export function PushAdmin() {
  const q = useQuery({ queryKey: ["admin-push"], queryFn: () => request<{ subscribers: number; by_topic: Record<string, number>; by_area: Record<string, number> }>("/admin/push", auth) });
  const act = useAct([["admin-push"]]);
  const areas = useAreas();
  const blank = { topic: "events", title_en: "", title_te: "", body_en: "", body_te: "", url: "/", area: "" };
  const [f, setF] = useState(blank);
  const [result, setResult] = useState<string | null>(null);
  const names: Record<string, string> = { notices: "Town notices", prices: "Tomato price", events: "Festivals and events" };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = f.area ? (q.data?.by_area[f.area] ?? 0) : (q.data?.by_topic[f.topic] ?? 0);
    if (!confirm(`Send this alert to ${n} phone${n === 1 ? "" : "s"} now? It can't be taken back.`)) return;
    setResult(null);
    act.mutate(async () => {
      const r = await request<{ sent: number; removed: number; failed: number }>("/admin/push/send", { ...auth, body: { ...f, title_te: f.title_te || null, body_te: f.body_te || null, area: f.area || null } });
      setResult(`Sent to ${r.sent} phone${r.sent === 1 ? "" : "s"}.${r.removed ? ` ${r.removed} old subscription${r.removed === 1 ? "" : "s"} removed.` : ""}${r.failed ? ` ${r.failed} failed; try again later.` : ""}`);
      setF(blank);
    });
  };
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <p className="muted">{ta("People turn on alerts at")} <a href="/alerts" target="_blank" rel="noreferrer">/alerts</a>. Alerts go out automatically when you <strong>publish a notice</strong> and when you <strong>first enter today's tomato price</strong>. Use this form for anything else, such as a festival reminder. Send only what matters to the whole town: too many alerts and people turn them off.</p>
      {q.data && (
        <p><strong>{q.data.subscribers}</strong> phone{q.data.subscribers === 1 ? "" : "s"} signed up ·{" "}
          {Object.entries(q.data.by_topic).map(([k, v]) => `${names[k] ?? k}: ${v}`).join(" · ")}</p>
      )}
      <form className="panel form" style={{ maxWidth: "none", marginBottom: 16 }} onSubmit={submit}>
        <div className="field"><label htmlFor="pu-topic">{ta("Send to people who chose")}</label>
          <select id="pu-topic" value={f.topic} onChange={set("topic")}>{Object.entries(names).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        {areas.length > 0 && <div className="field"><label htmlFor="pu-area">{ta("Only phones in this area")}</label>
          <select id="pu-area" value={f.area} onChange={set("area")}><option value="">{ta("Whole city")}</option>
            {areas.map((a) => <option key={a.slug} value={a.slug}>{a.name_en} ({q.data?.by_area[a.slug] ?? 0})</option>)}</select></div>}
        <div className="field"><label htmlFor="pu-url">{ta("Opens page")}</label><input id="pu-url" type="text" value={f.url} onChange={set("url")} placeholder="/events" required pattern="/.*" /></div>
        <div className="field"><label htmlFor="pu-ten">{ta("Title (English)")}</label><input id="pu-ten" type="text" value={f.title_en} onChange={set("title_en")} maxLength={120} required /></div>
        <div className="field"><label htmlFor="pu-tte">{ta("Title (Telugu)")}</label><input id="pu-tte" type="text" value={f.title_te} onChange={set("title_te")} maxLength={120} lang="te" /></div>
        <div className="field"><label htmlFor="pu-ben">{ta("Message (English)")}</label><textarea id="pu-ben" value={f.body_en} onChange={set("body_en")} maxLength={300} rows={2} /></div>
        <div className="field"><label htmlFor="pu-bte">{ta("Message (Telugu)")}</label><textarea id="pu-bte" value={f.body_te} onChange={set("body_te")} maxLength={300} rows={2} lang="te" /></div>
        <div><button className="btn" disabled={act.isPending}>{ta("Send alert")}</button></div>
      </form>
      {result && <p className="success" role="status">{result}</p>}
      <ErrorLine error={act.error} />
    </>
  );
}

/* ---------------- my account: two-step sign in ---------------- */

export function AccountAdmin() {
  const q = useQuery({ queryKey: ["admin-two-step"], queryFn: () => request<{ enabled: boolean; recovery_left: number }>("/admin/two-step", auth) });
  const act = useAct([["admin-two-step"]]);
  const [setup, setSetup] = useState<{ secret: string; uri: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const done = (r: { recovery_codes?: string[] }) => { setSetup(null); setCode(""); setCodes(r.recovery_codes ?? null); };
  return (
    <div style={{ maxWidth: 640 }}>
      <h2>{ta("Two-step sign in")}</h2>
      <p className="muted">{ta("With two-step sign in, signing in needs your password")} <strong>and</strong> a 6-digit code from an app on your phone (Google Authenticator, Microsoft Authenticator or similar). Someone who learns your password still can't get in. Recommended for every admin.</p>
      <ErrorLine error={act.error} />
      {codes && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <h3 style={{ marginTop: 0 }}>{ta("Your recovery codes")}</h3>
          <p>{ta("Each code works once if you lose your phone.")} <strong>{ta("Write them down or print this page now")}</strong> and keep them somewhere safe. They won't be shown again.</p>
          <ol style={{ columns: 2, fontFamily: "monospace", fontSize: "1.125rem" }}>{codes.map((c) => <li key={c}>{c}</li>)}</ol>
          <div className="btn-row"><button className="btn btn-quiet" onClick={() => window.print()}>{ta("Print")}</button><button className="btn" onClick={() => setCodes(null)}>{ta("I've saved them")}</button></div>
        </div>
      )}
      {q.data && !q.data.enabled && !setup && (
        <p><button className="btn" onClick={() => act.mutate(async () => setSetup(await request("/admin/two-step/setup", { ...auth, method: "POST" })))}>{ta("Set up two-step sign in")}</button></p>
      )}
      {setup && (
        <form className="panel" onSubmit={(e) => { e.preventDefault(); act.mutate(async () => done(await request("/admin/two-step/enable", { ...auth, body: { code } }))); }}>
          <ol style={{ paddingLeft: 20 }}>
            <li>{ta("Install an authenticator app on your phone if you don't have one.")}</li>
            <li>In the app, add an account and scan this code:
              <div style={{ margin: "12px 0" }}><img src={setup.qr} alt="QR code for your authenticator app" width={200} height={200} style={{ imageRendering: "pixelated", background: "#fff" }} /></div>
              <span className="small">Can't scan? Choose "enter a setup key" and type: <code style={{ wordBreak: "break-all" }}>{setup.secret.match(/.{1,4}/g)?.join(" ")}</code></span></li>
            <li>Enter the 6-digit code the app shows:</li>
          </ol>
          <div className="btn-row" style={{ alignItems: "end" }}>
            <div className="field"><label htmlFor="ts-code">{ta("Code")}</label><input id="ts-code" className="input" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} required minLength={6} maxLength={8} /></div>
            <button className="btn">{ta("Turn on")}</button><button type="button" className="btn btn-quiet" onClick={() => setSetup(null)}>{ta("Cancel")}</button>
          </div>
        </form>
      )}
      {q.data?.enabled && (
        <div className="panel">
          <p style={{ marginTop: 0 }}><strong>{ta("Two-step sign in is on.")}</strong> {q.data.recovery_left} recovery code{q.data.recovery_left === 1 ? "" : "s"} left.</p>
          <form className="btn-row" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); act.mutate(async () => done(await request("/admin/two-step/recovery-codes", { ...auth, body: { code } }))); }}>
            <div className="field"><label htmlFor="rc-code">{ta("Code from your app")}</label><input id="rc-code" className="input" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} required minLength={6} maxLength={8} /></div>
            <button className="btn btn-quiet">{ta("Make new recovery codes")}</button>
          </form>
          <p style={{ marginBottom: 0 }}><button className="btn btn-quiet" onClick={() => { const pw = prompt("Enter your password to turn two-step sign in off"); if (pw) act.mutate(async () => { const r = await request<{ token?: string }>("/admin/two-step/disable", { ...auth, body: { password: pw } }); if (r.token) editorToken.set(r.token); }); }}>{ta("Turn off")}</button></p>
        </div>
      )}
      <SeenAddress />
    </div>
  );
}

/** After going live: the address the site sees for you. It should match your phone's or computer's
 *  public address; if it shows the same address for everyone, rate limits and votes would lump people together. */
function SeenAddress() {
  const q = useQuery({ queryKey: ["admin-client-ip"], retry: false,
    queryFn: () => request<{ seen: string; trust_proxy_headers: boolean; client_ip_header: string | null; header_present: boolean; forwarded_hops: number }>("/admin/client-ip", auth) });
  if (!q.data) return null;
  const d = q.data;
  return (
    <section className="panel" style={{ marginTop: 24 }}>
      <h3 style={{ marginTop: 0 }}>{ta("Your address, as the site sees it")}</h3>
      <p style={{ fontSize: "1.25rem", fontWeight: 700, margin: "4px 0" }}>{d.seen}</p>
      <p className="small muted" style={{ marginBottom: 0 }}>{ta("Search \"what is my IP\" on this device: it should be the same. Sign-in limits and one-vote-per-person checks use this address.")}
        {" "}{d.client_ip_header ? `${d.client_ip_header}: ${d.header_present ? "✓" : "✗"}` : ""} · X-Forwarded-For: {d.forwarded_hops}</p>
    </section>
  );
}
