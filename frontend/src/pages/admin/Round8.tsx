/** Editor tabs for round 8: community board, blood donors, schemes, towns, shop owner updates,
 *  WhatsApp links, and account security (password, sign out everywhere). */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { editorToken, request, type Photo } from "../../api";
import { auth, ErrorLine, useAct } from "./Admin";
import { ta } from "./adminLang";
import { useLang } from "../../i18n";
import { TownScope } from "./TownScope";
import { siteUrl } from "../../ooru";

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

function Toggle({ path, status, onAct }: { path: string; status: string; onAct: (fn: () => Promise<unknown>) => void }) {
  return (
    <button className="btn btn-quiet" onClick={() => onAct(() => request(`${path}/status/${status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>
      {status === "published" ? ta("Unpublish") : ta("Publish")}
    </button>
  );
}

/* ---------------- community board ---------------- */

interface AdminPost { id: number; kind: string; title: string; description: string; area: string | null; price_rupees: number | null; contact_name: string; contact_phone: string; expires_on: string; reference: string; status: string; created_at: string; resolved_at: string | null }

interface Match { lost: AdminPost; found: AdminPost; words: string[]; pair: string }

/** A "found" post that may answer a "lost" one. Only a suggestion: call both before connecting them. */
function LostFoundMatches() {
  const q = useQuery({ queryKey: ["admin-board-matches"], queryFn: () => request<Match[]>("/admin/board/matches", auth) });
  const act = useAct([["admin-board-matches"]]);
  if (!q.data?.length) return null;
  const side = (p: AdminPost, label: string) => (
    <div className="min-w-56 flex-1"><span className="tag">{ta(label)}</span> <strong>{p.title}</strong>
      <div className="small muted">{p.reference} · {fmt(p.created_at)} {p.area && `· ${p.area}`} · {p.status}</div>
      <div className="small">{p.contact_name} · <a href={`tel:${p.contact_phone}`}>{p.contact_phone}</a></div></div>
  );
  return (
    <section className="panel" style={{ marginBottom: 16 }} aria-labelledby="lf-h">
      <h3 id="lf-h" style={{ marginTop: 0 }}>🔎 {ta("Possible lost and found matches")}</h3>
      <p className="small muted">{ta("Same place, posted within 30 days, with words in common. Call both people and check the details (colour, marks, what was inside) before giving either one the other's number.")}</p>
      <ul className="m-0 grid list-none gap-3 p-0">{q.data.map((m) => (
        <li key={m.pair} className="rounded-2xl border border-clay bg-white p-3">
          <div className="flex flex-wrap gap-4">{side(m.lost, "Lost")}{side(m.found, "Found")}</div>
          <div className="small" style={{ marginTop: 6 }}>{ta("Words in common")}: {m.words.join(", ")}</div>
          <button className="btn btn-quiet btn-small" style={{ marginTop: 6 }} onClick={() => act.mutate(() => request(`/admin/board/matches/${m.pair}/dismiss`, { ...auth, method: "POST" }))}>{ta("Not the same item")}</button>
        </li>))}</ul>
    </section>
  );
}

export function BoardAdmin() {
  const [filter, setFilter] = useState("draft");
  const q = useQuery({ queryKey: ["admin-board", filter], queryFn: () => request<AdminPost[]>("/admin/board", { ...auth, params: { status_filter: filter || undefined } }) });
  const act = useAct([["admin-board"], ["board"]]);
  return (
    <>
      <ReportsAdmin />
      <LostFoundMatches />
      <p className="muted">{ta("Posts appear only after you publish them. Reject anything that asks for money in advance, sells animals, medicines or weapons, or names a private person. For 'found' posts with ID cards or phones, ask the finder to hand them to the police station instead.")}</p>
      <div className="seg" style={{ marginBottom: 12 }}>
        {[["draft", "Waiting"], ["published", "Published"], ["archived", "Removed"], ["", "All"]].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{ta(l)}</button>))}
      </div>
      <ErrorLine error={act.error} />
      {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Post")}</th><th>{ta("Contact")}</th><th>{ta("Shown until")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((p) => (
          <tr key={p.id}>
            <td><span className="tag">{p.kind}</span> <strong>{p.title}</strong>{p.price_rupees !== null && <> · ₹{p.price_rupees}</>}
              <div className="small muted">{p.reference} · {fmt(p.created_at)} {p.area && `· ${p.area}`} {p.resolved_at && `· ${ta("resolved")}`}</div>
              <div className="small" style={{ maxWidth: 440, whiteSpace: "pre-wrap" }}>{p.description}</div></td>
            <td>{p.contact_name}<br /><a href={`tel:${p.contact_phone}`}>{p.contact_phone}</a></td>
            <td>{p.expires_on}</td><td>{p.status}</td>
            <td><div className="btn-row">
              <Toggle path={`/admin/board/${p.id}`} status={p.status} onAct={(fn) => act.mutate(fn)} />
              {p.status !== "archived" && <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/board/${p.id}/status/archived`, { ...auth, method: "POST" }))}>{ta("Reject")}</button>}
              <button className="btn btn-quiet" onClick={() => confirm(ta("Delete this post for good?")) && act.mutate(() => request(`/admin/board/${p.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>))}</tbody></table></div>
    </>
  );
}

/* ---------------- blood donors ---------------- */

interface BloodReq { id: number; reference: string; blood_group: string; units: number; hospital: string; needed_by: string; contact: string; status: string; created_at: string; compatible: string[] }
interface Donor { id: number; name: string; phone: string; blood_group: string; area: string | null; last_donated_on: string | null; resting: boolean; last_contacted_at: string | null }

export function BloodAdmin({ isAdmin }: { isAdmin: boolean }) {
  const reqs = useQuery({ queryKey: ["admin-blood-req"], queryFn: () => request<BloodReq[]>("/admin/blood/requests", auth) });
  const [group, setGroup] = useState("");
  const [forPatient, setForPatient] = useState(true);
  const donors = useQuery({ queryKey: ["admin-donors", group, forPatient], enabled: !!group,
    queryFn: () => request<Donor[]>("/admin/blood/donors", { ...auth, params: { group, for_patient: forPatient ? "true" : undefined } }) });
  const act = useAct([["admin-blood-req"], ["admin-donors"], ["blood-summary"]]);
  return (
    <>
      <p className="notice">🔒 {ta("Donor details are private. Never post them in groups or share the list. Call donors one at a time, tell them the hospital, and give the family's number only if the donor agrees.")}</p>
      <h2>{ta("Requests")}</h2>
      <ErrorLine error={act.error} />
      {reqs.data?.length === 0 && <p className="panel panel-mist">{ta("No requests.")}</p>}
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Needed")}</th><th>{ta("Hospital")}</th><th>{ta("Contact")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{reqs.data?.map((r) => (
          <tr key={r.id}><td><strong>{r.blood_group}</strong> × {r.units}<div className="small muted">{ta("by")} {r.needed_by} · {r.reference}</div></td>
            <td>{r.hospital}</td><td>{r.contact}</td><td>{r.status}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet" onClick={() => { setGroup(r.blood_group); setForPatient(true); }}>{ta("Find donors")}</button>
              <select aria-label={ta("Status")} value={r.status} onChange={(e) => act.mutate(() => request(`/admin/blood/requests/${r.id}`, { ...auth, method: "PATCH", body: { status: e.target.value } }))}>
                {["new", "helping", "done", "closed"].map((s) => <option key={s} value={s}>{ta(s)}</option>)}
              </select></div></td></tr>))}</tbody></table></div>
      <h2>{ta("Donors")}</h2>
      <div className="btn-row" style={{ alignItems: "end" }}>
        <div className="field"><label htmlFor="bg">{ta("Blood group")}</label>
          <select id="bg" value={group} onChange={(e) => setGroup(e.target.value)}><option value="">—</option>
            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => <option key={g}>{g}</option>)}</select></div>
        <label className="check" style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}>
          <input type="checkbox" checked={forPatient} onChange={(e) => setForPatient(e.target.checked)} /> {ta("Include every group that can give to this patient")}</label>
      </div>
      {donors.data && (
        <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Donor")}</th><th>{ta("Group")}</th><th>{ta("Last gave")}</th><th>{ta("Last called")}</th><th /></tr></thead>
          <tbody>{donors.data.map((d) => (
            <tr key={d.id} style={d.resting ? { opacity: 0.6 } : undefined}>
              <td><strong>{d.name}</strong> <a href={`tel:${d.phone}`}>{d.phone}</a><div className="small muted">{d.area}</div></td>
              <td>{d.blood_group}</td><td>{d.last_donated_on ?? "—"}{d.resting && <div className="small">{ta("Gave in the last 3 months: let them rest")}</div>}</td>
              <td>{d.last_contacted_at ? fmt(d.last_contacted_at) : "—"}</td>
              <td><div className="btn-row">
                <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/blood/donors/${d.id}/contacted`, { ...auth, method: "POST" }))}>{ta("Called")}</button>
                {isAdmin && <button className="btn btn-quiet" onClick={() => confirm(ta("Remove this donor completely?")) && act.mutate(() => request(`/admin/blood/donors/${d.id}`, { ...auth, method: "DELETE" }))}>{ta("Remove")}</button>}
              </div></td></tr>))}</tbody></table></div>
      )}
    </>
  );
}

/* ---------------- schemes ---------------- */

interface SchemeRow { id: number; slug: string; level: string; topic: string; name_en: string; name_te: string | null; benefit_en: string; benefit_te: string | null; who_en: string; who_te: string | null; how_en: string; how_te: string | null; documents: string[]; official_url: string; checked_on: string; status: string; sort_order: number }
const blankScheme = { slug: "", level: "state", topic: "farmers", name_en: "", name_te: "", benefit_en: "", benefit_te: "", who_en: "", who_te: "", how_en: "", how_te: "", documents: "", official_url: "https://", checked_on: new Date().toISOString().slice(0, 10), sort_order: "100" };

export function SchemesAdmin() {
  const q = useQuery({ queryKey: ["admin-schemes"], queryFn: () => request<SchemeRow[]>("/admin/schemes", auth) });
  const act = useAct([["admin-schemes"], ["schemes"]]);
  const [edit, setEdit] = useState<{ id: number | null; f: typeof blankScheme } | null>(null);
  const old = (iso: string) => (Date.now() - new Date(iso).getTime()) / 86400000 > 180;
  const save = () => {
    const f = edit!.f;
    const body = { ...f, sort_order: Number(f.sort_order), documents: f.documents.split("\n").map((d) => d.trim()).filter(Boolean),
      name_te: f.name_te || null, benefit_te: f.benefit_te || null, who_te: f.who_te || null, how_te: f.how_te || null };
    act.mutate(async () => { await request(edit!.id ? `/admin/schemes/${edit!.id}` : "/admin/schemes", { ...auth, method: edit!.id ? "PUT" : "POST", body }); setEdit(null); });
  };
  if (edit) {
    const f = edit.f;
    const set = (k: keyof typeof blankScheme) => (e: { target: { value: string } }) => setEdit({ ...edit, f: { ...f, [k]: e.target.value } });
    const area = (k: keyof typeof blankScheme, l: string) => <div className="field"><label htmlFor={`s-${k}`}>{ta(l)}</label><textarea id={`s-${k}`} value={f[k]} onChange={set(k)} rows={3} /></div>;
    const inp = (k: keyof typeof blankScheme, l: string, type = "text") => <div className="field"><label htmlFor={`s-${k}`}>{ta(l)}</label><input id={`s-${k}`} className="input" type={type} value={f[k]} onChange={set(k)} /></div>;
    return (
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }} style={{ maxWidth: 760 }}>
        {inp("slug", "Address (slug)")}
        <div className="field"><label htmlFor="s-level">{ta("Level")}</label><select id="s-level" value={f.level} onChange={set("level")}><option value="central">{ta("Central government")}</option><option value="state">{ta("Andhra Pradesh")}</option></select></div>
        <div className="field"><label htmlFor="s-topic">{ta("Topic")}</label><select id="s-topic" value={f.topic} onChange={set("topic")}>{["farmers", "women", "students", "health", "housing", "pensions", "jobs", "other"].map((t) => <option key={t} value={t}>{ta(t)}</option>)}</select></div>
        {inp("name_en", "Name (English)")}{inp("name_te", "Name (Telugu)")}
        {area("benefit_en", "What you get (English)")}{area("benefit_te", "What you get (Telugu)")}
        {area("who_en", "Who can get it (English)")}{area("who_te", "Who can get it (Telugu)")}
        {area("how_en", "How to apply (English)")}{area("how_te", "How to apply (Telugu)")}
        {area("documents", "Documents (one per line)")}
        {inp("official_url", "Official website (https://…)", "url")}{inp("checked_on", "Checked on", "date")}{inp("sort_order", "Order", "number")}
        <ErrorLine error={act.error} />
        <div className="btn-row"><button className="btn">{ta("Save")}</button><button type="button" className="btn btn-quiet" onClick={() => setEdit(null)}>{ta("Cancel")}</button></div>
      </form>
    );
  }
  return (
    <>
      <p className="muted">{ta("Check each scheme against its official website at least every 6 months and update 'Checked on'. Rows in red are overdue.")}</p>
      <p><button className="btn" onClick={() => setEdit({ id: null, f: blankScheme })}>{ta("Add scheme")}</button></p>
      <ErrorLine error={act.error} />
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Scheme")}</th><th>{ta("Checked on")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((s) => (
          <tr key={s.id}><td><strong>{s.name_en}</strong><div className="small muted">{s.name_te} · {s.level} · {s.topic}</div></td>
            <td style={old(s.checked_on) ? { color: "#c23b22", fontWeight: 600 } : undefined}>{s.checked_on}</td><td>{s.status}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet" onClick={() => setEdit({ id: s.id, f: { ...s, name_te: s.name_te ?? "", benefit_te: s.benefit_te ?? "", who_te: s.who_te ?? "", how_te: s.how_te ?? "", documents: s.documents.join("\n"), sort_order: String(s.sort_order) } })}>{ta("Edit")}</button>
              <Toggle path={`/admin/schemes/${s.id}`} status={s.status} onAct={(fn) => act.mutate(fn)} />
            </div></td></tr>))}</tbody></table></div>
    </>
  );
}

/* ---------------- towns ---------------- */

interface TownRow { id: number; slug: string; name_en: string; name_te: string | null; kind: string; mandal: string | null; summary_en: string | null; summary_te: string | null; road_km: number | null; latitude: number | null; longitude: number | null; source: string | null; status: string; sort_order: number }

/** The Kodigehalli pilot: keep only that area of Bengaluru on the site. Nothing is deleted, and the
 *  areas it hid can be brought back in one click (areas unpublished by hand stay as they are). */
const PILOT_AREA = "kodigehalli-kr-puram";
function OnlyOneArea({ rows, onAct }: { rows?: TownRow[]; onAct: (fn: () => Promise<unknown>) => void }) {
  const hidden = useQuery({ queryKey: ["admin-towns", "hidden"], queryFn: () => request<{ slugs: string[] }>("/admin/towns/hidden-areas", auth) });
  const pilot = rows?.find((t) => t.slug === PILOT_AREA && t.kind === "area");
  if (!pilot) return null;
  const others = rows!.filter((t) => t.kind === "area" && t.id !== pilot.id && t.status === "published").length;
  const back = hidden.data?.slugs.length ?? 0;
  return (
    <div className="card" data-testid="only-area">
      <p className="small">{ta("Neighbourhoods on the site")}: <strong>{rows!.filter((t) => t.kind === "area" && t.status === "published").length}</strong>
        {back > 0 && <> · {ta("hidden by “Show only”")}: <strong>{back}</strong></>}</p>
      <div className="btn-row">
        {(others > 0 || pilot.status !== "published") && <button type="button" className="btn"
          onClick={() => confirm(ta("Unpublish every other Bengaluru neighbourhood and keep only Kodigehalli? Nothing is deleted; you can bring them back.")) && onAct(() => request(`/admin/towns/only/${PILOT_AREA}`, { ...auth, method: "POST" }))}>
          {ta("Show only Kodigehalli")}</button>}
        {back > 0 && <button type="button" className="btn btn-quiet"
          onClick={() => onAct(() => request("/admin/towns/hidden-areas/restore", { ...auth, method: "POST" }))}>
          {ta("Bring back hidden areas")} ({back})</button>}
      </div>
    </div>
  );
}

export function TownsAdmin() {
  const q = useQuery({ queryKey: ["admin-towns"], queryFn: () => request<TownRow[]>("/admin/towns", auth) });
  const act = useAct([["admin-towns"], ["towns"]]);
  const [edit, setEdit] = useState<TownRow | null>(null);
  const [assign, setAssign] = useState({ place: "", town: "" });
  const blank: TownRow = { id: 0, slug: "", name_en: "", name_te: "", kind: "village", mandal: "", summary_en: "", summary_te: "", road_km: null, latitude: null, longitude: null, source: "", status: "draft", sort_order: 100 };
  if (edit) {
    const set = (k: keyof TownRow) => (e: { target: { value: string } }) => setEdit({ ...edit, [k]: e.target.value });
    const save = () => {
      const num = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v));
      const { id, status: _s, ...rest } = edit;
      const body = { ...rest, road_km: num(edit.road_km), latitude: num(edit.latitude), longitude: num(edit.longitude), sort_order: Number(edit.sort_order) || 0,
        name_te: edit.name_te || null, mandal: edit.mandal || null, summary_en: edit.summary_en || null, summary_te: edit.summary_te || null, source: edit.source || null };
      act.mutate(async () => { await request(id ? `/admin/towns/${id}` : "/admin/towns", { ...auth, method: id ? "PUT" : "POST", body }); setEdit(null); });
    };
    const inp = (k: keyof TownRow, l: string, type = "text") => <div className="field"><label htmlFor={`t-${k}`}>{ta(l)}</label><input id={`t-${k}`} className="input" type={type} step="any" value={(edit[k] ?? "") as string} onChange={set(k)} /></div>;
    return (
      <form className="form" style={{ maxWidth: 640 }} onSubmit={(e) => { e.preventDefault(); save(); }}>
        {inp("slug", "Address (slug)")}{inp("name_en", "Name (English)")}{inp("name_te", "Name (Telugu)")}
        <div className="field"><label htmlFor="t-kind">{ta("Type")}</label><select id="t-kind" value={edit.kind} onChange={set("kind")}>{["mandal", "village", "town"].map((k) => <option key={k} value={k}>{ta(k)}</option>)}</select></div>
        {inp("mandal", "Mandal")}{inp("summary_en", "About (English)")}{inp("summary_te", "About (Telugu)")}
        {inp("road_km", "Road distance from Pattikonda (km)", "number")}{inp("latitude", "Latitude", "number")}{inp("longitude", "Longitude", "number")}
        {inp("source", "Source")}{inp("sort_order", "Order", "number")}
        <ErrorLine error={act.error} />
        <div className="btn-row"><button className="btn">{ta("Save")}</button><button type="button" className="btn btn-quiet" onClick={() => setEdit(null)}>{ta("Cancel")}</button></div>
      </form>
    );
  }
  return (
    <>
      <p className="muted">{ta("Towns start as drafts. Publish one once it has a short description or a few listings. Distances should be checked on the road, not guessed.")}</p>
      <p><button className="btn" onClick={() => setEdit(blank)}>{ta("Add town or village")}</button></p>
      <ErrorLine error={act.error} />
      <OnlyOneArea rows={q.data} onAct={(fn) => act.mutate(fn)} />
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Town")}</th><th>{ta("Mandal")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((tw) => (
          <tr key={tw.id}><td><strong>{tw.name_en}</strong> {tw.name_te}<div className="small muted">{tw.kind} · /towns/{tw.slug}</div></td><td>{tw.mandal}</td><td>{tw.status}</td>
            <td><div className="btn-row"><button className="btn btn-quiet" onClick={() => setEdit(tw)}>{ta("Edit")}</button><Toggle path={`/admin/towns/${tw.id}`} status={tw.status} onAct={(fn) => act.mutate(fn)} /></div></td></tr>))}</tbody></table></div>
      <h3>{ta("Put a listing in a town")}</h3>
      <form className="btn-row" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); act.mutate(() => request(`/admin/places/${encodeURIComponent(assign.place.trim())}/town`, { ...auth, method: "PUT", body: { town: assign.town || null } })); }}>
        <div className="field"><label htmlFor="as-p">{ta("Listing address (slug)")}</label><input id="as-p" className="input" value={assign.place} onChange={(e) => setAssign({ ...assign, place: e.target.value })} required /></div>
        <div className="field"><label htmlFor="as-t">{ta("Town")}</label><select id="as-t" value={assign.town} onChange={(e) => setAssign({ ...assign, town: e.target.value })}>
          <option value="">Pattikonda</option>{q.data?.map((tw) => <option key={tw.slug} value={tw.slug}>{tw.name_en}</option>)}</select></div>
        <button className="btn">{ta("Save")}</button>
      </form>
    </>
  );
}

/* ---------------- shop owners ---------------- */

interface OwnerUpdate { slug: string; name_en: string; goes_live: boolean; photos: Photo[]; current: Record<string, unknown>; pending: Record<string, unknown>; pending_at: string }
const show = (v: unknown) => (Array.isArray(v) ? v.map((h: { label: string; value: string }) => `${h.label}: ${h.value}`).join("; ") : v === null || v === undefined || v === "" ? "—" : String(v));

export function OwnersAdmin() {
  const q = useQuery({ queryKey: ["admin-owner-updates"], queryFn: () => request<OwnerUpdate[]>("/admin/owner-updates", auth) });
  const act = useAct([["admin-owner-updates"]]);
  const [slug, setSlug] = useState("");
  const [link, setLink] = useState<string | null>(null);
  return (
    <>
      <h2>{ta("Owner edit links")}</h2>
      <p className="muted">{ta("Make a private link so a shop owner can update their own phone, hours, description and UPI ID. Their changes come here for you to approve. Send the link only to the owner, after checking who they are. Making a new link cancels the old one.")}</p>
      <form className="btn-row" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); act.mutate(async () => setLink((await request<{ url: string }>(`/admin/places/${encodeURIComponent(slug.trim())}/owner-link`, { ...auth, method: "POST" })).url)); }}>
        <div className="field"><label htmlFor="ol-s">{ta("Listing address (slug)")}</label><input id="ol-s" className="input" value={slug} onChange={(e) => setSlug(e.target.value)} required /></div>
        <button className="btn">{ta("Make link")}</button>
        <button type="button" className="btn btn-quiet" disabled={!slug} onClick={() => act.mutate(async () => { await request(`/admin/places/${encodeURIComponent(slug.trim())}/owner-link`, { ...auth, method: "DELETE" }); setLink(null); })}>{ta("Cancel link")}</button>
      </form>
      {link && <div className="panel" style={{ marginTop: 12 }}><p style={{ marginTop: 0 }}>{ta("Copy this link now. It won't be shown again:")}</p>
        <code style={{ wordBreak: "break-all", display: "block", marginBottom: 8 }}>{link}</code>
        <div className="btn-row"><button className="btn btn-quiet" onClick={() => navigator.clipboard?.writeText(link)}>{ta("Copy")}</button>
          <a className="btn btn-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></div></div>}
      <StockPilot />
      <h2>{ta("Changes waiting for approval")}</h2>
      <ErrorLine error={act.error} />
      {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing waiting.")}</p>}
      {q.data?.map((u) => (
        <div key={u.slug} className="panel" style={{ marginBottom: 12 }}>
          <h3 style={{ marginTop: 0 }}>{u.name_en} <span className="small muted">{fmt(u.pending_at)}</span></h3>
          {"note" in u.pending && <p className="notice">💬 {String(u.pending.note)}</p>}
          {u.goes_live && <p className="notice">{ta("This page isn't on the site yet. Approving puts it there.")}</p>}
          {u.photos.length > 0 && <div className="btn-row" style={{ marginBottom: 12 }} data-testid="owner-sent-photos">{u.photos.map((p) =>
            <a key={p.id} href={p.src} target="_blank" rel="noreferrer"><img src={p.variants[0]?.url ?? p.src} alt={p.alt} style={{ height: 120, borderRadius: 8 }} /></a>)}</div>}
          {Object.keys(u.pending).some((k) => k !== "note") && <><table className="admin-table"><thead><tr><th>{ta("Field")}</th><th>{ta("Now")}</th><th>{ta("Owner wants")}</th></tr></thead>
            <tbody>{Object.entries(u.pending).filter(([k]) => k !== "note").map(([k, v]) => (
              <tr key={k}><td>{ta(k)}{k === "upi_id" || k === "phone" ? " ⚠️" : ""}</td><td className="small">{show(u.current[k])}</td><td className="small"><strong>{show(v)}</strong></td></tr>))}</tbody></table>
          <p className="small muted">⚠️ {ta("Call the shop's known number before approving a new phone or UPI ID: a wrong one sends customers' money or calls to someone else.")}</p></>}
          <div className="btn-row">
            <button className="btn" onClick={() => act.mutate(() => request(`/admin/owner-updates/${u.slug}`, { ...auth, body: { approve: true, photos: u.photos.map((p) => p.id) } }))}>{ta("Approve all")}</button>
            <button className="btn btn-quiet" onClick={() => act.mutate(() => request(`/admin/owner-updates/${u.slug}`, { ...auth, body: { approve: false, photos: u.photos.map((p) => p.id) } }))}>{ta("Reject")}</button>
          </div>
        </div>
      ))}
    </>
  );
}

interface PilotShop { slug: string; name_en: string; items: number; confirmed_at: string | null; has_link: boolean }

/** Which shops may list prices and stock, and take reservation requests, from their private page. */
function StockPilot() {
  const q = useQuery({ queryKey: ["admin-stock-pilot"], queryFn: () => request<PilotShop[]>("/admin/stock-pilot", auth) });
  const act = useAct([["admin-stock-pilot"]]);
  const [slug, setSlug] = useState("");
  const set = (s: string, on: boolean) => act.mutate(() => request(`/admin/places/${encodeURIComponent(s)}/stock-pilot/${on}`, { ...auth, method: "POST" }));
  return <section data-testid="stock-pilot">
    <h2>{ta("Shops that list prices and stock")}</h2>
    <p className="muted">{ta("Switch a shop on after making its owner link. The owner then lists items and answers reservation requests. Switching it off hides its items at once.")}</p>
    <form className="btn-row" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); set(slug.trim(), true); }}>
      <div className="field"><label htmlFor="sp-s">{ta("Listing address (slug)")}</label><input id="sp-s" className="input" value={slug} onChange={(e) => setSlug(e.target.value)} required /></div>
      <button className="btn">{ta("Switch on")}</button>
    </form>
    <ErrorLine error={act.error} />
    {q.data?.map((s) => <p key={s.slug}><strong>{s.name_en}</strong> · {s.items} {ta("items")}{s.confirmed_at && <> · {ta("last checked")} {fmt(s.confirmed_at)}</>}{!s.has_link && <> · ⚠️ {ta("no owner link")}</>}{" "}
      <button type="button" className="btn btn-small btn-quiet" onClick={() => set(s.slug, false)}>{ta("Switch off")}</button></p>)}
  </section>;
}

/* ---------------- WhatsApp ---------------- */

export function WhatsAppAdmin({ isAdmin }: { isAdmin: boolean }) {
  const q = useQuery({ queryKey: ["wa-links"], queryFn: () => request<{ channel_url: string | null; bot_number: string | null; bot_on: boolean; instagram?: string | null; facebook?: string | null }>("/whatsapp/links") });
  const act = useAct([["wa-links"]]);
  const [f, setF] = useState<{ channel_url: string; bot_number: string; instagram: string; facebook: string } | null>(null);
  const v = f ?? { channel_url: q.data?.channel_url ?? "", bot_number: q.data?.bot_number ?? "", instagram: q.data?.instagram ?? "",
    facebook: q.data?.facebook ? `https://www.facebook.com/${q.data.facebook}` : "" };
  const bio = siteUrl("/links");
  return (
    <div style={{ maxWidth: 640 }}>
      <h2>{ta("WhatsApp channel")}</h2>
      <p className="muted">{ta("Create a WhatsApp channel (WhatsApp → Updates → + → New channel) and paste its link here. A 'Follow on WhatsApp' button then appears on every page. Post the daily price card there every morning.")}</p>
      <h2>📸 {ta("Instagram")}</h2>
      <p className="muted">{ta("Make an Instagram account for the town and enter it below. Every price, gold, property and event page has an 'Instagram Story' button that makes a ready picture; the page's link is copied for the link sticker. The bio link opens a page with all of the town's useful links.")}</p>
      <h2>{ta("Facebook")}</h2>
      <p className="muted">{ta("Make a Facebook page for the town (not a personal profile) and paste its link below.")}</p>
      <h2>{ta("WhatsApp bot")}</h2>
      <p className="muted">{ta("The bot answers 'price', 'weather', 'notices', 'exams' and 'blood' automatically, in English or Telugu. It needs a WhatsApp Business number on Meta's Cloud API; see docs/WHATSAPP.md.")} <strong>{q.data?.bot_on ? ta("The bot is on.") : ta("The bot is off.")}</strong></p>
      {isAdmin ? (
        <form className="form" onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/whatsapp/links", { ...auth, method: "PUT", body: { channel_url: v.channel_url || null, bot_number: v.bot_number || null, instagram: v.instagram || null, facebook: v.facebook || null } })); }}>
          <div className="field"><label htmlFor="wa-c">{ta("Channel link")}</label><input id="wa-c" className="input" value={v.channel_url} onChange={(e) => setF({ ...v, channel_url: e.target.value })} placeholder="https://whatsapp.com/channel/…" /></div>
          <div className="field"><label htmlFor="wa-i">{ta("Instagram account")}</label><input id="wa-i" className="input" value={v.instagram} onChange={(e) => setF({ ...v, instagram: e.target.value })} placeholder="@manaooru_pattikonda" />
            <p className="small muted" style={{ margin: "4px 0 0" }}>{ta("Shows 'Follow on Instagram' on every page. Put this link in the account's bio:")} <strong style={{ wordBreak: "break-all" }}>{bio}</strong>{" "}
              <button type="button" className="link-btn small" onClick={() => navigator.clipboard?.writeText(bio).catch(() => undefined)}>{ta("Copy")}</button></p></div>
          <div className="field"><label htmlFor="wa-f">{ta("Facebook page link")}</label><input id="wa-f" className="input" value={v.facebook} onChange={(e) => setF({ ...v, facebook: e.target.value })} placeholder="https://www.facebook.com/…" />
            <p className="small muted" style={{ margin: "4px 0 0" }}>{ta("The WhatsApp, Instagram and Facebook icons appear in the home page banner, the phone menu and the footer once their links are saved here.")}</p></div>
          <div className="field"><label htmlFor="wa-b">{ta("Bot number, with country code")}</label><input id="wa-b" className="input" value={v.bot_number} onChange={(e) => setF({ ...v, bot_number: e.target.value })} placeholder="919876543210" /></div>
          <ErrorLine error={act.error} />
          {act.isSuccess && <p className="success">{ta("Saved.")}</p>}
          <div><button className="btn">{ta("Save")}</button></div>
        </form>
      ) : <p className="small muted">{ta("Only an admin can change these.")}</p>}
    </div>
  );
}

/* ---------------- account security ---------------- */

export function PasswordAdmin() {
  const act = useAct([]);
  const [f, setF] = useState({ current: "", new: "", again: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const submit = () => {
    if (f.new !== f.again) return setMsg(ta("The two new passwords don't match."));
    act.mutate(async () => {
      const r = await request<{ token: string }>("/admin/me/password", { ...auth, body: { current: f.current, new: f.new } });
      editorToken.set(r.token);
      setF({ current: "", new: "", again: "" });
      setMsg(ta("Password changed. You've been signed out on every other device."));
    });
  };
  return (
    <div style={{ maxWidth: 640, marginTop: 32 }}>
      <h2>{ta("Password")}</h2>
      <p className="muted">{ta("Use at least 10 characters. A short sentence is easy to remember and hard to guess, e.g. 'tomato rain in june'.")}</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); setMsg(null); submit(); }}>
        <div className="field"><label htmlFor="pw-c">{ta("Current password")}</label><input id="pw-c" className="input" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required /></div>
        <div className="field"><label htmlFor="pw-n">{ta("New password")}</label><input id="pw-n" className="input" type="password" autoComplete="new-password" minLength={10} value={f.new} onChange={(e) => setF({ ...f, new: e.target.value })} required /></div>
        <div className="field"><label htmlFor="pw-a">{ta("New password again")}</label><input id="pw-a" className="input" type="password" autoComplete="new-password" minLength={10} value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} required /></div>
        <ErrorLine error={act.error} />
        {msg && <p className="success" role="status">{msg}</p>}
        <div><button className="btn">{ta("Change password")}</button></div>
      </form>
      <h2 style={{ marginTop: 32 }}>{ta("Sign out everywhere")}</h2>
      <p className="muted">{ta("Lost a phone, or signed in on someone else's computer? This signs you out on every device, including this one.")}</p>
      <button className="btn btn-quiet" onClick={() => confirm(ta("Sign out on every device?")) && act.mutate(async () => { await request("/admin/logout-everywhere", { ...auth, method: "POST" }); editorToken.set(null); location.reload(); })}>{ta("Sign out everywhere")}</button>
    </div>
  );
}

/* ---------------- today ---------------- */

interface Today {
  tasks: { key: string; label_en: string; label_te: string; done?: boolean | null; count?: number; detail?: string | null; tab: string; link?: string }[];
  week: { visitors: number; returning: number; views: number; searches: number; alert_phones: number; board_posts: number; messages: number };
  health: { database: boolean; news_fetched_at: string | null; weather_fetched_at: string | null; last_price_date: string | null };
}

export function TodayAdmin({ onGo }: { onGo: (tab: string) => void }) {
  const q = useQuery({ queryKey: ["admin-today"], queryFn: () => request<Today>("/admin/today", auth), refetchInterval: 120_000 });
  const d = q.data;
  const te = useLang().lang === "te";
  const ago = (iso: string | null) => (iso ? `${Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))} min` : "—");
  if (!d) return <div className="skeleton" style={{ height: 240 }} aria-hidden="true" />;
  const open = d.tasks.filter((t) => (t.count ?? 0) > 0 || t.done === false);
  return (
    <div style={{ maxWidth: 900 }}>
      <h2 style={{ marginTop: 0 }}>{ta("To do today")}</h2>
      {open.length === 0 && <p className="success">✓ {ta("All done. Thank you!")}</p>}
      <ul className="today-list">
        {d.tasks.map((t) => {
          if (t.link) return (
            <li key={t.key} className="reminder">
              <span aria-hidden="true">☀️</span>
              <span className="today-label">{te ? t.label_te : t.label_en}</span>
              <a className="btn btn-small btn-whatsapp" href={t.link} target="_blank" rel="noopener noreferrer">{ta("Open")}</a>
            </li>
          );
          const pending = t.done === false || (t.count ?? 0) > 0;
          return (
            <li key={t.key} className={pending ? "pending" : "done"}>
              <span aria-hidden="true">{pending ? "●" : "✓"}</span>
              <span className="today-label">{te ? t.label_te : t.label_en}
                {typeof t.count === "number" && <strong> · {t.count}</strong>}
                {t.key === "price" && t.detail && !t.done && <span className="small muted"> · {ta("last entered")} {t.detail}</span>}</span>
              {pending && <button type="button" className="btn btn-small" onClick={() => onGo(t.tab)}>{ta("Open")}</button>}
            </li>
          );
        })}
      </ul>
      <h2>{ta("Last 7 days")}</h2>
      <ul className="today-stats">
        <li><strong>{d.week.visitors}</strong><span>{ta("Visitors")}</span></li>
        <li><strong>{d.week.returning}</strong><span>{ta("Returning visitors")}</span></li>
        <li><strong>{d.week.views}</strong><span>{ta("Page views")}</span></li>
        <li><strong>{d.week.searches}</strong><span>{ta("Searches")}</span></li>
        <li><strong>{d.week.alert_phones}</strong><span>{ta("Phones with alerts")}</span></li>
        <li><strong>{d.week.board_posts}</strong><span>{ta("Board posts")}</span></li>
        <li><strong>{d.week.messages}</strong><span>{ta("Messages")}</span></li>
      </ul>
      <p className="small"><button type="button" className="link-btn" onClick={() => onGo("Stats")}>{ta("See weekly numbers")} →</button></p>
      <h2>{ta("Site health")}</h2>
      <ul className="plain-list small">
        <li>{d.health.database ? "✓" : "✗"} {ta("Database")}</li>
        <li>{ta("News last fetched")}: {ago(d.health.news_fetched_at)} {ta("ago")}</li>
        <li>{ta("Weather last fetched")}: {ago(d.health.weather_fetched_at)} {ta("ago")}</li>
        <li>{ta("Latest Pattikonda price")}: {d.health.last_price_date ?? "—"}</li>
      </ul>
    </div>
  );
}

/* ---------------- reported posts ---------------- */

interface Reported { kind: "board" | "job"; id: number; reports: number; reasons: string[]; details: string[]; title: string; status: string | null; last_at: string }

export function ReportsAdmin() {
  const q = useQuery({ queryKey: ["admin-reports"], queryFn: () => request<Reported[]>("/admin/reports", auth) });
  const act = useAct([["admin-reports"], ["admin-board"], ["admin-jobs"], ["admin-today"]]);
  if (!q.data || q.data.length === 0) return null;
  return (
    <section className="panel" style={{ marginBottom: 16, borderColor: "#e5372b" }}>
      <h3 style={{ marginTop: 0 }}>⚑ {ta("Reported by visitors")}</h3>
      <p className="small muted">{ta("Posts reported by 3 people are hidden automatically. Check each one: publish it again if it's fine, or delete it. Then mark the reports as handled.")}</p>
      <ul className="plain-list">
        {q.data.map((r) => (
          <li key={`${r.kind}-${r.id}`} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <strong>{r.title}</strong> <span className="tag">{r.kind}</span> <span className="small">· {r.reports} {ta("reports")} · {r.reasons.join(", ")} · {r.status}</span>
            {r.details.map((x, i) => <div key={i} className="small muted">“{x}”</div>)}
            <div className="btn-row" style={{ marginTop: 6 }}>
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/${r.kind === "board" ? "board" : "jobs"}/${r.id}/status/published`, { ...auth, method: "POST" }))}>{ta("Publish")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this post for good?")) && act.mutate(async () => {
                await request(`/admin/${r.kind === "board" ? "board" : "jobs"}/${r.id}`, { ...auth, method: "DELETE" });
                await request(`/admin/reports/${r.kind}/${r.id}/resolve`, { ...auth, method: "POST" });
              })}>{ta("Delete")}</button>
              <button className="btn btn-small" onClick={() => act.mutate(() => request(`/admin/reports/${r.kind}/${r.id}/resolve`, { ...auth, method: "POST" }))}>{ta("Mark handled")}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------- grievance contact ---------------- */

export function SiteContactAdmin() {
  const q = useQuery({ queryKey: ["site-contact"], queryFn: () => request<{ name: string; email: string; phone: string | null; address: string | null } | null>("/site/contact") });
  const act = useAct([["site-contact"]]);
  const [f, setF] = useState<{ name: string; email: string; phone: string; address: string } | null>(null);
  const v = f ?? { name: q.data?.name ?? "", email: q.data?.email ?? "", phone: q.data?.phone ?? "", address: q.data?.address ?? "" };
  return (
    <section style={{ maxWidth: 640, marginTop: 32 }}>
      <h2>{ta("Grievance officer")}</h2>
      <p className="muted">{ta("Shown on the Terms page. Because visitors can post on the board and jobs, a named person must answer complaints: acknowledge within 24 hours and resolve within 15 days.")}</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/site/contact", { ...auth, method: "PUT", body: { ...v, phone: v.phone || null, address: v.address || null } })); }}>
        {(["name", "email", "phone", "address"] as const).map((k) => (
          <div key={k} className="field"><label htmlFor={`gc-${k}`}>{ta(k === "name" ? "Name" : k === "email" ? "Email" : k === "phone" ? "Phone (optional)" : "Address (optional)")}</label>
            <input id={`gc-${k}`} className="input" type={k === "email" ? "email" : "text"} required={k === "name" || k === "email"} value={v[k]} onChange={(e) => setF({ ...v, [k]: e.target.value })} /></div>
        ))}
        <ErrorLine error={act.error} />
        {act.isSuccess && <p className="success">{ta("Saved.")}</p>}
        <div><button className="btn">{ta("Save")}</button></div>
      </form>
    </section>
  );
}

/* ---------------- weekly numbers ---------------- */

interface Week {
  start: string; end: string; visitors: number; returning: number; new: number; views: number; searches: number;
  alert_phones: number; new_alert_phones: number; messages: number; reported_posts: number; board_posts: number; blood_requests: number;
}

export function WeeklyAdmin() {
  const q = useQuery({ queryKey: ["admin-weekly"], queryFn: () => request<{ weeks: Week[] }>("/admin/weekly", { ...auth, params: { weeks: 8 } }) });
  const weeks = q.data?.weeks ?? [];
  const max = Math.max(1, ...weeks.map((w) => w.visitors));
  const day = (s: string) => new Date(`${s}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const cur = weeks[0], prev = weeks[1];
  const change = (a?: number, b?: number) => (a === undefined || b === undefined || b === 0 ? null : Math.round(((a - b) / b) * 100));
  return (
    <section style={{ marginBottom: 32 }}>
      <h2 style={{ marginTop: 0 }}>{ta("Weekly numbers")}</h2>
      <p className="muted small">{ta("Each row is 7 days ending on the date shown. Visitors are counted without cookies or IDs: each phone only remembers its own first-visit date and tells us once a day whether it has been here before.")}</p>
      {cur && (
        <ul className="today-stats" style={{ marginBottom: 16 }}>
          {([["Visitors", cur.visitors, prev?.visitors], ["Returning visitors", cur.returning, prev?.returning], ["Phones with alerts", cur.alert_phones, prev?.alert_phones],
            ["Messages", cur.messages, prev?.messages], ["Reported posts", cur.reported_posts, prev?.reported_posts]] as [string, number, number | undefined][]).map(([label, v, p]) => {
            const ch = change(v, p);
            return <li key={label}><strong>{v}</strong><span>{ta(label)}</span>{ch !== null && <span className={`small ${ch >= 0 ? "up" : "down"}`}>{ch >= 0 ? "▲" : "▼"} {Math.abs(ch)}% {ta("vs last week")}</span>}</li>;
          })}
        </ul>
      )}
      <div className="table-scroll"><table className="admin-table weekly">
        <thead><tr><th>{ta("Week ending")}</th><th>{ta("Visitors")}</th><th>{ta("Returning")}</th><th>{ta("Page views")}</th><th>{ta("Searches")}</th>
          <th>{ta("Phones with alerts")}</th><th>{ta("Messages")}</th><th>{ta("Reported posts")}</th><th>{ta("Board posts")}</th><th>{ta("Blood requests")}</th></tr></thead>
        <tbody>{weeks.map((w) => (
          <tr key={w.end}>
            <td>{day(w.end)}</td>
            <td><span className="bar" style={{ width: `${(w.visitors / max) * 80}px` }} aria-hidden="true" /> {w.visitors}</td>
            <td>{w.returning} <span className="small muted">({pct(w.returning, w.visitors)})</span></td>
            <td>{w.views}</td><td>{w.searches}</td>
            <td>{w.alert_phones}{w.new_alert_phones > 0 && <span className="small muted"> (+{w.new_alert_phones})</span>}</td>
            <td>{w.messages}</td><td>{w.reported_posts}</td><td>{w.board_posts}</td><td>{w.blood_requests}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </section>
  );
}


/* ---------------- wishes and condolences ---------------- */

interface AdminWish {
  id: number; kind: string; person_name: string; message: string; from_text: string | null; event_date: string | null; age: number | null;
  place: string | null; details: string | null; photo: { src: string; variants: { width: number; url: string }[] } | null;
  featured: boolean; status: string; reference: string; contact_phone: string; payment_ref: string | null; created_at: string; expires_on: string;
}

export function WishesAdmin() {
  const [filter, setFilter] = useState("draft");
  const q = useQuery({ queryKey: ["admin-wishes", filter], queryFn: () => request<AdminWish[]>("/admin/wishes", { ...auth, params: { status_filter: filter || undefined } }) });
  const act = useAct([["admin-wishes"], ["wishes"], ["admin-today"], ["live"]]);
  return (
    <>
      <ReportsAdmin />
      <p className="muted">{ta("Check each post before publishing: is the name spelled right, is the photo the right person, and for condolences, call the number to confirm with the family. Never publish a post that mocks someone or uses a photo without permission.")}</p>
      <div className="seg" style={{ marginBottom: 12 }}>
        {[["draft", "Waiting"], ["published", "Published"], ["archived", "Removed"], ["", "All"]].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{ta(l)}</button>))}
      </div>
      <ErrorLine error={act.error} />
      {q.data?.length === 0 && <p className="panel panel-mist">{ta("Nothing here.")}</p>}
      <div className="table-scroll"><table className="admin-table"><thead><tr><th>{ta("Photo")}</th><th>{ta("Post")}</th><th>{ta("Contact")}</th><th>{ta("Status")}</th><th /></tr></thead>
        <tbody>{q.data?.map((w) => (
          <tr key={w.id}>
            <td>{w.photo ? <img src={(w.photo.variants[0] ?? { url: w.photo.src }).url} alt="" width={72} height={72} style={{ objectFit: "cover", borderRadius: 8 }} /> : "—"}</td>
            <td><span className="tag">{w.kind}</span> <strong>{w.person_name}</strong>{w.age ? ` (${w.age})` : ""}
              <div className="small" style={{ maxWidth: 420, whiteSpace: "pre-wrap" }}>{w.message}</div>
              {w.from_text && <div className="small muted">— {w.from_text}</div>}
              {w.details && <div className="small muted" style={{ whiteSpace: "pre-wrap" }}>{w.details}</div>}
              <div className="small muted">{w.reference} · {fmt(w.created_at)} · {ta("Shown until")} {w.expires_on}</div>
              {w.payment_ref && <div className="small"><strong>₹ {ta("Highlight paid, UPI ref")}:</strong> {w.payment_ref}</div>}</td>
            <td><a href={`tel:${w.contact_phone}`}>{w.contact_phone}</a></td>
            <td>{w.status}{w.featured && " ★"}</td>
            <td><div className="btn-row">
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/wishes/${w.id}/status/${w.status === "published" ? "draft" : "published"}`, { ...auth, method: "POST" }))}>{w.status === "published" ? ta("Unpublish") : ta("Publish")}</button>
              <button className="btn btn-quiet btn-small" onClick={() => act.mutate(() => request(`/admin/wishes/${w.id}/featured`, { ...auth, body: { featured: !w.featured } }))}>{w.featured ? ta("Remove highlight") : `★ ${ta("Highlight")}`}</button>
              <button className="btn btn-quiet btn-small" onClick={() => confirm(ta("Delete this post for good?")) && act.mutate(() => request(`/admin/wishes/${w.id}`, { ...auth, method: "DELETE" }))}>{ta("Delete")}</button>
            </div></td>
          </tr>))}</tbody></table></div>
    </>
  );
}

export function WishPaymentsAdmin() {
  const q = useQuery({ queryKey: ["site-payments"], queryFn: () => request<{ upi_id: string | null; payee: string | null; price_rupees: number; town_own: boolean }>("/site/payments") });
  const act = useAct([["site-payments"], ["site-prices"]]);
  const [scope, setScope] = useState<"all" | "town">("all");
  const [f, setF] = useState<{ upi_id: string; payee: string; price_rupees: string } | null>(null);
  const v = f ?? { upi_id: q.data?.upi_id ?? "", payee: q.data?.payee ?? "", price_rupees: String(q.data?.price_rupees ?? 99) };
  return (
    <section style={{ maxWidth: 640, marginTop: 32 }}>
      <h2>{ta("Paid highlights for wishes")}</h2>
      <p className="muted">{ta("When a UPI ID is set, the wish form offers a highlight (shown at the top with a star) for this price. People pay by UPI and type the reference; an editor checks the payment in the bank app, then presses Highlight. Leave the UPI ID empty to switch this off.")}</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); act.mutate(() => request("/admin/site/payments", { ...auth, method: "PUT", params: { scope }, body: { upi_id: v.upi_id.trim() || null, payee: v.payee || null, price_rupees: Number(v.price_rupees) || 0 } })); }}>
        <div className="field"><label htmlFor="wp-upi">{ta("UPI ID for payments")}</label><input id="wp-upi" className="input" value={v.upi_id} onChange={(e) => setF({ ...v, upi_id: e.target.value })} placeholder="name@okaxis" /></div>
        <div className="field"><label htmlFor="wp-payee">{ta("Name shown to payers")}</label><input id="wp-payee" className="input" value={v.payee} onChange={(e) => setF({ ...v, payee: e.target.value })} /></div>
        <div className="field"><label htmlFor="wp-price">{ta("Price (₹)")}</label><input id="wp-price" className="input" type="number" min={0} value={v.price_rupees} onChange={(e) => setF({ ...v, price_rupees: e.target.value })} style={{ maxWidth: 160 }} /></div>
        <TownScope id="wp-scope" scope={scope} setScope={setScope} townOwn={!!q.data?.town_own}
          onReset={() => act.mutate(() => request("/admin/site/payments/town", { ...auth, method: "DELETE" }).then(() => setF(null)))} />
        <ErrorLine error={act.error} />
        {act.isSuccess && <p className="success">{ta("Saved.")}</p>}
        <div><button className="btn">{ta("Save")}</button></div>
      </form>
    </section>
  );
}
